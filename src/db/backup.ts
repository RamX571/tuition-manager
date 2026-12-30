import type { Ledger, Student, Payment } from '../types'
import { account, due, fresh, monthGap, now, price, sum, valid } from '../utils/feeCalculations.ts'

type LegacyStudent = Student & { monthlyFee: number; active: boolean }
type LegacyReceipt = Omit<Payment, 'lines' | 'name' | 'village' | 'submission'> & {
  billingMonth?: string
  monthsCount: number
}

function check(value: unknown, section: string): asserts value {
  if (!value) throw Error('Invalid backup: ' + section + '.')
}
const natural = (n: number) => Number.isSafeInteger(n) && n > 0
const text = (s: unknown) => typeof s === 'string' && s.trim().length > 0
const time = (s: string) => typeof s === 'string' && Number.isFinite(Date.parse(s))

// Old receipts have no allocation lines. Keep originals, including their
// historical prices. An ambiguous amount requires a teacher's review.
export function migrate(students: LegacyStudent[], payments: LegacyReceipt[], day: string): Ledger {
  const meta = fresh()
  const data: Ledger = { meta, students: [], payments: [] }
  for (const s of students) {
    check(natural(s.id) && valid(s.admissionDate) && natural(s.monthlyFee), 'legacy student')
    meta.lastId = Math.max(meta.lastId, s.id)
    data.students.push({
      ...s,
      village: s.village || '',
      stop: s.active === false ? day : undefined,
      historicalFee: { before: day, rate: s.monthlyFee },
    })
  }
  for (const r of payments.slice().sort((a, b) => a.id - b.id)) {
    const p = students.find((s) => s.id === r.studentId)
    const entry: Payment = {
      ...r,
      submission: 'legacy-' + r.id,
      legacy: true,
      lines: [],
      name: p?.name || 'Former student',
      village: p?.village || '',
    }
    const count = r.monthsCount || 1
    if (
      p &&
      natural(count) &&
      count <= 108000 &&
      natural(r.amount / count) &&
      r.amount === p.monthlyFee * count
    ) {
      const a = account(p, data.payments, meta, day, count)
      const start = r.billingMonth ? monthGap(p.admissionDate, r.billingMonth) : 0
      const lines = a.unpaid.filter((x) => x.n >= start).slice(0, count)
      if (lines.length === count && (!start || lines[0].n === start)) {
        entry.lines = lines.map((l) => ({ n: l.n, due: l.due, amount: p.monthlyFee }))
      }
    }
    data.payments.push(entry)
  }
  return data
}

export function validate(data: Ledger, day: string) {
  const { students, payments, meta } = data
  check(Array.isArray(students) && Array.isArray(payments) && meta, 'records')
  check(
    Number.isSafeInteger(meta.revision) &&
      meta.revision >= 0 &&
      Number.isSafeInteger(meta.lastId) &&
      meta.lastId >= 0,
    'counters',
  )
  check(
    Array.isArray(meta.schedule) &&
      meta.schedule.every(
        (l, i) => valid(l.start) && l.start > (meta.schedule[i - 1]?.start || '') && natural(l.rate),
      ),
    'fee schedule',
  )
  const s = meta.settings
  check(
    s &&
      typeof s.tuition === 'string' &&
      typeof s.teacher === 'string' &&
      ['System', 'Dark', 'Light'].includes(s.theme) &&
      [s.still, s.solid, s.today, s.tomorrow].every((v) => typeof v === 'boolean') &&
      (!meta.backup || time(meta.backup)) &&
      (!meta.restored || time(meta.restored)),
    'settings',
  )
  const ids = new Map<number, Student>(),
    receiptIds = new Set(),
    submissions = new Set(),
    reversals = new Set(),
    taken = new Set()
  for (const p of students) {
    check(
      natural(p.id) &&
        p.id <= meta.lastId &&
        !ids.has(p.id) &&
        text(p.name) &&
        typeof p.village === 'string' &&
        time(p.createdAt) &&
        valid(p.admissionDate) &&
        p.admissionDate <= day &&
        (!p.stop || (valid(p.stop) && p.stop >= p.admissionDate && p.stop <= day)),
      'student',
    )
    if (p.historicalFee)
      check(
        natural(p.historicalFee.rate) && valid(p.historicalFee.before) && p.historicalFee.before <= day,
        'historical fee',
      )
    ids.set(p.id, p)
  }
  for (const r of payments) {
    const p = ids.get(r.studentId)
    const legacy = r.legacy === true && r.submission === 'legacy-' + r.id
    check(p || (legacy && r.lines?.length === 0 && r.name === 'Former student'), 'student reference')
    check(
      natural(r.id) &&
        !receiptIds.has(r.id) &&
        text(r.submission) &&
        !submissions.has(r.submission) &&
        text(r.name) &&
        typeof r.village === 'string' &&
        valid(r.paymentDate) &&
        r.paymentDate <= day &&
        (legacy || r.paymentDate >= p!.admissionDate) &&
        time(r.createdAt) &&
        text(r.receiptNumber) &&
        (legacy ? ['cash', 'upi', 'other', 'bank_transfer'] : ['cash', 'upi']).includes(r.mode),
      'receipt',
    )
    receiptIds.add(r.id)
    submissions.add(r.submission)
    check(
      Array.isArray(r.lines) &&
        natural(r.amount) &&
        ((legacy && !r.lines.length) || sum(r.lines) === r.amount),
      'receipt total',
    )
    if (r.reversal) {
      const rev = r.reversal
      check(
        rev.receiptId === r.id &&
          text(rev.id) &&
          !reversals.has(rev.id) &&
          text(rev.reason) &&
          time(rev.createdAt),
        'reversal',
      )
      reversals.add(rev.id)
    }
    let prev = 0
    for (const l of r.lines) {
      check(
        natural(l.n) &&
          l.n <= 108000 &&
          l.n > prev &&
          valid(l.due) &&
          l.due === due(p!.admissionDate, l.n) &&
          natural(l.amount),
        'allocation',
      )
      const start = due(p!.admissionDate, l.n - 1)
      // Prepayments can retain an earlier published price.
      check(
        legacy ||
          l.amount === price(p!, meta, start) ||
          l.amount === 100 ||
          meta.schedule.some((x) => x.start <= start && x.rate === l.amount),
        'price',
      )
      const key = r.studentId + '/' + l.n
      if (!r.reversal) {
        check(!taken.has(key) && (!p?.stop || l.due <= p.stop), 'duplicate or stopped cycle')
        taken.add(key)
      }
      prev = l.n
    }
  }
  check(
    Array.isArray(meta.read) &&
      meta.read.every(
        (k) =>
          typeof k === 'string' &&
          /^\d+\/\d+\/\d{4}-\d{2}-\d{2}\/(soon|due)$/.test(k) &&
          ids.has(Number(k.split('/')[0])),
      ),
    'reminders',
  )
  return data
}

export function parseBackup(input: string, day: string): Ledger {
  const data = JSON.parse(input)
  check(data?.version === 2 || data?.version === 1, 'unsupported schema version')
  check(
    time(data.exportedAt) && Array.isArray(data.students) && Array.isArray(data.payments),
    'file structure',
  )
  if (data.version === 1) {
    check(
      data.payments.every((r: Payment) => data.students.some((p: Student) => p.id === r.studentId)),
      'student reference',
    )
    return validate(migrate(data.students, data.payments, day), day)
  }
  return validate({ meta: data.meta, students: data.students, payments: data.payments }, day)
}

export function snapshot(data: Ledger) {
  return JSON.stringify({ version: 2, exportedAt: now(), ...data }, null, 2)
}
