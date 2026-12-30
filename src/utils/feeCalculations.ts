import type { Allocation, Cycle, Ledger, Meta, Payment, Student } from '../types'

const calendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
export const today = (when = new Date()) => calendar.format(when)
export const now = () => new Date().toISOString()
const iso = (d: Date) => d.toISOString().slice(0, 10)
export const valid = (d: string) =>
  typeof d === 'string' &&
  /^[1-9]\d{3}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  iso(new Date(d)) === d
export const offset = (d: string, n: number) => iso(new Date(Date.parse(d) + n * 86400000))
export const monthGap = (a: string, b: string) =>
  (+b.slice(0, 4) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7))

// Always use the original admission day, even after a short February.
export function due(anchor: string, n = 1) {
  const [y, m, d] = anchor.split('-').map(Number)
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate()
  return iso(new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))))
}
const formats = {
  full: new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }),
  long: new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }),
  month: new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
  short: new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }),
}
export const fmt = (d?: string, style: keyof typeof formats = 'short') =>
  d ? formats[style].format(new Date(d)) : 'None'
export const timestamp = (d?: string) =>
  d
    ? new Date(d).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Kolkata',
      })
    : 'Never'
export const money = (n: number) => '₹' + n.toLocaleString('en-IN')
export const code = (id: number) => 'STU-' + String(id).padStart(4, '0')
export const tidy = (s: string) => s.trim().replace(/\s+/gu, ' ').normalize().toLocaleLowerCase('en-IN')
export const sum = (a: { amount: number }[]) => a.reduce((s, l) => s + l.amount, 0)
export const rate = (m: Meta, d: string) => m.schedule.reduce((v, l) => (l.start <= d ? l.rate : v), 100)
// Price pre-migration service at its original rate. There is no editable
// per-student override for new service.
export function price(p: Student, m: Meta, start: string) {
  return p.historicalFee && start < p.historicalFee.before ? p.historicalFee.rate : rate(m, start)
}
export const fresh = (): Meta => ({
  revision: 0,
  lastId: 0,
  schedule: [],
  read: [],
  settings: {
    teacher: '',
    tuition: '',
    theme: 'System',
    solid: false,
    still: false,
    today: true,
    tomorrow: true,
  },
})

export function account(p: Student, payments: Payment[], m: Meta, day: string, extra = 0) {
  const receipts = payments.filter((r) => r.studentId === p.id && !r.reversal)
  const links = new Map<number, { amount: number; receipt: Payment }>()
  for (const r of receipts) for (const l of r.lines) links.set(l.n, { amount: l.amount, receipt: r })
  const rows: Cycle[] = [],
    unpaid: Cycle[] = [],
    debt: Cycle[] = [],
    prepaid: Cycle[] = [],
    alerts: Cycle[] = []
  const tomorrow = offset(day, 1)
  let later = 0,
    start = p.admissionDate
  for (let n = 1; n <= 108000; n++) {
    const d = due(p.admissionDate, n)
    if ((p.stop && d > p.stop) || d.startsWith('+')) break
    const paid = links.get(n)
    const state = paid
      ? d > day
        ? 'Prepaid'
        : 'Paid'
      : d < day
        ? 'Overdue'
        : d === day
          ? 'Due today'
          : d === tomorrow
            ? 'Tomorrow'
            : 'Future'
    const line: Cycle = {
      start,
      due: d,
      n,
      state,
      receipt: paid?.receipt,
      amount: paid?.amount ?? price(p, m, start),
      key: [p.id, n, d, d > day ? 'soon' : 'due'].join('/'),
    }
    rows.push(line)
    if (!paid) {
      unpaid.push(line)
      if (d <= day) debt.push(line)
      else later++
      if (d <= tomorrow) alerts.push(line)
    } else if (d > day) prepaid.push(line)
    links.delete(n)
    if (!links.size && later > extra) break
    start = d
  }
  return {
    p,
    rows,
    receipts,
    debt,
    unpaid,
    prepaid,
    alerts,
    matured: rows.filter((l) => l.due <= day),
    balance: sum(debt),
    advance: sum(prepaid),
    next: unpaid[0]?.due,
    anniversary: rows.find((l) => l.due > day)?.due,
    status: p.stop
      ? 'Inactive'
      : debt.length
        ? 'Pending'
        : alerts.length
          ? 'Upcoming'
          : receipts.length
            ? 'Paid'
            : 'No dues yet',
  }
}
export type Account = ReturnType<typeof account>

