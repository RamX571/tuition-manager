import { CalendarCheck, Wallet, Landmark, Clock } from 'lucide-react'
import type { Receipt } from '../types'
import { date, money, oldest, rid, sum } from '../utils/feeCalculations'
import { Header, SearchBox, Select, Empty, Identity, LinkRow, Segments, useApp, useFilter } from './ui'
import { Metrics } from './Dashboard'
import { matches } from './StudentsList'

export function ReceiptRow({ r, compact = false }: { r: Receipt; compact?: boolean }) {
  const { go } = useApp()
  return (
    <LinkRow onClick={() => go('receipt/' + r.id)}>
      <div className="grow">
        <strong>{r.name}</strong>
        <small>
          {compact ? date(r.date) : r.village} · {r.method} · {rid(r.id)}
        </small>
      </div>
      <div className={r.reversal ? 'red' : 'green'}>
        {r.reversal ? (
          <>
            <del>{money(r.amount)}</del>
            <small>Reversed</small>
          </>
        ) : (
          money(r.amount)
        )}
      </div>
    </LinkRow>
  )
}

export function Collection({ history }: { history: boolean }) {
  const { view: v, day, go, open } = useApp()
  const [query, search] = useFilter('collection:query', ''),
    [student, choose] = useFilter('history:student', '')
  const [method, filter] = useFilter('history:method', 'All methods'),
    [from, start] = useFilter('history:from', day.slice(0, 7) + '-01'),
    [to, end] = useFilter('history:to', day)
  const list = v.receipts.filter(
    (r) =>
      (!student || String(r.studentId) === student) &&
      (!from || r.date >= from) &&
      (!to || r.date <= to) &&
      (method === 'All methods' || r.method === method),
  )
  const recent = Array.from(
    new Set([...v.receipts].sort((a, b) => b.created.localeCompare(a.created)).map((r) => r.studentId)),
  ).slice(0, 3)
  const students = v.accounts.filter((a) => a.next && matches(a, query)).sort(oldest)
  function clear() {
    choose('')
    filter('All methods')
    start('')
    end('')
  }
  return (
    <>
      <Header title="Collection" />
      <div className="stack">
        <Metrics
          items={[
            ['Today', money(v.today), CalendarCheck],
            ['This Month', money(v.month), Wallet],
            ['This Year', money(v.year), Landmark],
            ['Outstanding', money(v.balance), Clock, 'pending/amount'],
          ]}
        />
        {!v.today && <small>No payments today</small>}
        <Segments
          value={history ? 'Payment History' : 'Collect Fees'}
          items={['Collect Fees', 'Payment History']}
          onChange={(s) => go(s === 'Collect Fees' ? 'collection' : 'history')}
        />
        {history ? (
          <div className="split">
            <section className="card stack">
              <div className="filters">
                <label>
                  From
                  <input type="date" max={day} value={from} onChange={(e) => start(e.target.value)} />
                </label>
                <label>
                  To
                  <input type="date" max={day} value={to} onChange={(e) => end(e.target.value)} />
                </label>
              </div>
              <Select
                label="Method"
                options={['All methods', 'Cash', 'UPI', 'Bank transfer', 'Other']}
                value={method}
                onChange={filter}
              />
              <label>
                Student
                <select value={student} onChange={(e) => choose(e.target.value)}>
                  <option value="">All students</option>
                  {v.accounts.map((a) => (
                    <option value={a.s.id} key={a.s.id}>
                      {a.s.name} · {a.s.village} · STU-{String(a.s.id).padStart(4, '0')}
                    </option>
                  ))}
                </select>
              </label>
              <button className="soft" onClick={clear}>
                Clear filters
              </button>
            </section>
            <section className="card">
              <div className="between">
                <h2>Net received</h2>
                <strong className="figure">{money(sum(list.filter((r) => !r.reversal)))}</strong>
              </div>
              {list.map((r, i) => (
                <div key={r.id}>
                  {list[i - 1]?.date !== r.date && <h3 className="group">{date(r.date)}</h3>}
                  <ReceiptRow r={r} />
                </div>
              ))}
              {!list.length && <Empty title="No matching payments" />}
            </section>
          </div>
        ) : (
          <div className="split">
            <section className="card stack">
              <SearchBox value={query} onChange={search} />
              {!query && recent.some((id) => students.some((a) => a.s.id === id)) && (
                <div>
                  <h3>Recently selected</h3>
                  {recent.map((id) => {
                    const a = students.find((x) => x.s.id === id)
                    return a ? (
                      <LinkRow key={id} onClick={() => open({ kind: 'pay', id })}>
                        <Identity s={a.s} />
                      </LinkRow>
                    ) : null
                  })}
                </div>
              )}
              <p>
                Choose a student to record cash or UPI already received. You can also record advance
                fees.
              </p>
            </section>
            <section className="card">
              <h2>Oldest due first</h2>
              {students.map((a) => (
                <LinkRow key={a.s.id} onClick={() => open({ kind: 'pay', id: a.s.id })}>
                  <Identity s={a.s} subtitle={(a.s.stop ? 'Inactive · ' : '') + date(a.next?.due)} />
                  <b>{a.balance ? money(a.balance) : 'Advance'}</b>
                </LinkRow>
              ))}
              {!students.length && (
                <Empty title="No matching students">
                  <button className="soft" onClick={() => open({ kind: 'add' })}>
                    Add student
                  </button>
                </Empty>
              )}
            </section>
          </div>
        )}
      </div>
    </>
  )
}
