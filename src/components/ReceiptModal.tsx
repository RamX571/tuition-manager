import { useState } from 'react'
import { Printer, Undo2 } from 'lucide-react'
import type { Receipt } from '../types'
import { date, money, rid, sum, reverse, timestamp } from '../utils/feeCalculations'
import { Allocations } from './FeeCollectionModal'
import { Header, Sheet, Pair, ErrorText, useAction, useApp, useGuard } from './ui'

export function ReceiptDetail({ r }: { r: Receipt }) {
  const { go, open } = useApp()
  return (
    <div className="receipt">
      <Header
        title="Receipt"
        action={
          <button className="icon" aria-label="Print receipt" onClick={() => window.print()}>
            <Printer />
          </button>
        }
      />
      <section className="card narrow stack">
        <div className="center">
          <small>Tuition Manager · {rid(r.id)}</small>
          <h1>{money(r.amount)}</h1>
          <h2>{r.name}</h2>
          <p>{r.village}</p>
        </div>
        <div>
          <Pair label="Payment date">{date(r.date)}</Pair>
          <Pair label="Recorded">{timestamp(r.created)}</Pair>
          <Pair label="Method">{r.method}</Pair>
          {r.legacy && (
            <p>
              Original receipt {r.legacy.number} · {r.legacy.period} {r.legacy.note}
            </p>
          )}
        </div>
        <div>
          <h3>Covered due dates</h3>
          <Allocations lines={r.lines} />
        </div>
        {r.reversal && (
          <div className="warning">
            <h3>Reversed</h3>
            {timestamp(r.reversal.created)}
            <p>{r.reversal.reason}</p>
          </div>
        )}
        <button className="soft" onClick={() => go('student/' + r.studentId)}>
          Current student profile
        </button>
        {!r.reversal && (
          <button className="plain red" onClick={() => open({ kind: 'reverse', id: r.id })}>
            <Undo2 size={17} />
            Reverse receipt
          </button>
        )}
      </section>
    </div>
  )
}
export function ReverseModal({ r }: { r: Receipt }) {
  const [reason, set] = useState('')
  const { day, save, close } = useApp()
  const { busy, run, error } = useAction()
  useGuard(!!reason, busy)
  const debt = sum(r.lines.filter((l) => l.due <= day))
  return (
    <Sheet title="Reverse receipt">
      <div className="stack">
        <h3>
          {r.name} · {rid(r.id)} · {money(r.amount)}
        </h3>
        <Allocations lines={r.lines} />
        <Pair label="Debt restored">{money(debt)}</Pair>
        <Pair label="Advance removed">{money(r.amount - debt)}</Pair>
        <p>
          This reopens all listed months. It cannot refund money through a bank. Record a new payment to
          correct an amount.
        </p>
        <label>
          Reason
          <textarea value={reason} onChange={(e) => set(e.target.value)} />
        </label>
        <ErrorText text={error} />
        <button
          className="danger"
          disabled={!reason.trim() || busy || !!r.reversal}
          onClick={() =>
            run(async () => {
              await save((d) => reverse(d, r.id, reason))
              close()
            })
          }
        >
          Confirm reversal
        </button>
      </div>
    </Sheet>
  )
}
