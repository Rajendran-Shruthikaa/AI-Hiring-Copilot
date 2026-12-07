import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly supabaseService: SupabaseService,
  ) {}

  async login(email: string, password: string) {
    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !email.trim() ||
      !password
    ) {
      throw new BadRequestException(
        'Email and password are required',
      );
    }

    const supabase = this.supabaseService.getClient();

    const { data, error } =
      await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

    if (error || !data.user || !data.session) {
      throw new UnauthorizedException(
        'Invalid email or password',
      );
    }

    const authenticatedClient =
      this.supabaseService.getClient(
        data.session.access_token,
      );

    const { data: profile, error: profileError } =
      await authenticatedClient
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

    return {
      message: 'Login successful',
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in,
      user: {
        id: profile.id,
        email: data.user.email,
        full_name: profile.full_name,
        role: profile.role,
      },
    };
  }
}