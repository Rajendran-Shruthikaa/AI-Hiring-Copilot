// FEATURE: CV upload, consent, ranking and hidden text checks.
// Receives what these screens ask for, and passes it on.
import { Delete, Controller, Get, Post, Patch, Body, Param, Query, Req, Res, UseGuards, UseInterceptors, UploadedFile, UploadedFiles, ParseUUIDPipe } from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { AuthGuard } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/sign-in/sign-in-check.guard';
import { IntakeService } from './cv-upload.service';
import { CandidatesService } from '../../../../06 HR-14 - Review & Correct Parsed CVs/backend/src/intake/candidate-records.service';
import { RankingService } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/intake/candidate-ranking.service';
import { ScansService } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/intake/hidden-text.service';

const UPLOAD_LIMITS = { fileSize: 10 * 1024 * 1024, files: 100 };

// CV upload, consent, candidates and hidden text checks
@Controller()
@UseGuards(AuthGuard)
export class IntakeController {
  constructor(
    private readonly intake: IntakeService,
    private readonly candidates: CandidatesService,
    private readonly ranking: RankingService,
    private readonly scans: ScansService,
  ) {}

  // Upload CVs
  @Post('intake/positions/:positionId/upload')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'files', maxCount: 100 },
        { name: 'proof', maxCount: 1 },
      ],
      { limits: { ...UPLOAD_LIMITS, files: 101 } },
    ),
  )
  upload(
    @Param('positionId', ParseUUIDPipe) positionId: string,
    @UploadedFiles() uploaded: { files?: Express.Multer.File[]; proof?: Express.Multer.File[] },
    @Body() body: { source?: string; notice_confirmed?: string; consent_source?: string; emails?: string; pending?: string; batch?: string },
    @Req() request: any,
  ) {
    return this.intake.upload(positionId, uploaded?.files ?? [], body ?? {}, request.user, uploaded?.proof?.[0]);
  }

  // Read the email address inside a CV
  @Post('intake/read-email')
  @UseInterceptors(FileInterceptor('file', { limits: UPLOAD_LIMITS }))
  readEmail(@UploadedFile() file: Express.Multer.File, @Req() request: any) {
    return this.intake.readEmail(file, request.user);
  }

  // Upload proof of consent
  @Post('intake/consent/proof')
  @UseInterceptors(FileInterceptor('proof', { limits: UPLOAD_LIMITS }))
  attachProof(@UploadedFile() file: Express.Multer.File, @Body() body: { application_ids?: string }, @Req() request: any) {
    return this.intake.attachProof(body?.application_ids, file, request.user);
  }

  // Open the proof of consent
  @Get('intake/applications/:applicationId/consent-proof')
  async proofFile(@Param('applicationId', ParseUUIDPipe) applicationId: string, @Req() request: any, @Res() response: Response) {
    const file = await this.intake.proofFile(applicationId, request.user);

    response.setHeader('Content-Type', 'application/octet-stream');
    response.setHeader('Content-Disposition', `attachment; filename="${file.name}"`);
    response.send(file.buffer);
  }

  // Progress of CV reading
  @Get('intake/positions/:positionId/queue')
  queue(@Param('positionId', ParseUUIDPipe) positionId: string, @Query('batch') batch: string | undefined, @Req() request: any) {
    return this.intake.queueStatus(positionId, request.user, batch || undefined);
  }

  // Check email addresses
  @Post('intake/positions/:positionId/check-emails')
  checkEmails(@Param('positionId', ParseUUIDPipe) positionId: string, @Body() body: { emails?: unknown }, @Req() request: any) {
    return this.intake.checkEmails(positionId, body?.emails, request.user);
  }

  // Consent list
  @Get('intake/consent')
  consentList(@Query('batch') batch: string | undefined, @Req() request: any) {
    return this.intake.consentList(request.user, batch || undefined);
  }

  // Update consent
  @Post('intake/consent')
  updateConsent(@Body() body: Record<string, unknown>, @Req() request: any) {
    return this.intake.updateConsent(body ?? {}, request.user);
  }

  // Confirm consent
  @Post('intake/consent/confirm')
  confirmConsent(@Body() body: Record<string, unknown>, @Req() request: any) {
    return this.intake.confirmConsent(body ?? {}, request.user);
  }

  // Remove an uploaded CV
  @Delete('intake/applications/:applicationId')
  removeUpload(@Param('applicationId', ParseUUIDPipe) applicationId: string, @Req() request: any) {
    return this.intake.removeUpload(applicationId, request.user);
  }

  // Try reading a CV again
  @Post('intake/documents/:documentId/retry')
  retry(@Param('documentId', ParseUUIDPipe) documentId: string, @Req() request: any) {
    return this.intake.retry(documentId, request.user);
  }

  // Score CVs again
  @Post('intake/positions/:positionId/rescore')
  rescore(@Param('positionId', ParseUUIDPipe) positionId: string, @Req() request: any) {
    return this.intake.rescore(positionId, request.user);
  }

  // ===== Ranking =====
  @Get('intake/positions/:positionId/ranking')
  rankingList(@Param('positionId', ParseUUIDPipe) positionId: string, @Req() request: any) {
    return this.ranking.ranking(positionId, request.user);
  }

  // Shortlist candidates
  @Post('intake/positions/:positionId/shortlist')
  shortlist(
    @Param('positionId', ParseUUIDPipe) positionId: string,
    @Body() body: { application_ids?: unknown; reason?: unknown },
    @Req() request: any,
  ) {
    return this.ranking.shortlist(positionId, body?.application_ids, request.user, body?.reason);
  }

  // Remove from the shortlist
  @Post('intake/positions/:positionId/unshortlist')
  unshortlist(
    @Param('positionId', ParseUUIDPipe) positionId: string,
    @Body() body: { application_id?: unknown },
    @Req() request: any,
  ) {
    return this.ranking.unshortlist(positionId, body?.application_id, request.user);
  }

  // ===== Candidates =====
  @Get('candidates')
  list(@Query('position_id') positionId: string, @Query('q') q: string, @Req() request: any) {
    return this.candidates.list(request.user, { position_id: positionId || undefined, q });
  }

  // Add a candidate
  @Post('candidates')
  create(@Body() body: Record<string, unknown>, @Req() request: any) {
    return this.candidates.create(body ?? {}, request.user);
  }

  // Candidate profile
  @Get('candidates/:applicationId')
  profile(@Param('applicationId', ParseUUIDPipe) applicationId: string, @Req() request: any) {
    return this.candidates.profile(applicationId, request.user);
  }

  // Edit a candidate
  @Patch('candidates/:applicationId')
  update(
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @Body() body: Record<string, unknown>,
    @Req() request: any,
  ) {
    return this.candidates.update(applicationId, body ?? {}, request.user);
  }

  // CV with personal details hidden
  @Get('candidates/:applicationId/blinded')
  blinded(@Param('applicationId', ParseUUIDPipe) applicationId: string, @Req() request: any) {
    return this.candidates.blinded(applicationId, request.user);
  }

  // Correct what was read from a CV
  @Post('candidates/:applicationId/corrections')
  correct(
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @Body() body: { fields?: Record<string, unknown>; evidence?: unknown },
    @Req() request: any,
  ) {
    return this.candidates.correct(applicationId, body ?? {}, request.user);
  }

  // ===== Telling candidates that AI is used =====
  @Get('notice')
  notice(@Req() request: any) {
    return this.candidates.notice(request.user);
  }

  // Security scan of one CV
  @Get('scans/:documentId')
  scan(@Param('documentId', ParseUUIDPipe) documentId: string, @Req() request: any) {
    return this.scans.detail(documentId, request.user);
  }

  // Keep or set aside a flagged CV
  @Post('scans/:documentId/review')
  review(
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Body() body: { action?: unknown; note?: unknown },
    @Req() request: any,
  ) {
    return this.scans.review(documentId, body?.action, body?.note, request.user);
  }
}
