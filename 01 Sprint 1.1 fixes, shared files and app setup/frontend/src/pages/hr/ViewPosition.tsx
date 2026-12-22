// FEATURE HR-01 and HR-02: VIEW POSITION screen (job description and skills list)
// Flow: this screen -> /positions/:id/skills -> positions.service.ts
import { useParams } from 'react-router-dom'
import { useLoad } from '../../shared-components/loading-and-popup-messages'
import { Btn, Hd, PageError, PageLoading } from '../../shared-components/design-building-blocks'

type Kind = 'must_have' | 'nice_to_have'

// What the server sends for this screen
interface ViewData {
  position: { title: string; reference: string | null; description: string | null; closed_at: string | null }
  current: { items: { id: string | null; skill_name: string; requirement_type: Kind; points?: number | null }[] }
}

// The page shown when HR clicks a position
export default function PositionView() {
  const { id = '' } = useParams()
  const { data, error, loading, reload } = useLoad<ViewData>(`/positions/${id}/skills`)

  if (loading && !data) return <PageLoading />
  if (error || !data) return <PageError message={error ?? 'Unable to load this position'} onRetry={reload} />

  // One box that lists a group of skills
  const skills = (title: string, kind: Kind) => {
    const items = data.current.items.filter(i => i.requirement_type === kind)
    return (
      <div className="panel">
        <div className="ph">
          <h3>{title}</h3>
        </div>
        <div className="pb">
          {items.length === 0 ? (
            <span className="t3">None listed</span>
          ) : (
            items.map(i => (
              <div key={i.id ?? i.skill_name} className="row">
                <span className="grow">{i.skill_name}</span>
                {i.points != null && <span className="s13 t2 nw">{i.points} points</span>}
              </div>
            ))
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      {/* Page heading, with buttons to edit the skills and see the rankings */}
      <Hd back={{ label: 'Positions', to: '/hr/positions' }} title={data.position.title} ds={data.position.reference ?? undefined}>
        {!data.position.closed_at && (
          // Button: edit the skills
          <Btn icon="pencil" to={`/hr/positions/${id}/skills`}>
            Edit skills
          </Btn>
        )}
        {/* Button: view the rankings */}
        <Btn kind="p" icon="list" to={`/hr/positions/${id}/ranking`}>
          View rankings
        </Btn>
      </Hd>
      {/* Job description on the left, skills on the right */}
      <div className="gr" style={{ gridTemplateColumns: '1fr 340px', alignItems: 'start' }}>
        <div className="panel">
          <div className="ph">
            <h3>Job description</h3>
          </div>
          <div className="pb">
            <div className="cmp-job-text">{data.position.description || 'No description was entered.'}</div>
          </div>
        </div>
        <div className="col" style={{ gap: 13 }}>
          {skills('Must have', 'must_have')}
          {skills('Nice to have', 'nice_to_have')}
        </div>
      </div>
    </>
  )
}
