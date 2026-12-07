import {
  Injectable,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';

import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class ScreeningService {
  constructor(
    private readonly supabaseService: SupabaseService,
  ) {}

  async getBlindScreening(
    positionId: string,
    user: any,
    token: string,
  ) {
    if (user.role !== 'hr') {
      throw new ForbiddenException(
        'Only HR users can access screening',
      );
    }

    const client =
      this.supabaseService.getClient(token);

    const { data: position, error: positionError } =
      await client
        .from('positions')
        .select('id, title, status')
        .eq('id', positionId)
        .eq('created_by', user.id)
        .single();

    if (
      positionError ||
      !position ||
      position.status !== 'approved'
    ) {
      throw new ForbiddenException(
        'Approved position not accessible',
      );
    }

    const [
      applications,
      profiles,
      matches,
      flags,
    ] = await Promise.all([
      client.rpc('get_blind_applications', {
        p_position_id: positionId,
      }),

      client.rpc('get_blind_profiles', {
        p_position_id: positionId,
      }),

      client.rpc('get_blind_matching_results', {
        p_position_id: positionId,
      }),

      client.rpc('get_blind_security_flags', {
        p_position_id: positionId,
      }),
    ]);

    if (
      applications.error ||
      profiles.error ||
      matches.error ||
      flags.error
    ) {
      throw new BadRequestException(
        'Unable to retrieve screening results',
      );
    }

    const { data: latestProfiles, error: latestError } =
  await client.rpc('get_latest_blind_profile_ids', {
    p_position_id: positionId,
  });

if (latestError) {
  throw new BadRequestException(
    'Unable to retrieve latest profiles',
  );
}

const { data: evidenceDetails, error: evidenceError } =
  await client.rpc('get_blind_evidence_details', {
    p_position_id: positionId,
  });

if (evidenceError) {
  throw new BadRequestException(
    'Unable to retrieve evidence details',
  );
}

const latestProfileIds = new Set(
  (latestProfiles ?? []).map(
    (profile: any) => profile.profile_id,
  ),
);

const currentProfiles = (profiles.data ?? []).filter(
  (profile: any) =>
    latestProfileIds.has(profile.profile_id),
);

const currentMatches = (matches.data ?? []).filter(
  (match: any) =>
    latestProfileIds.has(match.profile_id),
);

    return {
      position,
      applications: applications.data ?? [],
      profiles: currentProfiles,
      matchingResults: currentMatches.map((match: any) => {
        const evidence = (evidenceDetails ?? []).find(
          (item: any) =>
            item.profile_id === match.profile_id &&
            item.requirement_id === match.requirement_id,
        );

        return {
          ...match,
          evidence_summary:
            evidence?.evidence_summary ??
            'Evidence details unavailable.',
          evidence_source:
            evidence?.evidence_source ?? 'Unknown',
        };
      }),
      securityFlags: flags.data ?? [],
      blindScreening: true,
      requiresHumanReview: true,
      automaticHiringDecision: false,
    };
  }

  async updateApplicationStatus(
    applicationId: string,
    status: string,
    user: any,
    token: string,
  ) {
    if (user.role !== 'hr') {
      throw new ForbiddenException(
        'Only HR users can update application status',
      );
    }

    const allowedStatuses = [
      'under_review',
      'shortlisted',
      'not_shortlisted',
    ];

    if (!allowedStatuses.includes(status)) {
      throw new BadRequestException(
        'Invalid application status',
      );
    }

    const client =
      this.supabaseService.getClient(token);

    const { data, error } = await client.rpc(
      'update_application_status',
      {
        p_application_id: applicationId,
        p_new_status: status,
      },
    );

    if (error) {
      throw new BadRequestException(
        'Unable to update application status',
      );
    }

    return {
      message: 'Application status updated successfully',
      applicationId,
      status,
      decisionMadeBy: 'HR',
      automaticDecision: false,
      result: data,
    };
  }
}