import { useState } from 'react'
import { CalendarDays, LockKeyhole, TriangleAlert } from 'lucide-react'
import {
  account,
  anniversary,
  date,
  money,
  norm,
  price,
  rid,
  sid,
  validDate,
  withoutReads,
  type Account,
} from '../utils/feeCalculations'
import { ErrorText, Pair, Sheet, useAction, useApp, useGuard } from './ui'

export function AddStudentModal({ a }: { a?: Account }) {
  const { data, view, day, save, close } = useApp()
  const s = a?.s
  const [name, setName] = useState(s?.name || ''),
    [village, setVillage] = useState(s?.village || ''),
    [admission, setDate] = useState(s?.admission || day)
  const [mode, setMode] = useState<'form' | 'stop' | 'delete'>('form')
  const [stop, setStop] = useState(day),
    [attempt, setAttempt] = useState(false)
  const { run, error, busy } = useAction()
  const [revision, setRevision] = useState(data.revision)
  const dirty =
    name !== (s?.name || '') || village !== (s?.village || '') || admission !== (s?.admission || day)
  useGuard(dirty, busy)
  const locked = !!a?.receipts.length
  const valid = validDate(admission) && admission <= (s?.stop || day)
  const match = data.students.find(
    (x) =>
      x.id !== s?.id &&
      norm(name) === norm(x.name) &&
      norm(village) === norm(x.village) &&
      admission === x.admission,
  )
  const newStudent = {
    ...s,
    id: s?.id || data.nextStudent,
    name: name.trim(),
    village: village.trim(),
    admission,
    revision: (s?.revision || 0) + 1,
  }
  const preview = valid ? account(newStudent, a?.receipts || [], data.rates, day) : undefined
  const updated = s && s.admission !== admission
  const changed = data.revision !== revision
  function submit() {
    setAttempt(true)
    if (!name.trim() || !village.trim() || !valid || changed) return
    run(async () => {
      await save((d) => {
        if (s) {
          if (locked && updated) throw new Error('Admission date is locked.')
          if (updated) d.read = withoutReads(d.read, s.id)
          d.students = d.students.map((x) => (x.id === s.id ? newStudent : x))
        } else {
          newStudent.id = d.nextStudent++
          d.students.push(newStudent)
        }
      }, revision)
      close('student/' + newStudent.id)
    })
  }
  const validStop = s && validDate(stop) && stop >= s.admission && stop <= day
  const blocked = a?.rows.find((c) => c.receipt && c.due > stop)
  const final = validStop ? account({ ...s, stop }, a!.receipts, data.rates, day) : null
  const remove = a && !a.matured.length && !a.receipts.length
  const conflict = changed && (
    <button type="button" className="soft" onClick={() => setRevision(data.revision)}>
      Records changed · Review again
    </button>
  )
  if (mode !== 'form' && s && a)
    return (
      <Sheet title={mode === 'stop' ? 'Deactivate student' : 'Delete student'}>
        <div className="stack">
          <h3>
            {s.name} · {sid(s.id)}
          </h3>
          {mode === 'stop' ? (
            <>
              <label>
                Stop date
                <input
                  type="date"
                  min={s.admission}
                  max={day}
                  value={stop}
                  onChange={(e) => setStop(e.target.value)}
                />
              </label>
              {validStop ? (
                <>
                  <Pair label="Final debt">{money(final!.balance)}</Pair>
                  <p>Includes fees due on the stop date. Earlier debt and receipts stay on file.</p>
                  {blocked && (
                    <ErrorText
                      text={
                        'Review ' +
                        rid(blocked.receipt!.id) +
                        ' first. It covers ' +
                        date(blocked.due) +
                        ' after the stop date.'
                      }
                    />
                  )}
                </>
              ) : (
                <ErrorText text="Choose a valid stop date." />
              )}
            </>
          ) : (
            <p>This permanently removes the student. This ID will never be reused.</p>
          )}
          <ErrorText text={error} />
          {conflict}
          <button
            className="danger"
            disabled={busy || changed || (mode === 'stop' ? !!blocked || !validStop : !remove)}
            onClick={() =>
              run(async () => {
                await save((d) => {
                  if (mode === 'stop')
                    d.students = d.students.map((x) =>
                      x.id === s.id ? { ...s, stop, revision: s.revision + 1 } : x,
                    )
                  else d.students = d.students.filter((x) => x.id !== s.id)
                  d.read = d.read.filter(
                    (k) =>
                      !k.startsWith(s.id + '/') ||
                      (mode === 'stop' && Number(k.split('/')[1]) <= final!.matured.length),
                  )
                }, revision)
                close(mode === 'stop' ? undefined : 'students')
              })
            }
          >
            {mode === 'stop' ? 'Confirm deactivation' : 'Permanently delete ' + sid(s.id)}
          </button>
          <button className="soft" onClick={() => setMode('form')}>
            Cancel
          </button>
        </div>
      </Sheet>
    )
  return (
    <Sheet title={s ? 'Edit student' : 'Add Student'}>
      <form
        className="stack"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <label>
          Student Name
          <input
            placeholder="Full name"
            value={name}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
          />
          {attempt && !name.trim() && <span className="error">Enter a name</span>}
        </label>
        <label>
          Village
          <input
            placeholder="Enter or choose a village"
            list="villages"
            autoComplete="off"
            value={village}
            onChange={(e) => setVillage(e.target.value)}
          />
          {attempt && !village.trim() && <span className="error">Enter a village</span>}
        </label>
        <datalist id="villages">
          {[...new Set(view.accounts.map((x) => x.s.village))].map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
        <label>
          Admission Date
          <input
            type="date"
            value={admission}
            disabled={locked}
            max={s?.stop || day}
            onChange={(e) => setDate(e.target.value)}
          />
          {!valid && <span className="error">Choose a valid admission date</span>}
          {locked && <small>Locked to preserve receipt allocations.</small>}
        </label>
        <label>
          Monthly Fees
          <div className="fixedField">
            <strong>{money(price(data.rates, day))}</strong>
            <small>
              <LockKeyhole size={14} />
              Shared rate
            </small>
          </div>
        </label>
        {preview && (
          <div className="preview">
            <Pair label="First due">
              <CalendarDays size={16} /> {date(anniversary(admission, 1))}
            </Pair>
            <Pair label={preview.matured.length + ' completed months'}>
              {money(preview.balance)} due
            </Pair>
            {updated && (
              <>
                <Pair label="Previous first due">{date(anniversary(s.admission, 1))}</Pair>
                <Pair label="Previous debt">{money(a!.balance)}</Pair>
                <Pair label="Due and upcoming reminders">
                  {a!.debt.length + Number(!!a!.upcoming)} →{' '}
                  {preview.debt.length + Number(!!preview.upcoming)}
                </Pair>
                <small>Read states will reset for this student.</small>
              </>
            )}
          </div>
        )}
        {match && (
          <div className="warning">
            <TriangleAlert size={18} /> Matching student {sid(match.id)}{' '}
            <button
              className="plain"
              type="button"
              onClick={() => {
                if (confirm('Discard this form and view the existing student?'))
                  close('student/' + match.id)
              }}
            >
              View existing
            </button>
          </div>
        )}
        <ErrorText text={error} />
        {conflict}
        <button className="primary" disabled={busy || changed}>
          {busy ? 'Saving…' : match ? 'Add anyway' : s ? 'Save changes' : 'Save Student'}
        </button>
        {s && !s.stop && (
          <button type="button" className="plain red" onClick={() => setMode('stop')}>
            Deactivate student
          </button>
        )}
        {remove && (
          <button type="button" className="plain red" onClick={() => setMode('delete')}>
            Delete student
          </button>
        )}
      </form>
    </Sheet>
  )
}
