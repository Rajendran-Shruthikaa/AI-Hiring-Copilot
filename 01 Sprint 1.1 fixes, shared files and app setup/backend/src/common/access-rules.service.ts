// Shared: decides who is allowed to see each position and candidate
import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseService } from '../database-connection/database-connection.service';
import { AuthUser } from './user-roles';
import { POST_SHORTLIST_STAGES, Stage } from './hiring-stages';

// A position row in the database
export interface PositionRow {
  id: string;
  title: string;
  description: string;
  status: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  reference: string | null;
  department: string | null;
  location: string | null;
  requirements_version: number;
  closed_at: string | null;
  retention_months?: number | null;
  notice_version?: string | null;
}

export const POSITION_COLUMNS =
  'id, title, description, status, created_by, created_at, updated_at, reference, department, location, requirements_version, closed_at, retention_months, notice_version';

// An application row in the database
export interface ApplicationRow {
  id: string;
  candidate_id: string | null;
  candidate_record_id: string | null;
  position_id: string;
  status: string;
  stage: Stage;
  ai_consent: boolean;
  applied_at: string;
  stage_updated_at: string;
  closed_reason: string | null;
  source: string;
  notice_version: string | null;
  notice_accepted_at: string | null;
  notice_confirmed_by: string | null;
  retention_until: string | null;
  consent_withdrawn_at: string | null;
  interview_at: string | null;
  intake_batch?: string | null;
  interviewer_id?: string | null;
  retention_hold?: boolean | null;
  retention_hold_reason?: string | null;
  retention_extended_months?: number | null;
  retention_proof?: { kind: string; name: string; note: string; received_on: string; months: number; by: string; at: string }[] | null;
  retention_reminded_at?: string | null;
  consent_source?: string | null;
  consent_proof?: string | null;
  identity_revealed_at: string | null;
}

export const APPLICATION_COLUMNS =
  'id, candidate_id, candidate_record_id, position_id, status, stage, ai_consent, applied_at, stage_updated_at, closed_reason, source, notice_version, notice_accepted_at, notice_confirmed_by, retention_until, consent_withdrawn_at, interview_at, identity_revealed_at, intake_batch, consent_source, consent_proof, interviewer_id, retention_hold, retention_hold_reason, retention_extended_months, retention_proof, retention_reminded_at';

// One required skill
export interface RequirementRow {
  id: string;
  position_id: string;
  skill_name: string;
  requirement_type: 'must_have' | 'nice_to_have';
  importance: 'high' | 'medium' | 'low';
  points?: number | null;
  sort_order: number;
  is_approved: boolean;
}

// A candidate's personal details
export interface CandidateRecord {
  id: string;
  candidate_number: number;
  code: string;
  cv_code: string;
  full_name: string;
  name_source: string;
  email: string | null;
  phone: string | null;
}

export type AssignmentRole = 'interviewer' | 'hiring_manager';

// Where a CV came from
export const SOURCE_LABELS: Record<string, string> = {
  linkedin: 'LinkedIn',
  careers_page: 'Careers page',
  referral: 'Referral',
  job_board: 'Job boards',
  agency: 'Agency',
  candidate_portal: 'Careers page',
  other: 'Other',
};

export const SOURCES = ['linkedin', 'careers_page', 'referral', 'job_board', 'agency', 'other'];

// Readable name of where a CV came from
export function sourceLabel(source: string | null | undefined): string {
  let key = '';
  if (source) key = source;

  const label = SOURCE_LABELS[key];

  // Not in the list
  if (label === undefined) return 'Other';

  return label;
}

// Add zeros in front of a number, e.g. 7 becomes 0007
export function padNumber(value: number): string {
  return String(value).padStart(4, '0');
}

// Cut a long list into smaller parts
export function chunk<T>(items: T[], size = 150): T[][] {
  const out: T[][] = [];

  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }

  return out;
}

// The rules for who can see what:
// HR: positions they created
// Interviewers and hiring managers: positions given to them
// Management: all positions
@Injectable()
export class AccessService {
  constructor(private readonly supabaseService: SupabaseService) {}

  // The database connection
  admin(): SupabaseClient {
    return this.supabaseService.getAdminClient();
  }

  // Save the real error on the server. The user only sees a short message.
  fail(message: string, cause?: unknown): never {
    if (cause) console.error(message, (cause as { message?: string }).message ?? cause);

    throw new InternalServerErrorException(message);
  }

  // Read all rows. The database gives only 1000 at a time.
  async selectAll<T>(
    build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
    message: string,
  ): Promise<T[]> {
    const pageSize = 1000;
    const rows: T[] = [];

    for (let from = 0; from < 100_000; from += pageSize) {
      const { data, error } = await build(from, from + pageSize - 1);

      if (error) this.fail(message);

      rows.push(...(data ?? []));

      if (!data || data.length < pageSize) break;
    }

    return rows;
  }

