import test from 'node:test'
import assert from 'node:assert/strict'
import {
  due,
  account,
  overview,
  quote,
  record,
  reverse,
  fresh,
  today,
} from '../src/utils/feeCalculations.ts'
import { parseBackup, snapshot, migrate, validate } from '../src/db/backup.ts'

const start = '2027-01-01',
  day = '2027-03-01'
const student = {
  id: 1,
  name: 'Example',
  village: 'Example village',
  admissionDate: start,
  createdAt: start + 'T00:00:00Z',
}
const fixture = () => ({ students: [{ ...student }], payments: [], meta: { ...fresh(), lastId: 1 } })
const pay = (db, amount, submission = 'one', paymentDate = day) =>
  record(db, { studentId: 1, mode: 'cash', amount: String(amount), paymentDate, submission }, day)
const view = (db) => account(db.students[0], db.payments, db.meta, day)

test('original day recovers after February including leap years', () => {
  assert.equal(due('2027-01-31'), '2027-02-28')
  assert.equal(due('2028-01-31'), '2028-02-29')
  assert.equal(due('2028-01-31', 2), '2028-03-31')
  assert.equal(due('2028-02-29', 12), '2029-02-28')
  assert.equal(due('2028-02-29', 13), '2029-03-29')
  assert.equal(due('2027-12-01'), '2028-01-01')
  assert.equal(today(new Date('2026-12-31T18:30:00Z')), start)
})
test('payment amount, dates and duplicate submission checks', () => {
  const db = fixture()
  for (const x of ['', 0, -100, 0.5, '100.00', 50, 150, 250]) assert.throws(() => pay(db, x))
  for (const d of ['2026-12-31', '2027-03-02', '2027-02-29']) assert.throws(() => pay(db, 100, 'one', d))
  assert.equal(db.payments.length, 0)
  const r = pay(db, 300)
  assert.equal(pay(db, 300), r)
  assert.equal(db.payments.length, 1)
  const a = view(db),
    v = overview(db, day)
  assert.deepEqual(
    [v.balance, v.covered, v.scheduled, v.month, a.advance, a.next],
    [0, 100, 100, 300, 100, '2027-05-01'],
  )
  assert.equal(overview(db, '2027-04-01').month, 0)
})
test('backdating cash leaves allocation chronology stable across reversals', () => {
  const db = fixture()
  const r = pay(db, 100)
  const later = pay(db, 200, 'two', start)
  reverse(db, r.id, 'Wrong amount')
  assert.throws(() => reverse(db, r.id, 'Duplicate'))
  assert.deepEqual(
    later.lines.map((l) => l.n),
    [2, 3],
  )
  assert.equal(overview(db, day).month, 0)
  assert.equal(overview(db, day).unread, 1)
  assert.deepEqual(
    pay(db, 200, 'three').lines.map((l) => l.n),
    [1, 4],
  )
})
test('prepaid months suppress reminders, read state is specific to stage', () => {
  const db = fixture()
  const v = overview(db, '2027-01-31')
  assert.equal(v.unread, 1)
  db.meta.read.push(v.alerts[0].l.key)
  assert.equal(overview(db, '2027-01-31').unread, 0)
  assert.equal(overview(db, '2027-02-01').unread, 1)
  pay(db, 300, 'one', start)
  assert.equal(overview(db, '2027-02-01').unread, 0)
  assert.equal(view(db).next, '2027-05-01')
})
test('inclusive stop date, former student keeps debt and cannot advance', () => {
  const db = fixture()
  db.students[0].stop = '2027-02-01'
  const v = overview(db, day)
  assert.deepEqual([v.count, v.pending.length, v.balance, v.scheduled], [0, 1, 100, 0])
  assert.throws(() => pay(db, 200))
  pay(db, 100)
  assert.equal(view(db).next, undefined)
})
test('prices are locked, then recalculated on reversal with mixed rates', () => {
  const db = fixture()
  const r = pay(db, 200, 'one', start)
  db.meta.schedule = [{ start: '2027-02-01', rate: 120 }]
  assert.equal(overview(db, day).covered, 100)
  reverse(db, r.id, 'Correction')
  assert.equal(view(db).balance, 220)
  assert.equal(quote(view(db), db.meta, day, '120').ok, false)
  assert.deepEqual(
    pay(db, 220, 'two').lines.map((l) => l.amount),
    [100, 120],
  )
})
test('restore checks the whole file before replacement', () => {
  const db = fixture()
  pay(db, 100)
  db.meta.read = [view(db).alerts[0].key]
  assert.deepEqual(parseBackup(snapshot(db), day), db)
  for (const change of [
    (b) => (b.version = 99),
    (b) => b.students.push(student),
    (b) => (b.payments[0].studentId = 3),
    (b) => (b.payments[0].amount = 500),
    (b) => (b.payments[0].lines[0].due = '2027-02-02'),
    (b) => (b.payments[0].reversal = { id: 'bad', receiptId: 99 }),
    (b) => b.payments.push({ ...b.payments[0], id: 2, submission: 'other' }),
  ]) {
    const file = JSON.parse(snapshot(db))
    change(file)
    assert.throws(() => parseBackup(JSON.stringify(file), day))
  }
})
test('old data retains historical rates and ambiguous receipts remain visible', () => {
  const p = { ...student, monthlyFee: 150, active: true }
  const old = {
    id: 1,
    studentId: 1,
    amount: 150,
    paymentDate: start,
    monthsCount: 1,
    mode: 'cash',
    receiptNumber: 'old',
    createdAt: student.createdAt,
  }
  const db = migrate([p], [old, { ...old, id: 2, amount: 75 }], day)
  validate(db, day)
  assert.equal(db.payments[1].lines.length, 0)
  assert.equal(view(db).balance, 150)
  assert.equal(view(db).rows[2].amount, 100)
  assert.equal(overview(db, day).all, 225)
})
