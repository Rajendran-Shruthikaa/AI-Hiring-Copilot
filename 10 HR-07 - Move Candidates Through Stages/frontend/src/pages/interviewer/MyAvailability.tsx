// FEATURE HR-07: the interviewer's free times. HR can only book a time that is ticked here.
// Flow: this screen -> /pipeline/my-availability -> stages-and-booking.service.ts
import { useState } from 'react'
import api, { errorMessage } from '../../../../../01 Sprint 1.1 fixes, shared files and app setup/frontend/src/server-connection'
import { useLoad, useToast } from '../../../../../01 Sprint 1.1 fixes, shared files and app setup/frontend/src/shared-components/loading-and-popup-messages'
import { Btn, Hd, Ic, Note, PageError, PageLoading } from '../../../../../01 Sprint 1.1 fixes, shared files and app setup/frontend/src/shared-components/design-building-blocks'

// A time slot
interface Time {
  time: string
  on: boolean
  past: boolean
  booked: boolean
}

// A day
interface Day {
  date: string
  label: string
  day: string
  last_week: string[]
  times: Time[]
}

// What the server sends: one week
interface Week {
  ready: boolean
  this_week: string
  week_start: string
  days: Day[]
}

// A day the interviewer has changed: the new ticks and what was saved before
type Changes = Record<string, { times: string[]; saved: string[] }>

const BOX = { height: 42, justifyContent: 'center', fontWeight: 600 } as const
const LOCKED = { ...BOX, borderColor: '#8a5c61', color: '#dccbcd', background: '#0d0707', cursor: 'default', fontSize: 13 } as const

// Lists the times already ticked for one day
const ticked = (day: Day) => day.times.filter(t => t.on).map(t => t.time)
// Are two lists of times the same?
const same = (a: string[], b: string[]) => [...a].sort().join() === [...b].sort().join()
// Move a date like 2026-12-21 by some days
const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 864e5).toISOString().slice(0, 10)

