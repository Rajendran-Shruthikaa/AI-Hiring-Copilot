// FEATURE: Candidate details, notes, corrections and the "AI is used" notice
import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { AccessService, SOURCES, sourceLabel } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/access-rules.service';
import { AuditService } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/audit-log-writer.service';
import { SettingsService } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/app-settings.service';
import { AuthUser, initials, isUuid, requireRole } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/user-roles';
import { stageLabel } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/hiring-stages';
import { isAiActor, RAW_ACTIONS, unnamedActor } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/audit-log-wording';
import { needsReview } from '../../../../04 HR-10 - Bulk Upload CVs/backend/src/intake/cv-needs-checking';
import { EvidenceService } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/intake/cv-scoring.service';
import { ProfilesService } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/intake/latest-cv-score.service';
import { PipelineService } from '../../../../10 HR-07 - Move Candidates Through Stages/backend/src/pipeline/stages-and-booking.service';

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Candidates have no account. These are their records.
@Injectable()
export class CandidatesService {
  constructor(
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly profiles: ProfilesService,
    private readonly evidence: EvidenceService,
    private readonly pipeline: PipelineService,
  ) {}

  // ===== List of candidates =====
  async list(user: AuthUser, filters: { position_id?: string; q?: string }) {
    requireRole(user, 'hr');

    // Only positions this HR user owns
    let positionIds = await this.access.ownedPositionIds(user.id);

    if (filters.position_id) {
      if (!positionIds.includes(filters.position_id)) return { candidates: [], total: 0 };
      positionIds = [filters.position_id];
    }

    const positions = await this.access.getPositions(positionIds);
    const positionMap = new Map(positions.map(p => [p.id, p]));
    const applications = await this.access.applicationsForPositions(positionIds);
    const candidates = await this.access.candidatesForApplications(applications);
    const snapshots = await this.profiles.snapshots(applications, positions);
    const q = (filters.q ?? '').trim().toLowerCase();

    // Build one row per application
    const rows = applications
      .map(application => {
        const candidate = candidates.get(application.id);
        const snapshot = snapshots.get(application.id);
        // The name stays hidden until the candidate is "revealed" (blind screening)
        const revealed = this.access.isRevealed(application);
        const position = positionMap.get(application.position_id);

        return {
          application_id: application.id,
          code: candidate?.code ?? 'C-????',
          cv_code: candidate?.cv_code ?? null,
          name: revealed ? candidate?.full_name ?? null : null,
          revealed,
          initials: revealed ? initials(candidate?.full_name) : null,
          position: position ? { id: position.id, title: position.title, reference: position.reference } : null,
          stage: application.stage,
          stage_label: stageLabel(application.stage),
          score: snapshot?.score?.score ?? null,
          cv_status: snapshot?.document?.processing_status ?? 'none',
          flagged: Boolean(snapshot?.scan?.flagged && snapshot.scan.status === 'open'),
          notice_confirmed: Boolean(application.notice_accepted_at),
          withdrawn: Boolean(application.consent_withdrawn_at),
          source: sourceLabel(application.source),
          applied_at: application.applied_at,
        };
      })
      .filter(row =>
        !q
          ? true
          : row.code.toLowerCase().includes(q) ||
            (row.cv_code ?? '').toLowerCase().includes(q) ||
            (row.name ?? '').toLowerCase().includes(q) ||
            (row.position?.title ?? '').toLowerCase().includes(q),
      )
      .sort((a, b) => b.applied_at.localeCompare(a.applied_at));

    return { candidates: rows, total: rows.length };
  }