  // Read rows for a long list of ids, a part at a time
  async selectIn<T>(
    ids: string[],
    build: (chunkIds: string[]) => PromiseLike<{ data: T[] | null; error: unknown }>,
    message: string,
  ): Promise<T[]> {
    const unique = [...new Set(ids.filter(Boolean))];
    const rows: T[] = [];

    for (const part of chunk(unique)) {
      const { data, error } = await build(part);

      if (error) this.fail(message);

      // If we got exactly 1000 rows there may be more, so keep reading
      if (data && data.length === 1000) {
        const pages = await this.selectAll<T>(
          (from, to) => (build(part) as any).order('id').range(from, to),
          message,
        );

        rows.push(...pages);
      } else {
        rows.push(...(data ?? []));
      }
    }

    return rows;
  }

  // Are the candidate's name and details visible yet?
  isRevealed(application: Pick<ApplicationRow, 'stage' | 'identity_revealed_at'>): boolean {
    return (
      Boolean(application.identity_revealed_at) ||
      POST_SHORTLIST_STAGES.includes(application.stage)
    );
  }

  // Find one position
  async getPosition(positionId: string): Promise<PositionRow> {
    const { data, error } = await this.admin()
      .from('positions')
      .select(POSITION_COLUMNS)
      .eq('id', positionId)
      .maybeSingle();

    if (error) this.fail('Unable to load position');

    if (!data) {
      throw new NotFoundException('Position not found');
    }

    return data as unknown as PositionRow;
  }

  // Is this person assigned to the position?
  async isAssigned(positionId: string, userId: string, role: AssignmentRole): Promise<boolean> {
    const { data, error } = await this.admin()
      .from('position_assignments')
      .select('id')
      .eq('position_id', positionId)
      .eq('user_id', userId)
      .eq('assignment_role', role)
      .maybeSingle();

    if (error) this.fail('Unable to check position assignment');

    return Boolean(data);
  }

  /** People assigned to a position in one role. */
  async positionMemberIds(positionId: string, role: AssignmentRole): Promise<string[]> {
    const { data, error } = await this.admin()
      .from('position_assignments')
      .select('user_id')
      .eq('position_id', positionId)
      .eq('assignment_role', role);

    if (error) this.fail('Unable to load the position team');

    return (data ?? []).map(row => row.user_id as string);
  }

  // Positions this person is assigned to
  async assignedPositionIds(userId: string, role: AssignmentRole): Promise<string[]> {
    const { data, error } = await this.admin()
      .from('position_assignments')
      .select('position_id')
      .eq('user_id', userId)
      .eq('assignment_role', role);

    if (error) this.fail('Unable to load assigned positions');

    return (data ?? []).map(row => row.position_id as string);
  }

  // Positions this HR person owns
  async ownedPositionIds(userId: string): Promise<string[]> {
    const { data, error } = await this.admin()
      .from('positions')
      .select('id')
      .eq('created_by', userId);

    if (error) this.fail('Unable to load positions');

    return (data ?? []).map(row => row.id as string);
  }

  // Positions this user may see
  async visiblePositionIds(user: AuthUser): Promise<string[]> {
    if (user.role === 'hr') return this.ownedPositionIds(user.id);
    if (user.role === 'interviewer') return this.assignedPositionIds(user.id, 'interviewer');
    if (user.role === 'hiring_manager') return this.assignedPositionIds(user.id, 'hiring_manager');

    if (user.role === 'management') {
      const { data, error } = await this.admin().from('positions').select('id');

      if (error) this.fail('Unable to load positions');

      return (data ?? []).map(row => row.id as string);
    }

    return [];
  }

  // Find several positions
  async getPositions(ids: string[]): Promise<PositionRow[]> {
    return this.selectIn<PositionRow>(
      ids,
      part => this.admin().from('positions').select(POSITION_COLUMNS).in('id', part) as never,
      'Unable to load positions',
    );
  }

  // Check the person may open this position. If not, stop with an error.
  async assertPositionAccess(
    positionId: string,
    user: AuthUser,
    allow: { hrOwner?: boolean; interviewer?: boolean; hiringManager?: boolean; management?: boolean },
  ): Promise<PositionRow> {
    const position = await this.getPosition(positionId);

    if (allow.hrOwner && user.role === 'hr' && position.created_by === user.id) {
      return position;
    }

    if (
      allow.interviewer &&
      user.role === 'interviewer' &&
      (await this.isAssigned(positionId, user.id, 'interviewer'))
    ) {
      return position;
    }

    if (
      allow.hiringManager &&
      user.role === 'hiring_manager' &&
      (await this.isAssigned(positionId, user.id, 'hiring_manager'))
    ) {
      return position;
    }

    if (allow.management && user.role === 'management') {
      return position;
    }

    throw new ForbiddenException('You do not have access to this position');
  }