/** The interviewer ticks the times they are free, in any week. HR can only book those. */
export default function Availability() {
  const toast = useToast()
  const [week, setWeek] = useState<string | undefined>()
  const { data, error, loading, reload } = useLoad<Week>('/pipeline/my-availability', week ? { week } : undefined)
  // Changed days are kept while moving between weeks, so one Save covers them all
  const [edited, setEdited] = useState<Changes>({})
  const [busy, setBusy] = useState(false)

  if (error) return <PageError message={error} onRetry={reload} />
  if (!data) return <PageLoading />

  // The times shown as ticked, including unsaved changes
  const chosen = (day: Day) => edited[day.date]?.times ?? ticked(day)
  const changes = Object.entries(edited).filter(([, e]) => !same(e.times, e.saved))
  const elsewhere = changes.filter(([date]) => !data.days.some(d => d.date === date)).length

  // Keep new ticks for one day
  const keep = (next: Changes, day: Day, times: string[]) => {
    next[day.date] = { times, saved: edited[day.date]?.saved ?? ticked(day) }
  }

  // Tick or untick a time
  const toggle = (day: Day, time: string) => {
    const list = chosen(day)
    const next = { ...edited }
    keep(next, day, list.includes(time) ? list.filter(t => t !== time) : [...list, time])
    setEdited(next)
  }

  // The times ticked on the same weekday one week earlier
  const source = (day: Day) => edited[addDays(day.date, -7)]?.times ?? day.last_week

  // Copy last week's times
  const copy = () => {
    const next = { ...edited }
    data.days.forEach(day => {
      const open = day.times.filter(t => !t.past && !t.booked)
      // Passed and booked times stay as they are.
      const wanted = open.filter(o => source(day).includes(o.time)).map(o => o.time)
      keep(next, day, [...chosen(day).filter(t => !open.some(o => o.time === t)), ...wanted])
    })
    setEdited(next)
  }

  // Save my times
  const save = async () => {
    setBusy(true)
    try {
      const { data: res } = await api.put<{ message: string }>('/pipeline/my-availability', {
        days: changes.map(([date, e]) => ({ date, times: e.times })),
      })
      toast(res.message)
      setEdited(Object.fromEntries(changes.map(([date, e]) => [date, { times: e.times, saved: e.times }])))
      reload()
    } catch (e) {
      toast(errorMessage(e, 'Unable to save your availability'), true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {/* Page heading */}
      <Hd title="My availability" ds="Pick a week, tap the times you can interview, then press Save. HR can only book those times.">
        {/* Button: save my free times */}
        <Btn kind="p" icon="checkCircle" busy={busy} busyLabel="Saving" disabled={!data.ready || !changes.length} why={data.ready ? 'Nothing has changed' : 'Not set up yet'} onClick={() => void save()}>
          Save
        </Btn>
      </Hd>

      {!data.ready && (
        // Note: saving is not ready yet
        <Note tone="a" icon="warning">
          Free times cannot be saved yet. The database step for this page has not been run.
        </Note>
      )}

      {elsewhere > 0 && (
        // Note: another week has unsaved times
        <Note tone="a" icon="warning">
          You have unsaved times in another week. Save keeps them too.
        </Note>
      )}

      <div className="panel">
        <div className="ph">
          {/* Week heading, arrows and date picker */}
          <h3>Week of {data.days[0].day} {data.week_start.slice(0, 4)}</h3>
          <span className="sp" />
          {/* Button: previous week */}
          <Btn sm disabled={data.week_start <= data.this_week} why="Earlier weeks have passed" onClick={() => setWeek(addDays(data.week_start, -7))}>
            <Ic n="chevronLeft" /> Previous
          </Btn>
          {/* Button: next week */}
          <Btn sm onClick={() => setWeek(addDays(data.week_start, 7))}>
            Next <Ic n="chevronRight" />
          </Btn>
          {/* Date box: jump to any week */}
          <input
            type="date"
            className="in"
            aria-label="Go to a week"
            style={{ width: 160 }}
            min={data.this_week}
            max={addDays(data.this_week, 52 * 7 + 4)}
            value={data.week_start}
            onChange={e => e.target.value && setWeek(e.target.value)}
          />
          <span className="s13 t2">45 minutes, Sri Lanka time</span>
          {/* Button: copy last week's times */}
          <Btn sm icon="history" disabled={!data.days.some(d => source(d).length)} why="Nothing was ticked the week before" onClick={copy}>
            Same as last week
          </Btn>
        </div>
        <div className="pb" style={{ opacity: loading ? 0.4 : 1, pointerEvents: loading ? 'none' : undefined }}>
          {/* The five days */}
          <div className="gr" style={{ gridTemplateColumns: 'repeat(5,1fr)', gap: 9, textAlign: 'center' }}>
            {data.days.map(d => (
              <div key={d.date} className="col" style={{ gap: 9 }}>
                <div>
                  <div className="sub">{d.label}</div>
                  <b>{d.day}</b>
                </div>
                {d.times.map(t => {
                  if (t.booked || t.past)
                    return (
                      <div key={t.time} className="dash" style={LOCKED}>
                        {t.booked ? `${t.time} Booked` : 'Passed'}
                      </div>
                    )
                  const on = chosen(d).includes(t.time)
                  return (
                    // Button: one time slot (tick if free)
                    <button
                      key={t.time}
                      type="button"
                      className={on ? 'btn p' : 'in c'}
                      style={on ? { height: 42 } : { ...BOX, borderColor: '#6b474b', color: 'inherit', font: 'inherit', fontWeight: 600 }}
                      aria-pressed={on}
                      aria-label={`${d.label} ${d.day} ${t.time}`}
                      onClick={() => toggle(d, t.time)}
                    >
                      {on ? `✓ ${t.time}` : t.time}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
