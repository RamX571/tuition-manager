import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react'
import {
  ChevronRight,
  Clock,
  CalendarDays,
  Check,
  Users,
  Wallet,
  IndianRupee,
  CircleAlert,
  X,
  Search,
} from 'lucide-react'
import type { Ledger, Student, Payment } from '../types'
import { code, fmt, money, type Overview, type Draft } from '../utils/feeCalculations'

export type Modal =
  | { kind: 'student'; id?: number }
  | { kind: 'pay'; id: number; recovered?: Draft }
  | { kind: 'remind'; id: number; soon: boolean }
  | { kind: 'success'; id: number }
  | { kind: 'reverse'; id: number }
  | { kind: 'rate' | 'reset' | 'signature' }
  | { kind: 'restore'; data: Ledger }
export type AppState = {
  v: Overview
  data: Ledger
  go: (page: string) => void
  show: (modal: Modal) => void
  close: () => void
  save: (edit: (l: Ledger) => void, submission?: string) => Promise<Ledger | null>
  notify: (message: string) => void
  message: string
  busy: boolean
  error: string
  dirty: React.MutableRefObject<boolean>
  recent: number[]
}
export const Context = createContext<AppState>(null!)
export const useApp = () => useContext(Context)
export const mode = (s: string) =>
  s === 'cash' ? 'Cash' : s === 'upi' ? 'UPI' : s === 'bank_transfer' ? 'Bank transfer' : 'Other'
export function Identity({ p, short = false }: { p: Student; short?: boolean }) {
  const names = p.name.trim().split(/\s+/)
  const initials = (names[0][0] + (names.length > 1 ? names[names.length - 1][0] : '')).toUpperCase()
  return (
    <span className="identity">
      <span className={'face ' + ['teal', 'violet', 'pink', 'blue', 'orange'][p.id % 5]} aria-hidden>
        {initials}
      </span>
      <span>
        <b>{p.name}</b>
        <small>
          {p.village || 'Village missing'}
          {!short && ' · ' + code(p.id)}
        </small>
        {p.stop && <small>Inactive</small>}
      </span>
    </span>
  )
}
export function Tag({ text }: { text: string }) {
  const [color, Icon] =
    text === 'Paid' || text === 'Prepaid'
      ? (['teal', Check] as const)
      : text === 'Overdue' || text === 'Pending' || text === 'Reversed'
        ? (['pink', CircleAlert] as const)
        : text === 'Due today'
          ? (['orange', Clock] as const)
          : (['blue', CalendarDays] as const)
  return (
    <span className={'tag ' + color}>
      <Icon size={15} />
      {text}
    </span>
  )
}
export function Pair({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="row pair">
      <span>{label}</span>
      <strong>{children}</strong>
    </div>
  )
}
export function Stats({ items }: { items: [string, string, () => void][] }) {
  return (
    <div className={items.some(([, value]) => value.length > 8) ? 'stats wide' : 'stats'}>
      {items.map(([label, value, action], i) => {
        const Icon = [Users, Wallet, Clock, IndianRupee][i]
        return (
          <button
            className={'card stat ' + ['blue', 'teal', 'orange', 'pink'][i]}
            key={label}
            onClick={action}
          >
            <span className="row">
              <span className="symbol">
                <Icon size={22} />
              </span>
              <ChevronRight size={18} />
            </span>
            <small>{label}</small>
            <b>{value}</b>
          </button>
        )
      })}
    </div>
  )
}
export function PaymentRow({ r, short = false }: { r: Payment; short?: boolean }) {
  const { go } = useApp()
  return (
    <button className="item" onClick={() => go('receipt/' + r.id)}>
      <span>
        <b>{r.name}</b>
        <small>
          {r.village || 'Village missing'} · {short ? fmt(r.paymentDate) : r.receiptNumber}
        </small>
      </span>
      <span className="right">
        <b className={r.reversal ? 'strike' : ''}>{money(r.amount)}</b>
        <small>
          {mode(r.mode)}
          {r.reversal ? ' · Reversed' : ''}
        </small>
      </span>
    </button>
  )
}
export function SearchField({ value, set }: { value: string; set: (v: string) => void }) {
  return (
    <label className="search card">
      <Search size={20} />
      <input
        aria-label="Search students"
        placeholder="Name, village or student ID"
        value={value}
        onChange={(e) => set(e.target.value)}
      />
      {value && (
        <button aria-label="Clear search" onClick={() => set('')}>
          <X size={18} />
        </button>
      )}
    </label>
  )
}
export function Choices({
  list,
  value,
  set,
}: {
  list: string[]
  value: string
  set: (v: string) => void
}) {
  return (
    <div className="choices">
      {list.map((x) => (
        <button key={x} type="button" aria-pressed={x === value} onClick={() => set(x)}>
          {x}
        </button>
      ))}
    </div>
  )
}
export function Select({
  label,
  list,
  value,
  set,
}: {
  label: string
  list: string[]
  value: string
  set: (v: string) => void
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {list.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  )
}

export function Sheet({
  title,
  children,
  onBack,
}: {
  title: string
  children: ReactNode
  onBack?: () => void
}) {
  const { close, error, busy, dirty, message } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  const exit = onBack || close
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  useEffect(() => {
    ref.current?.querySelector('article')?.scrollTo(0, 0)
  }, [title])
  return (
    <dialog
      ref={ref}
      aria-label={title || 'Payment result'}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) exit()
      }}
      onClick={(e) => {
        if (!busy && e.target === ref.current) exit()
      }}
    >
      <div className="sheet">
        <div className="handle" />
        <header className="row">
          <h2>{title}</h2>
          <button className="round" aria-label="Close" disabled={busy} onClick={exit}>
            <X />
          </button>
        </header>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <article onChange={() => (dirty.current = true)} aria-busy={busy}>
          {children}
        </article>
        {message && (
          <div role="status" className="toast">
            {message}
          </div>
        )}
      </div>
    </dialog>
  )
}
