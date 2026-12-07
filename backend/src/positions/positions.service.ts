
import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class PositionsService {
  constructor(
    private readonly supabaseService: SupabaseService,
  ) {}

  async createPosition(
    title: string,
    description: string,
    user: any,
    token: string,
  ) {
    if (user.role !== 'hr') {
      throw new ForbiddenException(
        'Only HR can create job positions',
      );
    }

    if (
      typeof title !== 'string' ||
      typeof description !== 'string' ||
      !title.trim() ||
      !description.trim()
    ) {
      throw new BadRequestException(
        'Job title and description are required',
      );
    }

    const supabase =
      this.supabaseService.getClient(token);

    const { data, error } = await supabase
      .from('positions')
      .insert({
        title: title.trim(),
        description: description.trim(),
        created_by: user.id,
        status: 'draft',
      })
      .select()
      .single();

    if (error) {
      throw new InternalServerErrorException(
        'Unable to create job position',
      );
    }

    return data;
  }

  async getAllPositions(token: string) {
    const supabase =
      this.supabaseService.getClient(token);

    const { data, error } = await supabase
      .from('positions')
      .select('id, title, description, status, created_at')
      .order('created_at', {
        ascending: false,
      });

    if (error) {
      throw new InternalServerErrorException(
        'Unable to retrieve positions',
      );
    }

    return data;
  }

  async addRequirement(
    positionId: string,
    skillName: string,
    requirementType: string,
    user: any,
    token: string,
  ) {
    if (user.role !== 'hr') {
      throw new ForbiddenException(
        'Only HR can add requirements',
      );
    }

    if (
      typeof skillName !== 'string' ||
      !skillName.trim() ||
      !['must_have', 'nice_to_have'].includes(
        requirementType,
      )
    ) {
      throw new BadRequestException(
        'Invalid job requirement',
      );
    }

    const supabase =
      this.supabaseService.getClient(token);

    const { data, error } = await supabase
      .from('job_requirements')
      .insert({
        position_id: positionId,
        skill_name: skillName.trim(),
        requirement_type: requirementType,
        is_approved: false,
      })
      .select()
      .single();

    if (error) {
      throw new BadRequestException(
        'Unable to add requirement to this position',
      );
    }

    return data;
  }

  async getRequirements(
    positionId: string,
    user: any,
    token: string,
  ) {
    if (user.role !== 'hr') {
      throw new ForbiddenException(
        'Only HR can retrieve requirements',
      );
    }

    const supabase =
      this.supabaseService.getClient(token);

    const { data, error } = await supabase
      .from('job_requirements')
      .select('*')
      .eq('position_id', positionId);

    if (error) {
      throw new InternalServerErrorException(
        'Unable to retrieve requirements',
      );
    }

    return data;
  }

  async approvePosition(
    positionId: string,
    user: any,
    token: string,
  ) {
    if (user.role !== 'hr') {
      throw new ForbiddenException(
        'Only HR can approve positions',
      );
    }

    const supabase =
      this.supabaseService.getClient(token);

    const { error } = await supabase.rpc(
      'approve_position',
      {
        p_position_id: positionId,
      },
    );

    if (error) {
      throw new BadRequestException(
        'Unable to approve position. Check ownership, status and requirements.',
      );
    }

    return {
      message: 'Position approved successfully',
      position_id: positionId,
      status: 'approved',
    };
  }
}