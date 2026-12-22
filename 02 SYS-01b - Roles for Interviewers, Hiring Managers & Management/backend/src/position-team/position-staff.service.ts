// STAFF LIST AND POSITION ASSIGNMENTS (table position_assignments).
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { AccessService, AssignmentRole } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/access-rules.service';
import { AuthUser, requireRole, isTestAccount } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/user-roles';

const ASSIGNMENT_ROLES: AssignmentRole[] = ['interviewer', 'hiring_manager'];

// Saves which interviewer or hiring manager works on which position.
// An interviewer is also added when HR books an interview.
@Injectable()
export class TeamService {
  constructor(
    private readonly access: AccessService,
  ) {}

  // All staff
  async listStaff(user: AuthUser) {
    requireRole(user, 'hr');

    const { data, error } = await this.access
      .admin()
      .from('profiles')
      .select('id, full_name, role')
      .in('role', ASSIGNMENT_ROLES)
      .order('full_name', { ascending: true });

    if (error) {
      throw new InternalServerErrorException('Unable to load staff');
    }

    return (data ?? []).filter(p => !isTestAccount(p.full_name));
  }
}
