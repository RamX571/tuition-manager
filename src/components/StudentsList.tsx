import { useState } from 'react'
import { ChevronRight, Plus, SlidersHorizontal } from 'lucide-react'
import { code, fmt, money, tidy, type Account } from '../utils/feeCalculations'
import { Choices, Identity, Pair, SearchField, Select, Tag, useApp } from './shared'
import { StudentDetails } from './StudentDetailsModal'

export const oldest = (a: Account, b: Account) =>
  (a.debt[0]?.due || 'z').localeCompare(b.debt[0]?.due || 'z') || a.p.id - b.p.id
export const match = (a: Account, q: string) =>
  [a.p.name, a.p.village, code(a.p.id)].some((x) => tidy(x).includes(tidy(q)))
const byBalance = (a: Account, b: Account) => b.balance - a.balance || a.p.id - b.p.id

export function StudentsList({
  pending = false,
  highest = false,
}: {
  pending?: boolean
  highest?: boolean
}) {
  const { v, go, show } = useApp()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [village, setVillage] = useState('All villages')
  const [when, setWhen] = useState('Any date')
  const [sort, setSort] = useState(pending ? (highest ? 'Highest debt' : 'Oldest first') : 'Name')
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState(0)
  const villages = [
    'All villages',
    ...new Set(
      v.accounts
        .map((a) => a.p.village)
        .filter(Boolean)
        .sort(),
    ),
  ]
  const list = (pending ? v.pending : v.accounts)
    .filter((a) => {
      if (!match(a, query) || (village !== villages[0] && a.p.village !== village)) return false
      if (pending)
        return (
          (status === 'All' || (status === 'Inactive') === !!a.p.stop) &&
          (when === 'Any date' || a.debt.some((l) => l.state === when))
        )
      if (status === 'Inactive') return !!a.p.stop
      return (
        !a.p.stop &&
        (status === 'All' ||
          a.status === status ||
          (status === 'Upcoming' && a.alerts.some((l) => l.state === 'Tomorrow')))
      )
    })
    .sort(
      sort === 'Highest debt'
        ? byBalance
        : sort === 'Oldest first'
          ? oldest
          : sort === 'Admission date'
            ? (a, b) => b.p.admissionDate.localeCompare(a.p.admissionDate)
            : (a, b) => a.p.name.localeCompare(b.p.name),
    )
  const clear = () => {
    setQuery('')
    setStatus('All')
    setVillage(villages[0])
    setWhen('Any date')
  }
  if (pending && !v.pending.length)
    return (
      <section className="card">
        <h2>All due fees collected</h2>
        <button className="primary" onClick={() => go('collection/history')}>
          Payment history
        </button>
      </section>
    )
  return (
    <>
      <SearchField value={query} set={setQuery} />
      <Choices
        list={
          pending ? ['All', 'Active', 'Inactive'] : ['All', 'Paid', 'Pending', 'Upcoming', 'Inactive']
        }
        value={status}
        set={setStatus}
      />
      <div className="row">
        <b>
          {list.length} student{list.length !== 1 ? 's' : ''}
          {pending ? ' · ' + money(list.reduce((t, a) => t + a.balance, 0)) : ''}
        </b>
        <button className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
          <SlidersHorizontal size={17} />
          {sort}
        </button>
      </div>
      {open && (
        <div className="card filters">
          <Select label="Village" list={villages} value={village} set={setVillage} />
          <Select
            label="Sort by"
            list={
              pending ? ['Oldest first', 'Highest debt'] : ['Name', 'Admission date', 'Highest debt']
            }
            value={sort}
            set={setSort}
          />
          {pending && (
            <Select label="Due" list={['Any date', 'Due today', 'Overdue']} value={when} set={setWhen} />
          )}
          <button className="soft" onClick={clear}>
            Clear filters
          </button>
        </div>
      )}
      {!list.length && (
        <section className="card">
          <h2>{v.accounts.length ? 'No matches' : 'No students yet'}</h2>
          {v.accounts.length ? (
            <button className="soft" onClick={clear}>
              Clear filters
            </button>
          ) : (
            <button className="primary" onClick={() => show({ kind: 'student' })}>
              <Plus />
              Add student
            </button>
          )}
        </section>
      )}
      <div className="directory">
        <div className="stack">
          {list.map((a) => {
            const id = a.p.id
            return (
              <section key={id} className="card">
                <button
                  className="row"
                  onClick={() =>
                    !pending && matchMedia('(min-width:1024px)').matches
                      ? setDetail(id)
                      : go('profile/' + id)
                  }
                >
                  <Identity p={a.p} />
                  <ChevronRight size={19} />
                </button>
                {pending ? (
                  <>
                    <Pair label="Oldest unpaid">{fmt(a.debt[0].due)}</Pair>
                    <Pair label="Total due">{money(a.balance)}</Pair>
                    <details>
                      <summary>
                        {a.debt.length} unpaid month{a.debt.length === 1 ? '' : 's'}
                      </summary>
                      {a.debt.map((l) => (
                        <Pair key={l.n} label={fmt(l.due)}>
                          {money(l.amount)}
                        </Pair>
                      ))}
                    </details>
                    <div className="actions">
                      <button className="soft" onClick={() => show({ kind: 'remind', id, soon: false })}>
                        Remind
                      </button>
                      <button className="primary" onClick={() => show({ kind: 'pay', id })}>
                        Collect
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <small>
                      Admitted {fmt(a.p.admissionDate)} · Next due {fmt(a.next)}
                    </small>
                    <div className="row">
                      <Tag text={a.status} />
                      <b>{money(a.balance)}</b>
                    </div>
                  </>
                )}
              </section>
            )
          })}
        </div>
        {list.length > 0 && (
          <aside className="stack">
            <StudentDetails id={list.find((a) => a.p.id === detail)?.p.id || list[0].p.id} inline />
          </aside>
        )}
      </div>
    </>
  )
}
