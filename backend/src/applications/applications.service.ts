import {
  Injectable,
  ForbiddenException,
  BadRequestException,
  InternalServerErrorException,
  ConflictException,
} from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly supabaseService: SupabaseService,
  ) {}

  async apply(
    positionId: string,
    aiConsent: boolean,
    user: any,
    token: string,
  ) {
    if (user.role !== 'candidate') {
      throw new ForbiddenException(
        'Only candidates can apply for vacancies',
      );
    }

    if (typeof aiConsent !== 'boolean') {
      throw new BadRequestException(
        'AI consent choice is required',
      );
    }

    const supabase =
      this.supabaseService.getClient(token);

    const { data, error } = await supabase
      .from('applications')
      .insert({
        candidate_id: user.id,
        position_id: positionId,
        ai_consent: aiConsent,
        status: 'applied',
      })
      .select()
      .single();

    if (error?.code === '23505') {
      throw new ConflictException(
        'You have already applied for this position',
      );
    }

    if (error) {
      throw new BadRequestException(
        'Unable to submit application',
      );
    }

    return data;
  }

  async getMyApplications(
    user: any,
    token: string,
  ) {
    if (user.role !== 'candidate') {
      throw new ForbiddenException(
        'Only candidates can access this endpoint',
      );
    }

    const supabase =
      this.supabaseService.getClient(token);

    const { data, error } = await supabase
      .from('applications')
      .select('*')
      .eq('candidate_id', user.id)
      .order('applied_at', {
        ascending: false,
      });

    if (error) {
      throw new InternalServerErrorException(
        'Unable to retrieve applications',
      );
    }

    return data;
  }
}