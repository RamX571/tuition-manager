import type { Ledger, Receipt, Student } from '../types/index.ts'
import { anniversary, elapsed, sum, validDate } from '../utils/feeCalculations.ts'

export function empty(day: string): Ledger {
  return {
    revision: 0,
    nextStudent: 1,
    nextReceipt: 1,
    started: day,
    read: [],
    students: [],
    receipts: [],
    rates: [{ start: '0001-01-01', amount: 100 }],
    settings: {
      tuition: '',
      teacher: '',
      timezone: 'Asia/Kolkata',
      theme: 'System',
      solid: false,
      still: false,
      tomorrow: true,
      due: true,
    },
  }
}
const positive = (v: number) => Number.isSafeInteger(v) && v > 0
const stamp = (s: string) =>
  typeof s === 'string' &&
  /^\d{4}-\d\d-\d\dT/.test(s) &&
  validDate(s.slice(0, 10)) &&
  Number.isFinite(Date.parse(s))
const filled = (s: string) => typeof s === 'string' && s.trim().length > 0
function check(ok: unknown, section: string): asserts ok {
  if (!ok) throw new Error('Invalid ' + section + '. Local records were not changed.')
}

export function validate(d: Ledger, day: string) {
  const settings = d?.settings
  check(
    settings &&
      typeof settings.teacher === 'string' &&
      typeof settings.tuition === 'string' &&
      settings.timezone === 'Asia/Kolkata' &&
      ['System', 'Light', 'Dark'].includes(settings.theme) &&
      [settings.still, settings.solid, settings.due, settings.tomorrow].every(
        (x) => typeof x === 'boolean',
      ),
    'settings',
  )
  check(
    Number.isSafeInteger(d.revision) &&
      d.revision >= 0 &&
      positive(d.nextStudent) &&
      positive(d.nextReceipt) &&
      validDate(d.started) &&
      (d.backup === undefined || stamp(d.backup)) &&
      (d.restored === undefined || stamp(d.restored)),
    'metadata',
  )
  check(
    Array.isArray(d.rates) &&
      d.rates[0]?.start === '0001-01-01' &&
      d.rates[0]?.amount === 100 &&
      d.rates.every(
        (r, i) =>
          r && positive(r.amount) && validDate(r.start) && (!i || r.start > d.rates[i - 1].start),
      ),
    'fee schedule',
  )
  check(Array.isArray(d.students), 'students')
  const students = new Map<number, Student>()
  for (const s of d.students) {
    check(
      s &&
        positive(s.id) &&
        !students.has(s.id) &&
        d.nextStudent > s.id &&
        positive(s.revision) &&
        filled(s.name) &&
        filled(s.village) &&
        validDate(s.admission) &&
        s.admission <= day &&
        (s.stop === undefined || (validDate(s.stop) && s.stop >= s.admission && s.stop <= day)),
      'student ID, details or dates',
    )
    if (s.legacy !== undefined)
      check(
        s.legacy &&
          validDate(s.legacy.through) &&
          s.legacy.through <= day &&
          positive(s.legacy.rate) &&
          (s.legacy.notes === undefined || typeof s.legacy.notes === 'string'),
        'legacy student',
      )
    students.set(s.id, s)
  }
  check(Array.isArray(d.receipts), 'receipts')
  const ids = new Set<number>(),
    submissions = new Set<string>(),
    reversals = new Set<string>(),
    live = new Set<string>()
  for (const r of d.receipts) {
    check(
      r &&
        positive(r.id) &&
        r.id < d.nextReceipt &&
        !ids.has(r.id) &&
        filled(r.submission) &&
        !submissions.has(r.submission),
      'receipt ID',
    )
    ids.add(r.id)
    submissions.add(r.submission)
    const s = students.get(r.studentId)
    check(s, 'receipt student reference')
    check(
      filled(r.name) &&
        filled(r.village) &&
        validDate(r.date) &&
        r.date >= s.admission &&
        r.date <= day &&
        stamp(r.created) &&
        ['Cash', 'UPI', 'Bank transfer', 'Other'].includes(r.method) &&
        positive(r.amount) &&
        Array.isArray(r.lines) &&
        r.lines.length,
      'receipt details or date',
    )
    if (r.legacy !== undefined)
      check(
        r.legacy &&
          typeof r.legacy.number === 'string' &&
          typeof r.legacy.period === 'string' &&
          (r.legacy.note === undefined || typeof r.legacy.note === 'string'),
        'legacy receipt',
      )
    if (r.reversal !== undefined) {
      const v = r.reversal
      check(
        v &&
          v.receiptId === r.id &&
          filled(v.id) &&
          !reversals.has(v.id) &&
          filled(v.reason) &&
          stamp(v.created),
        'reversal link',
      )
      reversals.add(v.id)
    }
    let last = 0
    for (const line of r.lines) {
      check(
        line &&
          positive(line.n) &&
          line.n > last &&
          validDate(line.due) &&
          line.due === anniversary(s.admission, line.n) &&
          positive(line.amount),
        'allocation date or amount',
      )
      last = line.n
      // A prepaid period can retain a previously published rate.
      const start = anniversary(s.admission, line.n - 1)
      check(
        r.legacy ||
          (s.legacy && start <= s.legacy.through && line.amount === s.legacy.rate) ||
          d.rates.some((rate) => rate.start <= start && rate.amount === line.amount),
        'allocation fee',
      )
      if (!r.reversal) {
        const key = s.id + '/' + line.n
        check(!live.has(key) && (!s.stop || line.due <= s.stop), 'duplicate or stopped cycle')
        live.add(key)
      }
    }
    check(sum(r.lines) === r.amount, 'receipt total')
  }
  check(
    Array.isArray(d.read) &&
      new Set(d.read).size === d.read.length &&
      d.read.every((k) => {
        if (typeof k !== 'string' || !/^\d+\/\d+\/(tomorrow|due)$/.test(k)) return false
        const [id, n] = k.split('/').map(Number)
        const s = students.get(id)
        return s && positive(n) && n <= elapsed(s.admission, s.stop || day) + 1
      }),
    'reminder read states',
  )
  return d
}
export interface OldStudent {
  id: number
  name: string
  admissionDate: string
  active: boolean
  monthlyFee: number
  notes?: string
}
export interface OldPayment {
  id: number
  studentId: number
  paymentDate: string
  createdAt: string
  mode: string
  amount: number
  monthsCount: number
  receiptNumber: string
  cyclePeriod: string
  note?: string
  billingMonth?: string
}
export interface Legacy {
  version: 1
  exportedAt: string
  students: OldStudent[]
  payments: OldPayment[]
}

