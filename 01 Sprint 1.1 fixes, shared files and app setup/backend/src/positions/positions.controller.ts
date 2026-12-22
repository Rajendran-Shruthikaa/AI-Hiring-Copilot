// FEATURE: Create a position and approve its skills list (stories HR-01 and HR-02).
// Receives what these screens ask for.
import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  ParseUUIDPipe,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '../sign-in/sign-in-check.guard';
import { requireRole } from '../common/user-roles';
import { CvAnalysisService, CvAttentionError } from '../intake/cv-file-reader.service';
import { PositionsService } from './positions.service';

// Positions and their skills lists
@Controller('positions')
@UseGuards(AuthGuard)
export class PositionsController {
  constructor(
    private readonly positions: PositionsService,
    private readonly analysis: CvAnalysisService,
  ) {}

  // List positions
  @Get()
  list(@Query('include_closed') includeClosed: string, @Req() request: any) {
    return this.positions.list(request.user, includeClosed === 'true');
  }

  // Create a position
  @Post()
  create(@Body() body: Record<string, unknown>, @Req() request: any) {
    return this.positions.create(body ?? {}, request.user);
  }

  // Next reference number
  @Get('next-reference')
  async nextReference(@Query('department') department: string, @Req() request: any) {
    requireRole(request.user, 'hr');

    return { reference: await this.positions.nextReference(typeof department === 'string' ? department : '') };
  }

  // Preview skills from a job description
  @Post('preview')
  preview(@Body() body: { title?: unknown; description?: unknown }, @Req() request: any) {
    return this.positions.preview(body?.title, body?.description, request.user);
  }

  // Read the job description from an uploaded file
  @Post('extract-description')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  async extractDescription(@UploadedFile() file: Express.Multer.File, @Req() request: any) {
    requireRole(request.user, 'hr');

    if (!file) throw new BadRequestException('Choose a .docx, .pdf or .txt file');

    const format = this.analysis.detectFormat(file.originalname, file.buffer);

    if (!format || format === 'image') {
      throw new BadRequestException('Upload the job description as .docx, .pdf or .txt');
    }

    try {
      const result = await this.analysis.analyse(file.buffer, file.originalname);

      return { text: result.pages.map(p => p.lines.join('\n')).join('\n\n').slice(0, 20000) };
    } catch (error) {
      if (error instanceof CvAttentionError) throw new BadRequestException(error.reason);

      throw error;
    }
  }

  // Open a position
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.positions.get(id, request.user);
  }

  // Edit a position (including the job description)
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>, @Req() request: any) {
    return this.positions.update(id, body ?? {}, request.user);
  }

  // Close a position
  @Post(':id/close')
  close(@Param('id', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.positions.close(id, request.user);
  }

  // Write the skills list with AI
  @Post(':id/generate')
  generate(@Param('id', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.positions.generate(id, request.user);
  }

  // Read the skills list
  @Get(':id/skills')
  skills(@Param('id', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.positions.skills(id, request.user);
  }

  // Save the skills list
  @Put(':id/skills')
  saveSkills(@Param('id', ParseUUIDPipe) id: string, @Body() body: { items?: unknown }, @Req() request: any) {
    return this.positions.saveSkills(id, body ?? {}, request.user);
  }

  // Approve the skills list
  @Post(':id/approve')
  approve(@Param('id', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.positions.approve(id, request.user);
  }
}
