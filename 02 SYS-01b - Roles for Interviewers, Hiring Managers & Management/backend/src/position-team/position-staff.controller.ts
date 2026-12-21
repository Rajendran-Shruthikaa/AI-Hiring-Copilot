// FEATURE: Who works on each position (story SYS-01b)
import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/sign-in/sign-in-check.guard';
import { TeamService } from './position-staff.service';

// Who works on each position
@Controller('team')
@UseGuards(AuthGuard)
export class TeamController {
  constructor(private readonly teamService: TeamService) {}

  // List staff
  @Get('staff')
  listStaff(@Req() request: any) {
    return this.teamService.listStaff(request.user);
  }
}
