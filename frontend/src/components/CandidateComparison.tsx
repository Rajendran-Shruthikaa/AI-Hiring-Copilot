import { useState } from 'react'
import { Users } from 'lucide-react'

interface Application {
  application_id: string
  application_status: string
}

interface Match {
  application_id: string
  profile_id: string
  requirement_id: string
  skill_name: string
  requirement_type: string
  evidence_status: string
}

interface Props {
  applications: Application[]
  matchingResults: Match[]
}

function CandidateComparison({
  applications,
  matchingResults,
}: Props) {
  const [sortOrder, setSortOrder] = useState('default')

  const candidates = applications.map(application => {
    const matches = matchingResults.filter(
      match =>
        match.application_id === application.application_id
    )

    const mustHave = matches.filter(
      match => match.requirement_type === 'must_have'
    )

    const niceToHave = matches.filter(
      match => match.requirement_type === 'nice_to_have'
    )

    const detected = matches.filter(
      match => match.evidence_status === 'found'
    ).length

    return {
      id: application.application_id,
      status: application.application_status,

      total: matches.length,
      detected,

      unverified: matches.filter(
        match => match.evidence_status === 'unverified'
      ).length,

      mustHaveTotal: mustHave.length,

      mustHaveDetected: mustHave.filter(
        match => match.evidence_status === 'found'
      ).length,

      niceToHaveTotal: niceToHave.length,

      niceToHaveDetected: niceToHave.filter(
        match => match.evidence_status === 'found'
      ).length,

      coverage: matches.length > 0
        ? Math.round(
            (detected / matches.length) * 100
          )
        : null,
    }
  })

  const displayedCandidates = [...candidates]

  if (sortOrder === 'coverage') {
    displayedCandidates.sort(
      (a, b) =>
        (b.coverage ?? -1) - (a.coverage ?? -1)
    )
  }

  return (
    <section className="comparison-panel">

      <h3 className="candidate-title">
        <Users size={24} />
        Candidate Evidence Comparison
      </h3>

      <p>
        Compare detected requirement evidence.
        Coverage is not a suitability or competency score.
      </p>

      <label htmlFor="comparison-sort">
        Display Order
      </label>

      <select
        id="comparison-sort"
        value={sortOrder}
        onChange={e => setSortOrder(e.target.value)}
      >
        <option value="default">
          Default Order
        </option>

        <option value="coverage">
          Highest Evidence Coverage First
        </option>
      </select>

      <div className="comparison-table-wrapper">

        <table className="comparison-table">

          <thead>
            <tr>
              <th>Candidate</th>
              <th>Must Have</th>
              <th>Nice to Have</th>
              <th>Unverified</th>
              <th>Coverage</th>
              <th>Status</th>
            </tr>
          </thead>

          <tbody>

            {displayedCandidates.map(candidate => (

              <tr key={candidate.id}>

                <td>
                  Candidate {candidate.id.slice(0, 8)}
                </td>

                <td>
                  {candidate.mustHaveTotal > 0
                    ? `${candidate.mustHaveDetected}/${candidate.mustHaveTotal}`
                    : 'N/A'}
                </td>

                <td>
                  {candidate.niceToHaveTotal > 0
                    ? `${candidate.niceToHaveDetected}/${candidate.niceToHaveTotal}`
                    : 'N/A'}
                </td>

                <td>
                  {candidate.total > 0
                    ? candidate.unverified
                    : 'N/A'}
                </td>

                <td>

                  {candidate.coverage !== null ? (
                    <>
                      <strong>
                        {candidate.coverage}%
                      </strong>

                      <div className="coverage-track">

                        <div
                          className="coverage-fill"
                          style={{
                            width: `${candidate.coverage}%`,
                          }}
                        />

                      </div>
                    </>
                  ) : (
                    'Not processed'
                  )}

                </td>

                <td>
                  <span className={`status-tag ${candidate.status}`}>
                    {candidate.status.replaceAll('_', ' ')}
                  </span>
                </td>

              </tr>

            ))}

          </tbody>

        </table>

      </div>

      {candidates.length === 0 && (
        <p>No candidates available for comparison.</p>
      )}

      <div className="comparison-notice">
        Evidence coverage reflects detected requirements
        only. Missing evidence does not establish missing
        competency. HR must independently review all
        candidates before making a decision.
      </div>

    </section>
  )
}

export default CandidateComparison