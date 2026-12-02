
import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {

  @Get()
  getProjectInfo() {
    return {
      project: 'AI-Assisted Hiring Copilot',
      sprint: 'Sprint 1.1',
      status: 'Backend running',
    };
  }

  @Get('health')
  healthCheck() {
    return {
      status: 'healthy',
      framework: 'NestJS',
      version: '1.0.0',
    };
  }
}
