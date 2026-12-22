// FEATURE: Messages to candidates (story HR-08).
// Receives what the Messages screen asks for.
import { Controller, Get, Post, Put, Patch, Delete, Body, Param, Req, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { AuthGuard } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/sign-in/sign-in-check.guard';
import { MessagesService } from './candidate-messages.service';

// Messages
@Controller('messages')
@UseGuards(AuthGuard)
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  // Standard outcome messages
  @Get('outcome-templates')
  outcomeTemplates(@Req() request: any) {
    return this.messages.outcomeTemplates(request.user);
  }

  // Save an outcome message
  @Put('outcome-templates/:kind')
  saveOutcomeTemplate(@Param('kind') kind: string, @Body() body: Record<string, unknown>, @Req() request: any) {
    return this.messages.saveOutcomeTemplate(kind, body ?? {}, request.user);
  }

  // Reset to the standard wording
  @Delete('outcome-templates/:kind')
  resetOutcomeTemplate(@Param('kind') kind: string, @Req() request: any) {
    return this.messages.resetOutcomeTemplate(kind, request.user);
  }

  // Drafts
  @Get('drafts')
  drafts(@Req() request: any) {
    return this.messages.drafts(request.user);
  }

  // New draft
  @Post('drafts')
  createDraft(@Body() body: { template_id?: unknown; application_id?: unknown }, @Req() request: any) {
    return this.messages.createDraft(body ?? {}, request.user);
  }

  // Open a draft
  @Get('drafts/:id')
  getDraft(@Param('id', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.messages.getDraft(id, request.user);
  }

  // Edit a draft
  @Patch('drafts/:id')
  updateDraft(@Param('id', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>, @Req() request: any) {
    return this.messages.updateDraft(id, body ?? {}, request.user);
  }

  // Approve and mark as sent
  @Post('drafts/:id/send')
  send(@Param('id', ParseUUIDPipe) id: string, @Body() body: { checklist?: unknown; move_stage?: unknown; told?: unknown }, @Req() request: any) {
    return this.messages.approveAndSend(id, body ?? {}, request.user);
  }

  // Undo
  @Post('drafts/:id/undo')
  undo(@Param('id', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.messages.undo(id, request.user);
  }
  // Change the tone
  @Post('drafts/:id/tone')
  tone(@Param('id', ParseUUIDPipe) id: string, @Body() body: { tone?: unknown }, @Req() request: any) {
    return this.messages.setTone(id, body?.tone, request.user);
  }

}
