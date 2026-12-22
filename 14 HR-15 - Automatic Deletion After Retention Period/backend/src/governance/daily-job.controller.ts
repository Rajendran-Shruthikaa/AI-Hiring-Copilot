// The daily job is protected by a secret (CRON_SECRET), so only the hosting service can run it.
// FEATURE: The job that runs once a day on the live website
import { Controller, Get, Headers, UnauthorizedException } from '@nestjs/common';
import { bearerMatches } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/live-site-helpers';
import { IntakeService } from '../../../../04 HR-10 - Bulk Upload CVs/backend/src/intake/cv-upload.service';
import { RetentionService } from '../../../../15 HR-16 - Extend Retention With Candidate Agreement/backend/src/privacy/data-retention.service';
import { ReportsService } from '../../../../16 MGT-01 - Pipeline & Time-to-Hire Dashboard/backend/src/reports/dashboard-and-reports.service';

// Once a day, on the live website only:
// 1. Delete data that is past its date
// 2. Send scheduled reports
// 3. Finish reading CVs that got stuck
@Controller('cron')
export class CronController {
  constructor(
    private readonly intake: IntakeService,
    private readonly retention: RetentionService,
    private readonly reports: ReportsService,
  ) {}

  // The daily job: data clean-up and scheduled reports
  @Get('daily')
  async daily(@Headers('authorization') authorization?: string) {
    if (!bearerMatches(authorization, process.env.CRON_SECRET)) {
      throw new UnauthorizedException();
    }

    const [retention, reports, processing] = await Promise.allSettled([
      this.retention.runRetention(),
      this.reports.runSchedules(),
      this.intake.resumePending(),
    ]);
    // Turns each job's result into "ok" or the error message
    const outcome = (result: PromiseSettledResult<unknown>) =>
      result.status === 'fulfilled' ? 'ok' : result.reason instanceof Error ? result.reason.message : 'failed';

    return {
      retention: outcome(retention),
      reports: outcome(reports),
      processing: outcome(processing),
    };
  }
}
