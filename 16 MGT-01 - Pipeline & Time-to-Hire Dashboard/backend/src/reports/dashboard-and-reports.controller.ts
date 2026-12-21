// FEATURE: Management dashboard and reports (stories MGT-01 and MGT-02).
// Receives what these screens ask for.
import { Controller, Get, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/sign-in/sign-in-check.guard';
import { ReportsService } from './dashboard-and-reports.service';

// Reports
@Controller('reports')
@UseGuards(AuthGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  // Dashboard numbers
  @Get('dashboard')
  dashboard(@Query('range') range: string, @Query('department') department: string, @Req() request: any) {
    return this.reports.dashboard(request.user, range, department);
  }

  // Download a report
  @Get('download')
  async download(@Query() query: Record<string, string>, @Req() request: any, @Res() response: Response) {
    const file = await this.reports.exportReports(request.user, {
      reports: (query.reports ?? '').split(',').filter(Boolean),
      format: query.format,
      from: query.from,
      to: query.to,
      department: query.position ? `position:${query.position}` : query.department,
    });

    response.setHeader('Content-Type', file.contentType);
    response.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    response.send(file.buffer);
  }
}
