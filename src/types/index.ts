export type Student = {
  id: number
  name: string
  village: string
  admissionDate: string
  stop?: string
  createdAt: string
  notes?: string
  historicalFee?: { before: string; rate: number }
}

export type Allocation = { n: number; due: string; amount: number }
export type Payment = {
  id: number
  studentId: number
  name: string
  village: string
  paymentDate: string
  createdAt: string
  amount: number
  mode: 'cash' | 'upi' | 'bank_transfer' | 'other'
  submission: string
  receiptNumber: string
  lines: Allocation[]
  reversal?: { id: string; receiptId: number; reason: string; createdAt: string }
  legacy?: boolean
  note?: string
}

export type Settings = {
  teacher: string
  tuition: string
  theme: 'System' | 'Light' | 'Dark'
  solid: boolean
  still: boolean
  tomorrow: boolean
  today: boolean
}

export type Meta = {
  revision: number
  lastId: number
  read: string[]
  schedule: { start: string; rate: number }[]
  settings: Settings
  backup?: string
  restored?: string
}

export type Ledger = {
  students: Student[]
  payments: Payment[]
  meta: Meta
}

export type Cycle = Allocation & {
  start: string
  state: 'Overdue' | 'Due today' | 'Tomorrow' | 'Future' | 'Paid' | 'Prepaid'
  receipt?: Payment
  key: string
}
