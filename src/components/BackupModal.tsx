import { useEffect, useState } from 'react'
import { DatabaseBackup, Download, Upload } from 'lucide-react'
import { parseBackup, snapshot } from '../db/backup'
import {
  due,
  fmt,
  fresh,
  money,
  monthGap,
  now,
  offset,
  overview,
  rate,
  timestamp,
  valid,
} from '../utils/feeCalculations'
import type { Ledger, Settings as Preferences } from '../types'
import { Choices, Pair, Sheet, useApp } from './shared'

interface InstallPrompt extends Event {
  prompt: () => Promise<void>
}
function Installation() {
  const [prompt, setPrompt] = useState<InstallPrompt>()
  const [offline, setOffline] = useState(false)
  const [update, setUpdate] = useState<ServiceWorker>()
  useEffect(() => {
    const handle = (e: Event) => {
      e.preventDefault()
      setPrompt(e as InstallPrompt)
    }
    window.addEventListener('beforeinstallprompt', handle)
    if ('serviceWorker' in navigator)
      navigator.serviceWorker.ready.then((reg) => {
        setOffline(!!reg.active)
        const waiting = () => {
          if (reg.waiting) setUpdate(reg.waiting)
        }
        waiting()
        reg.addEventListener('updatefound', () =>
          reg.installing?.addEventListener('statechange', waiting),
        )
      })
    return () => window.removeEventListener('beforeinstallprompt', handle)
  }, [])
  return (
    <>
      <Pair label="Offline access">{offline ? 'Ready' : 'Not ready'}</Pair>
      {prompt ? (
        <button
          className="soft"
          onClick={async () => {
            await prompt.prompt()
            setPrompt(undefined)
          }}
        >
          Install app
        </button>
      ) : (
        <small>Use your browser’s Install or Add to Home Screen option where supported.</small>
      )}
      {update && (
        <button
          className="soft"
          onClick={() => {
            navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
              once: true,
            })
            update.postMessage('activate')
          }}
        >
          Update ready · Reload
        </button>
      )}
    </>
  )
}

export function Settings() {
  const { v, go, show, save, busy } = useApp()
  const s = v.meta.settings
  const change = (patch: Partial<Preferences>) =>
    save((l) => {
      Object.assign(l.meta.settings, patch)
    })
  const toggle = (key: 'solid' | 'still' | 'tomorrow' | 'today', label: string) => (
    <button
      className="row switch"
      disabled={busy}
      role="switch"
      aria-checked={s[key]}
      onClick={() => change({ [key]: !s[key] })}
    >
      {label}
      <span />
    </button>
  )
  return (
    <div className="columns">
      <div className="stack">
        <section className="card">
          <h2>Tuition</h2>
          <Pair label="Tuition name">{s.tuition || 'Not set'}</Pair>
          <Pair label="Teacher">{s.teacher || 'Not set'}</Pair>
          <button className="link" onClick={() => show({ kind: 'signature' })}>
            Edit signature
          </button>
          <Pair label="Monthly fee">{money(rate(v.meta, v.day))}</Pair>
          {v.meta.schedule.map((r) => (
            <Pair key={r.start} label={'From ' + fmt(r.start)}>
              {money(r.rate)}
            </Pair>
          ))}
          <button className="soft" onClick={() => show({ kind: 'rate' })}>
            Schedule fee change
          </button>
        </section>
        <section className="card">
          <h2>Appearance</h2>
          <Choices
            list={['System', 'Light', 'Dark']}
            value={s.theme}
            set={(x) => change({ theme: x as Preferences['theme'] })}
          />
          <div className="inset">
            <small>This Month</small>
            <h2>{money(v.month)}</h2>
          </div>
          {toggle('solid', 'Reduce transparency')}
          {toggle('still', 'Reduce motion')}
        </section>
      </div>
      <div className="stack">
        <section className="card">
          <h2>In-app reminders</h2>
          {toggle('tomorrow', 'Tomorrow')}
          {toggle('today', 'Due today')}
          <p>
            Muting reminders keeps fees due. Check the app daily. Alerts may be missed while it’s closed.
          </p>
        </section>
        <section className="card">
          <h2>Local data</h2>
          <p>
            Records stay in this browser. Anyone with access to it can read them. Keep a private backup
            before clearing site data or changing devices.
          </p>
          <Pair label="Last export">{timestamp(v.meta.backup)}</Pair>
          <button className="primary" onClick={() => go('backup')}>
            <DatabaseBackup />
            Backup and restore
          </button>
          <button className="danger" onClick={() => show({ kind: 'reset' })}>
            Reset data
          </button>
        </section>
        <section className="card">
          <h2>Tuition Manager</h2>
          <small>Version 2.0 · Asia/Kolkata</small>
          <Installation />
        </section>
      </div>
    </div>
  )
}

export function Signature() {
  const { v, close, save, busy } = useApp()
  const [teacher, setTeacher] = useState(v.meta.settings.teacher)
  const [tuition, setTuition] = useState(v.meta.settings.tuition)
  return (
    <Sheet title="Message signature">
      <label>
        Tuition name
        <input value={tuition} onChange={(e) => setTuition(e.target.value)} />
      </label>
      <label>
        Teacher label
        <input value={teacher} onChange={(e) => setTeacher(e.target.value)} />
      </label>
      <button
        className="primary"
        disabled={busy}
        onClick={async () => {
          if (
            await save((l) => {
              l.meta.settings.teacher = teacher.trim()
              l.meta.settings.tuition = tuition.trim()
            })
          )
            close()
        }}
      >
        Save signature
      </button>
    </Sheet>
  )
}

