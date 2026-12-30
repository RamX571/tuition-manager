import { useEffect, useLayoutEffect, useCallback, useRef, useState, useMemo } from 'react'
import { Brand, Header, Empty, Context, Sheet, type Modal, type Workspace } from './components/ui'
import { Dashboard, Notifications, Pending, Reminder } from './components/Dashboard'
import { StudentsList, StudentProfile } from './components/StudentsList'
import { AddStudentModal } from './components/AddStudentModal'
import { Collection } from './components/Collection'
import { FeeCollectionModal, Success } from './components/FeeCollectionModal'
import { ReceiptDetail, ReverseModal } from './components/ReceiptModal'
import { BackupModal, LegacyUpgrade } from './components/BackupModal'
import { Settings } from './components/Settings'
import { BottomNav } from './components/BottomNav'
import { acknowledge, commit, Conflict, openStore, record, replaceData } from './db/database'
import type { Ledger } from './types'
import type { Legacy } from './db/backup'
import { report, today } from './utils/feeCalculations'

function current() {
  return location.hash.slice(1) || 'home'
}
function useNavigation() {
  const [route, setRoute] = useState(current)
  const [modal, setModal] = useState<Modal>()
  const filters = useRef(new Map<string, string>())
  const guardRef = useRef<() => boolean>(() => true)
  const guard = useCallback((fn: () => boolean) => {
    guardRef.current = fn
    return () => {
      guardRef.current = () => true
    }
  }, [])
  const positions = useRef(new Map<string, number>())
  const focus = useRef<HTMLElement | null>(null)
  const afterClose = useRef<string | undefined>(undefined)
  const bypass = useRef(false)
  const go = (path: string, reset = false) => {
    if (reset) {
      positions.current.delete(path)
      for (const key of filters.current.keys())
        if (key.startsWith(path + ':')) filters.current.delete(key)
    }
    if (path === route) {
      window.scrollTo(0, 0)
      return
    }
    positions.current.set(route, window.scrollY)
    history.pushState({ app: true }, '', '#' + path)
    setRoute(path)
  }
  const open = (m: Modal) => {
    if (!modal) {
      focus.current = document.activeElement as HTMLElement
      history.pushState({ sheet: true }, '')
    }
    setModal(m)
  }
  const back = () => {
    if (modal || history.state?.app) history.back()
    else if (route !== 'home') {
      history.replaceState({}, '', '#home')
      setRoute('home')
    }
  }
  const close = (path?: string) => {
    afterClose.current = path
    bypass.current = true
    history.back()
  }
  useLayoutEffect(() => {
    history.scrollRestoration = 'manual'
    window.scrollTo(0, positions.current.get(route) || 0)
    const title = document.querySelector<HTMLElement>('header h1')
    title?.setAttribute('tabindex', '-1')
    title?.focus({ preventScroll: true })
  }, [route])
  useLayoutEffect(() => {
    function pop() {
      if (modal) {
        if (!bypass.current && !guardRef.current()) {
          history.pushState({ sheet: true }, '')
          return
        }
        bypass.current = false
        if (modal.kind === 'pay' && modal.attempt) void acknowledge(modal.attempt.submission)
        setModal(undefined)
        const next = afterClose.current
        afterClose.current = undefined
        if (next) go(next)
        else
          requestAnimationFrame(() => {
            if (focus.current?.isConnected) focus.current.focus({ preventScroll: true })
            else
              document
                .querySelector<HTMLElement>('main .row button, main .linkrow, header h1')
                ?.focus({ preventScroll: true })
          })
      } else {
        positions.current.set(route, window.scrollY)
        setRoute(current())
        if (history.state?.sheet) history.replaceState({ app: true }, '')
      }
    }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  })
  return { route, modal, go, back, open, close, guard, filters: filters.current }
}

