import { useState, useEffect, useMemo, useRef, useLayoutEffect } from 'react'
import { BookOpen } from 'lucide-react'
import type { Ledger } from './types'
import { load, commit, Conflict } from './db/database'
import { today, overview } from './utils/feeCalculations'
import { Context, type Modal } from './components/shared'
import { Dashboard, Reminders } from './components/Dashboard'
import { StudentsList } from './components/StudentsList'
import { StudentDetails } from './components/StudentDetailsModal'
import { Collection } from './components/Collection'
import { FeeCollectionModal, Success, pendingKey } from './components/FeeCollectionModal'
import { AddStudentModal } from './components/AddStudentModal'
import { Settings, Signature, RateForm, Backup, Replace } from './components/BackupModal'
import { ReceiptView, Reminder, Reverse } from './components/ReceiptModal'
import { Header } from './components/Header'
import { BottomNav } from './components/BottomNav'

function Popup({ modal: m }: { modal: Modal }) {
  switch (m.kind) {
    case 'student':
      return <AddStudentModal id={m.id} />
    case 'pay':
      return <FeeCollectionModal id={m.id} recovered={m.recovered} />
    case 'success':
      return <Success id={m.id} />
    case 'remind':
      return <Reminder id={m.id} soon={m.soon} />
    case 'reverse':
      return <Reverse id={m.id} />
    case 'rate':
      return <RateForm />
    case 'signature':
      return <Signature />
    case 'restore':
      return <Replace next={m.data} />
    case 'reset':
      return <Replace />
  }
}
const tabs = ['home', 'students', 'collection', 'settings']
function route() {
  const path = location.hash.slice(1)
  return /^(home|students|profile|collection|settings|backup|pending|receipt|notifications)(\/|$)/.test(
    path,
  )
    ? path
    : 'home'
}
export function App() {
  const [data, setData] = useState<Ledger>()
  const [fault, setFault] = useState(false)
  const [day, setDay] = useState(() => today())
  const [path, setPath] = useState(route)
  const [page, param] = path.split('/')
  const [tab, setTab] = useState(tabs.includes(page) ? page : 'home')
  const [modal, setModal] = useState<Modal>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [recent, setRecent] = useState<number[]>([])
  const dirty = useRef(false),
    lock = useRef(false),
    recovered = useRef(false),
    timer = useRef(0)
  const scroll = useRef<Record<string, number>>({})
  const v = useMemo(() => data && overview(data, day), [data, day])
  const [studentsKey, setStudentsKey] = useState(0)
  const [collection, setCollection] = useState(page === 'collection' ? path : 'collection')
  const settings = v?.meta.settings
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.theme = settings?.theme || 'System'
    const media = window.matchMedia('(prefers-color-scheme:dark)')
    const update = () =>
      root.classList.toggle('system-dark', settings?.theme === 'System' && media.matches)
    update()
    media.addEventListener('change', update)
    root.classList.toggle('solid', !!settings?.solid)
    root.classList.toggle('still', !!settings?.still)
    return () => media.removeEventListener('change', update)
  }, [settings])
  function notify(s: string) {
    clearTimeout(timer.current)
    setMessage(s)
    timer.current = window.setTimeout(() => setMessage(''), 3500)
  }
  function show(m: Modal) {
    if (!modal && !history.state?.sheet) history.pushState({ ...history.state, sheet: true }, '')
    setError('')
    setMessage('')
    dirty.current = false
    setModal(m)
    if (m.kind === 'pay') setRecent((old) => [m.id, ...old.filter((id) => id !== m.id)].slice(0, 3))
  }
  function dismiss() {
    if (modal?.kind === 'pay') localStorage.removeItem(pendingKey)
    dirty.current = false
    setModal(undefined)
    setError('')
  }
  function close() {
    if (!lock.current && (!dirty.current || window.confirm('Discard unsaved changes?'))) {
      dismiss()
      if (history.state?.sheet) history.back()
    }
  }
  function move(next: string, origin?: string) {
    const dest = next.split('/')[0]
    if (tabs.includes(dest)) setTab(dest)
    else if (origin) setTab(origin)
    if (next === 'students/active') setStudentsKey((k) => k + 1)
    if (dest === 'collection') setCollection(next)
    setPath(next)
  }
  function go(next: string) {
    if (dirty.current && !window.confirm('Discard unsaved changes?')) return
    scroll.current[page] = window.scrollY
    if (modal?.kind === 'restore' || modal?.kind === 'reset') {
      setRecent([])
      setStudentsKey((k) => k + 1)
      scroll.current = {}
      setCollection('collection/collect')
    }
    const state = { tab, inside: true }
    if (history.state?.sheet) history.replaceState(state, '', '#' + next)
    else if (next !== path) history.pushState(state, '', '#' + next)
    dismiss()
    move(next)
  }
  useLayoutEffect(() => {
    window.scrollTo(0, scroll.current[page] || 0)
  }, [path])
  useEffect(() => {
    function back() {
      if (modal) {
        if (lock.current || (dirty.current && !window.confirm('Discard unsaved changes?'))) {
          history.pushState({ ...history.state, sheet: true }, '')
          return
        }
        dismiss()
      }
      if (route() !== path) {
        scroll.current[page] = window.scrollY
        move(route(), history.state?.tab)
      }
    }
    history.scrollRestoration = 'manual'
    window.addEventListener('popstate', back)
    window.addEventListener('hashchange', back)
    return () => {
      window.removeEventListener('popstate', back)
      window.removeEventListener('hashchange', back)
    }
  }, [path, modal])

  useEffect(() => {
    let alive = true
    async function refresh() {
      if (document.hidden || lock.current || modal) return
      try {
        const current = await load()
        if (!alive || lock.current) return
        setDay(today())
        setData((old) => (old?.meta.revision === current.meta.revision ? old : current))
        setFault(false)
        if (!recovered.current) {
          recovered.current = true
          const raw = localStorage.getItem(pendingKey)
          if (raw) {
            const draft = JSON.parse(raw)
            const receipt = current.payments.find((r) => r.submission === draft.submission)
            if (receipt) {
              localStorage.removeItem(pendingKey)
              show({ kind: 'success', id: receipt.id })
            } else if (current.students.some((p) => p.id === draft.studentId))
              show({ kind: 'pay', id: draft.studentId, recovered: draft })
          }
        }
      } catch {
        if (alive) setFault(true)
      }
    }
    refresh()
    const interval = setInterval(() => {
      if (today() !== day) refresh()
    }, 1000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      alive = false
      clearInterval(interval)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [modal, day])
  if (fault || !v || !data)
    return (
      <main className="center">
        <span className="brand">
          <BookOpen />
        </span>
        <h1>{fault ? 'Storage unavailable' : 'Tuition Manager'}</h1>
        {fault ? (
          <>
            <p>Open in a regular browser with local storage enabled. No changes were saved.</p>
            <button className="soft" onClick={() => location.reload()}>
              Retry
            </button>
          </>
        ) : (
          <progress aria-label="Opening local records" />
        )}
      </main>
    )

  async function save(edit: (l: Ledger) => void, submission?: string) {
    if (lock.current) return null
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const result = await commit(data!.meta.revision, day, edit, submission)
      dirty.current = false
      setData(result)
      return result
    } catch (e) {
      if (e instanceof Conflict) {
        setDay(today())
        await load().then(setData, () => setFault(true))
        if (modal?.kind !== 'pay') {
          dismiss()
          if (history.state?.sheet) history.back()
          notify(e.message)
          return null
        }
      }
      const msg = e instanceof Conflict ? e.message : 'Could not save. Check storage and try again.'
      setError(msg)
      if (!modal) notify(msg)
      return null
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <Context.Provider
      value={{ data, v, message, show, go, close, save, notify, error, busy, dirty, recent }}
    >
      <main
        className={['receipt', 'profile', 'backup', 'notifications'].includes(page) ? 'compact' : ''}
      >
        <Header
          page={page}
          id={+param}
          back={() => (history.state?.inside ? history.back() : go('home'))}
        />
        {page === 'home' && <Dashboard />}
        <div className="stack" hidden={page !== 'students'}>
          <StudentsList key={studentsKey} />
        </div>
        <div className="stack" hidden={page !== 'collection'}>
          <Collection path={collection} />
        </div>
        {page === 'pending' && <StudentsList pending highest={param === 'highest'} />}
        {page === 'notifications' && <Reminders inbox />}
        {page === 'profile' && <StudentDetails id={+param} />}
        {page === 'receipt' && <ReceiptView id={+param} />}
        <div className="stack" hidden={page !== 'settings'}>
          <Settings />
        </div>
        {page === 'backup' && <Backup />}
      </main>
      <BottomNav tab={tab} />
      {modal && <Popup modal={modal} />}
      {message && !modal && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </Context.Provider>
  )
}
