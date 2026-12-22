import { Controller, Get, Post, Body, Param, Query, Req, Res, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/sign-in/sign-in-check.guard';
import { HiringService } from './compare-and-decide.service';

// FEATURE: Compare candidates and make the hiring decision (stories HM-01 and HM-02).
// Receives what the hiring manager's screens ask for.
function ids(value: unknown): string[] {
  // Turns "a,b,c" from the page address into a list, at most 4
  const list: string[] = [];
  if (typeof value !== 'string') return list;

  for (const part of value.split(',')) {
    const id = part.trim();
    if (id !== '' && list.length < 4) list.push(id);
  }

  return list;
}

// Hiring manager: compare and decide
@Controller('hiring')
@UseGuards(AuthGuard)
export class HiringController {
  constructor(private readonly hiring: HiringService) {}

  // Compare candidates side by side
  @Get('positions/:positionId/compare')
  compare(@Param('positionId', ParseUUIDPipe) positionId: string, @Query('ids') q: string, @Req() request: any) {
    return this.hiring.compare(positionId, ids(q), request.user);
  }

  // Overview of positions
  @Get('overview')
  overview(@Req() request: any) {
    return this.hiring.overview(request.user);
  }

  // Comparison as a PDF
  @Get('positions/:positionId/compare/pdf')
  async exportPdf(
    @Param('positionId', ParseUUIDPipe) positionId: string,
    @Query('ids') q: string,
    @Req() request: any,
    @Res() response: Response,
  ) {
    const { fileName, pdf } = await this.hiring.exportComparisonPdf(positionId, ids(q), request.user);

    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    response.send(pdf);
  }

  // Open the decision form
  @Get('decisions/:applicationId')
  form(@Param('applicationId', ParseUUIDPipe) applicationId: string, @Req() request: any) {
    return this.hiring.decisionForm(applicationId, request.user);
  }

  // Undo a choice
  @Post('decisions/:applicationId/remove')
  removeChoice(@Param('applicationId', ParseUUIDPipe) applicationId: string, @Req() request: any) {
    return this.hiring.removeChoice(applicationId, request.user);
  }

  // Record the final decision
  @Post('decisions/:applicationId')
  decide(
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @Body() body: { decision?: unknown; rationale?: unknown; share_with_hr?: unknown; main_reason?: unknown; snapshot?: unknown; replaces?: unknown },
    @Req() request: any,
  ) {
    return this.hiring.decide(applicationId, body ?? {}, request.user);
  }
}
