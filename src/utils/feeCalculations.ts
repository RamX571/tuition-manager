import type { Ledger, Line, Payment, Rate, Receipt, Student } from '../types/index.ts'

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' })
const pad = (n: number) => String(n).padStart(2, '0')
export const today = () => calendar.format(new Date())
export const money = (value: number) => rupees.format(value)
export const sid = (id: number) => 'STU-' + String(id).padStart(4, '0')
export const rid = (id: number) => 'REC-' + String(id).padStart(4, '0')
export const norm = (s: string) => s.trim().normalize().toLowerCase().replace(/\s+/g, ' ')
export const sum = (rows: { amount: number }[]) => rows.reduce((a, b) => a + b.amount, 0)
export const validDate = (d: string) =>
  typeof d === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  d >= '0001-01-01' &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d
export const dayAfter = (d: string, days = 1) =>
  new Date(Date.parse(d) + days * 86400000).toISOString().slice(0, 10)
export function date(d?: string, style: 'short' | 'full' | 'month' | 'weekday' = 'short') {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    year: 'numeric',
    month: style === 'short' ? 'short' : 'long',
    day: style === 'month' ? undefined : 'numeric',
    weekday: style === 'weekday' ? 'long' : undefined,
  })
}
export const timestamp = (s?: string) =>
  s
    ? new Date(s).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'short',
      }) + ' IST'
    : 'Never'
export function anniversary(admission: string, n: number) {
  // Always anchor on admission, so February cannot shift the March bill.
  const [y, m, d] = admission.split('-').map(Number)
  const month = m - 1 + n,
    year = y + Math.floor(month / 12),
    idx = month % 12
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const last = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][idx]
  return String(year).padStart(4, '0') + '-' + pad(idx + 1) + '-' + pad(Math.min(d, last))
}
export function elapsed(start: string, end: string) {
  const months =
    (Number(end.slice(0, 4)) - Number(start.slice(0, 4))) * 12 +
    Number(end.slice(5, 7)) -
    Number(start.slice(5, 7))
  return months <= 0 ? 0 : months - Number(anniversary(start, months) > end)
}
export const price = (rates: Rate[], start: string) => {
  for (let i = rates.length - 1; i >= 0; i--) if (rates[i].start <= start) return rates[i].amount
  throw new Error('Missing base fee')
}
export function cycle(s: Student, n: number, rates: Rate[]) {
  const start = anniversary(s.admission, n - 1)
  const due = anniversary(s.admission, n)
  const amount = s.legacy && start <= s.legacy.through ? s.legacy.rate : price(rates, start)
  return { start, due, n, amount }
}

export interface Cycle extends Line {
  start: string
  receipt?: Receipt
}
export function account(s: Student, receipts: Receipt[], rates: Rate[], day: string) {
  const paid = new Map<number, { receipt: Receipt; amount: number }>()
  const valid = receipts.filter((r) => !r.reversal)
  let end = elapsed(s.admission, s.stop || day)
  for (const receipt of valid)
    for (const line of receipt.lines) {
      paid.set(line.n, { receipt, amount: line.amount })
      end = Math.max(end, line.n)
    }
  const rows: Cycle[] = []
  // Include the first uncovered future cycle for active students.
  for (let n = 1; n <= end + Number(!s.stop); n++) {
    rows.push({ ...cycle(s, n, rates), ...paid.get(n) })
  }
  const matured = rows.filter((c) => c.due <= day)
  const debt = matured.filter((c) => !c.receipt)
  const prepaid = rows.filter((c) => c.due > day && c.receipt)
  const next = rows.find((c) => !c.receipt)
  const upcoming = rows.find((c) => !c.receipt && c.due === dayAfter(day))
  const status = debt.length
    ? 'Pending'
    : upcoming
      ? 'Upcoming'
      : !matured.length && !prepaid.length
        ? 'No dues yet'
        : 'Paid'
  return {
    s,
    rows,
    matured,
    debt,
    prepaid,
    next,
    upcoming,
    status,
    balance: sum(debt),
    advance: sum(prepaid),
    received: sum(valid),
    receipts,
    valid,
    day,
    rates,
  }
}
export type Account = ReturnType<typeof account>
export const oldest = (a: Account, b: Account) =>
  (a.next?.due || '').localeCompare(b.next?.due || '') || a.s.id - b.s.id
