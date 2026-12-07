import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly supabaseService: SupabaseService,
  ) {}

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest();

    const authorization =
      request.headers.authorization;

    if (
      typeof authorization !== 'string' ||
      !authorization.startsWith('Bearer ')
    ) {
      throw new UnauthorizedException(
        'Access token is required',
      );
    }

    const token = authorization.slice(7).trim();

    if (!token) {
      throw new UnauthorizedException(
        'Access token is required',
      );
    }

    const supabase =
      this.supabaseService.getClient(token);

    const { data, error } =
      await supabase.auth.getUser(token);

    if (error || !data.user) {
      throw new UnauthorizedException(
        'Invalid or expired access token',
      );
    }

    const { data: profile, error: profileError } =
      await supabase
        .from('profiles')
        .select('id, full_name, role')
        .eq('id', data.user.id)
        .single();

    if (
      profileError ||
      !profile ||
      !['hr', 'candidate'].includes(profile.role)
    ) {
      throw new ForbiddenException(
        'Valid user profile not found',
      );
    }

    request.user = profile;
    request.accessToken = token;

    return true;
  }
}