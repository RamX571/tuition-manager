import { Pencil, UserPlus, ChevronRight, MessageCircle } from 'lucide-react'
import {
  date,
  money,
  sid,
  rid,
  norm,
  highest,
  price,
  sum,
  anniversary,
  type Account,
} from '../utils/feeCalculations'
import { Header, Identity, Pair, Empty, SearchBox, Select, Segments, useApp, useFilter } from './ui'
export function matches(a: Account, query: string) {
  return [a.s.name, a.s.village, sid(a.s.id)].some((value) => norm(value).includes(norm(query)))
}
export function StudentsList() {
  const { open, view: v, go } = useApp()
  const [query, search] = useFilter('students:query', ''),
    [village, setVillage] = useFilter('students:village', 'All villages'),
    [sort, setSort] = useFilter('students:sort', 'Name'),
    [tab, setTab] = useFilter('students:tab', 'All')
  const rows = v.accounts.filter(
    (a) =>
      (tab === 'Inactive'
        ? !!a.s.stop
        : !a.s.stop && (tab === 'All' || (tab === 'Upcoming' ? !!a.upcoming : a.status === tab))) &&
      (village === 'All villages' || village === a.s.village) &&
      matches(a, query),
  )
  rows.sort(
    sort === 'Highest debt'
      ? highest
      : sort === 'Admission date'
        ? (a, b) => a.s.admission.localeCompare(b.s.admission)
        : (a, b) => a.s.name.localeCompare(b.s.name),
  )
  return (
    <>
      <Header
        title="Students"
        action={
          <button className="icon" aria-label="Add student" onClick={() => open({ kind: 'add' })}>
            <UserPlus />
          </button>
        }
      />
      <div className="split">
        <div className="card stack">
          <SearchBox value={query} onChange={search} />
          <Segments
            value={tab}
            items={['All', 'Paid', 'Pending', 'Upcoming', 'Inactive']}
            onChange={setTab}
          />
          <div className="filters">
            <Select
              label="Village"
              options={['All villages', ...new Set(v.accounts.map((a) => a.s.village))]}
              value={village}
              onChange={setVillage}
            />
            <Select
              label="Sort by"
              options={['Name', 'Admission date', 'Highest debt']}
              value={sort}
              onChange={setSort}
            />
          </div>
        </div>
        <section className="card">
          <h2>
            {rows.length} {rows.length === 1 ? 'student' : 'students'}
          </h2>
          {rows.map((a) => (
            <button key={a.s.id} className="row left full stack" onClick={() => go('student/' + a.s.id)}>
              <div className="between">
                <Identity s={a.s} subtitle={'Admitted ' + date(a.s.admission)} />
                <ChevronRight size={18} />
              </div>
              <div className="between">
                <small>Next due {date(a.next?.due)}</small>
                <strong>{money(a.balance)}</strong>
              </div>
              <div className="actions">
                <Badge text={a.status} />
                {a.s.stop && <Badge text="Inactive" />}
              </div>
            </button>
          ))}
          {!rows.length &&
            (v.accounts.length ? (
              <Empty title="No matching students">
                <button
                  className="soft"
                  onClick={() => {
                    setTab('All')
                    setVillage('All villages')
                    search('')
                  }}
                >
                  Clear filters
                </button>
              </Empty>
            ) : (
              <Empty title="No students yet">
                <button className="primary" onClick={() => open({ kind: 'add' })}>
                  Add student
                </button>
              </Empty>
            ))}
        </section>
      </div>
    </>
  )
}
export function Badge({ text }: { text: string }) {
  return (
    <span
      className={
        'badge ' +
        (['Paid', 'Prepaid', 'Active'].includes(text)
          ? 'color1'
          : text === 'Pending'
            ? 'color3'
            : text === 'Upcoming'
              ? 'color2'
              : 'color0')
      }
    >
      {text}
    </span>
  )
}
export function StudentProfile({ a }: { a: Account }) {
  const { go, open, data, day } = useApp()
  const s = a.s
  return (
    <>
      <Header
        title="Student profile"
        action={
          <button className="soft" onClick={() => open({ kind: 'edit', id: s.id })}>
            <Pencil size={16} />
            Edit
          </button>
        }
      />
      <div className="split">
        <div className="stack">
          <section className="card stack">
            <Identity s={s} />
            <div className="actions">
              <Badge text={s.stop ? 'Inactive' : 'Active'} />
              <Badge text={a.status} />
            </div>
            <div>
              <Pair label="Admitted">{date(s.admission)}</Pair>
              {s.stop && <Pair label="Stopped">{date(s.stop)}</Pair>}
              <Pair label="Monthly fees">{money(price(data.rates, day))}</Pair>
              <Pair label="Completed months">{a.matured.length}</Pair>
              <Pair label="Matured fees">{money(sum(a.matured))}</Pair>
              <Pair label={'Valid receipts (' + a.valid.length + ')'}>{money(a.received)}</Pair>
              <Pair label="Outstanding">{money(a.balance)}</Pair>
              <Pair label="Prepaid">{money(a.advance)}</Pair>
              <Pair label="Next unpaid">{date(a.next?.due)}</Pair>
              {!s.stop && (
                <Pair label="Next anniversary">
                  {date(anniversary(s.admission, a.matured.length + 1))}
                </Pair>
              )}
            </div>
            {s.legacy && (
              <small>
                Previous rate {money(s.legacy.rate)} for periods starting through{' '}
                {date(s.legacy.through)}. {s.legacy.notes}
              </small>
            )}
            {a.receipts.length > 0 && (
              <details>
                <summary>Receipts ({a.receipts.length})</summary>
                {a.receipts.map((r) => (
                  <button className="between full" key={r.id} onClick={() => go('receipt/' + r.id)}>
                    {rid(r.id)} · {date(r.date)} {r.reversal ? 'Reversed' : money(r.amount)}
                  </button>
                ))}
              </details>
            )}
          </section>
        </div>
        <section className="card">
          <h2>Fee timeline</h2>
          {a.rows.length === 0 && <p>No completed periods.</p>}
          {[...a.rows]
            .sort((x, y) => Number(!!x.receipt || x.due > day) - Number(!!y.receipt || y.due > day))
            .map((c) => (
              <div className="row" key={c.n}>
                <div className="between">
                  <strong>Due {date(c.due)}</strong>
                  <b>{money(c.amount)}</b>
                </div>
                <small>From {date(c.start)}</small>
                <div className="between">
                  <Badge
                    text={
                      c.receipt
                        ? c.due > day
                          ? 'Prepaid'
                          : 'Paid'
                        : c.due <= day
                          ? 'Pending'
                          : a.upcoming === c
                            ? 'Upcoming'
                            : 'Future'
                    }
                  />
                  {c.receipt ? (
                    <button className="plain" onClick={() => go('receipt/' + c.receipt!.id)}>
                      {rid(c.receipt.id)}
                      <ChevronRight size={16} />
                    </button>
                  ) : (
                    (c.due <= day || a.upcoming === c) && (
                      <button
                        className="plain"
                        onClick={() => open({ kind: 'remind', id: s.id, tomorrow: c.due > day })}
                      >
                        <MessageCircle size={16} />
                        Remind
                      </button>
                    )
                  )}
                </div>
              </div>
            ))}
        </section>
      </div>
      {a.next && (
        <div className="sticky">
          <button className="primary full" onClick={() => open({ kind: 'pay', id: s.id })}>
            Collect Fees
          </button>
        </div>
      )}
    </>
  )
}
