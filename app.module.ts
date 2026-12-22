// The list of all parts of the backend.
// A new part must be added here, or it will not work.
import { Module } from '@nestjs/common';
import { AppController } from './server-health-check.controller';
import { SupabaseService } from './database-connection/database-connection.service';

// Shared by everything
import { AccessService } from './common/access-rules.service';
import { AuditService } from './common/audit-log-writer.service';
import { SettingsService } from './common/app-settings.service';

// Sign-in and users
import { AuthController } from './sign-in/sign-in.controller';
import { AuthService } from './sign-in/sign-in.service';
import { AuthGuard } from './sign-in/sign-in-check.guard';
import { AdminController } from '../../../02 SYS-01b - Roles for Interviewers, Hiring Managers & Management/backend/src/staff-accounts/staff-accounts.controller';
import { AdminService } from '../../../02 SYS-01b - Roles for Interviewers, Hiring Managers & Management/backend/src/staff-accounts/staff-accounts.service';
import { TeamController } from '../../../02 SYS-01b - Roles for Interviewers, Hiring Managers & Management/backend/src/position-team/position-staff.controller';
import { TeamService } from '../../../02 SYS-01b - Roles for Interviewers, Hiring Managers & Management/backend/src/position-team/position-staff.service';

// AI
import { AiService } from './artificial-intelligence/artificial-intelligence.service';
import { HireLensAiService } from './artificial-intelligence/artificial-intelligence-features.service';

// Positions and skills
import { PositionsController } from './positions/positions.controller';
import { PositionsService } from './positions/positions.service';

// CV upload, hidden text check, scoring and ranking.
// The old folders old-applications-not-used/, old-cv-code-not-used/ and old-screening-not-used/ are not used any more.
import { IntakeController } from '../../../04 HR-10 - Bulk Upload CVs/backend/src/intake/cv-upload.controller';
import { IntakeService } from '../../../04 HR-10 - Bulk Upload CVs/backend/src/intake/cv-upload.service';
import { CvAnalysisService } from './intake/cv-file-reader.service';
import { EvidenceService } from './intake/cv-scoring.service';
import { ProfilesService } from './intake/latest-cv-score.service';
import { CandidatesService } from '../../../06 HR-14 - Review & Correct Parsed CVs/backend/src/intake/candidate-records.service';
import { RankingService } from './intake/candidate-ranking.service';
import { ScansService } from './intake/hidden-text.service';

// Interviews, decisions and messages
import { PipelineController } from '../../../10 HR-07 - Move Candidates Through Stages/backend/src/pipeline/stages-and-booking.controller';
import { PipelineService } from '../../../10 HR-07 - Move Candidates Through Stages/backend/src/pipeline/stages-and-booking.service';
import { InterviewsController } from '../../../07 INT-01 - Tailored Interview Question Pack/backend/src/interviews/interview-feedback.controller';
import { InterviewsService } from '../../../07 INT-01 - Tailored Interview Question Pack/backend/src/interviews/interview-feedback.service';
import { HiringController } from '../../../11 HM-01 - Compare Shortlisted Candidates/backend/src/hiring/compare-and-decide.controller';
import { HiringService } from '../../../11 HM-01 - Compare Shortlisted Candidates/backend/src/hiring/compare-and-decide.service';
import { MessagesController } from '../../../13 HR-08 - Respectful Outcome Messages/backend/src/messages/candidate-messages.controller';
import { MessagesService } from '../../../13 HR-08 - Respectful Outcome Messages/backend/src/messages/candidate-messages.service';

// Privacy, reports and history
import { DataDeletionService } from '../../../14 HR-15 - Automatic Deletion After Retention Period/backend/src/privacy/candidate-data-deletion.service';
import { RetentionService } from '../../../15 HR-16 - Extend Retention With Candidate Agreement/backend/src/privacy/data-retention.service';
import { RetentionController } from '../../../15 HR-16 - Extend Retention With Candidate Agreement/backend/src/privacy/data-retention.controller';
import { ReportsController } from '../../../16 MGT-01 - Pipeline & Time-to-Hire Dashboard/backend/src/reports/dashboard-and-reports.controller';
import { ReportsService } from '../../../16 MGT-01 - Pipeline & Time-to-Hire Dashboard/backend/src/reports/dashboard-and-reports.service';
import { GovernanceController } from './governance/home-and-audit.controller';
import { CronController } from '../../../14 HR-15 - Automatic Deletion After Retention Period/backend/src/governance/daily-job.controller';
import { HomeService } from './governance/home-page.service';
import { AuditLogService } from './governance/audit-log-viewer.service';

// Every part is registered here
@Module({
  imports: [],
  controllers: [
    AppController,
    AuthController,
    AdminController,
    TeamController,
    PositionsController,
    IntakeController,
    PipelineController,
    InterviewsController,
    HiringController,
    MessagesController,
    ReportsController,
    GovernanceController,
    CronController,
    RetentionController,
  ],
  providers: [
    SupabaseService,
    AccessService,
    AuditService,
    SettingsService,
    AuthService,
    AuthGuard,
    AdminService,
    TeamService,
    AiService,
    HireLensAiService,
    PositionsService,
    IntakeService,
    CvAnalysisService,
    EvidenceService,
    ProfilesService,
    CandidatesService,
    RankingService,
    ScansService,
    PipelineService,
    InterviewsService,
    HiringService,
    MessagesService,
    DataDeletionService,
    RetentionService,
    ReportsService,
    HomeService,
    AuditLogService,
  ],
})
export class AppModule {}
