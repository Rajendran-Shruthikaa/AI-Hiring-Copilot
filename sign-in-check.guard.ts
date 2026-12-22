// Checks who is asking, on every request (story SYS-01b).
// 1. The website sends a sign-in token (a digital pass)
// 2. We check it is real
// 3. We look up the person's role
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { SupabaseService } from '../database-connection/database-connection.service';
import { AuthService } from './sign-in.service';

// Read the user id from the token (not trusted yet)
function claimedUserId(token: string): string | null {
  try {
    const { sub } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));

    return typeof sub === 'string' && /^[0-9a-f-]{36}$/i.test(sub) ? sub : null;
  } catch {
    return null;
  }
}

// Blocks anyone who is not signed in staff. Candidates cannot sign in.
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly authService: AuthService,
  ) {}

  // Let the request through only if the person is signed in
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authorization = request.headers.authorization;

    if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) {
      throw new UnauthorizedException('Please sign in');
    }

    const token = authorization.slice(7).trim();

    if (!token) throw new UnauthorizedException('Please sign in');

    // Load the profile while the token is checked, to save time
    const claimed = claimedUserId(token);
    const early = claimed ? this.authService.loadProfile(claimed, null) : null;
    early?.catch(() => undefined);

    const { data, error } = await this.supabaseService.getAdminClient().auth.getUser(token);

    if (error || !data.user) {
      throw new UnauthorizedException('Your session has expired. Please sign in again.');
    }

    const email = data.user.email ?? null;

    request.user =
      early && claimed === data.user.id
        ? { ...(await early), email }
        : await this.authService.loadProfile(data.user.id, email);
    request.accessToken = token;

    return true;
  }
}
