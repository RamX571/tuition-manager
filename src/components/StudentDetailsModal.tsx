import { Pencil, Wallet } from 'lucide-react'
import { fmt, money, rate, sum } from '../utils/feeCalculations'
import { Identity, Pair, Tag, useApp } from './shared'

export function StudentDetails({ id, inline = false }: { id: number; inline?: boolean }) {
  const { v, go, show } = useApp()
  const a = v.accounts.find((x) => x.p.id === id)
  if (!a)
    return (
      <section className="card">
        <h2>Student unavailable</h2>
        <button className="soft" onClick={() => go('students')}>
          Students
        </button>
      </section>
    )
  const { p } = a
  const first = a.rows.findIndex((l) => !l.receipt)
  const rows = a.rows.map((l) => (
    <div className="cycle" key={l.n}>
      <div className="row">
        <b>{fmt(l.due)}</b>
        <b>{money(l.amount)}</b>
      </div>
      <small>Service from {fmt(l.start)}</small>
      <div className="row">
        <Tag text={!l.receipt && l.due <= v.day ? 'Pending' : l.state} />
        {l.receipt ? (
          <button className="link" onClick={() => go('receipt/' + l.receipt!.id)}>
            {l.receipt.receiptNumber}
          </button>
        ) : (
          (l.state === 'Tomorrow' || l.due <= v.day) && (
            <button
              className="link"
              onClick={() => show({ kind: 'remind', id, soon: l.state === 'Tomorrow' })}
            >
              Remind
            </button>
          )
        )}
      </div>
    </div>
  ))
  return (
    <>
      <section className="card">
        <div className="row">
          <Identity p={p} />
          {inline ? (
            <button className="link" onClick={() => show({ kind: 'student', id })}>
              <Pencil size={16} />
              Edit
            </button>
          ) : (
            !p.stop && <Tag text="Active" />
          )}
        </div>
        <Pair label="Admission">{fmt(p.admissionDate)}</Pair>
        {p.stop && <Pair label="Stopped">{fmt(p.stop)}</Pair>}
        {p.historicalFee && p.historicalFee.rate !== 100 && (
          <small>
            Service before {fmt(p.historicalFee.before)} retains the former {money(p.historicalFee.rate)}{' '}
            fee.
          </small>
        )}
        <Pair label="Monthly fee">{money(rate(v.meta, v.day))}</Pair>
      </section>
      <section className="card">
        <Pair label="Outstanding">{money(a.balance)}</Pair>
        <Pair label="Next unpaid date">{fmt(a.next)}</Pair>
        <Pair label="Next anniversary">{fmt(a.anniversary)}</Pair>
        <Pair label="Completed months">{a.matured.length}</Pair>
        <Pair label="Matured fees">{money(sum(a.matured))}</Pair>
        <Pair label={'Receipts (' + a.receipts.length + ')'}>{money(sum(a.receipts))}</Pair>
        <Pair label="Advance">{money(a.advance)}</Pair>
        {a.alerts.length > 0 && (
          <button className="soft" onClick={() => show({ kind: 'remind', id, soon: !a.balance })}>
            Remind
          </button>
        )}
      </section>
      <section className="card list">
        <div className="row">
          <h2>Fee timeline</h2>
          <button className="link" onClick={() => go('collection/student/' + id)}>
            Receipts
          </button>
        </div>
        {first > 2 ? (
          <>
            <details>
              <summary>{first} earlier months</summary>
              {rows.slice(0, first)}
            </details>
            {rows.slice(first)}
          </>
        ) : (
          rows
        )}
        {!rows.length && <p>No fees before the stop date.</p>}
      </section>
      {(!p.stop || a.balance > 0) && (
        <button className="primary sticky" onClick={() => show({ kind: 'pay', id })}>
          <Wallet />
          Collect Fees
        </button>
      )}
    </>
  )
}
