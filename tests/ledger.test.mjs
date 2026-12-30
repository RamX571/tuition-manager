import test from 'node:test'
import assert from 'node:assert/strict'
import {
  anniversary,
  dayAfter,
  validDate,
  report,
  post,
  reverse,
  quote,
  message,
} from '../src/utils/feeCalculations.ts'
import { empty, parseBackup, snapshot, validate, migrate } from '../src/db/backup.ts'

const day = '2027-03-01'
function setup(admission = '2027-01-01') {
  const d = empty(day)
  d.students.push({ id: d.nextStudent++, name: 'Test', village: 'Local', admission, revision: 1 })
  return d
}
const payment = (amount, submission = 'a', date = day) => ({
  amount,
  submission,
  studentId: 1,
  date,
  asOf: day,
  method: 'Cash',
  revision: 0,
})
const row = (d) => report(d, day).accounts[0]

test('anniversary anchors survive shorter months, leap years and year boundaries', () => {
  assert.deepEqual(
    [1, 2, 3].map((n) => anniversary('2027-01-31', n)),
    ['2027-02-28', '2027-03-31', '2027-04-30'],
  )
  assert.equal(anniversary('2028-01-31', 1), '2028-02-29')
  assert.equal(anniversary('2028-02-29', 13), '2029-03-29')
  assert.equal(anniversary('2027-12-01', 1), '2028-01-01')
  assert.equal(dayAfter('2028-03-01', -1), '2028-02-29')
  assert(!validDate('2027-02-29'))
})
test('debt, cash and coverage are independent', () => {
  const d = setup()
  post(d, payment(300), day)
  const v = report(d, day)
  assert.deepEqual(
    [v.today, v.month, v.year, v.balance, v.covered, v.scheduled, row(d).advance],
    [300, 300, 300, 0, 100, 100, 100],
  )
  const april = report(d, '2027-04-01')
  assert.equal(april.month, 0)
  assert.equal(april.covered, 100)
  assert.equal(april.accounts[0].advance, 0)
})
test('reject partial, fractional, nonpositive, invalid, future and pre-admission payments', () => {
  const d = setup()
  for (const value of [0, -100, 50, 150, 250, 100.5, NaN, Infinity])
    assert.throws(() => post(d, payment(value), day))
  for (const date of ['', '2027-02-29', '2027-03-02', '2026-12-31'])
    assert.throws(() => post(d, payment(100, 'a', date), day))
  assert.equal(d.receipts.length, 0)
  assert.deepEqual(quote(row(d), 150).nearest, [100, 200])
})
test('a smaller whole payment covers the oldest month and backdating only changes cash period', () => {
  const d = setup()
  const first = post(d, payment(100), day)
  const second = post(d, payment(100, 'b', '2027-01-08'), day)
  assert.equal(first.lines[0].due, '2027-02-01')
  assert.equal(second.lines[0].due, '2027-03-01')
  assert.equal(report(d, day).month, 100)
})
test('three-month advance resolves reminders without generating future cash', () => {
  const d = setup()
  post(d, payment(300, 'a', '2027-01-01'), day)
  const v = report(d, '2027-01-01')
  assert.equal(v.accounts[0].advance, 300)
  assert.equal(v.accounts[0].next.due, '2027-05-01')
  for (const date of ['2027-01-31', '2027-02-01', '2027-03-01', '2027-03-31'])
    assert.equal(report(d, date).alerts.length, 0)
})
test('deduplicate submission IDs, block stale entries and reopen only reversed lines', () => {
  const d = setup()
  const a = post(d, payment(100), day)
  assert.equal(post(d, payment(100), day), a)
  assert.throws(() => post(d, { ...payment(100, 'b'), revision: 5 }, day))
  const b = post(d, payment(200, 'b'), day)
  reverse(d, a.id, 'Correction')
  assert.throws(() => reverse(d, a.id, 'Again'))
  assert.equal(row(d).balance, 100)
  assert.equal(row(d).advance, 100)
  assert.deepEqual(
    quote(row(d), 200).lines.map((l) => l.n),
    [1, 4],
  )
  assert.deepEqual(
    b.lines.map((l) => l.n),
    [2, 3],
  )
  assert.equal(report(d, day).month, 200)
})
test('inactive debt counts through stop date but no advance is possible', () => {
  const d = setup()
  d.students[0].stop = '2027-02-01'
  const v = report(d, day)
  assert.deepEqual([v.balance, v.pending.length, v.active.length, v.scheduled], [100, 1, 0, 0])
  assert.throws(() => post(d, payment(200), day))
  post(d, payment(100), day)
  assert.equal(row(d).next, undefined)
})
test('fee changes use service start, lock advances and reprice reopened cycles', () => {
  const d = setup()
  const old = post(d, payment(200), day)
  d.rates.push({ amount: 120, start: '2027-02-01' })
  assert.equal(row(d).matured[1].amount, 100)
  reverse(d, old.id, 'Correction')
  assert.equal(row(d).balance, 220)
  assert.equal(quote(row(d), 120).ok, false)
  assert.equal(quote(row(d), 220).ok, true)
})
test('tomorrow becomes unread due once, then persists until paid', () => {
  const d = setup('2027-02-01')
  const early = report(d, '2027-02-28')
  assert.equal(early.balance, 0)
  assert.equal(early.unread, 1)
  d.read.push(early.alerts[0].key)
  assert.equal(report(d, '2027-02-28').unread, 0)
  const v = report(d, day)
  assert.equal(v.unread, 1)
  d.read.push(v.alerts[0].key)
  assert.equal(report(d, '2027-03-02').unread, 0)
  const r = post(d, payment(100), day)
  assert.equal(report(d, day).alerts.length, 0)
  reverse(d, r.id, 'Reopen')
  assert.equal(report(d, day).unread, 1)
})
test('reminders exclude village and internal IDs and separate tomorrow from older debt', () => {
  const d = setup('2027-01-02')
  assert(row(d).upcoming)
  const reminder = message(row(d), true, 'School')
  assert.match(reminder, /₹100.*2 March 2027/)
  assert.doesNotMatch(reminder, /STU|Local/)
  assert.match(message(row(d), false, ''), /₹100.*2 February 2027/)
})
test('round trip, validate references, dates, lines, IDs, read states and reversal links', () => {
  const d = setup()
  post(d, payment(100), day)
  post(d, payment(100, 'b'), day)
  const file = snapshot(d, new Date().toISOString())
  assert.deepEqual(parseBackup(JSON.stringify(file), day).data, d)
  for (const corrupt of [
    (x) => (x.version = 3),
    (x) => x.ledger.students.push(d.students[0]),
    (x) => (x.ledger.receipts[0].amount = 999),
    (x) => (x.ledger.receipts[0].studentId = 42),
    (x) => (x.ledger.receipts[0].date = '2027-02-29'),
    (x) => (x.ledger.receipts[1].lines = d.receipts[0].lines),
    (x) => x.ledger.read.push('100/1/due'),
    (x) =>
      (x.ledger.receipts[0].reversal = {
        id: 'wrong',
        receiptId: 2,
        reason: 'Test',
        created: file.exportedAt,
      }),
  ]) {
    const copy = structuredClone(file)
    corrupt(copy)
    assert.throws(() => parseBackup(JSON.stringify(copy), day))
  }
  assert.equal(row(d).received, 200)
})
test('legacy import preserves IDs and original rates without removing names', () => {
  const old = {
    students: [{ id: 16, name: 'Test', admissionDate: '2027-01-01', monthlyFee: 1500, active: true }],
    payments: [
      {
        id: 24,
        studentId: 16,
        paymentDate: day,
        mode: 'upi',
        amount: 3000,
        monthsCount: 2,
        createdAt: new Date().toISOString(),
      },
    ],
  }
  const d = migrate(old, day)
  validate(d, day)
  assert.equal(row(d).received, 3000)
  assert.equal(d.nextStudent, 17)
  assert.deepEqual(
    d.receipts[0].lines.map((l) => l.amount),
    [1500, 1500],
  )
  assert.equal(quote(row(d), 1600).ok, true)
  assert.throws(() => migrate({ ...old, students: [] }, day))
})
