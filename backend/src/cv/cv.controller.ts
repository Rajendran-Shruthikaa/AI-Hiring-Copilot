
import {
  Controller,
  Post,
  Body,
} from '@nestjs/common';

import { CvParserService } from './cv-parser.service';

@Controller('cv')
export class CvController {
  constructor(
    private readonly cvParserService: CvParserService,
  ) {}

  @Post('parse')
  parseCv(@Body() body: { text: string }) {
    return this.cvParserService.parseCv(body?.text);
  }
}
