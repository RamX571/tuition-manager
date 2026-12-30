import { useEffect, useState } from 'react'
import { fmt, money, sum, code, type Account } from '../utils/feeCalculations'
import { Choices, Identity, Pair, PaymentRow, SearchField, Select, Stats, useApp } from './shared'
import { match, oldest } from './StudentsList'

export function Collection({ path }: { path: string }) {
  const { v, go, show, recent } = useApp()
  const [mode, setMode] = useState('Collect Fees')
  const [q, setQ] = useState('')
  const [from, setFrom] = useState(v.day.slice(0, 7) + '-01')
  const [to, setTo] = useState(v.day)
  const [method, setMethod] = useState('All methods')
  const [student, setStudent] = useState('')
  const [review, setReview] = useState(false)
  function history(period: string, id = '') {
    setMode('Payment History')
    setTo(v.day)
    setStudent(id)
    setMethod('All methods')
    setReview(period === 'review')
    setFrom(
      period === 'day'
        ? v.day
        : period === 'month'
          ? v.day.slice(0, 7) + '-01'
          : period === 'year'
            ? v.day.slice(0, 4) + '-01'
            : '',
    )
  }
  useEffect(() => {
    const [, period, id] = path.split('/')
    if (period === 'collect') setMode('Collect Fees')
    else if (period) history(period, id)
  }, [path])
  const list = v.accounts.filter((a) => (!a.p.stop || a.balance) && match(a, q)).sort(oldest)
  const selected = recent.map((id) => list.find((a) => a.p.id === id)).filter((a): a is Account => !!a)
  const row = (a: Account) => (
    <button className="item" key={a.p.id} onClick={() => show({ kind: 'pay', id: a.p.id })}>
      <Identity p={a.p} />
      <span className="right">
        <b>{money(a.balance)}</b>
        <small>{a.balance ? fmt(a.debt[0].due) : 'Advance'}</small>
      </span>
    </button>
  )
  const historyRows = v.payments.filter(
    (r) =>
      (!from || r.paymentDate >= from) &&
      (!to || r.paymentDate <= to) &&
      (!student || String(r.studentId) === student) &&
      (method === 'All methods' || r.mode === method.toLowerCase()) &&
      (!review || (!r.lines.length && !r.reversal)),
  )
  return (
    <>
      <Stats
        items={[
          ['Today', money(v.today), () => history('day')],
          ['This Month', money(v.month), () => history('month')],
          ['This Year', money(v.year), () => history('year')],
          ['Outstanding', money(v.balance), () => go('pending/oldest')],
        ]}
      />
      {!v.today && <small>No payments today</small>}
      <Choices
        list={['Collect Fees', 'Payment History']}
        value={mode}
        set={(x) => (x === 'Collect Fees' ? setMode(x) : history('month'))}
      />
      {mode === 'Collect Fees' ? (
        <>
          <SearchField value={q} set={setQ} />
          {selected.length > 0 && !q && (
            <section className="card list">
              <h2>Recent selections</h2>
              {selected.map(row)}
            </section>
          )}
          <section className="card list">
            <h2>Oldest dues first</h2>
            {list.map(row)}
            {!list.length && <p>No eligible students found.</p>}
          </section>
        </>
      ) : (
        <>
          <section className="card">
            <Pair label="Net receipts">{money(sum(historyRows.filter((r) => !r.reversal)))}</Pair>
            <small>
              {fmt(from || undefined)} – {fmt(to || undefined)} · {method}
              {student ? ' · ' + code(+student) : ''}
              {review ? ' · Needs review' : ''}
            </small>
            <details>
              <summary>Filter payments</summary>
              <div className="filters">
                <label>
                  From
                  <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                </label>
                <label>
                  To
                  <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                </label>
                <Select
                  label="Method"
                  list={['All methods', 'Cash', 'UPI']}
                  value={method}
                  set={setMethod}
                />
                <label>
                  Student
                  <select value={student} onChange={(e) => setStudent(e.target.value)}>
                    <option value="">All students</option>
                    {v.accounts.map(({ p }) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.village} · {code(p.id)}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="soft" onClick={() => history('all')}>
                  Clear filters
                </button>
              </div>
            </details>
          </section>
          <section className="card list">
            {historyRows.map((r, i) => (
              <div key={r.id}>
                {historyRows[i - 1]?.paymentDate !== r.paymentDate && <h3>{fmt(r.paymentDate)}</h3>}
                <PaymentRow r={r} />
              </div>
            ))}
            {!historyRows.length && <p>No payments in this period.</p>}
          </section>
        </>
      )}
    </>
  )
}