export function overview(data: Ledger, day: string) {
  const { meta, students } = data
  const payments = data.payments
    .slice()
    .sort(
      (a, b) =>
        b.paymentDate.localeCompare(a.paymentDate) ||
        b.createdAt.localeCompare(a.createdAt) ||
        b.id - a.id,
    )
  const byId = new Map<number, Payment[]>()
  for (const r of payments) {
    if (!byId.has(r.studentId)) byId.set(r.studentId, [])
    byId.get(r.studentId)!.push(r)
  }
  const accounts = students.map((p) => account(p, byId.get(p.id) || [], meta, day))
  const active = payments.filter((r) => !r.reversal && r.paymentDate <= day)
  const cash = (prefix: string) => sum(active.filter((r) => r.paymentDate.startsWith(prefix)))
  const scheduled = accounts.flatMap((a) => a.rows.filter((l) => l.due.startsWith(day.slice(0, 7))))
  const alerts = accounts.flatMap((a) =>
    a.alerts
      .filter((l) => (l.state === 'Tomorrow' ? meta.settings.tomorrow : meta.settings.today))
      .map((l) => ({ a, l })),
  )
  const read = new Set(meta.read)
  const pending = accounts.filter((a) => a.balance > 0)
  return {
    accounts,
    day,
    meta,
    alerts,
    payments,
    pending,
    unread: alerts.filter((x) => !read.has(x.l.key)).length,
    balance: pending.reduce((s, a) => s + a.balance, 0),
    count: accounts.filter((a) => !a.p.stop).length,
    scheduled: sum(scheduled),
    covered: sum(scheduled.filter((l) => l.receipt)),
    today: cash(day),
    month: cash(day.slice(0, 7)),
    year: cash(day.slice(0, 4)),
    all: cash(''),
  }
}
export type Overview = ReturnType<typeof overview>

// A quote must be an exact prefix of the uncovered cycles, including any
// gaps opened by reversals. Bound work for pasted values by the calendar.
export function quote(a: Account, m: Meta, day: string, raw: string) {
  const amount = Number(raw)
  const positive = /^\d+$/.test(raw.trim()) && Number.isSafeInteger(amount) && amount > 0
  let lo = 0,
    total = 0,
    n = a.rows.length,
    prev = a.rows[n - 1]?.due || a.p.admissionDate
  const lines: Allocation[] = []
  for (let i = 0; i < 108000; i++) {
    let l: Allocation = a.unpaid[i]
    if (!l) {
      if (a.p.stop) break
      const d = due(a.p.admissionDate, ++n)
      if (d.startsWith('+')) break
      l = { n, due: d, amount: price(a.p, m, prev) }
      prev = d
    }
    lo = total
    total += l.amount
    lines.push({ n: l.n, due: l.due, amount: l.amount })
    if (!positive || total >= amount) break
  }
  const old = sum(lines.filter((x) => x.due <= day))
  return {
    ok: positive && total === amount,
    lo,
    hi: total,
    lines,
    old,
    advance: total - old,
    remaining: a.balance - old,
  }
}

export type Draft = {
  studentId: number
  amount: string
  mode: 'cash' | 'upi'
  paymentDate: string
  submission: string
}
export function record(data: Ledger, d: Draft, day: string) {
  const existing = data.payments.find((r) => r.submission === d.submission)
  if (existing) return existing
  const p = data.students.find((s) => s.id === d.studentId)
  if (
    !p ||
    !valid(d.paymentDate) ||
    d.paymentDate > day ||
    d.paymentDate < p.admissionDate ||
    !['cash', 'upi'].includes(d.mode)
  )
    throw Error('Check the student, date and method.')
  const q = quote(account(p, data.payments, data.meta, day), data.meta, day, d.amount)
  if (!q.ok) throw Error('Choose complete months.')
  const id = data.payments.reduce((v, r) => Math.max(v, r.id), 0) + 1
  const receipt: Payment = {
    ...d,
    id,
    name: p.name,
    village: p.village,
    amount: q.hi,
    createdAt: now(),
    receiptNumber: 'RCP-' + String(id).padStart(4, '0'),
    lines: q.lines,
  }
  data.payments.push(receipt)
  return receipt
}
export function reverse(data: Ledger, id: number, reason: string) {
  const r = data.payments.find((x) => x.id === id)
  if (!r || r.reversal || !reason.trim()) throw Error('Check the receipt and reason.')
  r.reversal = { id: crypto.randomUUID(), receiptId: id, reason: reason.trim(), createdAt: now() }
  const keys = new Set(r.lines.map((l) => r.studentId + '/' + l.n))
  data.meta.read = data.meta.read.filter((k) => !keys.has(k.split('/').slice(0, 2).join('/')))
}
