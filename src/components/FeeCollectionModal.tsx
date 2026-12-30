import { useState } from 'react'
import { Check, Minus, Plus, Receipt } from 'lucide-react'
import { fmt, money, quote, record, valid, type Draft } from '../utils/feeCalculations'
import { Choices, Identity, mode, Pair, Sheet, useApp } from './shared'
import type { Allocation } from '../types'

export const pendingKey = 'tuition-manager:pending'
export function Allocations({ lines, day }: { lines: Allocation[]; day?: string }) {
  const list = lines.map((l) => (
    <Pair key={l.n} label={fmt(l.due) + (day && l.due > day ? ' · Advance' : '')}>
      {money(l.amount)}
    </Pair>
  ))
  return list.length > 6 ? (
    <>
      {list.slice(0, 3)}
      <details>
        <summary>Show {list.length - 4} more dates</summary>
        {list.slice(3, -1)}
      </details>
      {list[list.length - 1]}
    </>
  ) : (
    <>{list}</>
  )
}

export function FeeCollectionModal({ id, recovered }: { id: number; recovered?: Draft }) {
  const { v, save, busy, show, dirty } = useApp()
  const a = v.accounts.find((x) => x.p.id === id)
  const [amount, setAmount] = useState(recovered?.amount || String(a?.unpaid[0]?.amount || 0))
  const [date, setDate] = useState(recovered?.paymentDate || v.day)
  const [method, setMethod] = useState(recovered ? mode(recovered.mode) : 'Cash')
  const [submission] = useState(() => recovered?.submission || crypto.randomUUID())
  const [review, setReview] = useState(false)
  if (!a || !a.unpaid.length)
    return (
      <Sheet title="Collection unavailable">
        No eligible months. Check the current student profile.
      </Sheet>
    )
  const q = quote(a, v.meta, v.day, amount)
  const dateOK = valid(date) && date <= v.day && date >= a.p.admissionDate
  const nearest =
    Number(amount) > q.hi && /^\d+$/.test(amount)
      ? 'Maximum ' + money(q.hi) + '.'
      : 'Try ' +
        [q.lo, q.hi]
          .filter((x) => x > 0)
          .map(money)
          .join(' or ') +
        '.'
  const update = (value: string) => {
    setAmount(value)
    dirty.current = true
  }
  async function confirm() {
    const draft: Draft = {
      studentId: id,
      amount,
      mode: method === 'Cash' ? 'cash' : 'upi',
      paymentDate: date,
      submission,
    }
    try {
      localStorage.setItem(pendingKey, JSON.stringify(draft))
    } catch {
      window.alert('Storage unavailable. Enable browser storage and retry.')
      return
    }
    const result = await save((l) => {
      record(l, draft, v.day)
    }, submission)
    const receipt = result?.payments.find((r) => r.submission === submission)
    if (receipt) {
      localStorage.removeItem(pendingKey)
      show({ kind: 'success', id: receipt.id })
    } else setReview(false)
  }
  return (
    <Sheet
      title={review ? 'Review payment' : 'Collect Fees'}
      onBack={review ? () => setReview(false) : undefined}
    >
      <Identity p={a.p} />
      {recovered && (
        <p role="alert">This payment was interrupted. Check the ledger before confirming again.</p>
      )}
      {review ? (
        <>
          <Pair label="Payment">{money(q.hi)}</Pair>
          <Pair label={method}>{fmt(date)}</Pair>
        </>
      ) : (
        <>
          <Pair label={'Total due · ' + a.debt.length + ' mo'}>{money(a.balance)}</Pair>
          <Pair label="Next available">{fmt(a.next)}</Pair>
          <div className="row stepper">
            <b className="grow">Months</b>
            <button
              className="round"
              aria-label="One fewer month"
              disabled={q.ok && q.lines.length <= 1}
              onClick={() => update(String(q.lo || q.hi))}
            >
              <Minus />
            </button>
            <b>{q.ok ? q.lines.length : '–'}</b>
            <button
              className="round"
              aria-label="One more month"
              disabled={!!a.p.stop && q.ok && q.lines.length >= a.unpaid.length}
              onClick={() => update(String(q.ok ? quote(a, v.meta, v.day, String(q.hi + 1)).hi : q.hi))}
            >
              <Plus />
            </button>
          </div>
          <label>
            Amount (₹)
            <input inputMode="numeric" value={amount} onChange={(e) => update(e.target.value)} />
          </label>
          {!q.ok && (
            <div className="error" role="alert">
              <b>Choose complete months.</b> {nearest}
            </div>
          )}
          <Choices
            list={['Cash', 'UPI']}
            value={method}
            set={(x) => {
              setMethod(x)
              dirty.current = true
            }}
          />
          <label>
            Payment date
            <input
              type="date"
              value={date}
              min={a.p.admissionDate}
              max={v.day}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          {!dateOK && <p role="alert">Choose a date between admission and today.</p>}
        </>
      )}
      {q.ok && (
        <div className="inset">
          <h3>Allocation</h3>
          <Allocations lines={q.lines} day={v.day} />
          <hr />
          <Pair label="Toward debt">{money(q.old)}</Pair>
          <Pair label="Advance">{money(q.advance)}</Pair>
          <Pair label="Remaining due">{money(q.remaining)}</Pair>
        </div>
      )}
      <small>Record money already received. No transfer will be made.</small>
      <button
        className="primary"
        disabled={busy || !q.ok || !dateOK}
        onClick={review ? confirm : () => setReview(true)}
      >
        {review ? 'Confirm ' + money(q.hi) : 'Review payment'}
      </button>
      {review && (
        <button className="soft" disabled={busy} onClick={() => setReview(false)}>
          Change details
        </button>
      )}
    </Sheet>
  )
}

export function Success({ id }: { id: number }) {
  const { v, go, close } = useApp()
  const r = v.payments.find((r) => r.id === id)!
  const a = v.accounts.find((a) => a.p.id === r.studentId)!
  return (
    <Sheet title="">
      <div className="success">
        <span>
          <Check size={34} />
        </span>
        <h2 role="status">Payment recorded</h2>
        <strong>{money(r.amount)}</strong>
        <b>{r.name}</b>
        <small>
          {r.receiptNumber} · {mode(r.mode)} · {fmt(r.paymentDate)}
        </small>
      </div>
      <Allocations lines={r.lines} day={v.day} />
      <div className="inset">
        <Pair label="Remaining due">{money(a.balance)}</Pair>
        <Pair label="Advance">{money(a.advance)}</Pair>
        <Pair label="Next unpaid date">{fmt(a.next)}</Pair>
      </div>
      <button className="primary" onClick={close}>
        Done
      </button>
      <button className="soft" onClick={() => go('receipt/' + id)}>
        <Receipt />
        View receipt
      </button>
    </Sheet>
  )
}
