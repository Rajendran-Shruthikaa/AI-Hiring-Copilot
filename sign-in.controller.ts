// FEATURE: Sign-in (story SYS-01).
// Receives what the sign-in page sends, and passes it to sign-in.service.ts.
import { Body, Controller, Get, Post, HttpCode, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './sign-in.service';
import { AuthGuard } from './sign-in-check.guard';

// Sign-in
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Sign in
  @Post('login')
  @HttpCode(200)
  login(@Body() body: { email?: unknown; password?: unknown; role?: unknown }) {
    return this.authService.login(body?.email, body?.password, body?.role);
  }

  // Stay signed in
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() body: { refresh_token?: unknown }) {
    return this.authService.refresh(body?.refresh_token);
  }

  // Who is signed in
  @Get('me')
  @UseGuards(AuthGuard)
  me(@Req() request: any) {
    return this.authService.publicUser(request.user);
  }

  // Sign out
  @Post('logout')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  logout(@Req() request: any) {
    return this.authService.logout(request.user, request.accessToken);
  }

  // A new user, or one who forgot, chooses a password
  @Post('set-password')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  setPassword(@Body() body: { password?: unknown }, @Req() request: any) {
    return this.authService.setPassword(request.user, body?.password);
  }
}
