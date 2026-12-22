// SHARED: which screen opens for each web address, and which role may see it.
import type { ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { HOME_BY_ROLE, type Role } from './server-connection'
import AppShell from './layout/MenuAndTopBar'
import { useAuth } from './helpers/signed-in-user'
import type { PositionSummary } from './helpers/shared-data-types'
import { Empty, ErrorState, Loading, useLoad } from './shared-components/loading-and-popup-messages'

import AuthCallback from './pages/SetPasswordFromLink'
import Login from './pages/SignIn'

import Audit from './pages/hr/AuditLog'
import Team from '../../../02 SYS-01b - Roles for Interviewers, Hiring Managers & Management/frontend/src/pages/hr/TeamAndRoles'
import CandidateRecord from '../../../10 HR-07 - Move Candidates Through Stages/frontend/src/pages/hr/CandidateRecord'
import Retention from '../../../15 HR-16 - Extend Retention With Candidate Agreement/frontend/src/pages/hr/DataRetention'
import HrHome from './pages/hr/HumanResourcesHome'
import Messages from '../../../13 HR-08 - Respectful Outcome Messages/frontend/src/pages/hr/CandidateMessages'
import Pipeline from '../../../10 HR-07 - Move Candidates Through Stages/frontend/src/pages/hr/HiringStagesBoard'
import PositionNew from './pages/hr/CreatePosition'
import PositionView from './pages/hr/ViewPosition'
import Positions from './pages/hr/AllPositions'
import FairnessPrivacy from '../../../14 HR-15 - Automatic Deletion After Retention Period/frontend/src/pages/hr/FairnessAndPrivacy'
import Ranking, { RankingIndex } from './pages/hr/CandidateRanking'
import Upload from '../../../04 HR-10 - Bulk Upload CVs/frontend/src/pages/hr/UploadCvs'
import Consent from '../../../03 HR-11 - Record Candidate Consent for AI Use/frontend/src/pages/hr/ConsentRecords'
import Progress from '../../../05 HR-10b - Bulk Upload Progress Screen/frontend/src/pages/hr/UploadProgress'
import { BookIndex, BookRoute } from '../../../10 HR-07 - Move Candidates Through Stages/frontend/src/pages/hr/BookInterview'
import Evidence from './pages/hr/candidate/ScoreEvidence'
import Review from '../../../06 HR-14 - Review & Correct Parsed CVs/frontend/src/pages/hr/candidate/CorrectCvDetails'
import HiddenText from './pages/hr/candidate/HiddenTextWarning'
import Skills from './pages/hr/SkillsList'


import MyInterviews from '../../../07 INT-01 - Tailored Interview Question Pack/frontend/src/pages/interviewer/MyInterviews'
import Availability from '../../../10 HR-07 - Move Candidates Through Stages/frontend/src/pages/interviewer/MyAvailability'
import QuestionPack from '../../../07 INT-01 - Tailored Interview Question Pack/frontend/src/pages/interviewer/InterviewQuestions'
import Scorecard from '../../../08 INT-02 - Score Against a Shared Rubric/frontend/src/pages/interviewer/InterviewScoreSheet'
import Summary from '../../../09 INT-03 - AI Summary of Interview Notes/frontend/src/pages/interviewer/InterviewSummary'

import Compare, { CompareIndex } from '../../../11 HM-01 - Compare Shortlisted Candidates/frontend/src/pages/hiring-manager/CompareCandidates'
import Decisions from '../../../12 HM-02 - Record the Final Decision/frontend/src/pages/hiring-manager/HiringDecisions'

import MgmtDashboard from '../../../16 MGT-01 - Pipeline & Time-to-Hire Dashboard/frontend/src/pages/management/ManagementDashboard'

/** Only signed-in users with one of the given roles may see the page. */
function RequireRole({ roles, admin, children }: { roles: Role[]; admin?: boolean; children: ReactNode }) {
  const { user } = useAuth()

  if (!user) return null
  if (!roles.includes(user.role) || (admin && !user.is_admin)) return <Navigate to={HOME_BY_ROLE[user.role]} replace />

  return <>{children}</>
}

// Only signed-in people get past this
function Protected() {
  const { user } = useAuth()
  const location = useLocation()

  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />

  return <AppShell />
}

// Send each role to its own home page
function Home() {
  const { user } = useAuth()

  return <Navigate to={user ? HOME_BY_ROLE[user.role] : '/login'} replace />
}

/** /hr/positions/:id — open the right tab for the position's state. */
function PositionRedirect() {
  const { id = '' } = useParams()
  const { data, error, loading, reload } = useLoad<PositionSummary>(`/positions/${id}`)

  if (loading && !data) return <div className="page"><Loading /></div>
  if (error || !data) return <div className="page"><ErrorState message={error ?? 'Position not found'} onRetry={reload} /></div>

  return <Navigate to={`/hr/positions/${id}/${data.status === 'approved' ? 'ranking' : 'skills'}`} replace />
}

// "Page not found" screen
function NotFound() {
  const { user } = useAuth()

  return (
    <div className="page">
      {/* Message when the page does not exist */}
      <div className="card">
        <Empty
          title="Page not found"
          action={
            <Link className="btn primary sm" to={user ? HOME_BY_ROLE[user.role] : '/login'}>
              Go to your home page
            </Link>
          }
        >
          The page you opened does not exist or you do not have access to it.
        </Empty>
      </div>
    </div>
  )
}

// Page guard: only HR can open this page
const hr = (page: ReactNode) => <RequireRole roles={['hr']}>{page}</RequireRole>
// Page guard: only interviewers can open this page
const interviewer = (page: ReactNode) => <RequireRole roles={['interviewer']}>{page}</RequireRole>
// Page guard: only hiring managers can open this page
const manager = (page: ReactNode) => <RequireRole roles={['hiring_manager']}>{page}</RequireRole>
// Page guard: only management can open this page
const management = (page: ReactNode) => <RequireRole roles={['management']}>{page}</RequireRole>

// ALL PAGE ADDRESSES of the website
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/" element={<Home />} />

      <Route element={<Protected />}>
        {/* HR */}
        <Route path="/hr" element={hr(<HrHome />)} />
        <Route path="/hr/positions" element={hr(<Positions />)} />
        <Route path="/hr/positions/new" element={hr(<PositionNew />)} />
        <Route path="/hr/positions/:id" element={hr(<PositionRedirect />)} />
        <Route path="/hr/positions/:id/details" element={hr(<PositionView />)} />
        <Route path="/hr/positions/:id/skills" element={hr(<Skills />)} />
        <Route path="/hr/positions/:id/intake" element={<Navigate to="/hr/upload" replace />} />
        <Route path="/hr/positions/:id/ranking" element={hr(<Ranking />)} />
        <Route path="/hr/positions/:id/team" element={<Navigate to="/hr/positions" replace />} />
        <Route path="/hr/upload" element={hr(<Upload />)} />
        <Route path="/hr/interviews" element={hr(<BookIndex />)} />
        <Route path="/hr/interviews/:id" element={hr(<BookRoute />)} />
        <Route path="/hr/consent" element={hr(<Consent />)} />
        <Route path="/hr/progress" element={hr(<Progress />)} />
        <Route path="/hr/rankings" element={hr(<RankingIndex />)} />
        <Route path="/hr/candidates/:id/evidence" element={hr(<Evidence />)} />
        <Route path="/hr/candidates/:id/review" element={hr(<Review />)} />
        <Route path="/hr/candidates/:id/hidden-text" element={hr(<HiddenText />)} />
        <Route path="/hr/intake" element={<Navigate to="/hr/upload" replace />} />
        <Route path="/hr/candidates" element={<Navigate to="/hr/pipeline" replace />} />
        <Route path="/hr/candidates/:id" element={hr(<CandidateRecord />)} />
        <Route path="/hr/retention" element={hr(<Retention />)} />
        <Route path="/hr/notice" element={<Navigate to="/hr/privacy" replace />} />
        <Route path="/hr/scans" element={<Navigate to="/hr/rankings" replace />} />
        <Route path="/hr/scans/:id" element={<Navigate to="/hr/rankings" replace />} />
        <Route path="/hr/privacy" element={hr(<FairnessPrivacy />)} />
        <Route path="/hr/pipeline" element={hr(<Pipeline />)} />
        <Route path="/hr/messages" element={hr(<Messages />)} />
        <Route path="/hr/validation" element={<Navigate to="/hr/rankings" replace />} />
        <Route path="/hr/audit" element={hr(<Audit />)} />
        <Route path="/hr/team" element={hr(<Team />)} />

        {/* HR admin */}
        <Route path="/admin/users" element={<Navigate to="/hr/team" replace />} />
        <Route path="/admin/settings" element={<Navigate to="/hr/privacy" replace />} />

        {/* Interviewer */}
        <Route path="/interviews" element={interviewer(<MyInterviews />)} />
        <Route path="/interviews/availability" element={interviewer(<Availability />)} />
        <Route path="/interviews/packs" element={interviewer(<MyInterviews key="packs" view="packs" />)} />
        <Route path="/interviews/scorecards" element={interviewer(<MyInterviews key="scorecards" view="scorecards" />)} />
        <Route path="/interviews/summaries" element={interviewer(<MyInterviews key="summaries" view="summaries" />)} />
        <Route path="/interviews/:id/pack" element={interviewer(<QuestionPack />)} />
        <Route path="/interviews/:id/scorecard" element={interviewer(<Scorecard />)} />
        <Route path="/interviews/:id/summary" element={interviewer(<Summary />)} />

        {/* Hiring manager */}
        <Route path="/hm" element={manager(<Decisions />)} />
        <Route path="/hm/compare" element={manager(<CompareIndex />)} />
        <Route path="/hm/positions/:id/compare" element={manager(<Compare />)} />
        <Route path="/hm/audit" element={manager(<Audit />)} />
        <Route path="/hm/decisions" element={<Navigate to="/hm" replace />} />
        
        {/* Management */}
        <Route path="/mgmt" element={management(<MgmtDashboard />)} />
        <Route path="/mgmt/audit" element={management(<Audit />)} />
        <Route path="/mgmt/reports" element={<Navigate to="/mgmt" replace />} />

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
