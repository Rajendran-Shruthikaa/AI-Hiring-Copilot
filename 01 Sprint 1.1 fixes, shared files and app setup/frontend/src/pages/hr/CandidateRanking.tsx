// FEATURE HR-04: RANKING and shortlist screen
// Flow: this screen -> /intake/... -> candidate-ranking.service.ts
import { useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import api, { errorMessage } from '../../server-connection'
import { CONSENT_SOURCES } from '../../../../../03 HR-11 - Record Candidate Consent for AI Use/frontend/src/helpers/consent-choices'
import type { PositionSummary } from '../../helpers/shared-data-types'
import { useLoad, useSync, useToast } from '../../shared-components/loading-and-popup-messages'
import { Bar, Bl, Btn, CheckLine, Chip, Ck, Dialog, Field, Hd, Ic, Input, Meter, Note, PageError, PageLoading, Seg, Tag } from '../../shared-components/design-building-blocks'

// A ranked candidate
interface Candidate {
  application_id: string
  rank: number
  code: string
  score: number
  must: string[]
  nice: string[]
  flags: string[]
  evidence: string | null
  hidden_text: boolean
  list_version: number | null
  document_id: string | null
  stage: string
  stage_label: string
  can_shortlist: boolean
  needs_consent?: boolean
}

// The ranking data
interface RankingData {
  position: { id: string; title: string; status: string; requirements_version: number }
  total_scored: number
  processing: number
  attention: number
  candidates: Candidate[]
}

type Filter = 'all' | 'top' | 'flagged' | 'rescore'

// Turns skill strengths into the little coloured bars
const meter = (list: string[]) => list.map(s => (s === 'strong' || s === 'met' ? 'y' : s === 'partial' ? 'h' : ''))

/** /hr/rankings: open the ranking of the newest open position. */
export function RankingIndex() {
  const { data, error } = useLoad<PositionSummary[]>('/positions')
  if (error) return <PageError message={error} />
  if (!data) return <PageLoading />
  const pick = data.find(p => p.status === 'approved' && p.is_owner && p.cv_count > 0) ?? data.find(p => p.is_owner) ?? data[0]
  if (!pick)
    return (
      <>
        {/* Shown when there are no positions */}
        <Hd title="Rankings" ds="Create a position to start ranking CVs." />
        <div>
          {/* Button: create a new position */}
          <Btn kind="p" icon="plus" to="/hr/positions/new">
            New position
          </Btn>
        </div>
      </>
    )
  return <Navigate to={`/hr/positions/${pick.id}/ranking`} replace />
}

// Empty-state picture
function EmptyCards() {
  // One card in the picture
  const card = (left: number, top: number, rot: number, delay: number) => (
    <div
      className="float"
      style={{
        position: 'absolute',
        width: 132,
        height: 104,
        borderRadius: 12,
        border: '1px solid rgba(255,255,255,.15)',
        background: '#2d1a1c',
        padding: '17px 15px',
        boxShadow: '0 10px 24px rgba(0,0,0,.5)',
        left,
        top,
        transform: `rotate(${rot}deg)`,
        ['--r' as string]: `${rot}deg`,
        animationDelay: `${delay}s`,
      }}
    >
      <div style={{ height: 9, width: '60%', borderRadius: 5, background: '#d8323b', marginBottom: 9 }} />
      {[90, 78, 84].map(w => (
        <div key={w} className="shim" style={{ height: 6, width: `${w}%`, borderRadius: 5, background: '#94686d', marginBottom: 9 }} />
      ))}
    </div>
  )
  return (
    <div style={{ position: 'relative', width: 230, height: 140, marginBottom: 20 }}>
      {card(18, 2, -8, 0)}
      {card(46, 12, -1, -2)}
      {card(74, 20, 7, -4)}
      <span className="tile red" style={{ position: 'absolute', right: 12, bottom: -6, width: 42, height: 42, fontSize: 21, boxShadow: '0 0 22px rgba(240,47,66,.45),inset 0 0 0 1px rgba(255,90,108,.5)' }}>
        <Ic n="lock" />
      </span>
    </div>
  )
}

// RANKING SCREEN
export default function Ranking() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const { data: position } = useLoad<PositionSummary>(`/positions/${id}`)
  const approved = position?.status === 'approved'
  const { data, error, loading, reload } = useLoad<RankingData>(approved ? `/intake/positions/${id}/ranking` : null)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [confirm, setConfirm] = useState(false)
  const [reason, setReason] = useState('')
  // Asked only when someone ticked has no consent on record.
  const [consentSource, setConsentSource] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [rescoring, setRescoring] = useState(false)
  const [removing, setRemoving] = useState<Candidate | null>(null)
  const shortlistPanel = useRef<HTMLDivElement>(null)
  const filter = (params.get('filter') as Filter) || 'all'

  useSync(id, () => setSel(new Set()))

  const list = useMemo(() => data?.candidates ?? [], [data])
  const counts = {
    all: list.length,
    top: list.filter(c => c.score >= 80).length,
    flagged: list.filter(c => c.hidden_text).length,
    rescore: list.filter(c => c.flags.includes('outdated_score')).length,
  }
  const rows = list.filter(c => filter === 'all' || (filter === 'top' ? c.score >= 80 : filter === 'flagged' ? c.hidden_text : c.flags.includes('outdated_score')))
  const picked = list.filter(c => c.can_shortlist && sel.has(c.application_id))
  const waiting = picked.filter(c => c.needs_consent)

  // Tick or untick a candidate
  const toggle = (c: Candidate) => {
    if (!c.can_shortlist) return
    // Update the ticked list
    setSel(s => {
      const n = new Set(s)
      if (n.has(c.application_id)) n.delete(c.application_id)
      else n.add(c.application_id)
      return n
    })
  }

  // Open one candidate
  const open = (c: Candidate) => navigate(c.hidden_text && c.flags.includes('hidden_text') ? `/hr/candidates/${c.application_id}/hidden-text` : `/hr/candidates/${c.application_id}/evidence`)

  // HR-13: re-scoring only happens when HR asks for it.
  const rescore = async () => {
    setRescoring(true)
    try {
      // USES AI (HR-13): reads and scores the CVs again.
      const { data: r } = await api.post<{ message: string; count: number }>(`/intake/positions/${id}/rescore`)
      toast(r.message)
      if (r.count) navigate(`/hr/progress?position=${id}`)
      else reload()
    } catch (err) {
      toast(errorMessage(err, 'Unable to re-score the CVs'), true)
    } finally {
      setRescoring(false)
    }
  }

  // Download as CSV
  const exportCsv = () => {
    const head = ['Rank', 'Candidate', 'Score', 'Must have met', 'Nice to have met', 'Strongest evidence', 'List version', 'Stage']
    const lines = rows.map(c => [c.rank, c.code, c.score, c.must.filter(s => s !== 'missing').length + '/' + c.must.length, c.nice.filter(s => s !== 'missing').length + '/' + c.nice.length, c.evidence ?? '', c.list_version ? `v${c.list_version}` : '', c.stage_label])
    const csv = [head, ...lines].map(l => l.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `ranking-${(data?.position.title ?? 'position').toLowerCase().replace(/\W+/g, '-')}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast('Ranking exported')
  }

  // Shortlist the ticked candidates
  const shortlist = async () => {
    setBusy(true)
    try {
      if (waiting.length) {
        await api.post('/intake/consent/confirm', { items: waiting.map(c => ({ application_id: c.application_id, source: consentSource })) })
      }
      const { data: res } = await api.post<{ message: string; moved: string[]; skipped: { reason: string }[] }>(`/intake/positions/${id}/shortlist`, {
        application_ids: picked.map(c => c.application_id),
        reason: reason.trim() || undefined,
      })
      setConfirm(false)
      setSel(new Set())
      setReason('')
      toast(res.skipped.length ? `${res.message}. ${res.skipped[0].reason}` : `${res.moved.length} added to your shortlist below. Book their interview next.`, !!res.skipped.length && !res.moved.length)
      reload()
      // Show where they went.
      setTimeout(() => shortlistPanel.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 500)
    } catch (err) {
      toast(errorMessage(err, 'Unable to shortlist'), true)
      reload()
    } finally {
      setBusy(false)
    }
  }

  // Remove from the shortlist
  const remove = async () => {
    if (!removing) return
    setBusy(true)
    try {
      await api.post(`/intake/positions/${id}/unshortlist`, { application_id: removing.application_id })
      toast(`${removing.code} is back in “Pick from these”`)
      setRemoving(null)
      reload()
    } catch (err) {
      toast(errorMessage(err, 'Unable to remove them'), true)
    } finally {
      setBusy(false)
    }
  }

  if (!position) return <PageLoading />

  const place = [position.department, position.location].filter(Boolean).join(', ')

  // Screen 11: the skills list is not approved, so nothing can be ranked.
  if (!approved || (data && !list.length && !data.processing)) {
    const locked = !approved
    return (
      <>
        {/* Heading when there are no CVs yet */}
        <Hd
          back={{ label: 'Positions', to: '/hr/positions' }}
          title={position.title}
          ds={
            <span className="row" style={{ marginTop: 4 }}>
              {place}
              {place && ' · '}
              {locked ? <Chip tone="a">Skills list waiting for approval</Chip> : <Chip tone="g">Skills list v{position.requirements_version} approved</Chip>}
            </span>
          }
        />
        {/* "No CVs to rank yet" box */}
        <div className="panel" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
          <EmptyCards />
          <div style={{ fontSize: 21, fontWeight: 700 }}>No CVs to rank yet</div>
          <div className="t2" style={{ width: 430, margin: '7px 0 18px' }}>
            {locked
              ? 'CVs can be uploaded once the skills list is approved. That way every candidate is scored against the same list.'
              : 'The skills list is approved. Upload CVs, and they are ranked here as soon as they are read.'}
          </div>
          <div className="row">
            {locked ? (
              <>
                {/* Buttons: check skills list; upload is locked until approval */}
                <Btn kind="p" icon="checklist" to={`/hr/positions/${id}/skills`}>
                  Check the skills list
                </Btn>
                {/* Button: upload CVs */}
                <Btn icon="lock" disabled why="Approve the skills list first">
                  Upload CVs
                </Btn>
              </>
            ) : (
              // Button: upload CVs
              <Btn kind="p" icon="upload" to={`/hr/upload?position=${id}`}>
                Upload CVs
              </Btn>
            )}
          </div>
          {locked && (
            <div className="row sub" style={{ marginTop: 17, gap: 6 }}>
              <Ic n="info" />
              Upload unlocks as soon as the list is approved.
            </div>
          )}
        </div>
      </>
    )
  }

  if (loading && !data) return <PageLoading />
  if (error || !data) return <PageError message={error ?? 'Unable to load the ranking'} onRetry={reload} />

  // The three places a candidate can be, in the order HR works through them.
  const toPick = rows.filter(c => c.can_shortlist)
  const chosen = rows.filter(c => c.stage === 'shortlisted')
  const later = rows.filter(c => !c.can_shortlist && c.stage !== 'shortlisted')
  // Write "1 candidate" or "2 candidates"
  const many = (n: number) => `${n} candidate${n === 1 ? '' : 's'}`
  const cell = { height: 52 }

  // Candidate cell
  const person = (c: Candidate) => (
    <div className="row">
      <Bl size={26} />
      <b>{c.code}</b>
    </div>
  )
  // Score cell
  const score = (c: Candidate) => (
    <div className="row">
      <b style={{ width: 20 }}>{c.score}</b>
      <span style={{ width: 80, display: 'flex' }}>
        <Bar value={c.score} thin />
      </span>
    </div>
  )
  // Section heading
  const heading = (title: string, count: number, help: string) => (
    <div className="row" style={{ padding: '13px 18px', gap: 12 }}>
      <b style={{ fontSize: 16.5 }}>{title}</b>
      <Tag>{count}</Tag>
      <span className="s13 t2">{help}</span>
    </div>
  )

  return (
    <>
      {/* Page heading and buttons */}
      <Hd
        back={{ label: position.title, to: `/hr/positions/${id}/details` }}
        title="Ranking"
        ds={`${data.total_scored} CVs scored against skills list v${data.position.requirements_version}. Best match first. Names are hidden.${data.processing ? ` ${data.processing} still being read.` : ''}`}
      >
        {/* Button: export the ranking */}
        <Btn icon="download" onClick={exportCsv}>
          Export
        </Btn>
      </Hd>
      {counts.rescore > 0 && (
        // Note: some scores are out of date
        <Note tone="a" icon="refresh">
          <b>This ranking is out of date.</b> {counts.rescore} score{counts.rescore === 1 ? ' was' : 's were'} made with an older skills list. Nothing changes until you re-score.{' '}
          {/* Button: score those CVs again */}
          <Btn sm busy={rescoring} busyLabel="Starting" onClick={() => void rescore()}>
            Re-score CVs
          </Btn>
        </Note>
      )}
      {/* Note: how the ranking works */}
      <Note tone="b" icon="info">
        <b>How it works:</b> tick the people you want, press <b>Shortlist</b>, then book their interview. Changed your mind? Press <b>Remove</b> in your shortlist.
      </Note>
      <div className="row">
        {/* Filter the candidates */}
        <Seg<Filter>
          label="Filter candidates"
          value={filter}
          onChange={v => setParams(v === 'all' ? {} : { filter: v })}
          options={[
            { value: 'all', label: 'All ', count: counts.all },
            { value: 'top', label: '80 and above ', count: counts.top },
            { value: 'flagged', label: 'Flagged ', count: counts.flagged },
            { value: 'rescore', label: 'Needs re-scoring ', count: counts.rescore },
          ]}
        />
        <span className="sp" />
        <span className="row s13 t2" style={{ gap: 7 }}>
          <Meter values={['y']} />
          Met&nbsp;&nbsp;
          <Meter values={['h']} />
          Partly&nbsp;&nbsp;
          <Meter values={['']} />
          Not met
        </span>
      </div>

      {/* Section 1: pick from these */}
      <div className="panel" style={{ flex: 'none', overflow: 'hidden' }}>
        {heading('1. Pick from these', toPick.length, 'New CVs you upload appear here. Click anywhere on a row to tick or untick it.')}
        {/* Candidates table */}
        <table>
          <thead>
            <tr>
              <th>Pick</th>
              <th>Rank</th>
              <th>Candidate</th>
              <th>Score</th>
              <th>Must have</th>
              <th>Nice to have</th>
              <th>Strongest evidence</th>
              <th>List</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {toPick.map(c => (
              <tr key={c.application_id} className={`c${sel.has(c.application_id) ? ' sel' : ''}`} onClick={() => toggle(c)}>
                <td style={cell} onClick={e => e.stopPropagation()}>
                  <Ck on={sel.has(c.application_id)} label={`Pick ${c.code}`} onChange={() => toggle(c)} />
                </td>
                <td style={cell}>
                  <span className="t2">{c.rank}</span>
                </td>
                <td style={cell}>
                  <div className="row">
                    {person(c)}
                    {c.needs_consent && <Tag tone="a">No consent yet</Tag>}
                  </div>
                </td>
                <td style={cell}>{score(c)}</td>
                <td style={cell}>
                  <Meter values={meter(c.must)} />
                </td>
                <td style={cell}>
                  <Meter values={meter(c.nice)} />
                </td>
                <td style={cell}>
                  {c.hidden_text ? (
                    <Tag tone="a" icon="shieldAlert">
                      Hidden text removed
                    </Tag>
                  ) : c.flags.includes('outdated_score') ? (
                    <Tag tone="b" icon="refresh">
                      Re-scoring required
                    </Tag>
                  ) : (
                    <span className="t2">{c.evidence ?? 'No direct evidence quoted'}</span>
                  )}
                </td>
                <td style={cell}>
                  <span className="ver">v{c.list_version ?? data.position.requirements_version}</span>
                </td>
                <td style={cell} onClick={e => e.stopPropagation()}>
                  {/* Button: open this candidate */}
                  <Btn sm onClick={() => open(c)}>
                    View
                  </Btn>
                </td>
              </tr>
            ))}
            {!toPick.length && (
              <tr>
                <td colSpan={9} className="t2" style={{ height: 52, textAlign: 'center' }}>
                  {filter === 'all' ? 'No one is waiting. New CVs you upload appear here.' : 'No one here matches this filter.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {(toPick.length > 0 || picked.length > 0) && (
        // Bar showing how many are ticked
        <div className="panel" style={{ flex: 'none', flexDirection: 'row', alignItems: 'center', padding: '12px 18px', gap: 14, borderColor: '#d8323b', background: '#1d1416', position: 'sticky', bottom: 0, zIndex: 3 }}>
          <b>{picked.length ? `${picked.length} picked: ${picked.map(c => c.code).join(', ')}` : 'Nobody picked yet'}</b>
          {!picked.length && <span className="s13 t2">Tick a box above. The AI only ranks, you decide.</span>}
          <span className="sp" />
          {picked.length > 0 && (
            // Button: untick everyone
            <Btn kind="q" onClick={() => setSel(new Set())}>
              Untick all
            </Btn>
          )}
          {/* Button: shortlist the ticked candidates */}
          <Btn
            kind="p"
            disabled={!picked.length}
            why="Tick at least one candidate"
            onClick={() => {
              setAgreed(false)
              setConfirm(true)
            }}
          >
            {picked.length ? `Shortlist ${many(picked.length)}` : 'Shortlist'}
          </Btn>
        </div>
      )}

      {/* Section 2: your shortlist */}
      <div ref={shortlistPanel} className="panel" style={{ flex: 'none', overflow: 'hidden' }}>
        {heading('2. Your shortlist', chosen.length, 'The people you picked. Next step: book their interview.')}
        {/* Shortlist table */}
        <table>
          <tbody>
            {chosen.map(c => (
              <tr key={c.application_id}>
                <td style={{ ...cell, width: 190 }}>{person(c)}</td>
                <td style={{ ...cell, width: 170 }}>{score(c)}</td>
                <td style={cell}>
                  <span className="t2">{c.evidence ?? ''}</span>
                </td>
                <td style={{ ...cell, width: 330 }}>
                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    {/* Buttons: view the candidate, or book an interview */}
                    <Btn sm onClick={() => open(c)}>
                      View
                    </Btn>
                    {/* Button: book an interview */}
                    <Btn sm kind="p" icon="calendar" to={`/hr/interviews/${c.application_id}`}>
                      Book interview
                    </Btn>
                    {/* Button: remove from the shortlist */}
                    <Btn sm onClick={() => setRemoving(c)}>
                      Remove
                    </Btn>
                  </div>
                </td>
              </tr>
            ))}
            {!chosen.length && (
              <tr>
                <td className="t2" style={{ height: 52, textAlign: 'center' }}>
                  Nobody is shortlisted yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {later.length > 0 && (
        // Section 3: already in interviews
        <div className="panel" style={{ flex: 'none', overflow: 'hidden' }}>
          {heading('3. Already in interviews or later', later.length, 'These cannot be changed here. Use the Pipeline page.')}
          {/* Interviews table */}
          <table>
            <tbody>
              {later.map(c => (
                <tr key={c.application_id}>
                  <td style={{ ...cell, width: 190 }}>{person(c)}</td>
                  <td style={{ ...cell, width: 170 }}>{score(c)}</td>
                  <td style={cell}>
                    <Tag tone="g">{c.stage_label}</Tag>
                  </td>
                  <td style={{ ...cell, width: 330 }}>
                    <div className="row" style={{ justifyContent: 'flex-end' }}>
                      {/* Buttons: view, or open the hiring stages board */}
                      <Btn sm onClick={() => open(c)}>
                        View
                      </Btn>
                      {/* Button: open the hiring stages board */}
                      <Btn sm to="/hr/pipeline">
                        Open Pipeline
                      </Btn>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {removing && (
        // Remove pop-up
        <Dialog
          width={460}
          title={`Remove ${removing.code} from the shortlist?`}
          sub={data.position.title}
          onClose={() => setRemoving(null)}
          footer={
            <>
              {/* Buttons: keep them, or remove */}
              <Btn onClick={() => setRemoving(null)}>Keep them</Btn>
              {/* Button: confirm removing */}
              <Btn kind="p" busy={busy} busyLabel="Removing" onClick={() => void remove()}>
                Remove
              </Btn>
            </>
          }
        >
          <div className="t2">They go back to “Pick from these”, and you can shortlist them again. Any interview time booked for them is cleared.</div>
        </Dialog>
      )}

      {confirm && (
        // Shortlist pop-up
        <Dialog
          width={540}
          icon="personAdd"
          title={`Shortlist ${picked.length} candidate${picked.length === 1 ? '' : 's'}?`}
          sub={data.position.title}
          onClose={() => setConfirm(false)}
          footer={
            <>
              {/* Buttons: cancel, or confirm the shortlist */}
              <Btn onClick={() => setConfirm(false)}>Cancel</Btn>
              {/* Button: confirm the shortlist */}
              <Btn kind="p" busy={busy} busyLabel="Shortlisting" disabled={waiting.length > 0 && !(consentSource && agreed)} why="Confirm their consent first" onClick={() => void shortlist()}>
                Shortlist {picked.length} candidate{picked.length === 1 ? '' : 's'}
              </Btn>
            </>
          }
        >
          {picked.map(c => (
            <div key={c.application_id} className="in">
              <Bl size={28} />
              <b>{c.code}</b>
              <span className="sub grow">{c.evidence ?? ''}</span>
              <b>{c.score}</b>
            </div>
          ))}
          {waiting.length > 0 && (
            <>
              {/* Note: consent is missing for some people */}
              <Note tone="a" icon="shieldAlert">
                {waiting.map(c => c.code).join(', ')} {waiting.length === 1 ? 'has' : 'have'} no consent on record. Confirm it to shortlist.
              </Note>
              <div className="sub">How did they agree?</div>
              {/* How did you agree? (consent choice) */}
              <Seg<string> label="How did they agree?" value={consentSource} onChange={setConsentSource} options={CONSENT_SOURCES} />
              {/* Tick box: they were told and they agreed */}
              <CheckLine on={agreed} onChange={setAgreed}>
                {waiting.length === 1 ? 'This person was' : 'These people were'} told that AI helps read their CV, and agreed.
              </CheckLine>
            </>
          )}
          {/* Field: optional reason */}
          <Field label="Reason" optional>
            {/* Text box: the reason */}
            <Input value={reason} onChange={setReason} placeholder="Why these candidates?" />
          </Field>
          {/* Note: names are shown after shortlisting */}
          <Note tone="b" icon="eye">
            Names are revealed to you after shortlisting. Each reveal is recorded in the audit log.
          </Note>
        </Dialog>
      )}
    </>
  )
}
