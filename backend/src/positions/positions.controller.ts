
import {
  Controller,
  Get,
  Post,
  Body,
} from '@nestjs/common';

import { PositionsService } from './positions.service';

@Controller('positions')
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
  ) {
    return this.positionsService.createPosition(
      body?.title,
      body?.description,
    );
  }

  @Get()
  getAllPositions() {
    return this.positionsService.getAllPositions();
  }
}
