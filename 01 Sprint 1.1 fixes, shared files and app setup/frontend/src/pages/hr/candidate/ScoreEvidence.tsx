// FEATURE HR-03: WHY THIS SCORE screen
// Flow: this screen -> /candidates/... -> candidate-records.service.ts
import { useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import api, { errorMessage } from '../../../server-connection'
import { earned, pointsFor, strengthChip, type CandidateDetail } from '../../../helpers/candidate-score-helpers'
import { useLoad, useToast } from '../../../shared-components/loading-and-popup-messages'
import { Bl, Btn, Chip, Dialog, Field, Hd, Input, Note, PageError, PageLoading, Paper, Ring, Tag } from '../../../shared-components/design-building-blocks'

interface RankingRow {
  application_id: string
}

// WHY THIS SCORE SCREEN
export default function Evidence() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const fromScore = (useLocation().state as { fromScore?: number | null } | null)?.fromScore ?? 0
  const { data, error, loading, reload } = useLoad<CandidateDetail>(`/candidates/${id}`)
  const { data: text } = useLoad<{ pages: string[] }>(data?.cv?.status === 'completed' ? `/candidates/${id}/blinded` : null)
  const { data: ranking } = useLoad<{ candidates: RankingRow[] }>(data ? `/intake/positions/${data.position.id}/ranking` : null)
  const [hover, setHover] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  const points = useMemo(() => pointsFor(data?.evidence ?? []), [data])
  const order = ranking?.candidates.map(c => c.application_id) ?? []
  const at = order.indexOf(id)
  const prev = at > 0 ? order[at - 1] : null
  const next = at >= 0 && at < order.length - 1 ? order[at + 1] : null

  if (loading && !data) return <PageLoading />
  if (error || !data) return <PageError message={error ?? 'Candidate not found'} onRetry={reload} />

  const must = data.evidence.filter(e => e.requirement_type === 'must_have')
  const nice = data.evidence.filter(e => e.requirement_type === 'nice_to_have')
  const niceScore = nice.reduce((a, e) => a + (e.strength === 'partial' ? 0.5 : e.strength === 'missing' ? 0 : 1), 0)
  const mustMet = must.filter(e => e.strength !== 'missing' && e.strength !== 'partial').length
  const firstQuote = data.evidence.find(e => (e.strength === 'strong' || e.strength === 'met') && e.quote)?.quote ?? null
  const marked = hover ? data.evidence.find(e => e.requirement_id === hover)?.quote ?? null : firstQuote
  const parsed = data.cv?.status === 'completed'
  const canShortlist = ['applied', 'screened'].includes(data.stage)
  const ordered = [...must, ...nice].sort((a, b) => {
    // Sort order by strength of proof
    const rank = (s: string, q: string | null) => (s === 'missing' && !q ? 3 : s === 'missing' ? 2 : s === 'partial' ? 1 : 0)
    return a.requirement_type === b.requirement_type ? 0 : rank(a.strength, a.quote) - rank(b.strength, b.quote)
  })

  // Shortlist this candidate
  const shortlist = async () => {
    setBusy(true)
    try {
      const { data: res } = await api.post<{ moved: string[]; skipped: { reason: string }[] }>(`/intake/positions/${data.position.id}/shortlist`, {
        application_ids: [id],
        reason: reason.trim() || undefined,
      })
      setConfirm(false)
      if (!res.moved.length) {
        toast(res.skipped[0]?.reason ?? 'Unable to shortlist', true)
        return reload()
      }
      toast(`${data.code} shortlisted`)
      navigate(`/hr/interviews/${id}`)
    } catch (err) {
      toast(errorMessage(err, 'Unable to shortlist'), true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {/* Page heading */}
      <Hd
        lead={
          <span style={{ alignSelf: 'center', marginTop: 16 }}>
            <Bl size={44} />
          </span>
        }
        back={{ label: 'Ranking', to: `/hr/positions/${data.position.id}/ranking` }}
        title={data.code}
        ds={
          <span className="row nw" style={{ gap: 7, fontSize: 14 }}>
            {data.rank ? `Ranked ${data.rank} of ${data.ranked_total}` : 'Not ranked yet'} · scored with skills list v{data.list_version ?? data.position.requirements_version} ·{' '}
            {data.needs_rescore && <Chip tone="a">Re-scoring required</Chip>}{' '}
            {parsed ? <Chip tone={data.needs_review ? 'a' : 'g'}>{data.needs_review ? 'Needs review' : 'Parsed'}</Chip> : data.cv?.status === 'failed' ? <Chip tone="r">Failed</Chip> : <Chip tone="b">Processing</Chip>}
            {data.needs_rescore && <Chip tone="a">Needs re-scoring</Chip>}
          </span>
        }
      >
        {/* Button: previous candidate */}
        <Btn style={{ padding: '0 13px' }} icon="chevronLeft" disabled={!prev} why="This is the top-ranked candidate" onClick={() => prev && navigate(`/hr/candidates/${prev}/evidence`)}>
          Previous
        </Btn>
        {/* Button: next candidate */}
        <Btn style={{ padding: '0 13px' }} arrow="chevronRight" disabled={!next} why="This is the last candidate" onClick={() => next && navigate(`/hr/candidates/${next}/evidence`)}>
          Next
        </Btn>
        {/* Button: check what was read from the CV */}
        <Btn style={{ padding: '0 13px' }} icon="pencil" disabled={!parsed} why="The CV has not been read yet" to={`/hr/candidates/${id}/review`}>
          Review parsed CV
        </Btn>
        {/* Button: shortlist this candidate */}
        <Btn kind="p" icon="personAdd" disabled={!canShortlist} why={`Already ${data.stage_label.toLowerCase()}`} onClick={() => setConfirm(true)}>
          Shortlist
        </Btn>
      </Hd>
      {/* Scores on the left, CV on the right */}
      <div className="gr" style={{ gridTemplateColumns: '1fr 440px', alignItems: 'start' }}>
        {/* Why this score (left side) */}
        <div className="panel">
          <div className="ph">
            {/* Heading */}
            <h3>Why this score</h3>
            <span className="sp" />
            <Tag tone="v" icon="sparkle">
              Written by AI
            </Tag>
          </div>
          <div className="pb" style={{ gap: 7 }}>
            {ordered.map(e => {
              const chip = strengthChip(e)
              const p = points.get(e.requirement_id) ?? 0
              return (
                <div
                  key={e.requirement_id}
                  className="in c"
                  style={{ padding: '8px 14px', minHeight: 57 }}
                  onMouseEnter={() => setHover(e.requirement_id)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => setHover(e.requirement_id)}
                >
                  <span style={{ width: 112, flex: 'none' }}>
                    <Chip tone={chip.tone}>{chip.label}</Chip>
                  </span>
                  <div className="grow">
                    <div className="ttl">
                      {e.skill_name}
                      {e.method === 'hr_corrected' && (
                        <span className="tag a" style={{ marginLeft: 8 }}>
                          Corrected by HR
                        </span>
                      )}
                    </div>
                    <div className="sub">
                      {e.quote ? `"${e.quote.replace(/\.$/, '')}"` : 'Nothing found in this CV'}
                      {e.strength === 'partial' && e.quote ? '. No detail given' : ''}
                    </div>
                  </div>
                  <b className="nw">
                    {earned(e.strength, p)} of {p}
                  </b>
                </div>
              )
            })}
            {!ordered.length && <div className="t2">The CV has not been scored yet.</div>}
          </div>
        </div>
        <div className="col" style={{ gap: 13 }}>
          {/* Score ring and summary */}
          <div className="kpi" style={{ alignItems: 'center', justifyContent: 'flex-start', gap: 20, padding: '17px 20px' }}>
            <Ring value={data.score?.score ?? 0} from={fromScore} />
            <div>
              <div style={{ fontSize: 17, fontWeight: 600 }}>{data.score?.label ?? 'Not scored yet'}</div>
              <div className="t2 s13">
                {mustMet === must.length ? `All ${must.length} must-have skills met.` : `${mustMet} of ${must.length} must-have skills met.`}
                <br />
                {String(niceScore).replace('.0', '')} of {nice.length} nice-to-have skills.
              </div>
            </div>
          </div>
          {/* The CV with identity hidden */}
          <div className="panel">
            <div className="ph">
              {/* CV with personal details hidden */}
              <h3>The CV, blinded</h3>
              <span className="sp" />
              <Tag tone="g" icon="eyeOff">
                Identity hidden
              </Tag>
            </div>
            <div className="pb">{text ? <Paper text={text.pages.join('\n')} mark={marked} /> : <div className="t2">{parsed ? 'Loading the CV…' : 'The CV text appears once it has been read.'}</div>}</div>
          </div>
        </div>
      </div>

      {confirm && (
        // Shortlist pop-up
        <Dialog
          width={540}
          icon="personAdd"
          title={`Shortlist ${data.code}?`}
          sub={data.position.title}
          onClose={() => setConfirm(false)}
          footer={
            <>
              {/* Buttons: cancel, or confirm the shortlist */}
              <Btn onClick={() => setConfirm(false)}>Cancel</Btn>
              {/* Button: confirm the shortlist */}
              <Btn kind="p" busy={busy} busyLabel="Shortlisting" onClick={() => void shortlist()}>
                Shortlist 1 candidate
              </Btn>
            </>
          }
        >
          <div className="in">
            <Bl size={28} />
            <b>{data.code}</b>
            <span className="sub grow">{firstQuote ?? ''}</span>
            <b>{data.score?.score ?? ''}</b>
          </div>
          {/* Field: optional reason */}
          <Field label="Reason" optional>
            {/* Text box: the reason */}
            <Input value={reason} onChange={setReason} placeholder="Why this candidate?" />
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