  // ===== Add a candidate by hand =====
  async create(
    body: { full_name?: unknown; email?: unknown; phone?: unknown; position_id?: unknown; source?: unknown },
    user: AuthUser,
  ) {
    requireRole(user, 'hr');

    // Clean what was typed, then check it
    const fullName = typeof body.full_name === 'string' ? body.full_name.replace(/\s+/g, ' ').trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';

    if (fullName.length < 2 || fullName.length > 120) throw new BadRequestException('Enter the candidate’s full name');
    if (email && !EMAIL_RX.test(email)) throw new BadRequestException('Enter a valid email address');
    if (phone.length > 40) throw new BadRequestException('Phone number is too long');
    if (!isUuid(body.position_id)) throw new BadRequestException('Choose a position');

    const position = await this.access.assertPositionAccess(body.position_id, user, { hrOwner: true });
    const source = typeof body.source === 'string' && SOURCES.includes(body.source) ? body.source : 'other';
    const months = await this.settings.retentionMonths();
    const admin = this.access.admin();

    const { data: candidate, error } = await admin
      .from('candidates')
      .insert({ full_name: fullName, name_source: 'hr', email: email || null, phone: phone || null, created_by: user.id })
      .select('id, candidate_number, full_name, name_source, email, phone')
      .single();

    if (error || !candidate) this.access.fail('Unable to add the candidate');

    // Work out how long the data may be kept
    const retention = new Date();
    retention.setMonth(retention.getMonth() + months);

    const { data: application, error: appError } = await admin
      .from('applications')
      .insert({
        candidate_record_id: candidate.id,
        position_id: position.id,
        status: 'applied',
        stage: 'applied',
        ai_consent: false,
        source,
        retention_until: retention.toISOString(),
      })
      .select('id')
      .single();

    if (appError || !application) this.access.fail('Unable to create the application');

    await this.pipeline.recordHistory(application.id, null, 'applied', null, user.id);

    const record = this.access.toCandidateRecord(candidate);

    await this.audit.log(user.id, 'candidate_added', 'application', application.id, {
      position_id: position.id,
      candidate_code: record.code,
      source,
    });

    return { application_id: application.id, code: record.code };
  }

  // Edit a candidate's details
  async update(applicationId: string, body: { full_name?: unknown; email?: unknown; phone?: unknown }, user: AuthUser) {
    requireRole(user, 'hr');

    const { application } = await this.access.assertApplicationAccess(applicationId, user, { hrOwner: true });

    if (!application.candidate_record_id) throw new NotFoundException('Candidate record not found');

    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (body.full_name !== undefined) {
      const name = typeof body.full_name === 'string' ? body.full_name.replace(/\s+/g, ' ').trim() : '';

      if (name.length < 2 || name.length > 120) throw new BadRequestException('Enter the candidate’s full name');

      update.full_name = name;
      update.name_source = 'hr';
    }

    if (body.email !== undefined) {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

      if (email && !EMAIL_RX.test(email)) throw new BadRequestException('Enter a valid email address');

      update.email = email || null;
    }

    if (body.phone !== undefined) {
      const phone = typeof body.phone === 'string' ? body.phone.trim() : '';

      if (phone.length > 40) throw new BadRequestException('Phone number is too long');

      update.phone = phone || null;
    }

    const { error } = await this.access
      .admin()
      .from('candidates')
      .update(update)
      .eq('id', application.candidate_record_id);

    if (error) this.access.fail('Unable to update the candidate');

    await this.audit.log(user.id, 'candidate_updated', 'application', application.id, {
      position_id: application.position_id,
      fields: Object.keys(update).filter(k => k !== 'updated_at' && k !== 'name_source'),
    });

    return { message: 'Candidate details saved' };
  }

