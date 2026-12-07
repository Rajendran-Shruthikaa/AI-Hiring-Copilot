import { useEffect, useState } from 'react'
import { BriefcaseBusiness, FileUp, CheckCircle } from 'lucide-react'
import api from '../api'

interface Position {
  id: string
  title: string
  description: string
  status: string
}

interface Application {
  id: string
  position_id: string
  status: string
  ai_consent: boolean
}

interface ProcessingResult {
  extractedSkills: string[]
  hiddenTextSuspected: boolean
  ocrRequired: boolean
  requiresHumanReview: boolean
  databaseProcessingStatus: string
  aiExtractionUsed?: boolean

  structuredProfile?: {
    skills: string[]
    education: string[]
    workExperience: string[]
    certifications: string[]
  }

  matching?: {
    totalRequirements: number
    detectedRequirements: number
    unverifiedRequirements: number
    aiEvidenceCount?: number
    matchingMethod?: string
  }
}

function CandidateDashboard() {
  const [positions, setPositions] = useState<Position[]>([])
  const [applications, setApplications] = useState<Application[]>([])
  const [consent, setConsent] = useState(false)
  const [selectedApplication, setSelectedApplication] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ProcessingResult | null>(null)

  const headers = {
    Authorization: `Bearer ${sessionStorage.getItem('access_token')}`,
  }

  async function loadData() {
    try {
      const [positionResponse, applicationResponse] =
        await Promise.all([
          api.get('/positions', { headers }),
          api.get('/applications/mine', { headers }),
        ])

      setPositions(positionResponse.data)
      setApplications(applicationResponse.data)
    } catch {
      setMessage('Unable to load data. Please check your session.')
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  async function apply(positionId: string) {
    setBusy(true)
    setMessage('')

    try {
      await api.post(
        `/applications/${positionId}`,
        { ai_consent: consent },
        { headers },
      )

      setMessage('Application submitted successfully.')
      setConsent(false)
      await loadData()
    } catch {
      setMessage('Unable to submit application.')
    } finally {
      setBusy(false)
    }
  }

  async function uploadCV() {
    if (!selectedApplication || !file) {
      setMessage('Please select an application and CV.')
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      setMessage('The CV must be smaller than 10 MB.')
      return
    }

    setBusy(true)
    setResult(null)
    setMessage('Processing your CV. Please keep this page open.')

    const formData = new FormData()
    formData.append('file', file)

    try {
      const response = await api.post(
        `/cv/upload/${selectedApplication}`,
        formData,
        { headers },
      )

      setResult(response.data)
      setMessage('CV uploaded and processed successfully.')
      setFile(null)
    } catch {
      setMessage('CV processing failed. Please check your file or session.')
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
          <p>Available Positions</p>
        </div>

        <div className="stat-card">
          <FileUp size={26} />
          <h2>{applications.length}</h2>
          <p>My Applications</p>
        </div>

        <div className="stat-card">
          <CheckCircle size={26} />
          <h2>
            {applications.filter(
              a => a.status === 'shortlisted'
            ).length}
          </h2>
          <p>Shortlisted</p>
        </div>

      </div>

      {message && (
        <div className="notification" role="status">
          {message}
        </div>
      )}

      <div className="workspace-grid">

        <section className="workspace-card">

          <h2>Available Positions</h2>

          <div className="consent-box">
            <label>
              <input
                type="checkbox"
                checked={consent}
                onChange={e => setConsent(e.target.checked)}
              />

              I consent to automated CV processing and
              anonymised screening for my next application.
            </label>

            <small>
              Hiring decisions remain with human recruiters.
              CV processing requires your consent.
            </small>
          </div>

          {positions.length === 0 && (
            <p>No available positions.</p>
          )}

          {positions.map(position => {
            const applied = applications.some(
              a => a.position_id === position.id
            )

            return (
              <div className="job-card" key={position.id}>

                <h3>{position.title}</h3>
                <p>{position.description}</p>

                <button
                  onClick={() => apply(position.id)}
                  disabled={busy || applied}
                >
                  {applied ? 'Already Applied' : 'Apply Now'}
                </button>

              </div>
            )
          })}

        </section>

        <section className="workspace-card">

          <h2>My Applications</h2>

          {applications.length === 0 && (
            <p>You have not submitted any applications.</p>
          )}

          {applications.map(application => (
            <div
              className="job-card"
              key={application.id}
            >
              <h3>
                {positions.find(
                  p => p.id === application.position_id
                )?.title || 'Job Application'}
              </h3>

              <span className={`status-tag ${application.status}`}>
                {application.status.replaceAll('_', ' ')}
              </span>

              <p>
                Processing consent:
                {application.ai_consent ? ' Granted' : ' Not granted'}
              </p>
            </div>
          ))}

        </section>

      </div>

      <section className="workspace-card requirements-panel">

        <h2>Upload Your CV</h2>

        <p>
          Supported formats: PDF and DOCX.
          Maximum file size: 10 MB.
        </p>

        <label>Select Application</label>

        <select
          value={selectedApplication}
          onChange={e => {
            setSelectedApplication(e.target.value)
            setResult(null)
          }}
          disabled={busy}
        >
          <option value="">Choose an application</option>

          {applications
            .filter(a => a.ai_consent)
            .map(application => (
              <option
                key={application.id}
                value={application.id}
              >
                {positions.find(
                  p => p.id === application.position_id
                )?.title || application.id}
              </option>
            ))}
        </select>

        <label>Choose CV File</label>

        <input
          type="file"
          accept=".pdf,.docx"
          onChange={e =>
            setFile(e.target.files?.[0] || null)
          }
          disabled={busy}
        />

        <button
          onClick={uploadCV}
          disabled={busy || !file || !selectedApplication}
        >
          <FileUp size={18} />

          {busy ? 'Processing...' : 'Upload and Process CV'}
        </button>

        {result && (
          <div className="processing-result">

            <h3>CV Processing Results</h3>

            <p>
              Status: {result.databaseProcessingStatus}
            </p>

            <h4>Detected Skills</h4>

            <div className="skills-list">
              {result.extractedSkills.map(skill => (
                <span className="skill-tag" key={skill}>
                  {skill}
                </span>
              ))}
            </div>

            <p>
              OCR used: {result.ocrRequired ? 'Yes' : 'No'}
            </p>

            <p>
              Potential hidden text:
              {result.hiddenTextSuspected ? ' Detected' : ' Not detected'}
            </p>
            
            <div className="structured-profile">

              <h4>AI-Assisted Structured Profile</h4>

              <p>
                AI extraction:
                {result.aiExtractionUsed
                  ? ' Successfully completed'
                  : ' Not used or unavailable'}
              </p>

              <h4>Education</h4>

              {result.structuredProfile?.education.length ? (
                <ul>
                  {result.structuredProfile.education.map(
                    (item, index) => (
                      <li key={index}>{item}</li>
                    )
                  )}
                </ul>
              ) : (
                <p>No education information extracted.</p>
              )}

              <h4>Work Experience</h4>

              {result.structuredProfile?.workExperience.length ? (
                <ul>
                  {result.structuredProfile.workExperience.map(
                    (item, index) => (
                      <li key={index}>{item}</li>
                    )
                  )}
                </ul>
              ) : (
                <p>No work experience extracted.</p>
              )}

              <h4>Certifications</h4>

              {result.structuredProfile?.certifications.length ? (
                <ul>
                  {result.structuredProfile.certifications.map(
                    (item, index) => (
                      <li key={index}>{item}</li>
                    )
                  )}
                </ul>
              ) : (
                <p>No certifications extracted.</p>
              )}

              <small>
                AI-extracted information may contain errors
                and requires human verification.
              </small>

            </div>

            {result.matching && (
              <>
                <h4>Requirement Matching</h4>

                <p>
                  Detected requirements:
                  {' '}{result.matching.detectedRequirements}
                  {' / '}{result.matching.totalRequirements}
                </p>

                <p>
                  Unverified requirements:
                  {' '}{result.matching.unverifiedRequirements}
                </p>
              </>
            )}

            <p>
              <strong>
                All results require human verification.
              </strong>
            </p>

          </div>
        )}

      </section>

    </div>
  )
}

export default CandidateDashboard