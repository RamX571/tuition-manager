import {
  Users,
  Wallet,
  UserRoundClock,
  Clock,
  CalendarDays,
  ArrowUpRight,
  ShieldCheck,
  UserPlus,
  ArchiveRestore,
  Check,
  Bell,
  MessageCircle,
  Copy,
  ChevronRight,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import {
  date,
  money,
  message,
  report,
  sid,
  sum,
  today,
  type Account,
  type Report,
} from '../utils/feeCalculations'
import { Empty, ErrorText, Header, Identity, Select, Sheet, useAction, useApp, useFilter } from './ui'
import { ReceiptRow } from './Collection'

export type Metric = [string, string, LucideIcon, string?]
export function Metrics({ items }: { items: Metric[] }) {
  const { go } = useApp()
  return (
    <section
      aria-label="Summary"
      className={'metrics ' + (items.some(([, v]) => v.length > 10) ? 'large' : '')}
    >
      {items.map(([label, value, Icon, path], i) => {
        const inner = (
          <>
            <div className="between">
              <span className={'tile color' + i}>
                <Icon />
              </span>
              {path && <ArrowUpRight className="arrow" size={18} />}
            </div>
            <strong className="figure">{value}</strong>
            <span className="metricLabel">{label}</span>
          </>
        )
        return path ? (
          <button className="card metric" key={label} onClick={() => go(path, true)}>
            {inner}
          </button>
        ) : (
          <div key={label} className="card metric">
            {inner}
          </div>
        )
      })}
    </section>
  )
}
export function Welcome() {
  const { open, go, data, day } = useApp()
  const fee = [...data.rates].reverse().find((r) => r.start <= day)!.amount
  return (
    <section className="card welcome">
      <img alt="" src={import.meta.env.BASE_URL + 'books.svg'} />
      <div>
        <h2>Add your first student</h2>
        <p>Start tracking fees at {money(fee)} per month.</p>
      </div>
      <div className="actions">
        <button className="primary" onClick={() => open({ kind: 'add' })}>
          <UserPlus size={19} />
          Add student
        </button>
        <button className="plain" onClick={() => go('backup')}>
          <ArchiveRestore size={18} />
          Restore backup
        </button>
      </div>
    </section>
  )
}
function Coverage() {
  const { day, view: v } = useApp()
  const pct = v.scheduled ? (100 * v.covered) / v.scheduled : 0
  return (
    <section className="card coverage">
      <div className="between">
        <div>
          <h3>Monthly fees covered</h3>
          <small>
            <CalendarDays size={15} />
            {date(day, 'month')}
          </small>
        </div>
        {v.scheduled > 0 && <b>{pct.toFixed(1)}%</b>}
      </div>
      <div className="track">
        <div style={{ width: pct + '%' }} />
      </div>
      <small>
        {v.scheduled
          ? money(v.covered) + ' of ' + money(v.scheduled) + ' scheduled'
          : 'No fees scheduled'}
      </small>
    </section>
  )
}
function Tasks({ home = false }: { home?: boolean }) {
  const { view: v, day, go, open, save } = useApp()
  const { busy, run, error } = useAction()
  const groups = home ? ['Overdue', 'Due today', 'Tomorrow'] : ['Due today', 'Tomorrow', 'Earlier']
  let remaining = home ? 3 : Infinity
  const read = (keys: string[]) =>
    run(() =>
      save((d) => {
        d.read = [...new Set([...d.read, ...keys])]
      }),
    )
  const sections = groups.map((group) => {
    const byStudent = new Map<number, Report['alerts']>()
    for (const alert of v.alerts) {
      const due = alert.c.due
      if (group === 'Tomorrow' ? due <= day : group === 'Due today' ? due !== day : due >= day) continue
      const id = alert.a.s.id
      if (!byStudent.has(id)) byStudent.set(id, [])
      byStudent.get(id)!.push(alert)
    }
    const rows = Array.from(byStudent.values()).slice(0, remaining)
    remaining -= rows.length
    if (!rows.length) return null
    return (
      <div key={group}>
        <h3 className="group">
          <span
            className={
              'dot ' + (group === 'Tomorrow' ? 'blue' : group === 'Due today' ? 'amber' : 'rose')
            }
          />
          {group}
        </h3>
        {rows.map((items) => {
          const { a, c } = items[0],
            s = a.s,
            tomorrow = group === 'Tomorrow'
          const unread = items.filter((x) => x.unread)
          return (
            <article className="row" key={s.id}>
              <div className="between">
                <button className="grow left" onClick={() => go('student/' + s.id)}>
                  <Identity s={s} subtitle={date(c.due) + (s.stop ? ' · Inactive' : '')} />
                </button>
                <strong>{money(sum(items.map((x) => x.c)))}</strong>
              </div>
              {items.length > 1 && (
                <details>
                  <summary>{items.length} overdue months</summary>
                  <CycleList a={a} earlier />
                </details>
              )}
              <div className="actions end">
                {!home && unread.length > 0 && (
                  <button
                    className="plain"
                    disabled={busy}
                    onClick={() => read(unread.map((x) => x.key))}
                  >
                    Mark read
                  </button>
                )}
                {!home && !unread.length && (
                  <small>
                    <Check size={16} />
                    Read
                  </small>
                )}
                {(!home || tomorrow) && (
                  <button className="soft" onClick={() => open({ kind: 'remind', id: s.id, tomorrow })}>
                    <MessageCircle size={17} />
                    Remind
                  </button>
                )}
                {!tomorrow && (
                  <button className="soft" onClick={() => open({ kind: 'pay', id: s.id })}>
                    Collect
                    <ChevronRight size={16} />
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </div>
    )
  })
  return (
    <section className="card">
      <div className="between">
        <h2>{home ? 'Reminders' : v.unread + ' unread'}</h2>
        {home ? (
          <button className="plain" onClick={() => go('notifications')}>
            View all <ChevronRight size={16} />
          </button>
        ) : (
          <button
            className="plain"
            disabled={!v.unread || busy}
            onClick={() => read(v.alerts.map((x) => x.key))}
          >
            Mark all as read
          </button>
        )}
      </div>
      <ErrorText text={error} />
      {sections}
      {!v.alerts.length && (
        <Empty title="No active reminders">
          <Bell size={26} />
        </Empty>
      )}
    </section>
  )
}
export function Dashboard() {
  const { view: v, go, data } = useApp()
  return (
    <>
      <Header />
      <div className="stack">
        <Metrics
          items={[
            ['Total Students', String(v.active.length), Users, 'students'],
            ['This Month', money(v.month), Wallet, 'history'],
            ['Pending Students', String(v.pending.length), UserRoundClock, 'pending'],
            ['Pending Amount', money(v.balance), Clock, 'pending/amount'],
          ]}
        />
        <Coverage />
        {!v.accounts.length ? (
          <>
            <Welcome />
            <p className="privacy">
              <ShieldCheck size={18} />
              Records stay in this browser. Anyone using it can view them.
            </p>
          </>
        ) : (
          <div className="split">
            <Tasks home />
            <div className="stack">
              <section className="card">
                <div className="between">
                  <h2>Recent payments</h2>
                  <button className="plain" onClick={() => go('history')}>
                    History
                    <ChevronRight size={16} />
                  </button>
                </div>
                {v.valid.slice(0, 3).map((r) => (
                  <ReceiptRow key={r.id} r={r} compact />
                ))}
                {!v.valid.length && (
                  <Empty title="No payments yet">
                    <button className="soft" onClick={() => go('collection')}>
                      Collect Fees
                    </button>
                  </Empty>
                )}
              </section>
              {Date.now() - Date.parse(data.backup || data.started) > 7 * 86400000 && (
                <button className="card between" onClick={() => go('backup')}>
                  <ArchiveRestore />
                  Time for a weekly backup
                  <ChevronRight />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
export function Notifications() {
  const { data, go } = useApp()
  return (
    <>
      <Header title="Notifications" />
      <div className="stack narrow">
        <Tasks />
        <p>Reminders refresh when you open the app. Alerts while closed are not guaranteed.</p>
        {(!data.settings.due || !data.settings.tomorrow) && (
          <button className="soft" onClick={() => go('settings')}>
            Some alerts are muted · Settings
          </button>
        )}
      </div>
    </>
  )
}
function CycleList({ a, earlier = false }: { a: Account; earlier?: boolean }) {
  return (
    <>
      {a.debt
        .filter((c) => !earlier || c.due < a.day)
        .map((c) => (
          <div className="pair" key={c.n}>
            <span>{date(c.due)}</span>
            <b>{money(c.amount)}</b>
          </div>
        ))}
    </>
  )
}
export function Pending({ amount }: { amount: boolean }) {
  const { view, open, go, day } = useApp()
  const [village, setVillage] = useFilter('pending:village', 'All villages'),
    [state, setState] = useFilter('pending:state', 'Any status'),
    [period, setPeriod] = useFilter('pending:period', 'All dates')
  const rows = view.pending.filter(
    (a) =>
      (village === 'All villages' || a.s.village === village) &&
      (state === 'Any status' || (state === 'Inactive') === !!a.s.stop) &&
      (period === 'All dates' ||
        a.debt.some((c) => (period === 'Due today' ? c.due === day : c.due < day))),
  )
  if (amount) rows.sort((a, b) => b.balance - a.balance || a.s.id - b.s.id)
  return (
    <>
      <Header title="Pending balances" />
      <div className="split">
        <section className="card stack">
          <div>
            <h2>{money(rows.reduce((n, a) => n + a.balance, 0))}</h2>
            <p>
              {rows.length} students · {amount ? 'Highest balance' : 'Oldest unpaid'} first
            </p>
          </div>
          <div className="filters">
            <Select
              label="Village"
              options={['All villages', ...new Set(view.pending.map((a) => a.s.village))]}
              value={village}
              onChange={setVillage}
            />
            <Select
              label="Enrollment"
              options={['Any status', 'Active', 'Inactive']}
              value={state}
              onChange={setState}
            />
            <Select
              label="Due"
              options={['All dates', 'Due today', 'Overdue']}
              value={period}
              onChange={setPeriod}
            />
          </div>
          <button className="soft" onClick={() => go(amount ? 'pending' : 'pending/amount')}>
            {amount ? 'Oldest first' : 'Highest balance first'}
          </button>
        </section>
        <section className="card">
          {rows.map((a) => (
            <div key={a.s.id} className="row">
              <button className="between left full" onClick={() => go('student/' + a.s.id)}>
                <Identity s={a.s} subtitle={(a.s.stop ? 'Inactive · ' : '') + date(a.next?.due)} />
                <strong>{money(a.balance)}</strong>
              </button>
              <details>
                <summary>
                  {a.debt.length} unpaid {a.debt.length === 1 ? 'month' : 'months'}
                </summary>
                <CycleList a={a} />
              </details>
              <div className="actions end">
                <button className="soft" onClick={() => open({ kind: 'remind', id: a.s.id })}>
                  Remind
                </button>
                <button className="primary" onClick={() => open({ kind: 'pay', id: a.s.id })}>
                  Collect
                </button>
              </div>
            </div>
          ))}
          {!rows.length && (
            <Empty title={view.pending.length ? 'No matching balances' : 'All due fees collected'}>
              <button className="soft" onClick={() => go('history')}>
                Payment History
              </button>
            </Empty>
          )}
        </section>
      </div>
    </>
  )
}
export function Reminder({ a, tomorrow = false }: { a: Account; tomorrow?: boolean }) {
  const { data, online, refresh } = useApp()
  const make = (x: Account, settings = data.settings) =>
    message(x, tomorrow, [settings.tuition, settings.teacher].filter(Boolean).join(' · '))
  const draft = make(a)
  const [feedback, set] = useState('')
  async function share(copy = false) {
    try {
      const updated = await refresh()
      const row = report(updated, today()).accounts.find((x) => x.s.id === a.s.id)
      if (!row || make(row, updated.settings) !== draft) {
        set('Balance changed. Check the new message.')
        return
      }
      if (copy) {
        await navigator.clipboard.writeText(draft)
        set('Message copied.')
      } else if (navigator.onLine)
        window.open('https://wa.me/?text=' + encodeURIComponent(draft), '_blank', 'noopener,noreferrer')
    } catch {
      set('Check your records or copy the text manually.')
    }
  }
  return (
    <Sheet title="WhatsApp reminder">
      <div className="stack">
        <h3>
          {a.s.name} · {sid(a.s.id)}
        </h3>
        {draft ? (
          <>
            <div className="preview message">{draft}</div>
            <p>Choose the conversation and press Send in WhatsApp. The balance stays unchanged.</p>
            <button disabled={!online} className="primary" onClick={() => share()}>
              <MessageCircle size={19} />
              {online ? 'Choose WhatsApp contact' : 'WhatsApp needs internet'}
            </button>
            <button className="soft" onClick={() => share(true)}>
              <Copy size={18} />
              Copy message
            </button>
          </>
        ) : (
          <p>No unpaid fee for this reminder.</p>
        )}
        <small role="status">{feedback}</small>
      </div>
    </Sheet>
  )
}