// V1 receipts have no allocation lines. Stage the conversion before replacing anything.
export function migrate(old: Legacy, day: string) {
  check(Array.isArray(old.students) && Array.isArray(old.payments), 'legacy file')
  const d = empty(day)
  for (const s of old.students) {
    check(
      s && positive(s.id) && filled(s.name) && validDate(s.admissionDate) && positive(s.monthlyFee),
      'legacy student',
    )
    d.students.push({
      id: s.id,
      name: s.name,
      village: 'Unspecified',
      admission: s.admissionDate,
      revision: 1,
      stop: s.active === false ? day : undefined,
      legacy: { through: day, rate: s.monthlyFee, notes: s.notes },
    })
    d.nextStudent = Math.max(d.nextStudent, s.id + 1)
  }
  const used = new Set<string>()
  for (const p of [...old.payments].sort((a, b) => a.id - b.id)) {
    const s = d.students.find((row) => row.id === p.studentId)
    check(s, 'legacy payment student reference')
    const count = p.monthsCount ?? 1
    check(
      positive(p.amount) &&
        positive(count) &&
        count <= elapsed(s.admission, '9999-12-31') &&
        p.amount % count === 0,
      'legacy payment or whole-month split',
    )
    const lines = []
    let n = 1
    if (p.billingMonth) {
      check(validDate(p.billingMonth + '-01'), 'legacy billing month')
      n = elapsed(s.admission, p.billingMonth + '-01') + (s.admission.endsWith('-01') ? 0 : 1)
      check(n >= 1 && anniversary(s.admission, n).startsWith(p.billingMonth), 'legacy billing month')
    }
    for (let i = 0; i < count; i++) {
      if (!p.billingMonth) while (used.has(s.id + '/' + n)) n++
      used.add(s.id + '/' + n)
      lines.push({ n, due: anniversary(s.admission, n++), amount: p.amount / count })
    }
    const method: Receipt['method'] =
      p.mode === 'cash'
        ? 'Cash'
        : p.mode === 'upi'
          ? 'UPI'
          : p.mode === 'bank_transfer'
            ? 'Bank transfer'
            : 'Other'
    d.receipts.push({
      id: p.id,
      studentId: s.id,
      submission: 'legacy-' + p.id,
      name: s.name,
      village: s.village,
      amount: p.amount,
      date: p.paymentDate,
      created: p.createdAt,
      method,
      lines,
      legacy: { number: p.receiptNumber || '', period: p.cyclePeriod || '', note: p.note },
    })
    d.nextReceipt = Math.max(d.nextReceipt, p.id + 1)
  }
  return validate(d, day)
}
export const snapshot = (ledger: Ledger, exportedAt: string) => ({ version: 2, exportedAt, ledger })
export function parseBackup(json: string, day: string) {
  let file
  try {
    file = JSON.parse(json)
  } catch {
    throw new Error('Unreadable JSON. Choose a Tuition Manager backup.')
  }
  check(file?.version === 1 || file?.version === 2, 'or unsupported backup version')
  check(stamp(file.exportedAt), 'export time')
  return {
    legacy: file.version === 1,
    at: file.exportedAt,
    data: file.version === 1 ? migrate(file, day) : validate(file.ledger, day),
  }
}
