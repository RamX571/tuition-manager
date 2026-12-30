import { useState } from 'react'
import { Copy, MessageCircle, Printer } from 'lucide-react'
import { fmt, money, reverse, sum, timestamp } from '../utils/feeCalculations'
import { mode, Pair, Sheet, useApp } from './shared'
import { Allocations } from './FeeCollectionModal'
import { load } from '../db/database'
import { today } from '../utils/feeCalculations'

export function ReceiptView({ id }: { id: number }) {
  const { v, go, show } = useApp()
  const r = v.payments.find((r) => r.id === id)
  if (!r) return <p>Receipt unavailable</p>
  return (
    <>
      <section className="card">
        <h2>{r.receiptNumber}</h2>
        <b>{r.name}</b>
        <small>{r.village}</small>
        <Pair label="Amount">{money(r.amount)}</Pair>
        <Pair label="Payment date">{fmt(r.paymentDate)}</Pair>
        <Pair label="Recorded">{timestamp(r.createdAt)}</Pair>
        <Pair label="Method">{mode(r.mode)}</Pair>
        {r.note && <p>{r.note}</p>}
        {r.reversal && (
          <div className="error">
            <b>Reversed · {timestamp(r.reversal.createdAt)}</b>
            <p>{r.reversal.reason}</p>
          </div>
        )}
        <button className="link" onClick={() => go('profile/' + r.studentId)}>
          Current profile
        </button>
      </section>
      <section className="card">
        <h2>Covered dates</h2>
        {r.lines.length ? (
          <Allocations lines={r.lines} />
        ) : (
          <p>
            Legacy payment with no clear allocation. Check the original records before reversing or
            re-entering it.
          </p>
        )}
      </section>
      <button className="soft" onClick={() => window.print()}>
        <Printer />
        Print receipt
      </button>
      {!r.reversal && (
        <button className="danger" onClick={() => show({ kind: 'reverse', id })}>
          Reverse receipt
        </button>
      )}
    </>
  )
}
export function Reverse({ id }: { id: number }) {
  const { v, save, busy, close, notify } = useApp()
  const [reason, setReason] = useState('')
  const r = v.payments.find((r) => r.id === id)!
  const debt = sum(r.lines.filter((l) => l.due <= v.day))
  return (
    <Sheet title="Reverse receipt">
      <b>
        {r.name} · {r.receiptNumber}
      </b>
      <Allocations lines={r.lines} />
      <Pair label="Debt restored">{money(debt)}</Pair>
      <Pair label="Advance removed">{money(sum(r.lines) - debt)}</Pair>
      <label>
        Reason
        <input value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <small>
        This preserves the original receipt and reopens its months. It cannot return money through a
        bank.
      </small>
      <button
        className="danger"
        disabled={!reason.trim() || busy || !!r.reversal}
        onClick={async () => {
          if (await save((l) => reverse(l, id, reason))) {
            close()
            notify('Receipt reversed')
          }
        }}
      >
        Reverse {money(r.amount)}
      </button>
    </Sheet>
  )
}

export function Reminder({ id, soon }: { id: number; soon: boolean }) {
  const { v, notify } = useApp()
  const a = v.accounts.find((a) => a.p.id === id)
  const l = soon ? a?.alerts.find((l) => l.state === 'Tomorrow') : a?.debt[a.debt.length - 1]
  if (!a || !l) return <Sheet title="Reminder">No unpaid fee for this date.</Sheet>
  const amount = money(soon ? l.amount : a.balance),
    d = fmt(l.due, 'long')
  const signature = [v.meta.settings.teacher, v.meta.settings.tuition].filter(Boolean).join(' · ')
  const message =
    (soon
      ? 'Hello, the ' + amount + ' tuition fee for ' + a.p.name + ' is due on ' + d + '. Thank you.'
      : 'Hello, ' +
        a.p.name +
        ' has ' +
        amount +
        ' in unpaid tuition fees through ' +
        d +
        '. Please arrange payment. Thank you.') + (signature ? ' ' + signature : '')
  async function share(copy: boolean) {
    try {
      if (today() !== v.day || (await load()).meta.revision !== v.meta.revision) {
        notify('Records changed. Reopen this reminder.')
        return
      }
      if (copy) {
        await navigator.clipboard.writeText(message)
        notify('Message copied')
      } else if (!navigator.onLine) notify('Offline. Copy the message instead.')
      else
        window.open(
          'https://wa.me/?text=' + encodeURIComponent(message),
          '_blank',
          'noopener,noreferrer',
        )
    } catch {
      notify('Select the text to copy manually.')
    }
  }
  return (
    <Sheet title="WhatsApp reminder">
      <Pair label={a.p.name}>{amount}</Pair>
      <Pair label={soon ? 'Due tomorrow' : 'Unpaid through'}>{d}</Pair>
      <p className="inset message">{message}</p>
      <button className="primary" onClick={() => share(false)}>
        <MessageCircle />
        Choose WhatsApp contact
      </button>
      <button className="soft" onClick={() => share(true)}>
        <Copy />
        Copy message
      </button>
      <small>
        WhatsApp needs a connection. Choose the correct conversation and press Send yourself.
      </small>
    </Sheet>
  )
}
