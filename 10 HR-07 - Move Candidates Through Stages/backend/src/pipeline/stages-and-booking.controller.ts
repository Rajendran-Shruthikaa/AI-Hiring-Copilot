// FEATURE: Hiring stages and interview booking (story HR-07).
// Receives what these screens ask for.
import { Query, Controller, Get, Post, Put, Body, Param, Req, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { AuthGuard } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/sign-in/sign-in-check.guard';
import { BadRequestException } from '@nestjs/common';
import { PipelineService, CLOSE_REASON_LABELS } from './stages-and-booking.service';
import { MessagesService } from '../../../../13 HR-08 - Respectful Outcome Messages/backend/src/messages/candidate-messages.service';
import { CLOSE_REASONS } from '../../../../13 HR-08 - Respectful Outcome Messages/backend/src/messages/standard-message-wording';

// Hiring stages and booking
@Controller('pipeline')
@UseGuards(AuthGuard)
export class PipelineController {
  constructor(
    private readonly pipeline: PipelineService,
    private readonly messages: MessagesService,
  ) {}

  // One candidate's record
  @Get('applications/:applicationId/record')
  record(@Param('applicationId', ParseUUIDPipe) applicationId: string, @Req() request: any) {
    return this.pipeline.record(applicationId, request.user);
  }

  // Close a candidate with a reason, and prepare a message
  @Post('applications/:applicationId/close')
  async close(
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @Body() body: { reason?: unknown; note?: unknown },
    @Req() request: any,
  ) {
    const label = typeof body?.reason === 'string' && CLOSE_REASON_LABELS.includes(body.reason) ? body.reason : null;

    if (!label) throw new BadRequestException('Choose a reason for closing');

    const note = typeof body?.note === 'string' ? body.note.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
    const before = await this.pipeline.stageOf(applicationId, request.user);
    const moved = await this.pipeline.moveStage(applicationId, 'closed', note ? `${label}. ${note}` : label, request.user);
    // Show the CV as Withdrawn when that is the reason
    if (label === 'Consent withdrawn') await this.pipeline.withdrawConsent(applicationId, request.user);

    let kind = CLOSE_REASONS.find(r => r.label === label)!.kind;

    if (kind === 'not_shortlisted' && ['interview', 'manager_review', 'offer'].includes(before)) kind = 'not_chosen';

    const draft = await this.messages.autoDraft(applicationId, kind, request.user.id);

    return { ...moved, message_id: draft.id, message: 'Closed. An outcome message is drafted for you to check.' };
  }

  // Prepare the offer message. The candidate moves when it is sent.
  @Post('applications/:applicationId/prepare-offer')
  async prepareOffer(@Param('applicationId', ParseUUIDPipe) applicationId: string, @Req() request: any) {
    await this.pipeline.stageOf(applicationId, request.user);
    const draft = await this.messages.autoDraft(applicationId, 'offer', request.user.id);

    return { message_id: draft.id };
  }

  // My free interview times
  @Get('my-availability')
  myAvailability(@Query('week') week: string, @Req() request: any) {
    return this.pipeline.myAvailability(request.user, week);
  }

  // Save my free times
  @Put('my-availability')
  saveAvailability(@Body() body: { days?: unknown }, @Req() request: any) {
    return this.pipeline.saveAvailability(body ?? {}, request.user);
  }

  // Pipeline board of a position
  @Get('positions/:positionId')
  board(@Param('positionId', ParseUUIDPipe) positionId: string, @Req() request: any) {
    return this.pipeline.board(positionId, request.user);
  }

  // Move a candidate to another stage
  @Post('applications/:applicationId/move')
  move(
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @Body() body: { to_stage?: unknown; reason?: unknown },
    @Req() request: any,
  ) {
    return this.pipeline.moveStage(applicationId, body?.to_stage, body?.reason, request.user);
  }

  // Free times for booking
  @Get('applications/:applicationId/availability')
  availability(@Param('applicationId', ParseUUIDPipe) applicationId: string, @Query('week') week: string, @Req() request: any) {
    return this.pipeline.availability(applicationId, week, request.user);
  }

  // Book the interview
  @Post('applications/:applicationId/book')
  book(
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @Body() body: { interviewer_id?: unknown; interview_at?: unknown },
    @Req() request: any,
  ) {
    return this.pipeline.book(applicationId, body ?? {}, request.user);
  }

  // Record that the candidate was told
  @Post('applications/:applicationId/informed')
  informed(@Param('applicationId', ParseUUIDPipe) applicationId: string, @Req() request: any) {
    return this.pipeline.informed(applicationId, request.user);
  }
}
