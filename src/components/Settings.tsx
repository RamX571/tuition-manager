import { useState } from 'react'
import { ArchiveRestore, ChevronRight, Download, CheckCircle2 } from 'lucide-react'
import {
  date,
  money,
  price,
  dayAfter,
  validDate,
  timestamp,
  anniversary,
  elapsed,
} from '../utils/feeCalculations'
import type { Settings as Prefs } from '../types'
import { Header, Pair, Segments, ErrorText, useAction, useApp } from './ui'
import { usePwa } from '../pwa'

function Schedule() {
  const { data, day, save, view, notice } = useApp()
  const [start, setStart] = useState(dayAfter(day)),
    [amount, setAmount] = useState(''),
    [confirm, set] = useState(false)
  const { run, error, busy } = useAction()
  const valid =
    validDate(start) &&
    start > day &&
    !data.rates.some((r) => r.start === start) &&
    /^\d+$/.test(amount) &&
    Number.isSafeInteger(+amount) &&
    +amount > 0
  const next = data.rates.find((r) => r.start > start)
  const affected = valid
    ? view.active
        .flatMap((a) => {
          const s = a.s
          let n = elapsed(s.admission, start)
          while (anniversary(s.admission, n) < start || a.rows[n]?.receipt) n++
          const from = anniversary(s.admission, n)
          return !next || from < next.start ? [{ s, from }] : []
        })
        .sort((a, b) => a.from.localeCompare(b.from))
    : []
  return (
    <section className="card stack">
      <h2>Monthly fees</h2>
      <div>
        {data.rates.map((r, i) => (
          <Pair key={r.start} label={i ? 'From ' + date(r.start) : 'Starting rate'}>
            {money(r.amount)}
          </Pair>
        ))}
      </div>
      <details>
        <summary>Schedule a fee change</summary>
        <div className="stack">
          <p>
            Applies to everyone from the first service period starting on or after this date. Existing
            prepaid fees stay covered.
          </p>
          <label>
            New monthly fee (₹)
            <input
              inputMode="numeric"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value)
                set(false)
              }}
            />
          </label>
          <label>
            Effective date
            <input
              type="date"
              min={dayAfter(day)}
              value={start}
              onChange={(e) => {
                setStart(e.target.value)
                set(false)
              }}
            />
          </label>
          {valid ? (
            <div className="preview">
              <h3>
                {money(+amount)} from {date(start)}
              </h3>
              {affected.length ? (
                <>
                  <small>First affected service starts</small>
                  {affected.slice(0, 5).map(({ s, from }) => (
                    <Pair key={s.id} label={s.name}>
                      {date(from)}
                    </Pair>
                  ))}
                </>
              ) : (
                <p>No current students affected.</p>
              )}
            </div>
          ) : (
            <p>Enter a positive whole number and an unused future date.</p>
          )}
          <ErrorText text={error} />
          <button
            className="soft"
            disabled={!valid || busy}
            onClick={() =>
              confirm
                ? run(async () => {
                    await save((d) => {
                      d.rates.push({ start, amount: +amount })
                      d.rates.sort((a, b) => a.start.localeCompare(b.start))
                    })
                    setAmount('')
                    set(false)
                    notice('Shared fee scheduled.')
                  })
                : set(true)
            }
          >
            {confirm ? 'Confirm shared rate' : 'Review change'}
          </button>
          {confirm && (
            <button className="plain" onClick={() => set(false)}>
              Cancel
            </button>
          )}
        </div>
      </details>
    </section>
  )
}

export function Settings() {
  const { data, day, go, save, notice } = useApp()
  const p = data.settings
  const [teacher, setTeacher] = useState(p.teacher),
    [tuition, setTuition] = useState(p.tuition)
  const { busy, error, run } = useAction()
  const { ready, install, update } = usePwa()
  const change = (values: Partial<Prefs>) =>
    run(() =>
      save((d) => {
        Object.assign(d.settings, values)
      }),
    )
  function toggle(key: 'solid' | 'still' | 'tomorrow' | 'due', label: string) {
    return (
      <label className="toggle">
        <input
          type="checkbox"
          checked={p[key]}
          disabled={busy}
          onChange={() => change({ [key]: !p[key] })}
        />
        {label}
      </label>
    )
  }
  return (
    <>
      <Header title="Settings" />
      <ErrorText text={error} />
      <div className="split">
        <div className="stack">
          <section className="card stack">
            <h2>Tuition details</h2>
            <p>These names appear in your reminder signature.</p>
            <label>
              Tuition name
              <input value={tuition} onChange={(e) => setTuition(e.target.value)} />
            </label>
            <label>
              Teacher name
              <input value={teacher} onChange={(e) => setTeacher(e.target.value)} />
            </label>
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await save((d) => {
                    d.settings.teacher = teacher.trim()
                    d.settings.tuition = tuition.trim()
                  })
                  notice('Signature saved.')
                })
              }
            >
              Save details
            </button>
          </section>
          <Schedule />
          <section className="card stack">
            <h2>Reminders</h2>
            <p>
              In-app only. Muting reminders keeps outstanding fees unchanged. Alerts while closed are not
              guaranteed.
            </p>
            {toggle('tomorrow', 'Tomorrow')}
            {toggle('due', 'Due today and earlier')}
          </section>
        </div>
        <div className="stack">
          <button className="card between left" onClick={() => go('backup')}>
            <ArchiveRestore />
            <div className="grow">
              <h3>Backup & restore</h3>
              <small>Last export · {timestamp(data.backup)}</small>
            </div>
            <ChevronRight />
          </button>
          <section className="card stack">
            <h2>Appearance</h2>
            <Segments
              items={['System', 'Light', 'Dark']}
              value={p.theme}
              onChange={(theme) => change({ theme: theme as Prefs['theme'] })}
            />
            <div className="preview">
              <strong className="figure">{money(price(data.rates, day))}</strong>
              <p>Monthly fees · Sample</p>
            </div>
            {toggle('solid', 'Reduce transparency')}
            {toggle('still', 'Reduce motion')}
          </section>
          <section className="card stack">
            <h2>About this app</h2>
            <small>Tuition Manager 2.0 · Asia/Kolkata</small>
            <p>
              Data stays in this browser on this site. Anyone with access to this unlocked browser can
              read it. Export a backup before changing browsers, clearing data or moving to another
              phone.
            </p>
            <small>
              {ready && <CheckCircle2 size={17} />}
              {ready ? 'Ready offline' : 'Offline files not verified'}
            </small>
            {update && (
              <p className="preview">
                Update ready. Close all Tuition Manager tabs after saving, then reopen.
              </p>
            )}
            {install ? (
              <button className="soft" onClick={install}>
                <Download size={18} />
                Install app
              </button>
            ) : (
              <small>Use your browser’s Install or Add to Home Screen option if available.</small>
            )}
          </section>
        </div>
      </div>
    </>
  )
}