  // ===== Candidate details and scores =====
  async profile(applicationId: string, user: AuthUser) {
    requireRole(user, 'hr');

    // Check this HR user may see this application
    const { application, position } = await this.access.assertApplicationAccess(applicationId, user, {
      hrOwner: true,
    });
    const candidate = await this.access.candidateForApplication(application);
    const requirements = position.status === 'approved' ? await this.access.getApprovedRequirements(position.id) : [];
    const snapshot = (
      await this.profiles.snapshots([application], [position], new Map([[position.id, requirements]]))
    ).get(application.id)!;
    const revealed = this.access.isRevealed(application);
    const structured = snapshot.profile?.structured ?? null;

    // Rank = position of this score among all open applications of the same job
    // Their rank among other candidates
    const others = (await this.access.applicationsForPositions([position.id])).filter(
      a => a.stage !== 'closed' && !a.consent_withdrawn_at,
    );
    const otherSnapshots = await this.profiles.snapshots(others, [position], new Map([[position.id, requirements]]));
    const ranked = others
      .map(a => ({ id: a.id, score: otherSnapshots.get(a.id)?.score?.score ?? -1 }))
      .filter(r => r.score >= 0)
      .sort((a, b) => b.score - a.score);
    const rank = ranked.findIndex(r => r.id === application.id);

    const { data: notes } = await this.access
      .admin()
      .from('application_notes')
      .select('id, note, created_by, created_at')
      .eq('application_id', application.id)
      .order('created_at', { ascending: false });

    const { data: auditRows } = await this.access
      .admin()
      .from('audit_logs')
      .select('id, user_id, action, details, created_at')
      .eq('entity_id', application.id)
      .not('action', 'in', RAW_ACTIONS)
      .order('created_at', { ascending: false })
      .limit(30);

    const docAudit = snapshot.document
      ? (
          await this.access
            .admin()
            .from('audit_logs')
            .select('id, user_id, action, details, created_at')
            .eq('entity_id', snapshot.document.id)
            .not('action', 'in', RAW_ACTIONS)
            .order('created_at', { ascending: false })
            .limit(10)
        ).data ?? []
      : [];

    // History of the application and of its CV file, newest first
    const audit = [...(auditRows ?? []), ...docAudit].sort((a, b) => b.created_at.localeCompare(a.created_at));
    const names = await this.access.getProfileNames([
      ...(notes ?? []).map(n => n.created_by),
      ...audit.map(a => a.user_id),
    ]);

    // For every skill: how strong the proof is, and the sentence it came from
    const evidence = requirements.map(requirement => {
      const result = snapshot.results.find(r => r.requirement_id === requirement.id);

      return {
        requirement_id: requirement.id,
        skill_name: requirement.skill_name,
        requirement_type: requirement.requirement_type,
        importance: requirement.importance,
        points: requirement.points ?? null,
        strength: result?.strength ?? 'missing',
        quote: result?.quote ? (revealed ? result.quote : this.evidence.redact(result.quote, candidate ? [candidate.full_name] : [])) : null,
        location: result?.location ?? null,
        explanation: result?.explanation ?? (snapshot.profile ? 'No mention found in CV.' : 'CV not processed yet.'),
        method: result?.method ?? null,
      };
    });

    const roles = structured?.roles ?? [];

    return {
      application_id: application.id,
      code: candidate?.code ?? 'C-????',
      cv_code: candidate?.cv_code ?? null,
      revealed,
      candidate: revealed
        ? { name: candidate?.full_name ?? null, email: candidate?.email ?? null, phone: candidate?.phone ?? null, initials: initials(candidate?.full_name) }
        : null,
      position: { id: position.id, title: position.title, reference: position.reference, requirements_version: position.requirements_version },
      stage: application.stage,
      stage_label: stageLabel(application.stage),
      rank: rank >= 0 ? rank + 1 : null,
      ranked_total: ranked.length,
      score: snapshot.score,
      needs_rescore: snapshot.needs_rescore,
      // Was the CV read well, or must HR check it?
      needs_review:
        snapshot.document?.processing_status === 'completed' &&
        needsReview({
          ocrConfidence: snapshot.document.ocr_confidence,
          flagged: Boolean(snapshot.scan?.flagged && !['reviewed', 'clear'].includes(snapshot.scan.status)),
          skills: snapshot.profile?.skills,
          roles: snapshot.profile?.structured?.roles,
        }),
      list_version: snapshot.profile?.requirements_version ?? null,
      cv: snapshot.document
        ? {
            id: snapshot.document.id,
            file_name: snapshot.document.file_name,
            format: snapshot.document.file_format,
            status: snapshot.document.processing_status,
            attention_reason: snapshot.document.attention_reason,
            ocr_confidence: snapshot.document.ocr_confidence,
            page_count: snapshot.document.page_count,
          }
        : null,
      scan: snapshot.scan,
      structured: structured
        ? {
            roles: revealed
              ? roles.map(r => ({
                  title: r.title,
                  // Tidy the company name
                  company: r.company?.replace(/[\s,;:|–—-]+$/, '') || null,
                  period: [r.start, r.end].filter(Boolean).join('–'),
                }))
              : this.evidence.anonymiseRoles(roles),
            skills: snapshot.profile?.skills.length ? snapshot.profile.skills : structured.skills,
            education: structured.education.map(e => ({
              level: e.level,
              field: e.field,
              institution: revealed ? e.institution : null,
            })),
            certifications: structured.certifications,
            years_experience: structured.years_experience,
            employment_gaps: structured.employment_gaps,
          }
        : null,
      hidden_fields: revealed ? [] : ['Name', 'Photo / age / gender', 'University'],
      evidence,
      notes: (notes ?? []).map(n => ({
        id: n.id,
        note: n.note,
        created_at: n.created_at,
        author: names.get(n.created_by ?? '')?.full_name ?? 'HR',
      })),
      audit: audit.slice(0, 30).map(a => ({
        id: a.id,
        action: a.action,
        created_at: a.created_at,
        actor: a.user_id
          ? names.get(a.user_id)?.full_name ?? 'Unknown'
          : isAiActor(a as never) ? 'AI system' : unnamedActor(a as never),
        details: a.details,
      })),
      notice: {
        version: application.notice_version,
        confirmed_at: application.notice_accepted_at,
      },
      source: sourceLabel(application.source),
      applied_at: application.applied_at,
    };
  }