export function RateForm() {
  const { v, save, close, busy } = useApp()
  const [amount, setAmount] = useState(String(rate(v.meta, v.day)))
  const [start, setStart] = useState(offset(v.day, 1))
  const ok =
    valid(start) &&
    start > v.day &&
    !v.meta.schedule.some((s) => s.start === start) &&
    /^\d+$/.test(amount) &&
    Number.isSafeInteger(+amount) &&
    +amount > 0
  const starts = ok
    ? v.accounts
        .filter((a) => !a.p.stop)
        .map((a) => {
          let n = monthGap(a.p.admissionDate, start)
          if (due(a.p.admissionDate, n) < start) n++
          while (a.prepaid.some((l) => l.n === n + 1)) n++
          return { p: a.p, date: due(a.p.admissionDate, n) }
        })
        .filter((s) => !v.meta.schedule.some((r) => r.start > start && r.start <= s.date))
        .sort((a, b) => a.date.localeCompare(b.date))
    : []
  return (
    <Sheet title="Shared monthly fee">
      <label>
        Monthly fee (₹)
        <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <label>
        Effective date
        <input
          type="date"
          min={offset(v.day, 1)}
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
      </label>
      <p>
        The new price applies to service periods starting on or after this date. Existing debt and
        prepaid months keep their prices.
      </p>
      {ok ? (
        <>
          <h3>First affected service starts</h3>
          {starts.slice(0, 5).map((x) => (
            <Pair key={x.p.id} label={x.p.name}>
              {fmt(x.date)}
            </Pair>
          ))}
          {!starts.length && <p>No current student affected.</p>}
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              if (
                await save((l) => {
                  l.meta.schedule.push({ start, rate: +amount })
                  l.meta.schedule.sort((a, b) => a.start.localeCompare(b.start))
                })
              )
                close()
            }}
          >
            Confirm {money(+amount)} per month
          </button>
        </>
      ) : (
        <p role="alert">Choose a positive whole amount and an unused future date.</p>
      )}
    </Sheet>
  )
}

function Export({ done }: { done?: () => void }) {
  const { data, v, save, busy, notify } = useApp()
  async function download() {
    const url = URL.createObjectURL(new Blob([snapshot(data)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'tuition-manager-' + v.day + '.json'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 30000)
    if (
      await save((l) => {
        l.meta.backup = now()
      })
    ) {
      done?.()
      notify('Export requested. Check your downloads.')
    }
  }
  return (
    <button className="soft" disabled={busy} onClick={download}>
      <Download />
      Back up current records
    </button>
  )
}
export function Backup() {
  const { v, show } = useApp()
  const [error, setError] = useState('')
  return (
    <>
      <section className="card">
        <h2>Export backup</h2>
        <Pair label="Students">{v.accounts.length}</Pair>
        <Pair label="Receipts">{v.payments.length}</Pair>
        <Pair label="Last export">{timestamp(v.meta.backup)}</Pair>
        <p>
          Back up weekly. Anyone with the JSON file can read these records. Store it privately and check
          that the download finished.
        </p>
        <Export />
      </section>
      <section className="card">
        <h2>Restore backup</h2>
        <Pair label="Last restore">{timestamp(v.meta.restored)}</Pair>
        <p>Choose a file to check it and compare totals before replacing local records.</p>
        <label className="primary upload">
          <Upload />
          Choose backup
          <input
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              setError('')
              try {
                show({ kind: 'restore', data: parseBackup(await file.text(), v.day) })
              } catch (err) {
                setError(
                  (err instanceof Error && err.message.startsWith('Invalid backup')
                    ? err.message
                    : 'Invalid backup file.') + ' No records changed.',
                )
              }
            }}
          />
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </section>
    </>
  )
}

export function Replace({ next }: { next?: Ledger }) {
  const { v, save, busy, go, notify } = useApp()
  const [confirm, setConfirm] = useState(false)
  const [saved, setSaved] = useState(false)
  const [word, setWord] = useState('')
  const imported = next && overview(next, v.day)
  async function replace() {
    const result = await save((l) => {
      if (next) Object.assign(l, structuredClone(next))
      else Object.assign(l, { students: [], payments: [], meta: fresh() })
      if (next) l.meta.restored = now()
    })
    if (result) {
      go('home')
      notify(next ? 'Backup restored' : 'Records reset')
    }
  }
  const row = (label: string, x: string | number, y: string | number) => (
    <div className="compare">
      <span>{label}</span>
      <b>{x}</b>
      <b>{y}</b>
    </div>
  )
  return (
    <Sheet title={next ? 'Review backup' : 'Reset data'}>
      {imported && (
        <>
          <p>Both totals use {fmt(v.day)}.</p>
          {row('', 'Current', 'Backup')}
          {row('Students', v.accounts.length, imported.accounts.length)}
          {row('Received', money(v.all), money(imported.all))}
          {row('Due', money(v.balance), money(imported.balance))}
        </>
      )}
      <p>
        {next
          ? 'Restoring replaces the full list. Records will not be merged.'
          : 'Export your records and verify the backup before resetting. All local data will be removed.'}
      </p>
      <Export done={() => setSaved(true)} />
      {next ? (
        confirm ? (
          <>
            <b>Overwrite all current records?</b>
            <button className="danger" disabled={busy} onClick={replace}>
              Replace local records
            </button>
          </>
        ) : (
          <button className="primary" disabled={busy} onClick={() => setConfirm(true)}>
            Review replacement
          </button>
        )
      ) : (
        <>
          <label>
            Type RESET
            <input disabled={!saved} value={word} onChange={(e) => setWord(e.target.value)} />
          </label>
          <button className="danger" disabled={busy || !saved || word !== 'RESET'} onClick={replace}>
            Reset data
          </button>
        </>
      )}
    </Sheet>
  )
}
