import { useState } from 'react'
import { Check } from 'lucide-react'
import { account, code, due, fmt, money, now, rate, tidy, valid } from '../utils/feeCalculations'
import { Pair, Sheet, useApp } from './shared'

export function AddStudentModal({ id }: { id?: number }) {
  const { v, data, save, go, close, busy, notify } = useApp()
  const a = v.accounts.find((x) => x.p.id === id),
    p = a?.p
  const [name, setName] = useState(p?.name || '')
  const [village, setVillage] = useState(p?.village || '')
  const [date, setDate] = useState(p?.admissionDate || v.day)
  const [step, setStep] = useState<'edit' | 'delete' | 'stop'>('edit')
  const [tried, setTried] = useState(false)
  const locked = p && (p.stop || data.payments.some((r) => r.studentId === p.id))
  const validDate = valid(date) && date <= v.day
  const duplicate = data.students.find(
    (s) =>
      s.id !== id &&
      tidy(s.name) === tidy(name) &&
      tidy(s.village) === tidy(village) &&
      s.admissionDate === date,
  )
  const values = { name: name.trim(), village: village.trim(), admissionDate: date }
  const preview =
    validDate && !locked
      ? account(
          { ...values, historicalFee: p?.historicalFee, id: 0, createdAt: now() },
          [],
          v.meta,
          v.day,
        )
      : null
  async function submit() {
    setTried(true)
    if (!values.name || !values.village || !validDate) return
    let saved = id
    const result = await save((l) => {
      if (p) {
        const student = l.students.find((s) => s.id === id)!
        Object.assign(student, values, { admissionDate: locked ? p.admissionDate : date })
        if (date !== p.admissionDate) l.meta.read = l.meta.read.filter((k) => !k.startsWith(id + '/'))
      } else {
        saved = ++l.meta.lastId
        l.students.push({ ...values, id: saved, createdAt: now() })
      }
    })
    if (result) {
      if (p) close()
      else go('profile/' + saved)
      notify(p ? 'Student updated' : 'Student saved')
    }
  }
  if (id && !a) return <Sheet title="Student unavailable">Check the directory.</Sheet>
  if (step !== 'edit' && a && p) {
    const remove = step === 'delete'
    const blocked = !remove && a.advance > 0
    return (
      <Sheet title={remove ? 'Delete student?' : 'Deactivate student?'} onBack={() => setStep('edit')}>
        <b>
          {p.name} · {code(p.id)}
        </b>
        {remove ? (
          <p>Permanently remove this accidental record? Its ID will stay retired.</p>
        ) : (
          <>
            <Pair label="Stop date">{fmt(v.day)}</Pair>
            <Pair label="Final debt">{money(a.balance)}</Pair>
            <p>
              {blocked
                ? 'Review prepaid receipt ' +
                  a.prepaid[0].receipt?.receiptNumber +
                  ' before deactivating.'
                : 'Fees through today remain due. No new cycles will be added.'}
            </p>
          </>
        )}
        {!blocked && (
          <button
            className="danger"
            disabled={busy}
            onClick={async () => {
              const result = await save((l) => {
                if (remove) {
                  if (a.balance || locked) throw Error('This record has a payment history or debt.')
                  l.students = l.students.filter((s) => s.id !== id)
                  l.meta.read = l.meta.read.filter((k) => !k.startsWith(id + '/'))
                } else l.students.find((s) => s.id === id)!.stop = v.day
              })
              if (result) {
                if (remove) go('students')
                else close()
              }
            }}
          >
            {remove ? 'Delete ' + code(p.id) : 'Confirm deactivation'}
          </button>
        )}
        <button className="soft" onClick={() => setStep('edit')}>
          Cancel
        </button>
      </Sheet>
    )
  }
  return (
    <Sheet title={p ? 'Edit student' : 'Add Student'}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        noValidate
      >
        <label>
          Student Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            required
          />
        </label>
        {tried && !name.trim() && <small role="alert">Enter a name</small>}
        <label>
          Village
          <input
            list="villages"
            value={village}
            onChange={(e) => setVillage(e.target.value)}
            placeholder="Village name"
            required
          />
        </label>
        <datalist id="villages">
          {Array.from(new Set(data.students.map((s) => s.village))).map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
        {tried && !village.trim() && <small role="alert">Enter a village</small>}
        <label>
          Admission Date
          <input
            type="date"
            value={date}
            max={v.day}
            disabled={!!locked}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        {locked && <small>Date locked to preserve enrollment and payment history.</small>}
        {!validDate && <small role="alert">Choose a valid admission date</small>}
        <Pair label="Monthly Fees">{money(rate(v.meta, v.day))} · Fixed</Pair>
        {preview && (
          <div className="inset">
            <Pair label="First due">{fmt(due(date))}</Pair>
            <Pair label="Completed months">{preview.matured.length}</Pair>
            <Pair label="Amount due">{money(preview.balance)}</Pair>
            {p && a && p.admissionDate !== date && (
              <small>
                Previously due {fmt(due(p.admissionDate))}. Balance was {money(a.balance)}. Active
                reminders change from {a.alerts.length} to {preview.alerts.length}.
              </small>
            )}
          </div>
        )}
        {duplicate && (
          <div className="inset">
            Matching admission found · {code(duplicate.id)}
            <button type="button" className="link" onClick={() => go('profile/' + duplicate.id)}>
              View existing
            </button>
          </div>
        )}
        <button className="primary" disabled={busy}>
          <Check />
          {p ? 'Save changes' : duplicate ? 'Add anyway' : 'Save Student'}
        </button>
      </form>
      {a && !a.p.stop && (
        <>
          <button className="soft" onClick={() => setStep('stop')}>
            Deactivate student
          </button>
          {!locked && !a.balance && (
            <button className="danger" onClick={() => setStep('delete')}>
              Delete accidental record
            </button>
          )}
        </>
      )}
    </Sheet>
  )
}
