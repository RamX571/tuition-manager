import { useState } from 'react'
import { Check, Minus, Plus } from 'lucide-react'
import type { Line, Method, Payment, Receipt } from '../types'
import { date, money, quote, rid, sid, type Account, validDate } from '../utils/feeCalculations'
import { Sheet, ErrorText, Pair, Identity, Segments, useAction, useApp, useGuard } from './ui'
import { acknowledge } from '../db/database'

export function Allocations({ lines }: { lines: Line[] }) {
  const { day } = useApp()
  return (
    <div className="lines">
      {lines.map((l) => (
        <Pair key={l.n} label={date(l.due) + (l.due > day ? ' · Advance' : '')}>
          {money(l.amount)}
        </Pair>
      ))}
    </div>
  )
}
export function FeeCollectionModal({ a, attempt }: { a: Account; attempt?: Payment }) {
  const { data, day, pay, open } = useApp()
  const first = a.next?.amount || 0
  const [amount, setAmount] = useState(String(attempt?.amount ?? first)),
    [when, setWhen] = useState(attempt?.date || day)
  const [method, setMethod] = useState<Method>(attempt?.method || 'Cash')
  const [submission] = useState(() => attempt?.submission || crypto.randomUUID())
  const [review, setReview] = useState<Payment>()
  const { error, run, busy, setError } = useAction()
  const goodDate = validDate(when) && when >= a.s.admission && when <= day
  const q = quote(a, /^\d+$/.test(amount) ? Number(amount) : 0)
  const count = q.ok ? q.lines.length : 0
  const changed = review && (review.revision !== data.revision || review.asOf !== day)
  useGuard(!!review || amount !== String(first) || method !== 'Cash' || when !== day, busy)
  function step(delta: number) {
    const result = quote(a, 0, Math.max(1, count + delta))
    if (result.ok) setAmount(String(result.total))
  }
  function confirmPayment() {
    if (!review || changed) return
    run(async () => {
      try {
        const receipt = await pay(review)
        open({ kind: 'success', id: receipt.id })
        await acknowledge(submission)
      } catch (e) {
        setReview(undefined)
        throw e
      }
    })
  }
  return (
    <Sheet title={review ? 'Review payment' : 'Collect Fees'}>
      <div className="stack">
        <Identity s={a.s} />
        <div className="preview">
          <Pair label="Total due">{money(a.balance)}</Pair>
          <Pair label="Overdue months">{a.debt.filter((c) => c.due < day).length}</Pair>
          <Pair label="Next unpaid">{date(a.next?.due)}</Pair>
        </div>
        {attempt && !review && (
          <p className="warning">
            Confirmation was interrupted. No matching receipt found. Check these details before trying
            again.
          </p>
        )}
        {!review ? (
          <>
            <div className="between">
              <b>Months</b>
              <div className="counter">
                <button
                  className="icon"
                  aria-label="Fewer months"
                  disabled={count <= 1}
                  onClick={() => step(-1)}
                >
                  <Minus />
                </button>
                <strong>{count || '—'}</strong>
                <button
                  className="icon"
                  aria-label="More months"
                  disabled={!!a.s.stop && count >= a.debt.length}
                  onClick={() => step(1)}
                >
                  <Plus />
                </button>
              </div>
            </div>
            <label>
              Amount received (₹)
              <input
                type="text"
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            {!q.ok && (
              <p className="error" role="alert">
                Choose complete months.{' '}
                {q.nearest.length
                  ? 'Try ' + q.nearest.map(money).join(' or ') + '.'
                  : 'No more fees are due.'}
              </p>
            )}
            <Segments value={method} items={['Cash', 'UPI']} onChange={(s) => setMethod(s as Method)} />
            <label>
              Payment date
              <input
                type="date"
                value={when}
                min={a.s.admission}
                max={day}
                onChange={(e) => setWhen(e.target.value)}
              />
            </label>
            {!goodDate && <p className="error">Choose a date between admission and today.</p>}
          </>
        ) : (
          <div>
            <Pair label={method + ' · ' + date(when)}>{money(Number(amount))}</Pair>
            <small>Record only money already received.</small>
          </div>
        )}
        {q.ok && (
          <div>
            <h3>Covered due dates</h3>
            <Allocations lines={q.lines} />
            <div className="preview">
              <Pair label="Toward debt">{money(q.debt)}</Pair>
              <Pair label="New advance">{money(q.advance)}</Pair>
              <Pair label="Remaining due">{money(a.balance - q.debt)}</Pair>
            </div>
          </div>
        )}
        {changed && <p className="warning">Records or date changed. Review again before saving.</p>}
        <ErrorText text={error} />
        {!review ? (
          <button
            className="primary"
            disabled={!q.ok || !goodDate || busy}
            onClick={() => {
              setError('')
              setReview({
                amount: Number(amount),
                date: when,
                studentId: a.s.id,
                submission,
                method,
                revision: data.revision,
                asOf: day,
              })
            }}
          >
            Review payment
          </button>
        ) : (
          <>
            <button
              className="primary"
              disabled={busy || changed || !q.ok || !goodDate}
              onClick={confirmPayment}
            >
              {busy ? 'Saving…' : 'Confirm ' + money(Number(amount))}
            </button>
            <button className="plain" disabled={busy} onClick={() => setReview(undefined)}>
              Edit payment
            </button>
          </>
        )}
      </div>
    </Sheet>
  )
}
export function Success({ a, r }: { a: Account; r: Receipt }) {
  const { close } = useApp()
  return (
    <Sheet title="Payment recorded">
      <div className="stack">
        <div className="center">
          <div className="check">
            <Check size={36} />
          </div>
          <h2>{money(r.amount)}</h2>
          <p>
            {r.name} · {sid(r.studentId)}
          </p>
          <small>
            {rid(r.id)} · {r.method} · {date(r.date)}
          </small>
        </div>
        <Allocations lines={r.lines} />
        <div className="preview">
          <Pair label="Remaining due">{money(a.balance)}</Pair>
          <Pair label="Advance">{money(a.advance)}</Pair>
          <Pair label="Next unpaid date">{date(a.next?.due)}</Pair>
        </div>
        <button className="primary" onClick={() => close()}>
          Done
        </button>
        <button className="soft" onClick={() => close('receipt/' + r.id)}>
          View receipt
        </button>
      </div>
    </Sheet>
  )
}
