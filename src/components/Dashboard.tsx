import { ChevronRight, DatabaseBackup, Plus, Wallet } from 'lucide-react'
import { Identity, PaymentRow, Stats, Tag, useApp } from './shared'
import { fmt, money, rate, sum, type Overview } from '../utils/feeCalculations'

function grouped(v: Overview, inbox: boolean) {
  const order = inbox ? ['Due today', 'Tomorrow', 'Overdue'] : ['Overdue', 'Due today', 'Tomorrow']
  return order.flatMap((state) => {
    const items = v.alerts
      .filter((x) => x.l.state === state)
      .sort((a, b) => a.l.due.localeCompare(b.l.due) || a.a.p.id - b.a.p.id)
    return [...new Set(items.map((x) => x.a))].map((a) => ({
      state,
      a,
      lines: items.filter((x) => x.a === a).map((x) => x.l),
    }))
  })
}

export function Reminders({ inbox = false }: { inbox?: boolean }) {
  const { v, go, show, save } = useApp()
  const groups = grouped(v, inbox)
  return (
    <section className="card list">
      <div className="row">
        <h2>{inbox ? 'Fee reminders' : 'Reminders'}</h2>
        {inbox ? (
          v.unread > 0 && (
            <button
              className="link"
              onClick={() =>
                save((l) => {
                  l.meta.read = [...new Set([...l.meta.read, ...v.alerts.map((x) => x.l.key)])]
                })
              }
            >
              Mark all as read
            </button>
          )
        ) : (
          <button className="link" onClick={() => go('notifications')}>
            View all <ChevronRight size={17} />
          </button>
        )}
      </div>
      {inbox && (
        <p>
          Alerts appear here one day before a fee is due and on the due date. Delivery while the app is
          closed isn’t guaranteed.
        </p>
      )}
      {!groups.length && (
        <p>{v.pending.length ? 'Reminders are muted in Settings.' : 'No active reminders.'}</p>
      )}
      {groups.slice(0, inbox ? undefined : 3).map(({ state, a, lines }, i) => {
        const soon = state === 'Tomorrow',
          id = a.p.id
        return (
          <div key={state + id} className="alert">
            {inbox && groups[i - 1]?.state !== state && (
              <h3>{state === 'Overdue' ? 'Earlier' : state}</h3>
            )}
            <div className="row">
              <Tag text={state} />
              <small>
                {fmt(lines[0].due)}
                {lines.length > 1 ? ' – ' + fmt(lines[lines.length - 1].due) : ''}
              </small>
            </div>
            <div className="row task">
              <button className="grow" onClick={() => go('profile/' + id)}>
                <Identity p={a.p} short={!inbox} />
              </button>
              <div className={sum(lines) >= 10000 ? 'task-actions large' : 'task-actions'}>
                <b>{money(sum(lines))}</b>
                <button
                  className="mini"
                  onClick={() => show(soon ? { kind: 'remind', id, soon } : { kind: 'pay', id })}
                >
                  {soon ? 'Remind' : 'Collect'}
                </button>
              </div>
            </div>
            {inbox && (
              <>
                <div className="row">
                  {lines.some((l) => !v.meta.read.includes(l.key)) ? (
                    <button
                      className="link"
                      onClick={() =>
                        save((l) => {
                          l.meta.read = [...new Set([...l.meta.read, ...lines.map((x) => x.key)])]
                        })
                      }
                    >
                      Mark as read
                    </button>
                  ) : (
                    <small>Read</small>
                  )}
                  {!soon && (
                    <button className="link" onClick={() => show({ kind: 'remind', id, soon: false })}>
                      Remind
                    </button>
                  )}
                </div>
                {lines.length > 1 && (
                  <details>
                    <summary>{lines.length} months</summary>
                    {lines.map((l) => (
                      <p key={l.n}>
                        {fmt(l.due)} · {money(l.amount)}
                      </p>
                    ))}
                  </details>
                )}
              </>
            )}
          </div>
        )
      })}
    </section>
  )
}
export function Dashboard() {
  const { v, go, show, data } = useApp()
  const ratio = v.scheduled ? ((100 * v.covered) / v.scheduled).toFixed(1) : '0'
  const recent = v.payments.filter((r) => !r.reversal).slice(0, 3)
  const legacy = v.payments.some((r) => !r.reversal && !r.lines.length)
  return (
    <>
      <Stats
        items={[
          ['Total Students', String(v.count), () => go('students/active')],
          ['This Month', money(v.month), () => go('collection/month')],
          ['Pending Students', String(v.pending.length), () => go('pending/oldest')],
          ['Pending Amount', money(v.balance), () => go('pending/highest')],
        ]}
      />
      <section className="card progress">
        <img src={import.meta.env.BASE_URL + 'school.svg'} alt="" />
        <div>
          <small>{fmt(v.day, 'month')}</small>
          <h2>Monthly fees covered</h2>
          {v.scheduled ? (
            <>
              <div
                className="track"
                role="progressbar"
                aria-label="Monthly fees covered"
                aria-valuenow={Number(ratio)}
              >
                <div style={{ width: ratio + '%' }} />
              </div>
              <div className="coverage">
                <b>{ratio}%</b>
                <small>
                  {money(v.covered)} of {money(v.scheduled)}
                </small>
              </div>
            </>
          ) : (
            <p>No fees scheduled</p>
          )}
        </div>
      </section>
      {legacy && (
        <section className="card">
          <h2>Earlier payments need review</h2>
          <p>
            Some old receipts have no clear monthly allocation. They count toward cash received but
            cannot clear a fee until corrected.
          </p>
          <button className="soft" onClick={() => go('collection/review')}>
            Review receipts
          </button>
        </section>
      )}
      {!data.students.length ? (
        <section className="card welcome">
          <h2>Start your student list</h2>
          <p>
            Monthly fees start at {money(rate(v.meta, v.day))}. The first payment is due one month after
            admission.
          </p>
          <div className="actions">
            <button className="primary" onClick={() => show({ kind: 'student' })}>
              <Plus />
              Add your first student
            </button>
            <button className="soft" onClick={() => go('backup')}>
              <DatabaseBackup />
              Restore backup
            </button>
          </div>
          <small>
            Records stay in this browser. Anyone with access to it can read them. Keep a private backup
            before clearing data or changing devices.
          </small>
        </section>
      ) : (
        <div className="columns">
          <Reminders />
          <section className="card list">
            <div className="row">
              <h2>Recent payments</h2>
              <button className="link" onClick={() => go('collection/history')}>
                History <ChevronRight size={17} />
              </button>
            </div>
            {recent.map((r) => (
              <PaymentRow key={r.id} r={r} short />
            ))}
            {!recent.length && <p>No payments recorded.</p>}
            <button className="soft" onClick={() => go('collection/collect')}>
              <Wallet />
              Collect Fees
            </button>
          </section>
        </div>
      )}
    </>
  )
}
