export interface Student {
  id: number
  name: string
  village: string
  admission: string
  stop?: string
  revision: number
  // Only present for service periods already started in the old app.
  legacy?: { through: string; rate: number; notes?: string }
}

export type Method = 'Cash' | 'UPI'
export interface Line {
  n: number
  due: string
  amount: number
}
export interface Receipt {
  id: number
  submission: string
  studentId: number
  name: string
  village: string
  date: string
  created: string
  amount: number
  method: Method | 'Bank transfer' | 'Other'
  lines: Line[]
  reversal?: { id: string; receiptId: number; reason: string; created: string }
  legacy?: { number: string; period: string; note?: string }
}
export interface Rate {
  start: string
  amount: number
}
export interface Settings {
  tuition: string
  teacher: string
  timezone: 'Asia/Kolkata'
  theme: 'System' | 'Light' | 'Dark'
  solid: boolean
  still: boolean
  tomorrow: boolean
  due: boolean
}
export interface Meta {
  revision: number
  nextStudent: number
  nextReceipt: number
  rates: Rate[]
  settings: Settings
  read: string[]
  backup?: string
  restored?: string
  started: string
}
export interface Ledger extends Meta {
  students: Student[]
  receipts: Receipt[]
}
export interface Payment {
  studentId: number
  amount: number
  date: string
  method: Method
  submission: string
  revision: number
  asOf: string
}