  // Find one application
  async getApplication(applicationId: string): Promise<ApplicationRow> {
    const { data, error } = await this.admin()
      .from('applications')
      .select(APPLICATION_COLUMNS)
      .eq('id', applicationId)
      .maybeSingle();

    if (error) this.fail('Unable to load application');

    if (!data) {
      throw new NotFoundException('Candidate not found');
    }

    return data as unknown as ApplicationRow;
  }

  // Stop people opening applications that are not theirs
  async assertApplicationAccess(
    applicationId: string,
    user: AuthUser,
    allow: { hrOwner?: boolean; interviewer?: boolean; hiringManager?: boolean },
  ): Promise<{ application: ApplicationRow; position: PositionRow }> {
    const application = await this.getApplication(applicationId);
    const position = await this.assertPositionAccess(application.position_id, user, allow);

    return { application, position };
  }

  // All applications for some positions
  async applicationsForPositions(positionIds: string[]): Promise<ApplicationRow[]> {
    return this.selectIn<ApplicationRow>(
      positionIds,
      part =>
        this.admin().from('applications').select(APPLICATION_COLUMNS).in('position_id', part) as never,
      'Unable to load candidates',
    );
  }

  // The approved skills list of a position
  async getApprovedRequirements(positionId: string): Promise<RequirementRow[]> {
    const { data, error } = await this.admin()
      .from('job_requirements')
      .select('id, position_id, skill_name, requirement_type, importance, points, sort_order, is_approved')
      .eq('position_id', positionId)
      .eq('is_approved', true)
      .eq('is_removed', false)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) this.fail('Unable to load the approved skills list');

    return (data ?? []) as RequirementRow[];
  }

  // A short code for the skills list, to notice when it changes
  requirementsFingerprint(requirements: RequirementRow[]): string {
    const canonical = requirements
      .map(r => `${r.id}|${r.skill_name.trim().toLowerCase()}|${r.requirement_type}`)
      .sort()
      .join(';');

    return createHash('sha256').update(canonical).digest('hex');
  }

  // Turn a database row into candidate details
  toCandidateRecord(row: {
    id: string;
    candidate_number: number;
    full_name: string;
    name_source: string;
    email: string | null;
    phone: string | null;
  }): CandidateRecord {
    const number = padNumber(row.candidate_number);

    return {
      id: row.id,
      candidate_number: row.candidate_number,
      code: `C-${number}`,
      cv_code: `CV-${number}`,
      full_name: row.full_name,
      name_source: row.name_source,
      email: row.email,
      phone: row.phone,
    };
  }

  // Details for several candidates
  async getCandidates(ids: (string | null)[]): Promise<Map<string, CandidateRecord>> {
    const rows = await this.selectIn<{
      id: string;
      candidate_number: number;
      full_name: string;
      name_source: string;
      email: string | null;
      phone: string | null;
    }>(
      ids.filter((id): id is string => Boolean(id)),
      part =>
        this.admin()
          .from('candidates')
          .select('id, candidate_number, full_name, name_source, email, phone')
          .in('id', part) as never,
      'Unable to load candidates',
    );

    return new Map(rows.map(row => [row.id, this.toCandidateRecord(row)]));
  }

  /** Candidate record for each application id. */
  async candidatesForApplications(
    applications: Pick<ApplicationRow, 'id' | 'candidate_record_id'>[],
  ): Promise<Map<string, CandidateRecord>> {
    const records = await this.getCandidates(applications.map(a => a.candidate_record_id));
    const result = new Map<string, CandidateRecord>();

    for (const application of applications) {
      const record = application.candidate_record_id
        ? records.get(application.candidate_record_id)
        : undefined;

      if (record) result.set(application.id, record);
    }

    return result;
  }

  // The candidate behind one application
  async candidateForApplication(
    application: Pick<ApplicationRow, 'id' | 'candidate_record_id'>,
  ): Promise<CandidateRecord | null> {
    const map = await this.candidatesForApplications([application]);

    return map.get(application.id) ?? null;
  }

  // Names of staff members
  async getProfileNames(
    userIds: (string | null)[],
  ): Promise<Map<string, { full_name: string; role: string }>> {
    const rows = await this.selectIn<{ id: string; full_name: string; role: string }>(
      userIds.filter((id): id is string => Boolean(id)),
      part => this.admin().from('profiles').select('id, full_name, role').in('id', part) as never,
      'Unable to load user names',
    );

    return new Map(rows.map(row => [row.id, { full_name: row.full_name, role: row.role }]));
  }
}
