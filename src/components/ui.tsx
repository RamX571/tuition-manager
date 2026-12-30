import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, Bell, ChevronRight, GraduationCap, Search, X } from 'lucide-react'
import type { Ledger, Payment, Receipt, Student } from '../types'
import { date, sid, type Report } from '../utils/feeCalculations'

export type Modal =
  | { kind: 'add' }
  | {
      kind: 'edit' | 'pay' | 'remind' | 'reverse' | 'success'
      id: number
      tomorrow?: boolean
      attempt?: Payment
    }
export interface Workspace {
  data: Ledger
  view: Report
  day: string
  route: string
  online: boolean
  go: (path: string, fresh?: boolean) => void
  back: () => void
  open: (modal: Modal) => void
  close: (path?: string) => void
  guard: (fn: () => boolean) => () => void
  save: (change: (draft: Ledger) => void, rev?: number) => Promise<void>
  pay: (input: Payment) => Promise<Receipt>
  replace: (ledger: Ledger, revision: number) => Promise<void>
  refresh: () => Promise<Ledger>
  notice: (text: string) => void
  filters: Map<string, string>
}
export const Context = createContext<Workspace>(null!)
export const useApp = () => useContext(Context)
// Keep list filters in memory only. No student queries enter URLs or backups.
export function useFilter(key: string, initial: string) {
  const { filters } = useApp()
  const [value, set] = useState(() => filters.get(key) ?? initial)
  return [
    value,
    (next: string) => {
      filters.set(key, next)
      set(next)
    },
  ] as const
}
export function useAction() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const run = async (fn: () => Promise<void>) => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Please retry.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return { run, busy, error, setError }
}
export function Brand() {
  return (
    <span className="brand">
      <GraduationCap size={31} strokeWidth={2.1} />
    </span>
  )
}
export function Header({ title, action }: { title?: string; action?: ReactNode }) {
  const { view, go, day, back } = useApp()
  return (
    <header>
      {title ? (
        <>
          <button className="icon" aria-label="Back" onClick={back}>
            <ArrowLeft />
          </button>
          <h1>{title}</h1>
        </>
      ) : (
        <>
          <Brand />
          <div className="grow">
            <h1>Tuition Manager</h1>
            <p>{date(day, 'weekday')}</p>
          </div>
        </>
      )}
      {action}
      {!title && (
        <button
          className="icon bell"
          aria-label={'Notifications, ' + view.unread + ' unread'}
          onClick={() => go('notifications')}
        >
          <Bell />
          {view.unread > 0 && <b>{view.unread}</b>}
        </button>
      )}
    </header>
  )
}
export function useGuard(dirty: boolean, busy = false) {
  const { guard } = useApp()
  useEffect(
    () => guard(() => !busy && (!dirty || window.confirm('Discard your unsaved changes?'))),
    [dirty, busy, guard],
  )
}
export function Sheet({ title, children }: { title: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { back } = useApp()
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby="title"
      onCancel={(e) => {
        e.preventDefault()
        back()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) back()
      }}
    >
      <div className="sheetBody">
        <div className="sheetHead">
          <h2 id="title">{title}</h2>
          <button className="icon" onClick={back} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Identity({
  s,
  subtitle,
}: {
  s: Pick<Student, 'name' | 'id' | 'village'>
  subtitle?: string
}) {
  const words = s.name.split(/\s+/)
  return (
    <div className="identity">
      <span className={'avatar color' + (s.id % 4)} aria-hidden="true">
        {(words[0][0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase()}
      </span>
      <div className="grow">
        <strong>{s.name}</strong>
        <small>
          {s.village} · {sid(s.id)}
        </small>
        {subtitle && <small>{subtitle}</small>}
      </div>
    </div>
  )
}
export function SearchBox({
  value,
  onChange,
  placeholder = 'Name, village or ID',
}: {
  value: string
  onChange: (s: string) => void
  placeholder?: string
}) {
  return (
    <div className="search">
      <Search size={20} />
      <input
        type="search"
        aria-label="Search"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button className="icon" aria-label="Clear search" onClick={() => onChange('')}>
          <X size={18} />
        </button>
      )}
    </div>
  )
}
export function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: string[]
  onChange: (s: string) => void
}) {
  return (
    <label className="select">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  )
}
export function Segments({
  value,
  items,
  onChange,
}: {
  value: string
  items: string[]
  onChange: (s: string) => void
}) {
  return (
    <div className="segments">
      {items.map((s) => (
        <button type="button" key={s} aria-pressed={s === value} onClick={() => onChange(s)}>
          {s}
        </button>
      ))}
    </div>
  )
}
export function Pair({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="pair">
      <span>{label}</span>
      <strong>{children}</strong>
    </div>
  )
}
export function ErrorText({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (text) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [text])
  return text ? (
    <p ref={ref} className="error" role="alert">
      {text}
    </p>
  ) : null
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children}
    </div>
  )
}
export function LinkRow({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button className="row linkrow" onClick={onClick}>
      {children}
      <ChevronRight size={18} />
    </button>
  )
}
