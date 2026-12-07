import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import BlindScreening from './BlindScreening'
import {
  BriefcaseBusiness,
  Plus,
  CheckCircle,
  Users,
  RefreshCw,
} from 'lucide-react'
import api from '../api'
import { Sparkles } from 'lucide-react'

interface Position {
  id: string
  title: string
  description: string
  status: string
}

interface Requirement {
  id: string
  skill_name: string
  requirement_type: string
  is_approved: boolean
}

function HRDashboard() {
  const [positions, setPositions] = useState<Position[]>([])
  const [selected, setSelected] = useState<Position | null>(null)
  const [requirements, setRequirements] = useState<Requirement[]>([])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [skill, setSkill] = useState('')
  const [requirementType, setRequirementType] = useState('must_have')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [aiSuggestions, setAiSuggestions] = useState<Requirement[]>([])
  const [aiBusy, setAiBusy] = useState(false)

  const headers = {
    Authorization: `Bearer ${sessionStorage.getItem('access_token')}`,
  }

  async function loadPositions() {
    try {
      const response = await api.get('/positions', { headers })
      setPositions(response.data)
    } catch {
      setMessage('Unable to load positions. Please check your session.')
    }
  }

  useEffect(() => {
    loadPositions()
  }, [])

  async function selectPosition(position: Position) {
    setSelected(position)
    setRequirements([])
    setMessage('')

    try {
      const response = await api.get(
        `/positions/${position.id}/requirements`,
        { headers },
      )

      setRequirements(response.data)
    } catch {
      setMessage('Unable to load requirements.')
    }
  }

  async function createPosition(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)

    try {
      await api.post(
        '/positions',
        { title, description },
        { headers },
      )

      setTitle('')
      setDescription('')
      setMessage('Position created successfully.')
      await loadPositions()
    } catch {
      setMessage('Unable to create position.')
    } finally {
      setBusy(false)
    }
  }

  async function addRequirement(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!selected) return

    setBusy(true)

    try {
      await api.post(
        `/positions/${selected.id}/requirements`,
        {
          skill_name: skill,
          requirement_type: requirementType,
        },
        { headers },
      )

      setSkill('')
      await selectPosition(selected)
      setMessage('Requirement added successfully.')
    } catch {
      setMessage('Unable to add requirement.')
    } finally {
      setBusy(false)
    }
  }

  async function generateAIRequirements() {
  if (!selected) return

  setAiBusy(true)
  setMessage('')
  setAiSuggestions([])

  try {
    const response = await api.post(
      '/ai/requirements',
      {
        title: selected.title,
        description: selected.description,
      },
      { headers },
    )

    const existingSkills = new Set(
      requirements.map(r =>
        r.skill_name.trim().toLowerCase()
      )
    )

    const suggestions = response.data.requirements
      .filter((r: Requirement) =>
        !existingSkills.has(
          r.skill_name.trim().toLowerCase()
        )
      )
      .map((r: Requirement, index: number) => ({
        ...r,
        id: `suggestion-${index}`,
      }))

    setAiSuggestions(suggestions)

    setMessage(
      suggestions.length > 0
        ? 'AI suggestions generated. Review them before adding.'
        : 'No additional requirements suggested.'
    )
  } catch {
    setMessage(
      'AI generation failed. You can still add requirements manually.'
    )
  } finally {
    setAiBusy(false)
  }
}

