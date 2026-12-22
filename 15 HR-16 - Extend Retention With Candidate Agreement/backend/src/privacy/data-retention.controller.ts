// FEATURE: Data retention (stories HR-15 and HR-16).
// Receives what the Retention screen asks for and passes it to the retention service.
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/sign-in/sign-in-check.guard';
import { RetentionService } from './data-retention.service';

// Retention addresses
@Controller('privacy/retention')
@UseGuards(AuthGuard)
export class RetentionController {
  constructor(private readonly retention: RetentionService) {}

  // The list of CVs and their delete dates
  @Get()
  overview(@Req() request: any) {
    return this.retention.overview(request.user);
  }

  // Download the list
  @Get('export')
  async export(@Req() request: any, @Res() response: Response) {
    const { fileName, csv } = await this.retention.exportCsv(request.user);

    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    response.send(csv);
  }

  // Put a CV on hold
  @Post(':applicationId/hold')
  hold(@Param('applicationId', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>, @Req() request: any) {
    return this.retention.hold(id, body ?? {}, request.user);
  }

  // Release a hold
  @Post(':applicationId/release')
  release(@Param('applicationId', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.retention.release(id, request.user);
  }

  // Reminder text for a candidate who has not given consent
  @Get(':applicationId/reminder')
  reminder(@Param('applicationId', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.retention.reminder(id, request.user);
  }

  // Record that the candidate was reminded
  @Post(':applicationId/remind')
  remind(@Param('applicationId', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>, @Req() request: any) {
    return this.retention.remind(id, body ?? {}, request.user);
  }

  // Keep the CV longer, with the candidate's agreement
  @Post(':applicationId/extend')
  extend(@Param('applicationId', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>, @Req() request: any) {
    return this.retention.extend(id, body ?? {}, request.user);
  }
}
