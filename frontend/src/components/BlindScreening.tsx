import { useEffect, useState } from 'react'
import {
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  UserRound,
} from 'lucide-react'
import api from '../api'
import CandidateComparison from './CandidateComparison'

interface Props {
  positionId: string
}

interface Application {
  application_id: string
  application_status: string
}

interface Profile {
  application_id: string
  profile_id: string
  anonymised_text: string
}

interface Match {
  application_id: string
  profile_id: string
  requirement_id: string
  skill_name: string
  requirement_type: string
  evidence_status: string
  reviewed_by_hr: boolean
  evidence_summary?: string
  evidence_source?: string
}

interface SecurityFlag {
  application_id: string
  flag_id: string
  flag_type: string
  severity: string
  is_resolved: boolean
}

interface ScreeningData {
  applications: Application[]
  profiles: Profile[]
  matchingResults: Match[]
  securityFlags: SecurityFlag[]
}

function BlindScreening({ positionId }: Props) {
  const [data, setData] = useState<ScreeningData | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function loadScreening() {
    setBusy(true)
    setMessage('')

    try {
      const response = await api.get(
        `/screening/${positionId}`,
        {
          headers: {
            Authorization: `Bearer ${sessionStorage.getItem('access_token')}`,
          },
        }
      )

      setData(response.data)
    } catch {
      setMessage('Unable to load screening results.')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    loadScreening()
  }, [positionId])

  async function updateStatus(
    applicationId: string,
    status: string
  ) {
    if (!window.confirm(
      `Confirm manual decision: ${status.replaceAll('_', ' ')}?`
    )) {
      return
    }

    setBusy(true)

    try {
      await api.patch(
        `/screening/applications/${applicationId}/status`,
        { status },
        {
          headers: {
            Authorization: `Bearer ${sessionStorage.getItem('access_token')}`,
          },
        }
      )

      await loadScreening()
      setMessage('Application status updated successfully.')
    } catch {
      setMessage('Unable to update application status.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="workspace-card requirements-panel">

      <div className="section-heading">
        <h2>Blind Candidate Screening</h2>

        <button
          onClick={loadScreening}
          disabled={busy}
          aria-label="Refresh screening"
        >
          <RefreshCw size={18} />
        </button>
      </div>

      <div className="blind-notice">
        <ShieldCheck size={24} />

        <div>
          <strong>Blind Screening Enabled</strong>

          <p>
            Candidate identities are concealed.
            All evidence requires human verification.
            Hiring decisions remain with HR.
          </p>
        </div>
      </div>

      {message && (
        <div className="notification" role="status">
          {message}
        </div>
      )}

      {busy && <p>Loading screening results...</p>}

      {data && data.applications.length === 0 && (
        <p>No eligible candidate applications available.</p>
      )}

      {data && (
        <CandidateComparison
          applications={data.applications}
          matchingResults={data.matchingResults}
        />
      )}

      {data?.applications.map((application) => {
        const profile = data.profiles.find(
          p => p.application_id === application.application_id
        )

        const matches = data.matchingResults.filter(
          m =>
            m.application_id === application.application_id &&
            m.profile_id === profile?.profile_id
        )

        const flags = data.securityFlags.filter(
          f => f.application_id === application.application_id
        )

        return (
          <article
            className="candidate-screening-card"
            key={application.application_id}
          >

            <div className="section-heading">

              <h3 className="candidate-title">
                <UserRound size={22} />
                Candidate {application.application_id.slice(0, 8)}
              </h3>

              <span className={`status-tag ${application.application_status}`}>
                {application.application_status.replaceAll('_', ' ')}
              </span>

            </div>

            <h4>Anonymised Profile</h4>

            <p>
              {profile?.anonymised_text ||
                'No completed CV profile available.'}
            </p>

            <h4>Requirement Evidence</h4>

            {matches.length === 0 && (
              <p>No matching evidence available.</p>
            )}

            {matches.map(match => (
  <div
    className="evidence-detail-card"
    key={match.requirement_id}
  >

    <div className="requirement-item">

      <strong>{match.skill_name}</strong>

      <span>
        {match.requirement_type === 'must_have'
          ? 'Must Have'
          : 'Nice to Have'}
      </span>

      <span className={`evidence-tag ${match.evidence_status}`}>
        {match.evidence_status === 'found'
          ? 'Detected'
          : 'Unverified'}
      </span>

    </div>

    <div className="evidence-description">

      <strong>
        Evidence source: {match.evidence_source || 'Unavailable'}
      </strong>

      <p>
        {match.evidence_summary ||
          'Human verification required.'}
      </p>

      <small>
        Review status:
        {match.reviewed_by_hr
          ? ' Reviewed'
          : ' Awaiting human verification'}
      </small>

    </div>

  </div>
))}

            <h4>Security Warnings</h4>

            {flags.length === 0 && (
              <p>No security flags recorded.</p>
            )}

            {flags.map(flag => (
              <div
                className="security-warning"
                key={flag.flag_id}
              >
                <AlertTriangle size={20} />

                <div>
                  <strong>
                    {flag.flag_type.replaceAll('_', ' ')}
                  </strong>

                  <p>
                    Severity: {flag.severity}
                    {' — '}
                    {flag.is_resolved
                      ? 'Resolved'
                      : 'Review required'}
                  </p>
                </div>
              </div>
            ))}

            <h4>Manual HR Decision</h4>

            <div className="decision-buttons">

              <button
                disabled={busy}
                onClick={() =>
                  updateStatus(
                    application.application_id,
                    'under_review'
                  )
                }
              >
                Under Review
              </button>

              <button
                className="shortlist-button"
                disabled={busy}
                onClick={() =>
                  updateStatus(
                    application.application_id,
                    'shortlisted'
                  )
                }
              >
                Shortlist
              </button>

              <button
                className="reject-button"
                disabled={busy}
                onClick={() =>
                  updateStatus(
                    application.application_id,
                    'not_shortlisted'
                  )
                }
              >
                Not Shortlisted
              </button>

            </div>

            <small>
              Decisions are made manually by HR and
              recorded in the audit log.
            </small>

          </article>
        )
      })}

    </section>
  )
}

export default BlindScreening