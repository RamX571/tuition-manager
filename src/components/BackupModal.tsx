import { useState } from 'react'
import { Download, Upload, ShieldCheck } from 'lucide-react'
import type { Ledger } from '../types'
import { date, money, report, timestamp, today } from '../utils/feeCalculations'
import { empty, migrate, parseBackup, snapshot, type Legacy } from '../db/backup'
import { replaceData } from '../db/database'
import { Header, Pair, ErrorText, useAction, useApp } from './ui'

function download(file: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = 'tuition-manager-' + today() + '.json'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
function Totals({ data, day }: { data: Ledger; day: string }) {
  const view = report(data, day)
  return (
    <div>
      <Pair label="Students">{data.students.length}</Pair>
      <Pair label={'Net receipts (' + data.receipts.length + ')'}>{money(view.total)}</Pair>
      <Pair label="Outstanding">{money(view.balance)}</Pair>
    </div>
  )
}
function LegacyNote() {
  return (
    <p className="warning">
      Older records have no village or stop date. We use “Unspecified” and stop inactive records today.
      Existing rates apply to periods started through today. Future periods use the shared rate. Payments
      without billing months cover the earliest open months in entry order. Review the totals before
      continuing.
    </p>
  )
}
export function LegacyUpgrade({ file }: { file: Legacy }) {
  const { busy, error, run } = useAction()
  const [saved, set] = useState(false)
  const day = today()
  let staged: Ledger | undefined,
    problem = ''
  try {
    staged = migrate(file, day)
  } catch (e) {
    problem = String(e)
  }
  return (
    <main>
      <section className="card stack narrow">
        <h1>Upgrade your records</h1>
        <p>
          Found {file.students.length} students and {file.payments.length} payments from the previous
          version. Save a private copy first. Anyone with the file can read it.
        </p>
        <button
          className="primary"
          onClick={() => {
            download(file)
            set(true)
          }}
        >
          <Download />
          Export original records
        </button>
        <LegacyNote />
        {staged && (
          <>
            <h2>Proposed totals</h2>
            <Totals data={staged} day={day} />
            <details>
              <summary>Review student balances</summary>
              {report(staged, day).accounts.map((a) => (
                <Pair key={a.s.id} label={a.s.name}>
                  {money(a.balance)}
                </Pair>
              ))}
            </details>
            <button
              className="soft"
              disabled={!saved || busy}
              onClick={() =>
                run(async () => {
                  await replaceData(0, staged!)
                  location.reload()
                })
              }
            >
              Confirm upgrade
            </button>
          </>
        )}
        <ErrorText text={error || problem} />
        {!staged && (
          <p>Keep your original file. Correct the indicated section in a copy before importing.</p>
        )}
        {!staged && saved && (
          <label>
            Review corrected backup
            <input
              type="file"
              accept=".json"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f)
                  run(async () => {
                    const candidate = parseBackup(await f.text(), day)
                    const v = report(candidate.data, day)
                    if (
                      confirm(
                        'Replace local records with ' +
                          v.accounts.length +
                          ' students, ' +
                          money(v.total) +
                          ' received and ' +
                          money(v.balance) +
                          ' outstanding?',
                      )
                    ) {
                      await replaceData(0, candidate.data)
                      location.reload()
                    }
                  })
              }}
            />
          </label>
        )}
      </section>
    </main>
  )
}

export function BackupModal() {
  const { data, save, replace, day, notice } = useApp()
  const { busy, error, run } = useAction()
  const [stage, setStage] = useState<ReturnType<typeof parseBackup>>()
  const [confirm, setConfirm] = useState(false),
    [typed, setTyped] = useState('')
  const [exported, setExported] = useState<number>()
  function backup() {
    run(async () => {
      const now = new Date().toISOString()
      download(snapshot({ ...data, backup: now }, now))
      await save((d) => {
        d.backup = now
      })
      setExported(data.revision + 1)
      notice('Export requested. Check your downloads.')
    })
  }
  return (
    <>
      <Header title="Backup & restore" />
      <div className="split">
        <section className="card stack">
          <h2>Local records</h2>
          <Totals data={data} day={day} />
          <p>
            <ShieldCheck size={18} /> Keep a private copy before changing phones or clearing browser
            data. Anyone with the file can read your records.
          </p>
          <button className="primary" disabled={busy} onClick={backup}>
            <Download size={19} />
            Export backup
          </button>
          <small>Last export request · {timestamp(data.backup)}</small>
          <small>Last restore · {timestamp(data.restored)}</small>
          <p>Back up weekly. Verify that your file is saved on the device.</p>
        </section>
        <section className="card stack">
          <h2>
            <Upload size={19} /> Restore backup
          </h2>
          <p>
            Choose a JSON file to compare records as of {date(day)}. Restoring replaces all local
            records.
          </p>
          <input
            aria-label="Choose backup file"
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              setStage(undefined)
              setConfirm(false)
              if (f) run(async () => setStage(parseBackup(await f.text(), day)))
            }}
          />
          <ErrorText text={error} />
          {stage && (
            <>
              <h3>Imported records</h3>
              <small>{timestamp(stage.at)}</small>
              {stage.legacy && <LegacyNote />}
              <Totals data={stage.data} day={day} />
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={confirm}
                  onChange={(e) => setConfirm(e.target.checked)}
                />
                Replace all local records with this backup
              </label>
              <button
                className="danger"
                disabled={!confirm || busy}
                onClick={() =>
                  run(async () => {
                    await replace({ ...stage.data, restored: new Date().toISOString() }, data.revision)
                    setStage(undefined)
                    setConfirm(false)
                    setExported(undefined)
                    notice('Records restored and verified.')
                  })
                }
              >
                Replace local records
              </button>
              <button className="soft" onClick={() => setStage(undefined)}>
                Cancel
              </button>
            </>
          )}
          {!stage && (
            <details>
              <summary className="red">Reset data</summary>
              {exported !== data.revision ? (
                <p>Export a current backup first.</p>
              ) : (
                <div className="stack">
                  <p>All students, receipts and settings will be erased from this browser.</p>
                  <label>
                    Type RESET to confirm
                    <input value={typed} onChange={(e) => setTyped(e.target.value)} />
                  </label>
                  <button
                    className="danger"
                    disabled={busy || typed !== 'RESET'}
                    onClick={() =>
                      run(async () => {
                        await replace(empty(day), data.revision)
                        setTyped('')
                        notice('Local records reset.')
                      })
                    }
                  >
                    Reset data
                  </button>
                </div>
              )}
            </details>
          )}
        </section>
      </div>
    </>
  )
}
