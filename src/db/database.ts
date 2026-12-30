import Dexie, { type Table } from 'dexie'
import type { Ledger, Student, Payment, Meta } from '../types'
import { fresh, today } from '../utils/feeCalculations'
import { migrate, validate } from './backup'

class TuitionManagerDB extends Dexie {
  students!: Table<Student, number>
  payments!: Table<Payment, number>
  metadata!: Table<Meta, string>

  constructor() {
    super('TuitionManagerDB')
    this.version(2).stores({
      students: '++id, name, admissionDate, active, createdAt',
      payments: '++id, studentId, paymentDate, receiptNumber, createdAt',
    })
    this.version(3)
      .stores({
        students: '++id, name, village, admissionDate, createdAt',
        payments: '++id, studentId, paymentDate, receiptNumber, createdAt, &submission',
        metadata: '',
      })
      .upgrade(async (tx) => {
        const day = today()
        const data = migrate(
          await tx.table('students').toArray(),
          await tx.table('payments').toArray(),
          day,
        )
        validate(data, day)
        await tx.table('students').bulkPut(data.students)
        await tx.table('payments').bulkPut(data.payments)
        await tx.table('metadata').put(data.meta, 'settings')
      })
  }
}
const db = new TuitionManagerDB()

async function read(): Promise<Ledger> {
  return {
    students: await db.students.toArray(),
    payments: await db.payments.toArray(),
    meta: (await db.metadata.get('settings')) || fresh(),
  }
}
export const load = () => db.transaction('r', db.tables, read)

export class Conflict extends Error {
  constructor() {
    super('Records changed. Review the updated amounts and dates before confirming again.')
  }
}

async function sync<T extends { id: number }>(table: Table<T, number>, old: T[], next: T[]) {
  const before = new Map(old.map((x) => [x.id, JSON.stringify(x)]))
  const changed = next.filter((x) => before.get(x.id) !== JSON.stringify(x))
  for (const row of next) before.delete(row.id)
  if (before.size) await table.bulkDelete(Array.from(before.keys()))
  if (changed.length) await table.bulkPut(changed)
}

// The version check, ID allocation, receipts and all their lines share one
// write transaction. A second tab must re-preview a changed ledger.
export function commit(revision: number, day: string, change: (l: Ledger) => void, submission?: string) {
  return db.transaction('rw', db.tables, async () => {
    const current = await read()
    if (submission && current.payments.some((p) => p.submission === submission)) return current
    if (revision !== current.meta.revision || day !== today()) throw new Conflict()
    const next = structuredClone(current)
    change(next)
    next.meta.revision = revision + 1
    validate(next, day)
    await sync(db.students, current.students, next.students)
    await sync(db.payments, current.payments, next.payments)
    await db.metadata.put(next.meta, 'settings')
    const verified = await read()
    if (
      JSON.stringify(verified) !==
      JSON.stringify({
        ...next,
        students: next.students.slice().sort((a, b) => a.id - b.id),
        payments: next.payments.slice().sort((a, b) => a.id - b.id),
      })
    )
      throw Error('Storage verification failed. Changes were rolled back.')
    return verified
  })
}
