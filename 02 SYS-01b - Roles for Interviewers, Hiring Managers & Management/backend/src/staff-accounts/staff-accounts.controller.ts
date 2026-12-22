// FEATURE: Team members and their roles (story SYS-01b).
// This file receives what the "Team and roles" screen asks for, and passes it on to staff-accounts.service.ts.
import { Controller, Get, Post, Patch, Put, Body, Param, Req, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { AuthGuard } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/sign-in/sign-in-check.guard';
import { AdminService } from './staff-accounts.service';

// Team members and app settings
@Controller('admin')
@UseGuards(AuthGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  // List all users
  @Get('users')
  users(@Req() request: any) {
    return this.admin.users(request.user);
  }

  // Invite a new user
  @Post('users/invite')
  invite(@Body() body: Record<string, unknown>, @Req() request: any) {
    return this.admin.invite(request.user, body ?? {});
  }

  // Import many users from a CSV
  @Post('users/import')
  import(@Body() body: { csv?: unknown }, @Req() request: any) {
    return this.admin.importUsers(request.user, body?.csv);
  }

  // Edit one user
  @Patch('users/:id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>, @Req() request: any) {
    return this.admin.updateUser(request.user, id, body ?? {});
  }

  // Make a new sign-in link for a user
  @Post('users/:id/link')
  link(@Param('id', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.admin.signInLink(request.user, id);
  }

  // Mark that the user has been told
  @Post('users/:id/informed')
  informed(@Param('id', ParseUUIDPipe) id: string, @Req() request: any) {
    return this.admin.informed(request.user, id);
  }

  // Suspend or restore a user
  @Post('users/:id/suspend')
  suspend(@Param('id', ParseUUIDPipe) id: string, @Body() body: { suspended?: unknown }, @Req() request: any) {
    return this.admin.setSuspended(request.user, id, body?.suspended !== false);
  }

  // Read the settings
  @Get('settings')
  settings(@Req() request: any) {
    return this.admin.getSettings(request.user);
  }

  // Save the settings
  @Put('settings')
  saveSettings(@Body() body: Record<string, unknown>, @Req() request: any) {
    return this.admin.saveSettings(request.user, body ?? {});
  }
}