  // Show the whole CV with personal details hidden
  async blinded(applicationId: string, user: AuthUser) {
    requireRole(user, 'hr');

    const { application, position } = await this.access.assertApplicationAccess(applicationId, user, { hrOwner: true });
    const candidate = await this.access.candidateForApplication(application);
    const snapshot = (await this.profiles.snapshots([application], [position])).get(application.id);

    if (!snapshot?.document) throw new NotFoundException('No processed CV for this candidate');

    const { data: doc } = await this.access
      .admin()
      .from('cv_documents')
      .select('extracted_text, page_count')
      .eq('id', snapshot.document.id)
      .maybeSingle();

    // Hide the university names too
    const institutions = (snapshot.profile?.structured?.education ?? [])
      .map(e => e.institution)
      .filter((v): v is string => Boolean(v));
    const pages = String(doc?.extracted_text ?? '')
      .split('\n\f\n')
      .map(page => this.evidence.redact(page, candidate ? [candidate.full_name] : [], institutions));

    return { pages, page_count: doc?.page_count ?? pages.length };
  }

  // HR corrects what was read wrongly, then the score is worked out again
  async correct(
    applicationId: string,
    body: { fields?: Record<string, unknown>; evidence?: unknown },
    user: AuthUser,
  ) {
    requireRole(user, 'hr');

    const { application, position } = await this.access.assertApplicationAccess(applicationId, user, { hrOwner: true });
    const snapshot = (await this.profiles.snapshots([application], [position])).get(application.id);

    if (!snapshot?.profile) throw new BadRequestException('This CV has not been read yet');

    const admin = this.access.admin();
    // Every change is remembered as old value and new value
    const changes: { field: string; old: unknown; new: unknown }[] = [];
    const structured = { ...(snapshot.profile.structured ?? {}) } as Record<string, unknown>;
    const fields = body.fields ?? {};
    // Tidies typed text: trims spaces and limits the length
    const text = (v: unknown, max = 600) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

    // Change 1: the skills list
    if (fields.skills !== undefined) {
      const list = (Array.isArray(fields.skills) ? fields.skills : String(fields.skills).split(','))
        .map(v => text(v, 60))
        .filter(Boolean)
        .slice(0, 80);
      changes.push({ field: 'Skills', old: (structured.skills as string[] | undefined)?.join(', ') ?? '', new: list.join(', ') });
      structured.skills = list;
    }

    // Change 2: projects and experience text
    for (const key of ['projects', 'experience'] as const) {
      if (fields[key] === undefined) continue;
      const value = text(fields[key]);
      changes.push({ field: key[0].toUpperCase() + key.slice(1), old: structured[`${key}_text`] ?? fields[`${key}_was`] ?? '', new: value });
      structured[`${key}_text`] = value;
    }

    if (changes.length) {
      const { error } = await admin
        .from('parsed_profiles')
        .update({ structured, ...(structured.skills ? { skills: structured.skills } : {}) })
        .eq('id', snapshot.profile.id);
      if (error) this.access.fail('Unable to save the corrections');
    }

    const requirements = await this.access.getApprovedRequirements(position.id);
    const STRENGTHS = ['strong', 'met', 'partial', 'missing'];

    // Change 3: how strong the proof is for a skill
    for (const raw of Array.isArray(body.evidence) ? (body.evidence as Record<string, unknown>[]) : []) {
      const requirement = requirements.find(r => r.id === raw.requirement_id);
      const strength = String(raw.strength ?? '');
      if (!requirement || !STRENGTHS.includes(strength)) continue;

      const before = snapshot.results.find(r => r.requirement_id === requirement.id);
      const quote = raw.quote !== undefined ? text(raw.quote, 300) || null : before?.quote ?? null;
      if (before?.strength === strength && (before?.quote ?? null) === quote) continue;

      const row = {
        strength,
        evidence_status: strength === 'missing' ? 'unverified' : 'found',
        quote,
        evidence: quote,
        explanation: 'Corrected by HR after checking the original CV.',
        method: 'hr_corrected',
        reviewed_by_hr: true,
      };
      const { data: existing } = await admin
        .from('matching_results')
        .select('id')
        .eq('parsed_profile_id', snapshot.profile.id)
        .eq('requirement_id', requirement.id)
        .maybeSingle();
      const { error } = existing
        ? await admin.from('matching_results').update(row).eq('id', existing.id)
        : await admin.from('matching_results').insert({ ...row, parsed_profile_id: snapshot.profile.id, requirement_id: requirement.id });
      if (error) this.access.fail('Unable to save the corrections');

      changes.push({ field: requirement.skill_name, old: before?.strength ?? 'missing', new: strength });
    }

    // Stop here if nothing really changed
    if (!changes.length) return { message: 'Nothing changed', changes: 0, score: snapshot.score };

    const candidate = await this.access.candidateForApplication(application);
    // Read the profile again to get the new score
    const after = (await this.profiles.snapshots([application], [position])).get(application.id);

    await this.audit.log(user.id, 'cv_corrected', 'application', application.id, {
      position_id: position.id,
      candidate_code: candidate?.code,
      changes,
      old_score: snapshot.score?.score ?? null,
      new_score: after?.score?.score ?? null,
    });

    return {
      message: `Re-scored. ${changes.length} change${changes.length === 1 ? ' was' : 's were'} logged`,
      changes: changes.length,
      score: after?.score ?? null,
      old_score: snapshot.score?.score ?? null,
    };
  }

  // ===== Telling candidates that AI is used =====
  async notice(user: AuthUser) {
    requireRole(user, 'hr', 'interviewer', 'hiring_manager', 'management');

    const notice = await this.settings.notice();

    const months = await this.settings.retentionMonths();
    const points = notice.points.map(p => ({ ...p, text: p.text.replace(/6[–-]12 months/, `${months} months`) }));

    return { ...notice, points, retention_months: months };
  }
}