export function App() {
  const nav = useNavigation()
  const [data, setData] = useState<Ledger>()
  const [legacy, setLegacy] = useState<Legacy>()
  const [day, setDay] = useState(today)
  const [fault, setFault] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [toast, setToast] = useState('')
  const [generation, bump] = useState(0)
  const timer = useRef<number>(0)
  const notice = (s: string) => {
    setToast(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 3500)
  }
  const apply = (d: Ledger) => setData((old) => (old && old.revision > d.revision ? old : d))
  const refresh = async () => {
    const result = await openStore()
    apply(result.data)
    setDay(today())
    setFault(false)
    return result.data
  }
  useEffect(() => {
    if (history.state?.sheet) history.replaceState({ app: true }, '')
    openStore()
      .then(({ data, legacy, attempt }) => {
        setLegacy(legacy)
        apply(data)
        if (attempt && !legacy) {
          const r = data.receipts.find((item) => item.submission === attempt.submission)
          if (r) {
            nav.open({ kind: 'success', id: r.id })
            void acknowledge(attempt.submission)
          } else nav.open({ kind: 'pay', id: attempt.studentId, attempt })
        }
      })
      .catch(() => setFault(true))
    function check() {
      setOnline(navigator.onLine)
      if (document.visibilityState === 'visible') refresh().catch(() => setFault(true))
    }
    let id: number
    // Kolkata has no seasonal clock changes. Recheck on resume as well.
    function midnight() {
      setDay(today())
      const next = 86400000 - ((Date.now() + 19800000) % 86400000)
      id = window.setTimeout(midnight, next + 50)
    }
    midnight()
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    window.addEventListener('online', check)
    window.addEventListener('offline', check)
    return () => {
      clearTimeout(id)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
      window.removeEventListener('online', check)
      window.removeEventListener('offline', check)
    }
  }, [])
  const view = useMemo(() => data && report(data, day), [data, day])
  useLayoutEffect(() => {
    if (!data) return
    const root = document.documentElement
    root.dataset.theme = data.settings.theme
    root.classList.toggle('still', data.settings.still)
    root.classList.toggle('solid', data.settings.solid)
  }, [data?.settings])
  if (fault || !data || !view)
    return (
      <main className="startup">
        <Brand />
        <h1>Tuition Manager</h1>
        {fault ? (
          <>
            <h2>Storage unavailable</h2>
            <p>Reopen in a regular browser with site storage enabled. Close older tabs and retry.</p>
            <button className="primary" onClick={() => location.reload()}>
              Retry
            </button>
          </>
        ) : (
          <progress aria-label="Opening local records" />
        )}
      </main>
    )
  if (legacy) return <LegacyUpgrade file={legacy} />
  async function saveResult(op: Promise<Ledger>) {
    try {
      const d = await op
      apply(d)
      return d
    } catch (err) {
      if (err instanceof Conflict) await refresh()
      throw err
    }
  }
  const app: Workspace = {
    ...nav,
    data,
    view,
    day,
    online,
    notice,
    refresh,
    save: async (change, rev = data.revision) => {
      await saveResult(commit(rev, change))
    },
    pay: async (input) => {
      const next = await saveResult(record(input))
      return next.receipts.find((r) => r.submission === input.submission)!
    },
    replace: async (next, rev) => {
      await saveResult(replaceData(rev, next))
      await refresh()
      nav.filters.clear()
      bump((g) => g + 1)
    },
  }
  const { route, go, modal: m } = nav
  const [page, id] = route.split('/')
  const student = view.accounts.find((a) => a.s.id === Number(id))
  const receipt = view.receipts.find((r) => r.id === Number(id))
  const mid = m && 'id' in m ? m.id : 0
  const r = view.receipts.find((r) => r.id === mid)
  const a = view.accounts.find((a) => a.s.id === (m?.kind === 'success' ? r?.studentId : mid))
  const missing = (
    <Empty title="Student unavailable">
      <button className="soft" onClick={() => (m ? nav.close('students') : go('students'))}>
        Students
      </button>
    </Empty>
  )
  return (
    <Context.Provider value={app}>
      <main key={generation}>
        {!online && <small className="offline">Offline · Saved on this device</small>}
        {page === 'students' && <StudentsList />}
        {(page === 'collection' || page === 'history') && <Collection history={page === 'history'} />}
        {page === 'home' ? (
          <Dashboard />
        ) : page === 'student' ? (
          student ? (
            <StudentProfile a={student} />
          ) : (
            <>
              <Header title="Student" />
              {missing}
            </>
          )
        ) : page === 'receipt' ? (
          receipt ? (
            <ReceiptDetail r={receipt} />
          ) : (
            <>
              <Header title="Receipt" />
              <Empty title="Receipt unavailable" />
            </>
          )
        ) : page === 'notifications' ? (
          <Notifications />
        ) : page === 'pending' ? (
          <Pending key={id} amount={id === 'amount'} />
        ) : page === 'settings' ? (
          <Settings />
        ) : page === 'backup' ? (
          <BackupModal />
        ) : !['students', 'collection', 'history'].includes(page) ? (
          <Dashboard />
        ) : null}
      </main>
      <BottomNav />
      {m &&
        (m.kind === 'add' ? (
          <AddStudentModal />
        ) : m.kind === 'reverse' && r ? (
          <ReverseModal r={r} />
        ) : m.kind === 'success' && a && r ? (
          <Success a={a} r={r} />
        ) : m.kind === 'edit' && a ? (
          <AddStudentModal a={a} />
        ) : m.kind === 'pay' && a ? (
          <FeeCollectionModal a={a} attempt={m.attempt} />
        ) : m.kind === 'remind' && a ? (
          <Reminder a={a} tomorrow={m.tomorrow} />
        ) : (
          <Sheet title="Unavailable">{missing}</Sheet>
        ))}
      <div role="status" className="toast">
        {toast}
      </div>
    </Context.Provider>
  )
}
