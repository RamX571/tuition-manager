import Dexie, { type Table } from 'dexie'
import type { Ledger, Meta, Payment, Receipt, Student } from '../types'
import { empty, validate, type Legacy, type OldPayment, type OldStudent } from './backup'
import { post, report, today } from '../utils/feeCalculations'

class TuitionDB extends Dexie {
  students!: Table<OldStudent, number>
  payments!: Table<OldPayment, number>
  pupils!: Table<Student, number>
  receipts!: Table<Receipt, number>
  meta!: Table<Meta, string>
  attempts!: Table<Payment, string>
  constructor() {
    super('TuitionManagerDB')
    this.version(2).stores({
      students: '++id, name, admissionDate, active, createdAt',
      payments: '++id, studentId, paymentDate, receiptNumber, createdAt',
    })
    this.version(3).stores({
      pupils: 'id, name, village, admission',
      receipts: 'id, &submission, studentId, date',
      meta: '',
      attempts: 'submission',
    })
  }
}
const db = new TuitionDB()
const tables = [db.pupils, db.receipts, db.meta]
const key = 'ledger'

async function read(): Promise<Ledger> {
  const meta = await db.meta.get(key)
  if (!meta) return empty(today())
  return { ...meta, students: await db.pupils.toArray(), receipts: await db.receipts.toArray() }
}

export async function openStore() {
  await db.open()
  return db.transaction('r', db.tables, async () => {
    const data = await read()
    let legacy: Legacy | undefined
    if (!data.revision && ((await db.students.count()) || (await db.payments.count()))) {
      legacy = {
        version: 1,
        exportedAt: new Date().toISOString(),
        students: await db.students.toArray(),
        payments: await db.payments.toArray(),
      }
    }
    return { data, legacy, attempt: await db.attempts.toCollection().first() }
  })
}

export class Conflict extends Error {
  constructor() {
    super('Records changed. Check the latest figures and confirm again.')
  }
}
type Change = (d: Ledger) => void
async function patch<T extends { id: number }>(table: Table<T, number>, before: T[], after: T[]) {
  const old = new Map(before.map((item) => [item.id, JSON.stringify(item)]))
  const changed = after.filter((item) => old.get(item.id) !== JSON.stringify(item))
  for (const item of after) old.delete(item.id)
  if (old.size) await table.bulkDelete([...old.keys()])
  if (changed.length) await table.bulkPut(changed)
}

// Serialize revision checks with the write, including across browser tabs.
// Replacement verification also runs inside the transaction, so a mismatch aborts it.
export async function commit(expected: number, change: Change, replace = false, payment?: Payment) {
  return db.transaction('rw', replace ? db.tables : tables, async () => {
    const current = await read()
    if (payment && current.receipts.some((r) => r.submission === payment.submission)) return current
    if (current.revision !== expected || (payment && today() !== payment.asOf)) throw new Conflict()
    const next = structuredClone(current)
    change(next)
    next.revision = expected + 1
    validate(next, today())
    const { students, receipts, ...meta } = next
    if (replace) {
      await db.pupils.clear()
      await db.receipts.clear()
      await db.pupils.bulkAdd(students)
      await db.receipts.bulkAdd(receipts)
    } else {
      await patch(db.pupils, current.students, students)
      await patch(db.receipts, current.receipts, receipts)
    }
    await db.meta.put(meta, key)
    if (replace) {
      const saved = await read(),
        day = today()
      validate(saved, day)
      const a = report(saved, day),
        b = report(next, day)
      if (
        a.balance !== b.balance ||
        a.total !== b.total ||
        a.accounts.length !== b.accounts.length ||
        a.receipts.length !== b.receipts.length
      )
        throw new Error('Restore verification failed. Original records retained.')
      await db.students.clear()
      await db.payments.clear()
      await db.attempts.clear()
    }
    return next
  })
}
export function replaceData(expected: number, data: Ledger) {
  return commit(
    expected,
    (d) => {
      const nextStudent = Math.max(d.nextStudent, data.nextStudent)
      const nextReceipt = Math.max(d.nextReceipt, data.nextReceipt)
      Object.assign(d, { backup: undefined, restored: undefined }, data, { nextStudent, nextReceipt })
    },
    true,
  )
}
export async function record(p: Payment) {
  // Persist intent first. Interrupted confirmations can be reconciled on startup.
  await db.attempts.put(p)
  try {
    return await commit(p.revision, (d) => post(d, p, today()), false, p)
  } catch (err) {
    if (err instanceof Conflict) await acknowledge(p.submission)
    throw err
  }
}
export const acknowledge = (submission: string) => db.attempts.delete(submission)
