// FEATURE: Hidden text results, checked by HR (story HR-05)
import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { AccessService } from '../common/access-rules.service';
import { AuditService } from '../common/audit-log-writer.service';
import { AuthUser, isUuid, requireRole } from '../common/user-roles';
import { EvidenceService } from './cv-scoring.service';
import { ProfilesService } from './latest-cv-score.service';
import type { HiddenRun } from './cv-file-reader.service';
import type { ScanFinding } from '../../../../04 HR-10 - Bulk Upload CVs/backend/src/intake/cv-upload.service';

// Why a CV was flagged
const REASON_LABELS: Record<string, string> = {
  white_on_white: 'white on white',
  micro_text: 'micro text',
  off_page: 'off page',
};

// One scan in the database
interface ScanRow {
  id: string;
  cv_document_id: string;
  findings: { items?: ScanFinding[]; hidden_runs?: HiddenRun[] } | null;
  flagged: boolean;
  hidden_word_count: number;
  status: string;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

// Show and check the flagged CVs
@Injectable()
export class ScansService {
  constructor(
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly evidence: EvidenceService,
    private readonly profiles: ProfilesService,
  ) {}

  // Open one scan
  private async load(documentId: string, user: AuthUser) {
    requireRole(user, 'hr');

    if (!isUuid(documentId)) throw new BadRequestException('Invalid CV');

    const { data: doc } = await this.access
      .admin()
      .from('cv_documents')
      .select('id, application_id, file_name, extracted_text, file_format, page_count, uploaded_at')
      .eq('id', documentId)
      .maybeSingle();

    if (!doc) throw new NotFoundException('CV not found');

    const { application, position } = await this.access.assertApplicationAccess(doc.application_id, user, {
      hrOwner: true,
    });
    const { data: scan } = await this.access
      .admin()
      .from('cv_security_scans')
      .select('*')
      .eq('cv_document_id', documentId)
      .maybeSingle();

    if (!scan) throw new NotFoundException('This CV has not been scanned yet');

    return { doc, application, position, scan: scan as ScanRow };
  }

  // Scan details
  async detail(documentId: string, user: AuthUser) {
    const { doc, application, position, scan } = await this.load(documentId, user);
    const candidate = await this.access.candidateForApplication(application);
    const snapshot = (await this.profiles.snapshots([application], [position])).get(application.id);
    const revealed = this.access.isRevealed(application);
    const { data: profileRow } = await this.access
      .admin()
      .from('parsed_profiles')
      .select('score, score_with_hidden, years_experience, structured')
      .eq('cv_document_id', documentId)
      .order('parsed_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const institutions = ((profileRow?.structured as { education?: { institution: string | null }[] } | null)?.education ?? [])
      .map(e => e.institution)
      .filter((v): v is string => Boolean(v));
    // Hides personal details in the text before showing it
    const redact = (text: string) =>
      // The CV is always shown with personal details hidden
      this.evidence.redact(text, candidate ? [candidate.full_name] : [], institutions);

    const pages = (doc.extracted_text ?? '').split('\n\f\n').map((page: string, index: number) => ({
      page: ['pdf', 'scan'].includes(doc.file_format ?? '') ? index + 1 : null,
      lines: page.split('\n').filter(Boolean).map(redact),
    }));

    const hiddenRuns = (scan.findings?.hidden_runs ?? []).map(run => ({
      ...run,
      reason_label: REASON_LABELS[run.reason] ?? run.reason,
    }));

    const names = await this.access.getProfileNames([scan.reviewed_by]);
    const scoreUsed = snapshot?.score?.score ?? (profileRow?.score !== null && profileRow?.score !== undefined ? Number(profileRow.score) : null);

    return {
      document_id: doc.id,
      application_id: application.id,
      cv_code: candidate?.cv_code ?? 'CV',
      code: candidate?.code ?? 'C-????',
      name: revealed ? candidate?.full_name ?? null : null,
      position: { id: position.id, title: position.title },
      years_experience: profileRow?.years_experience !== null && profileRow?.years_experience !== undefined ? Number(profileRow.years_experience) : null,
      file_name: doc.file_name,
      format: doc.file_format,
      page_count: doc.page_count ?? pages.length,
      pages,
      hidden_runs: hiddenRuns,
      findings: scan.findings?.items ?? [],
      flagged: scan.flagged,
      hidden_word_count: scan.hidden_word_count,
      score_used: scoreUsed,
      score_with_hidden:
        profileRow?.score_with_hidden !== null && profileRow?.score_with_hidden !== undefined
          ? Number(profileRow.score_with_hidden)
          : scoreUsed,
      status: scan.status,
      review_note: scan.review_note,
      reviewed_by: scan.reviewed_by ? names.get(scan.reviewed_by)?.full_name ?? 'HR' : null,
      reviewed_at: scan.reviewed_at,
      has_email: Boolean(candidate?.email),
    };
  }

  // Keep or set aside a flagged CV
  async review(documentId: string, action: unknown, note: unknown, user: AuthUser) {
    const { application, scan } = await this.load(documentId, user);

    if (action !== 'reviewed' && action !== 'escalated') {
      throw new BadRequestException('Choose Mark reviewed or Escalate');
    }

    const cleanNote = typeof note === 'string' ? note.trim().slice(0, 1000) : '';

    if (action === 'escalated' && cleanNote.length < 5) {
      throw new BadRequestException('Add a short note for the admin (at least 5 characters)');
    }

    const now = new Date().toISOString();
    const { error } = await this.access
      .admin()
      .from('cv_security_scans')
      .update({ status: action, review_note: cleanNote || null, reviewed_by: user.id, reviewed_at: now })
      .eq('id', scan.id);

    if (error) this.access.fail('Unable to save the review');

    const candidate = await this.access.candidateForApplication(application);

    await this.audit.log(user.id, action === 'reviewed' ? 'scan_reviewed' : 'scan_escalated', 'cv_document', documentId, {
      position_id: application.position_id,
      cv_code: candidate?.cv_code,
      note: cleanNote || null,
    });

    return {
      message: action === 'reviewed' ? 'Marked as reviewed' : 'Escalated to the HR admin',
      status: action,
      reviewed_by: user.full_name,
      reviewed_at: now,
    };
  }
}
