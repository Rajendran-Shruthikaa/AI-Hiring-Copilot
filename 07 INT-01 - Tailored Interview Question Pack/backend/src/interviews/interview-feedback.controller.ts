// FEATURE: Interview questions, score sheet and AI summary (stories INT-01, INT-02, INT-03).
// Receives what the interviewer's screens ask for.
import { Controller, Get, Post, Put, Patch, Delete, Body, Param, Req, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { AuthGuard } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/sign-in/sign-in-check.guard';
import { InterviewsService } from './interview-feedback.service';

// Interview questions, score sheet and summary
@Controller('interviews')
@UseGuards(AuthGuard)
export class InterviewsController {
  constructor(private readonly interviews: InterviewsService) {}

  // My interviews
  @Get('mine')
  mine(@Req() request: any) {
    return this.interviews.mine(request.user);
  }

  // Question list
  @Get(':applicationId/pack')
  pack(@Param('applicationId', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.interviews.pack(id, request.user);
  }

  // Write questions for this candidate
  @Post(':applicationId/pack/generate')
  generate(@Param('applicationId', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>, @Req() request: any) {
    return this.interviews.generatePack(id, request.user, body?.count, body?.mode);
  }

  // Add a question
  @Post(':applicationId/pack/questions')
  addQuestion(@Param('applicationId', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>, @Req() request: any) {
    return this.interviews.addQuestion(id, body ?? {}, request.user);
  }

  // Edit a question
  @Patch('questions/:questionId')
  updateQuestion(@Param('questionId', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>, @Req() request: any) {
    return this.interviews.updateQuestion(id, body ?? {}, request.user);
  }

  // Delete a question
  @Delete('questions/:questionId')
  deleteQuestion(@Param('questionId', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.interviews.deleteQuestion(id, request.user);
  }

  // Swap a question for another
  @Post('questions/:questionId/swap')
  swap(@Param('questionId', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.interviews.swapQuestion(id, request.user);
  }

  // Score sheet
  @Get(':applicationId/scorecard')
  scorecard(@Param('applicationId', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.interviews.scorecard(id, request.user);
  }

  // Save a draft score sheet
  @Put(':applicationId/scorecard/draft')
  saveDraft(@Param('applicationId', ParseUUIDPipe) id: string, @Body() body: { scores?: unknown }, @Req() request: any) {
    return this.interviews.saveDraft(id, body ?? {}, request.user);
  }

  // Reopen a score sheet
  @Post(':applicationId/scorecard/reopen')
  reopen(@Param('applicationId', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.interviews.reopen(id, request.user);
  }

  // Submit the score sheet
  @Post(':applicationId/scorecard/submit')
  submit(@Param('applicationId', ParseUUIDPipe) id: string, @Body() body: { scores?: unknown }, @Req() request: any) {
    return this.interviews.submit(id, body ?? {}, request.user);
  }

  // Summary
  @Get(':applicationId/summary')
  summary(@Param('applicationId', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.interviews.summary(id, request.user);
  }

  // Write the AI summary
  @Post(':applicationId/summary/generate')
  generateSummary(@Param('applicationId', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.interviews.generateSummary(id, request.user);
  }

  // Edit the summary
  @Put(':applicationId/summary')
  editSummary(@Param('applicationId', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>, @Req() request: any) {
    return this.interviews.editSummary(id, body ?? {}, request.user);
  }

  // Approve the summary
  @Post(':applicationId/summary/approve')
  approveSummary(@Param('applicationId', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.interviews.approveSummary(id, request.user);
  }

  // Throw away the summary
  @Delete(':applicationId/summary')
  discardSummary(@Param('applicationId', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.interviews.discardSummary(id, request.user);
  }
}