export const highest = (a: Account, b: Account) => b.balance - a.balance || a.s.id - b.s.id
export function report(data: Ledger, day: string) {
  const receipts = [...data.receipts].sort(
    (a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created) || b.id - a.id,
  )
  const groups = new Map<number, Receipt[]>()
  for (const r of receipts) {
    if (!groups.has(r.studentId)) groups.set(r.studentId, [])
    groups.get(r.studentId)!.push(r)
  }
  const accounts = data.students.map((s) => account(s, groups.get(s.id) || [], data.rates, day))
  const pending = accounts.filter((a) => a.balance).sort(oldest)
  const valid = receipts.filter((r) => !r.reversal && r.date <= day)
  const cash = (prefix: string) => sum(valid.filter((r) => r.date.startsWith(prefix)))
  const month = day.slice(0, 7)
  const scheduled = accounts.flatMap((a) => a.rows.filter((c) => c.due.startsWith(month)))
  const covered = sum(scheduled.filter((c) => c.receipt))
  const read = new Set(data.read)
  const alerts = accounts
    .flatMap((a) => {
      const items = data.settings.due ? [...a.debt] : []
      if (data.settings.tomorrow && a.upcoming) items.push(a.upcoming)
      return items.map((c) => {
        const key = alertKey(a.s, c, c.due > day)
        return { a, c, key, unread: !read.has(key) }
      })
    })
    .sort((x, y) => x.c.due.localeCompare(y.c.due) || x.a.s.id - y.a.s.id)
  return {
    accounts,
    pending,
    receipts,
    valid,
    alerts,
    unread: alerts.filter((x) => x.unread).length,
    active: accounts.filter((a) => !a.s.stop),
    balance: pending.reduce((n, a) => n + a.balance, 0),
    today: cash(day),
    month: cash(month),
    year: cash(day.slice(0, 4)),
    total: cash(''),
    scheduled: sum(scheduled),
    covered,
  }
}
export type Report = ReturnType<typeof report>
export const alertKey = (s: Student, c: Line, upcoming: boolean) =>
  [s.id, c.n, upcoming ? 'tomorrow' : 'due'].join('/')
export const withoutReads = (read: string[], studentId: number) =>
  read.filter((k) => !k.startsWith(studentId + '/'))

// Iterate holes before extending the calendar. Bound by representable dates.
export function quote(a: Account, amount: number, months?: number) {
  const lines: Line[] = []
  let total = 0,
    lower = 0,
    upper = 0
  const target = Number.isSafeInteger(amount) && amount > 0 ? amount : 0
  const last = a.s.stop ? a.rows.length : elapsed(a.s.admission, '9999-12-31')
  for (let n = 1; n <= last; n++) {
    const row = a.rows[n - 1]
    if (row?.receipt) continue
    const c = row || cycle(a.s, n, a.rates)
    lower = total
    total += c.amount
    if (!Number.isSafeInteger(total)) break
    lines.push({ n, due: c.due, amount: c.amount })
    if (months ? lines.length >= months : total >= target) {
      upper = total
      break
    }
  }
  const ok = !!upper && (months ? lines.length === months : total === target)
  const nearest = upper ? [lower, upper].filter(Boolean) : [total].filter(Boolean)
  const debt = sum(lines.filter((l) => l.due <= a.day))
  return { ok, nearest, lines, total, debt, advance: total - debt }
}

export function post(data: Ledger, p: Payment, day: string): Receipt {
  const existing = data.receipts.find((r) => r.submission === p.submission)
  if (existing) return existing
  if (data.revision !== p.revision || p.asOf !== day)
    throw new Error('Records or date changed. Review the updated allocation.')
  const s = data.students.find((s) => s.id === p.studentId)
  if (
    !s ||
    !validDate(p.date) ||
    p.date < s.admission ||
    p.date > day ||
    !['Cash', 'UPI'].includes(p.method) ||
    !p.submission
  )
    throw new Error('Check student, date and payment method.')
  const a = account(
    s,
    data.receipts.filter((r) => r.studentId === s.id),
    data.rates,
    day,
  )
  const result = quote(a, p.amount)
  if (!result.ok) throw new Error('Choose complete months.')
  const r: Receipt = {
    id: data.nextReceipt++,
    submission: p.submission,
    studentId: s.id,
    name: s.name,
    village: s.village,
    date: p.date,
    created: new Date().toISOString(),
    amount: p.amount,
    method: p.method,
    lines: result.lines,
  }
  data.receipts.push(r)
  return r
}
export function reverse(data: Ledger, id: number, reason: string) {
  const r = data.receipts.find((r) => r.id === id)
  if (!r || r.reversal || !reason.trim()) throw new Error('A valid receipt and reason are required.')
  r.reversal = {
    id: crypto.randomUUID(),
    receiptId: id,
    reason: reason.trim(),
    created: new Date().toISOString(),
  }
  const keys = new Set(
    r.lines.flatMap((l) => [r.studentId + '/' + l.n + '/due', r.studentId + '/' + l.n + '/tomorrow']),
  )
  data.read = data.read.filter((k) => !keys.has(k))
}

export function message(a: Account, tomorrow: boolean, signature: string) {
  if ((tomorrow && !a.upcoming) || (!tomorrow && !a.debt.length)) return ''
  const body = tomorrow
    ? 'the ' +
      money(a.upcoming!.amount) +
      ' tuition fee for ' +
      a.s.name +
      ' is due on ' +
      date(a.upcoming!.due, 'full') +
      '.'
    : a.s.name +
      ' has ' +
      money(a.balance) +
      ' in unpaid tuition fees through ' +
      date(a.debt[a.debt.length - 1].due, 'full') +
      '. Please arrange payment.'
  return 'Hello, ' + body + ' Thank you.' + (signature ? '\n' + signature : '')
}
