import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Req,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';

import { PositionsService } from './positions.service';
import { AuthGuard } from '../auth/auth.guard';

@Controller('positions')
@UseGuards(AuthGuard)
export class PositionsController {
  constructor(
    private readonly positionsService: PositionsService,
  ) {}

  @Post()
  createPosition(
    @Body() body: {
      title: string;
      description: string;
    },
    @Req() request: any,
  ) {
    return this.positionsService.createPosition(
      body?.title,
      body?.description,
      request.user,
      request.accessToken,
    );
  }

  @Get()
  getAllPositions(@Req() request: any) {
    return this.positionsService.getAllPositions(
      request.accessToken,
    );
  }

  @Post(':id/requirements')
  addRequirement(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      skill_name: string;
      requirement_type: string;
    },
    @Req() request: any,
  ) {
    return this.positionsService.addRequirement(
      id,
      body?.skill_name,
      body?.requirement_type,
      request.user,
      request.accessToken,
    );
  }

  @Get(':id/requirements')
  getRequirements(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: any,
  ) {
    return this.positionsService.getRequirements(
      id,
      request.user,
      request.accessToken,
    );
  }

  @Post(':id/approve')
  approvePosition(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: any,
  ) {
    return this.positionsService.approvePosition(
      id,
      request.user,
      request.accessToken,
    );
  }
}