async function acceptSuggestion(suggestion: Requirement) {
  if (!selected) return

  setAiBusy(true)

  try {
    await api.post(
      `/positions/${selected.id}/requirements`,
      {
        skill_name: suggestion.skill_name,
        requirement_type: suggestion.requirement_type,
      },
      { headers },
    )

    const response = await api.get(
      `/positions/${selected.id}/requirements`,
      { headers },
    )

    setRequirements(response.data)

    setAiSuggestions(previous =>
      previous.filter(r => r.id !== suggestion.id)
    )

    setMessage(
      'AI suggestion added. Final HR approval is still required.'
    )
  } catch {
    setMessage('Unable to add AI suggestion. Refresh requirements before retrying.')
  } finally {
    setAiBusy(false)
  }
}

  async function approvePosition() {
    setAiSuggestions([])
    if (!selected) return

    if (!window.confirm('Approve this position and its requirements?')) {
      return
    }

    setBusy(true)

    try {
      await api.post(
        `/positions/${selected.id}/approve`,
        {},
        { headers },
      )

      await loadPositions()

      await selectPosition({
        ...selected,
        status: 'approved',
      })

      setMessage('Position and requirements approved.')
    } catch {
      setMessage('Unable to approve position.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="hr-workspace">

      <div className="stats-grid">
        <div className="stat-card">
          <BriefcaseBusiness size={26} />
          <h2>{positions.length}</h2>
          <p>Total Positions</p>
        </div>

        <div className="stat-card">
          <CheckCircle size={26} />
          <h2>
            {positions.filter(p => p.status === 'approved').length}
          </h2>
          <p>Approved Positions</p>
        </div>

        <div className="stat-card">
          <Users size={26} />
          <h2>
            {positions.filter(p => p.status === 'draft').length}
          </h2>
          <p>Draft Positions</p>
        </div>
      </div>

      {message && (
        <div className="notification">{message}</div>
      )}

      <div className="workspace-grid">

        <section className="workspace-card">

          <h2>Create Position</h2>

          <form onSubmit={createPosition}>
            <label>Job Title</label>
            <input
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. Software Engineer"
              required
            />

            <label>Job Description</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Enter the job description..."
              rows={5}
              required
            />

            <button disabled={busy}>
              <Plus size={18} />
              Create Position
            </button>
          </form>

        </section>

        <section className="workspace-card">

          <div className="section-heading">
            <h2>Manage Positions</h2>
            <button onClick={loadPositions}>
              <RefreshCw size={16} />
            </button>
          </div>

          {positions.length === 0 && (
            <p>No positions available.</p>
          )}

          {positions.map(position => (
            <div
              className="position-item"
              key={position.id}
            >
              <div>
                <h3>{position.title}</h3>

                <span className={`status-tag ${position.status}`}>
                  {position.status}
                </span>
              </div>

              <button
                onClick={() => selectPosition(position)}
                disabled={aiBusy || busy}
              >
                Manage
              </button>
            </div>
          ))}

        </section>

      </div>

      {selected && (
        <section className="workspace-card requirements-panel">

          <h2>{selected.title}</h2>
          <p>{selected.description}</p>

          <span className={`status-tag ${selected.status}`}>
            {selected.status}
          </span>

          <h3>Job Requirements</h3>

          {selected.status !== 'approved' &&
 selected.status !== 'closed' && (

  <div className="ai-generation-panel">

    <h3>
      <Sparkles size={20} />
      AI Requirement Assistant
    </h3>

    <p>
      Generate suggested skills from the job description.
      Review each suggestion before adding it.
    </p>

    <button
      onClick={generateAIRequirements}
      disabled={aiBusy || busy}
    >
      <Sparkles size={18} />

      {aiBusy
        ? 'Please wait...'
        : 'Generate AI Requirements'}
    </button>

    {aiSuggestions.map(suggestion => (

      <div
        className="ai-suggestion"
        key={suggestion.id}
      >

        <strong>{suggestion.skill_name}</strong>

        <span>
          {suggestion.requirement_type === 'must_have'
            ? 'Must Have'
            : 'Nice to Have'}
        </span>

        <div className="decision-buttons">

          <button
            disabled={aiBusy || busy}
            onClick={() => acceptSuggestion(suggestion)}
          >
            Add
          </button>

          <button
            className="reject-button"
            disabled={aiBusy || busy}
            onClick={() =>
              setAiSuggestions(previous =>
                previous.filter(
                  r => r.id !== suggestion.id
                )
              )
            }
          >
            Discard
          </button>

        </div>

      </div>

    ))}

  </div>

)}

          {requirements.map(requirement => (
            <div
              className="requirement-item"
              key={requirement.id}
            >
              <strong>{requirement.skill_name}</strong>

              <span>
                {requirement.requirement_type === 'must_have'
                  ? 'Must Have'
                  : 'Nice to Have'}
              </span>

              <span>
                {requirement.is_approved
                  ? 'Approved'
                  : 'Pending'}
              </span>
            </div>
          ))}

          {selected.status !== 'approved' &&
           selected.status !== 'closed' && (
            <>
              <form onSubmit={addRequirement}>
                <label>Required Skill</label>

                <input
                  value={skill}
                  onChange={e => setSkill(e.target.value)}
                  placeholder="e.g. React"
                  required
                />

                <label>Requirement Type</label>

                <select
                  value={requirementType}
                  onChange={e =>
                    setRequirementType(e.target.value)
                  }
                >
                  <option value="must_have">Must Have</option>
                  <option value="nice_to_have">Nice to Have</option>
                </select>

                <button disabled={busy}>
                  Add Requirement
                </button>
              </form>

              <button
                className="approve-button"
                onClick={approvePosition}
                disabled={busy || aiBusy || requirements.length === 0}
              >
                <CheckCircle size={18} />
                Approve Position and Requirements
              </button>
            </>
          )}

                </section>
      )}

      {selected && selected.status === 'approved' && (
        <BlindScreening
          key={selected.id}
          positionId={selected.id}
        />
      )}

    </div>
  )
}

export default HRDashboard