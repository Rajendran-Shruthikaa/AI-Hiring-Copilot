// FEATURE: Upload CVs and read them (stories HR-10 and HR-11).
// The steps: upload the file, wait in line, then read and score it.
import {
  Injectable,
  BadRequestException,
  ConflictException,
  HttpException,
  OnModuleInit,
  OnModuleDestroy,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AccessService, SOURCES, chunk } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/access-rules.service';
import { AuditService } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/audit-log-writer.service';
import { SettingsService } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/app-settings.service';
import { ON_VERCEL, keepAlive } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/live-site-helpers';
import { AuthUser, requireRole } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/user-roles';
import { HireLensAiService } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/artificial-intelligence/artificial-intelligence-features.service';
import {
  CvAnalysis,
  CvAnalysisService,
  CvAttentionError,
  findInstructionPhrases,
} from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/intake/cv-file-reader.service';
import { EvidenceService, RequirementInput, Strength } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/intake/cv-scoring.service';
import { blindCvText } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/intake/hide-personal-details';
import { needsReview } from './cv-needs-checking';
import { DataDeletionService } from '../../../../14 HR-15 - Automatic Deletion After Retention Period/backend/src/privacy/candidate-data-deletion.service';
import { PipelineService } from '../../../../10 HR-07 - Move Candidates Through Stages/backend/src/pipeline/stages-and-booking.service';

// Limits: one file can be 10 MB at most, and 2 CVs are read at the same time
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_CONCURRENT = 2;
// The accepted answers to "how did the candidate give consent?"
export const CONSENT_SOURCES = ['job_advert_form', 'email_reply', 'agency', 'phone_call', 'email_sent'];
// The ways a candidate can give consent (permission)
const UPLOAD_CONSENT_SOURCES = ['job_advert_form', 'email_reply', 'agency', 'phone_call'];
const PROOF_PREFIX = 'Attached: ';
// Where a consent proof file is kept in storage
const proofPath = (batch: string, name: string) => `consent-proof/${batch}/${name}`;
// On the live website, restart CV reading that got stuck
// A CV waiting more than 6 minutes, or reading for more than 10, counts as stuck
const STALE_PENDING_MS = 6 * 60 * 1000;
const STALE_PROCESSING_MS = 10 * 60 * 1000;

// File types accepted
const CONTENT_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};

// An uploaded file
export interface UploadedFile {
  originalname: string;
  buffer: Buffer;
  size: number;
}

// A problem found in a file
export interface ScanFinding {
  type: 'white_on_white' | 'micro_text' | 'off_page' | 'instruction';
  label: string;
  found: boolean;
  detail: string;
  excerpt: string | null;
}

// The pattern an email address follows (something@something.com)
const ADDRESS = /[A-Z0-9._%+-]+@[A-Z0-9-]+(\.[A-Z0-9-]+)*\.[A-Z]{2,}/i;

// Find the candidate's email. The first one in the CV is usually theirs.
export function findEmail(text: string, otherEmails: string[] = []): string | null {
  const found =
    text.match(ADDRESS)?.[0] ??
    // If the main text has none, try the links, then fix spaces around the @
    otherEmails.map(e => e.match(ADDRESS)?.[0]).find(Boolean) ??
    text.replace(/(\S) ?@ ?(?=\S)/g, '$1@').match(ADDRESS)?.[0];

  return found?.toLowerCase() ?? null;
}

// Guess the name from the file name
export function nameFromFile(fileName: string): string {
  // Take away the file ending, symbols and words like "cv" or "final"
  const base = fileName
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_\-.]+/g, ' ')
    .replace(/\b(cv|resume|résumé|curriculum|vitae|final|copy|updated|new|v\d+|\d+)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Keep at most 4 words made only of letters
  const words = base.split(' ').filter(w => /^[A-Za-z'’]+$/.test(w)).slice(0, 4);

  if (words.length === 0) return 'Unnamed candidate';

  return words.map(w => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

// HR uploads the CVs. Candidates cannot.
// Each CV is checked for hidden text, read and scored.
@Injectable()
export class IntakeService implements OnModuleInit, OnModuleDestroy {
  // queue = CVs waiting; running = how many are being read now
  private queue: string[] = [];
  private ocrProgress = new Map<string, number>();
  private running = 0;
  private active = new Set<string>();
  private waiters = new Map<string, { promise: Promise<void>; resolve: () => void }>();
  private timer: NodeJS.Timeout | null = null;

  // The other services this one uses (NestJS hands them over automatically)
  constructor(
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly analysis: CvAnalysisService,
    private readonly evidence: EvidenceService,
    private readonly ai: HireLensAiService,
    private readonly pipeline: PipelineService,
    private readonly deletion: DataDeletionService,
  ) {}

  // When the server starts
  onModuleInit() {
    // Carry on any reading that was stopped by a restart
    this.timer = setTimeout(() => {
      this.resumePending().catch(() => undefined);
    }, 5000);
  }

  // Stop the timer when the server closes
  onModuleDestroy() {
    if (this.timer) clearTimeout(this.timer);
  }

  // Continue any unfinished reading
  async resumePending() {
    const stale = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data } = await this.access
      .admin()
      .from('cv_documents')
      .select('id, processing_status, processing_started_at')
      .in('processing_status', ['pending', 'processing'])
      .like('file_path', 'intake/%')
      .limit(500);

    // Put unfinished CVs back in the line
    for (const doc of data ?? []) {
      if (doc.processing_status === 'pending' || (doc.processing_started_at ?? '') < stale) {
        this.enqueue(doc.id);
      }
    }
  }

  // Add a CV to the reading queue
  enqueue(documentId: string) {
    if (!this.queue.includes(documentId)) this.queue.push(documentId);

    // Keep the live server awake until this CV is done
    keepAlive(this.finished(documentId));
    this.pump();
  }

  // Wait until this CV has been read
  private finished(documentId: string): Promise<void> {
    let waiter = this.waiters.get(documentId);

    if (!waiter) {
      let resolve!: () => void;
      const promise = new Promise<void>(r => (resolve = r));

      waiter = { promise, resolve };
      this.waiters.set(documentId, waiter);
    }

    return waiter.promise;
  }

  // On the live website, restart CVs that got stuck
  private resumeStale(
    documents: { id: string; processing_status: string; uploaded_at: string; processing_started_at: string | null }[],
  ) {
    const now = Date.now();

    for (const doc of documents) {
      if (this.queue.includes(doc.id) || this.active.has(doc.id)) continue;

      const waitingTooLong = doc.processing_status === 'pending' && now - Date.parse(doc.uploaded_at) > STALE_PENDING_MS;
      const stuck =
        doc.processing_status === 'processing' &&
        now - Date.parse(doc.processing_started_at ?? doc.uploaded_at) > STALE_PROCESSING_MS;

      if (waitingTooLong || stuck) this.enqueue(doc.id);
    }
  }

  // Read the next CV in the queue
  private pump() {
    // Start more readings while there is a free slot and something is waiting
    while (this.running < MAX_CONCURRENT && this.queue.length > 0) {
      const id = this.queue.shift()!;

      this.running++;
      this.active.add(id);
      // Read it; whether it works or fails, free the slot and start the next one
      this.process(id)
        .catch(error => console.error('CV processing failed:', error instanceof Error ? error.message : error))
        .finally(() => {
          this.running--;
          this.active.delete(id);

          if (!this.queue.includes(id)) {
            this.waiters.get(id)?.resolve();
            this.waiters.delete(id);
          }

          this.pump();
        });
    }
  }

  // ===== Upload =====
  private validateFile(file: UploadedFile): { ext: string; format: string } {
    // Refuse empty files, files over 10 MB and unsupported types
    if (!file || !file.buffer || !file.size) {
      throw new BadRequestException('Empty file');
    }

    if (file.size > MAX_FILE_BYTES) {
      throw new BadRequestException(`${file.originalname}: files must be 10 MB or smaller`);
    }

    // The type is checked from the file's real contents, not just its name
    const format = this.analysis.detectFormat(file.originalname, file.buffer);

    if (!format) {
      throw new BadRequestException(
        `${file.originalname}: only PDF, Word (.docx), text and image (PNG/JPG) files are accepted`,
      );
    }

    const ext = file.originalname.toLowerCase().split('.').pop() ?? format;

    return { ext, format };
  }

  // Save the file
  private async storeFile(positionId: string, file: UploadedFile, ext: string): Promise<string> {
    // A random file name, so two files never overwrite each other
    const filePath = `intake/${positionId}/${randomUUID()}.${ext}`;
    const { error } = await this.access
      .admin()
      .storage.from('cv-documents')
      .upload(filePath, file.buffer, { contentType: CONTENT_TYPES[ext] ?? 'application/octet-stream', upsert: false });

    if (error) this.access.fail(`Unable to store ${file.originalname}`, error);

    return filePath;
  }

  // Save the proof of consent
  private async storeProof(batch: string, file: UploadedFile): Promise<string> {
    const { ext } = this.validateFile(file);
    const name = file.originalname.replace(/[^\w. -]+/g, '_').replace(/\s+/g, ' ').slice(-80) || `proof.${ext}`;
    const { error } = await this.access
      .admin()
      .storage.from('cv-documents')
      .upload(proofPath(batch, name), file.buffer, { contentType: CONTENT_TYPES[ext] ?? 'application/octet-stream', upsert: true });

    if (error) this.access.fail('Unable to store the proof of consent', error);

    return name;
  }

  // Add proof to CVs already uploaded
  async attachProof(applicationIds: unknown, file: UploadedFile | undefined, user: AuthUser) {
    requireRole(user, 'hr');

    let ids: unknown = applicationIds;

    try {
      if (typeof ids === 'string') ids = JSON.parse(ids);
    } catch {
      ids = [];
    }

    if (!file || !Array.isArray(ids) || !ids.length) throw new BadRequestException('Choose a proof file and at least one CV');

    // For each chosen CV: check HR owns it, store the file, note it on the application
    for (const id of ids.slice(0, 200)) {
      const { application, position } = await this.access.assertApplicationAccess(String(id), user, { hrOwner: true });
      const name = await this.storeProof(application.intake_batch ?? application.id, file);
      const { error } = await this.access
        .admin()
        .from('applications')
        .update({ consent_proof: `${PROOF_PREFIX}${name}`, updated_at: new Date().toISOString() })
        .eq('id', application.id);

      if (error) this.access.fail('Unable to save the proof');

      await this.audit.log(user.id, 'consent_proof_attached', 'application', application.id, { position_id: position.id, file_name: name });
    }

    return { message: 'Proof attached' };
  }

  // Open the proof of consent
  async proofFile(applicationId: string, user: AuthUser) {
    requireRole(user, 'hr');

    const { application } = await this.access.assertApplicationAccess(applicationId, user, { hrOwner: true });

    if (!application.consent_proof?.startsWith(PROOF_PREFIX)) throw new NotFoundException('No proof file is attached');

    const name = application.consent_proof.slice(PROOF_PREFIX.length);
    const { data, error } = await this.access
      .admin()
      .storage.from('cv-documents')
      .download(proofPath(application.intake_batch ?? application.id, name));

    if (error || !data) throw new NotFoundException('The proof file could not be found');

    return { name, buffer: Buffer.from(await data.arrayBuffer()) };
  }

  // Take in the uploaded CVs
  async upload(
    positionId: string,
    files: UploadedFile[],
    body: { source?: unknown; notice_confirmed?: unknown; consent_source?: unknown; emails?: unknown; pending?: unknown; batch?: unknown },
    user: AuthUser,
    proof?: UploadedFile,
  ) {
    // Only HR can upload, and only to their own open position
    requireRole(user, 'hr');

    const position = await this.access.assertPositionAccess(positionId, user, { hrOwner: true });

    if (position.closed_at) throw new BadRequestException('This position is closed');

    if (!Array.isArray(files) || files.length === 0) {
      throw new BadRequestException('Add at least one CV');
    }

    // At most 100 files in one go (the screen sends big batches in parts)
    if (files.length > 100) {
      throw new BadRequestException('Upload up to 100 CVs at a time');
    }

    if (position.status !== 'approved') {
      throw new BadRequestException('Approve the skills list before uploading CVs');
    }

    // HR must say how consent was given
    const consentSource = UPLOAD_CONSENT_SOURCES.includes(String(body.consent_source)) ? String(body.consent_source) : null;

    if (!consentSource) throw new BadRequestException('Choose how the candidates gave consent');

    // Read a list sent by the upload screen
    const list = (value: unknown, what: string): unknown[] => {
      try {
        const parsed = typeof value === 'string' ? JSON.parse(value) : value;

        return Array.isArray(parsed) ? parsed : [];
      } catch {
        throw new BadRequestException(`${what} could not be read`);
      }
    };

    // Every CV needs the candidate's email
    const given = list(body.emails, 'Candidate emails');
    const emails = files.map((_, i) => String(given[i] ?? '').trim().toLowerCase());

    if (emails.some(e => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))) {
      throw new BadRequestException('Add a valid email for each candidate');
    }

    // CVs still waiting for consent are saved but not read
    // "Pending" CVs are those HR marked as still waiting for consent
    const marked = list(body.pending, 'The consent marks');
    const pendingFlags = files.map((_, i) => marked[i] === true);

    // One batch ID groups all the CVs uploaded together
    const batch = typeof body.batch === 'string' && /^[0-9a-f-]{36}$/i.test(body.batch) ? body.batch : randomUUID();

    if (pendingFlags.some(p => !p) && body.notice_confirmed !== true && body.notice_confirmed !== 'true') {
      throw new BadRequestException(
        'Confirm that every candidate in this batch has been given the AI-use notice before uploading',
      );
    }

    // "Where they heard about us" is one answer for the whole upload
    const source = typeof body.source === 'string' && SOURCES.includes(body.source) ? body.source : 'other';
    const notice = await this.settings.notice();
    const months = await this.settings.retentionMonths();
    const proofName = proof ? await this.storeProof(batch, proof) : null;
    const proofText = proofName ? `${PROOF_PREFIX}${proofName}` : 'Confirmed by HR at upload';
    const results: Record<string, unknown>[] = [];
    const failed: { file_name: string; reason: string }[] = [];
    const admin = this.access.admin();

    // One bad file does not stop the others
    for (const [index, file] of files.entries()) {
      // Step A: check the file and save it in file storage
      let filePath: string | null = null;
      let candidateId: string | null = null;
      const consentLater = pendingFlags[index];

      try {
        const { ext, format } = this.validateFile(file);
        const now = new Date();
        const email = emails[index];
        filePath = await this.storeFile(positionId, file, ext);

        // Step B: create the candidate (name guessed from the file name for now)
        const { data: candidate, error: candidateError } = await admin
          .from('candidates')
          .insert({ full_name: nameFromFile(file.originalname), name_source: 'file', email, created_by: user.id })
          .select('id, candidate_number, full_name, name_source, email, phone')
          .single();

        if (candidateError || !candidate) this.access.fail('Unable to create the candidate record', candidateError);

        candidateId = candidate.id;

        // Step C: work out how long the data may be kept
        const retention = new Date(now);
        retention.setMonth(retention.getMonth() + months);

        // Step D: create the application, with the consent details
        const { data: application, error: applicationError } = await admin
          .from('applications')
          .insert({
            candidate_record_id: candidate.id,
            position_id: positionId,
            status: 'applied',
            stage: 'applied',
            ai_consent: !consentLater,
            source,
            notice_version: position.notice_version ?? notice.version,
            notice_accepted_at: consentLater ? null : now.toISOString(),
            notice_confirmed_by: consentLater ? null : user.id,
            consent_source: consentLater ? null : consentSource,
            consent_proof: consentLater ? null : proofText,
            retention_until: retention.toISOString(),
            intake_batch: batch,
          })
          .select('id')
          .single();

        if (applicationError || !application) this.access.fail('Unable to create the application', applicationError);

        // Step E: note the first stage, save the CV record, write the history log
        await this.pipeline.recordHistory(application.id, null, 'applied', null, user.id);

        const documentId = await this.registerCv(application.id, file, filePath, ext, format, user.id);
        const record = this.access.toCandidateRecord(candidate);

        await this.audit.log(user.id, 'cv_uploaded', 'application', application.id, {
          position_id: positionId,
          candidate_code: record.code,
          file_name: file.originalname,
          source,
          notice_version: notice.version,
        });

        if (!consentLater) {
          await this.audit.log(user.id, 'notice_confirmed', 'application', application.id, {
            position_id: positionId,
            candidate_code: record.code,
            notice_version: position.notice_version ?? notice.version,
            consent_source: consentSource,
            consent_proof: proofText,
          });
        }

        results.push({
          application_id: application.id,
          document_id: documentId,
          candidate_code: record.code,
          file_name: file.originalname,
          email,
        });

        // Step F: only CVs with consent join the reading line
        if (!consentLater) this.enqueue(documentId);
      } catch (error) {
        // Something went wrong: remove what was half saved for this file only
        await this.undoUpload(filePath, candidateId);
        failed.push({
          file_name: file.originalname,
          reason: error instanceof HttpException ? error.message : 'Unable to upload this file',
        });
      }
    }

    // Nothing at all uploaded: clean up and show the first reason
    if (!results.length) {
      if (proofName) await admin.storage.from('cv-documents').remove([proofPath(batch, proofName)]);
      throw new BadRequestException(failed[0].reason);
    }

    return {
      message: `${results.length} CV${results.length === 1 ? '' : 's'} uploaded`,
      batch,
      uploaded: results,
      failed,
    };
  }

  // Save one CV as an application
  private async registerCv(
    applicationId: string,
    file: UploadedFile,
    filePath: string,
    ext: string,
    format: string,
    userId: string,
  ): Promise<string> {
    const { data, error } = await this.access
      .admin()
      .from('cv_documents')
      .insert({
        application_id: applicationId,
        file_name: file.originalname.slice(0, 200),
        file_path: filePath,
        file_type: CONTENT_TYPES[ext] ?? 'application/octet-stream',
        file_format: format,
        processing_status: 'pending',
        uploaded_by: userId,
      })
      .select('id')
      .single();

    if (error || !data) {
      this.access.fail(
        /consent is required/i.test(error?.message ?? '')
          ? 'The database still blocks uploads before consent. Run database/migrations/consent_after_upload.sql in Supabase.'
          : 'Unable to register the CV',
        error,
      );
    }

    return data.id;
  }

  // If an upload fails, remove what was half saved
  private async undoUpload(filePath: string | null, candidateId: string | null) {
    const admin = this.access.admin();

    if (candidateId) {
      const { error } = await admin.from('candidates').delete().eq('id', candidateId);

      if (error) console.error('Unable to undo a failed upload:', error.message);
    }

    if (filePath) await admin.storage.from('cv-documents').remove([filePath]);
  }

  // How far the reading has got
  async queueStatus(positionId: string, user: AuthUser, batch?: string) {
    requireRole(user, 'hr');

    await this.access.assertPositionAccess(positionId, user, { hrOwner: true });

    const applications = (await this.access.applicationsForPositions([positionId])).filter(
      a => !batch || a.intake_batch === batch,
    );
    const appById = new Map(applications.map(a => [a.id, a]));
    const candidates = await this.access.candidatesForApplications(applications);
    const appIds = applications.map(a => a.id);

    const documents = await this.access.selectIn<{
      id: string;
      application_id: string;
      file_name: string;
      file_format: string | null;
      processing_status: string;
      attention_reason: string | null;
      ocr_required: boolean;
      ocr_confidence: number | null;
      uploaded_at: string;
      processing_started_at: string | null;
      processed_at: string | null;
    }>(
      appIds,
      part =>
        this.access
          .admin()
          .from('cv_documents')
          .select(
            'id, application_id, file_name, file_format, processing_status, attention_reason, ocr_required, ocr_confidence, uploaded_at, processing_started_at, processed_at',
          )
          .in('application_id', part) as never,
      'Unable to load the processing queue',
    );

    // The live server can stop between requests, so restart anything stuck
    if (ON_VERCEL) this.resumeStale(documents);

    const scans = await this.access.selectIn<{ cv_document_id: string; flagged: boolean; status: string }>(
      documents.map(d => d.id),
      part =>
        this.access.admin().from('cv_security_scans').select('cv_document_id, flagged, status').in('cv_document_id', part) as never,
      'Unable to load scans',
    );
    // Which CVs had hidden text, and which of those HR has not checked yet
    const flagged = new Set(scans.filter(s => s.flagged).map(s => s.cv_document_id));
    const unchecked = new Set(scans.filter(s => s.flagged && !['reviewed', 'clear'].includes(s.status)).map(s => s.cv_document_id));

    const profiles = await this.access.selectIn<{ cv_document_id: string; requirements_version: number; skills: string[]; structured: { roles?: unknown[] } | null }>(
      documents.map(d => d.id),
      part =>
        this.access
          .admin()
          .from('parsed_profiles')
          .select('cv_document_id, requirements_version, skills, structured')
          .in('cv_document_id', part) as never,
      'Unable to load profiles',
    );
    const profileOf = new Map(profiles.map(p => [p.cv_document_id, p]));
    const scored = new Set(profiles.filter(p => p.requirements_version > 0).map(p => p.cv_document_id));

    // How long finished CVs took, used to guess the time left
    const durations = documents
      .filter(d => d.processed_at && d.processing_started_at)
      .map(d => (Date.parse(d.processed_at!) - Date.parse(d.processing_started_at!)) / 1000)
      .filter(s => s > 0 && s < 3600);

    const completed = documents.filter(d => d.processing_status === 'completed');
    const inProgress = documents.filter(d => ['pending', 'processing'].includes(d.processing_status));
    const attention = documents.filter(d => d.processing_status === 'failed');
    const reasons = attention.map(d => d.attention_reason ?? 'Processing failed');
    const unreadable = reasons.filter(r => /unreadable|no readable/i.test(r)).length;

    // Turn each CV into one row of the progress screen
    const items = documents
      .sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at))
      .map(doc => {
        const formatLabel = (doc.file_format ?? doc.file_name.split('.').pop() ?? 'file').toUpperCase();
        let status: string;
        let statusLabel: string;

        // Choose the status word shown: Scored, Parsed, Needs attention, Processing or Queued
        if (doc.processing_status === 'completed') {
          status = scored.has(doc.id) ? 'scored' : 'parsed';
          statusLabel = scored.has(doc.id) ? 'Scored' : 'Parsed';
        } else if (doc.processing_status === 'failed') {
          status = 'attention';
          statusLabel = 'Needs attention';
        } else if (doc.processing_status === 'processing') {
          const ocr = this.ocrProgress.get(doc.id);

          status = ocr !== undefined ? 'ocr' : 'processing';
          statusLabel = ocr !== undefined ? `OCR ${ocr}%` : 'Processing';
        } else {
          status = 'queued';
          statusLabel = 'Queued';
        }

        const notes =
          doc.processing_status === 'failed'
            ? doc.attention_reason ?? 'Processing failed'
            : flagged.has(doc.id)
              ? 'Hidden text flagged'
              : doc.ocr_confidence !== null && doc.ocr_confidence !== undefined
                ? `Confidence ${Math.round(Number(doc.ocr_confidence))}%`
                : doc.processing_status === 'completed' && !scored.has(doc.id)
                  ? 'Awaiting approved skills list'
                  : '—';

        // What was done to the file, and the result
        const app = appById.get(doc.application_id);
        const waitingConsent = !app?.notice_accepted_at && doc.processing_status === 'pending';
        const ocr = doc.ocr_required || doc.file_format === 'image';
        let result: 'read' | 'scan' | 'hidden' | 'failed' | 'reading' | 'waiting';
        let what: string;

        // A plain sentence about what happened to the file
        if (doc.processing_status === 'failed') {
          result = 'failed';
          what = doc.attention_reason ?? 'The file could not be read';
        } else if (doc.processing_status === 'processing') {
          result = 'reading';
          what = this.ocrProgress.has(doc.id) ? `Turning the scan into text, ${this.ocrProgress.get(doc.id)}%` : 'Reading now';
        } else if (doc.processing_status === 'completed') {
          result = flagged.has(doc.id) ? 'hidden' : ocr ? 'scan' : 'read';
          what = flagged.has(doc.id)
            ? 'Removed hidden text before reading'
            : ocr
              ? 'Turned the scan into text first'
              : 'Split into skills, projects and experience';
        } else {
          result = 'waiting';
          what = waitingConsent ? 'Waiting for consent' : 'Waiting to be read';
        }

        return {
          id: doc.id,
          result,
          what,
          application_id: doc.application_id,
          candidate_code: candidates.get(doc.application_id)?.code ?? null,
          file_name: doc.file_name,
          format: formatLabel === 'IMAGE' ? 'IMG' : formatLabel,
          status,
          status_label: statusLabel,
          notes,
          uploaded_at: doc.uploaded_at,
          review:
            // Mark finished CVs that a person should double check
            doc.processing_status === 'completed' &&
            needsReview({
              ocrConfidence: doc.ocr_confidence,
              flagged: unchecked.has(doc.id),
              skills: profileOf.get(doc.id)?.skills,
              roles: profileOf.get(doc.id)?.structured?.roles,
            }),
        };
      });

    const left = inProgress.length;
    // Time left = CVs left x average time, shared between 2 readers
    const avg = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : 20;

    return {
      seconds_left: left ? Math.round((left * avg) / MAX_CONCURRENT) : 0,
      stats: {
        uploaded: documents.length,
        parsed_scored: completed.length,
        parsed_pct: documents.length ? Math.round((completed.length / documents.length) * 100) : 0,
        in_progress: inProgress.length,
        avg_seconds: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null,
        attention: attention.length,
        unreadable,
      },
      items,
    };
  }

  // ===== Email check and consent =====
  // Read the email inside a CV so HR does not need to type it.
  // Nothing is saved and the AI is not used.
  async readEmail(file: UploadedFile | undefined, user: AuthUser) {
    requireRole(user, 'hr');
    if (!file) throw new BadRequestException('Add a CV');
    this.validateFile(file);

    try {
      // Read only the text, to find the email
      const { visibleText, otherEmails } = await this.analysis.analyse(file.buffer, file.originalname);

      return { email: findEmail(visibleText, otherEmails) };
    } catch (error) {
      // HR can type the email instead
      console.warn(`Could not read a CV for its email: ${(error as Error).message}`);
      return { email: null };
    }
  }

  /** Emails already used by a candidate for this position. */
  async checkEmails(positionId: string, emails: unknown, user: AuthUser) {
    requireRole(user, 'hr');
    await this.access.assertPositionAccess(positionId, user, { hrOwner: true });

    const wanted = new Set(
      (Array.isArray(emails) ? emails : []).map(e => String(e ?? '').trim().toLowerCase()).filter(Boolean),
    );
    if (!wanted.size) return { matches: [] };

    const applications = await this.access.applicationsForPositions([positionId]);
    const candidates = await this.access.candidatesForApplications(applications);
    const matches: { email: string; candidate_code: string; file_name: string | null }[] = [];

    // Compare the typed emails with candidates already on this position
    for (const a of applications) {
      const c = candidates.get(a.id);
      const email = (c?.email ?? '').toLowerCase();
      if (email && wanted.has(email)) matches.push({ email, candidate_code: c!.code, file_name: c?.cv_code ?? null });
    }

    return { matches };
  }

  /** CVs waiting for consent, plus everything in the given batch. */
  async consentList(user: AuthUser, batch?: string) {
    requireRole(user, 'hr');

    const ids = await this.access.ownedPositionIds(user.id);
    // With a batch: show that upload. Without: show everything still waiting
    const applications = (await this.access.applicationsForPositions(ids)).filter(
      a => (batch && a.intake_batch === batch) || (!batch && !a.notice_accepted_at && !a.consent_withdrawn_at && a.intake_batch),
    );
    const candidates = await this.access.candidatesForApplications(applications);
    const documents = await this.access.selectIn<{ application_id: string; file_name: string; uploaded_at: string }>(
      applications.map(a => a.id),
      part =>
        this.access.admin().from('cv_documents').select('application_id, file_name, uploaded_at').in('application_id', part) as never,
      'Unable to load CVs',
    );
    const positions = await this.access.getPositions([...new Set(applications.map(a => a.position_id))]);
    const notice = await this.settings.notice();
    const retention = await this.settings.retentionMonths();
    const names = await this.access.getProfileNames(applications.map(a => a.notice_confirmed_by).filter((v): v is string => Boolean(v)));

    return {
      notice_version: notice.version,
      retention_months: retention,
      pending_consent_days: await this.settings.pendingConsentDays(),
      rows: applications
        .filter(a => documents.some(d => d.application_id === a.id))
        .sort((a, b) => (a.applied_at ?? '').localeCompare(b.applied_at ?? ''))
        .map(a => {
          const doc = documents.find(d => d.application_id === a.id);
          const c = candidates.get(a.id);
          return {
            application_id: a.id,
            batch: a.intake_batch,
            position_id: a.position_id,
            position: positions.find(p => p.id === a.position_id)?.title ?? '',
            file_name: doc?.file_name ?? c?.cv_code ?? 'CV',
            email: c?.email ?? null,
            candidate_code: c?.code ?? null,
            state: a.consent_withdrawn_at ? 'withdrawn' : a.notice_accepted_at ? 'confirmed' : 'pending',
            source: a.consent_source ?? null,
            proof: a.consent_proof ?? null,
            attached: Boolean(a.consent_proof?.startsWith(PROOF_PREFIX)),
            confirmed_at: a.notice_accepted_at,
            confirmed_by: a.notice_confirmed_by ? (names.get(a.notice_confirmed_by)?.full_name ?? null) : null,
            notice_version: a.notice_version ?? notice.version,
            uploaded_at: doc?.uploaded_at ?? a.applied_at,
          };
        }),
    };
  }

  // Record the candidate's consent
  async updateConsent(body: { application_id?: unknown; source?: unknown; proof?: unknown }, user: AuthUser) {
    requireRole(user, 'hr');
    const { application } = await this.access.assertApplicationAccess(String(body.application_id ?? ''), user, { hrOwner: true });
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

    // Change only the parts that were sent
    if (body.source !== undefined) {
      const source = String(body.source);
      if (!CONSENT_SOURCES.includes(source)) throw new BadRequestException('Choose where the consent came from');
      patch.consent_source = source;
    }
    if (body.proof !== undefined) patch.consent_proof = String(body.proof ?? '').trim().slice(0, 200) || null;

    const { error } = await this.access.admin().from('applications').update(patch).eq('id', application.id);
    if (error) this.access.fail('Unable to save the consent record');

    return { message: 'Saved' };
  }

  /** HR-11: confirm consent for many CVs, then start reading them. */
  async confirmConsent(body: { items?: unknown }, user: AuthUser) {
    requireRole(user, 'hr');

    const items = Array.isArray(body.items) ? (body.items as Record<string, unknown>[]) : [];
    if (!items.length) throw new BadRequestException('Tick at least one CV');

    const confirmed: string[] = [];
    const skipped: string[] = [];
    const now = new Date().toISOString();

    // For each ticked CV: skip withdrawn or already confirmed ones
    for (const item of items.slice(0, 200)) {
      const { application } = await this.access.assertApplicationAccess(String(item.application_id ?? ''), user, { hrOwner: true });

      if (application.consent_withdrawn_at || application.notice_accepted_at) {
        skipped.push(application.id);
        continue;
      }

      const source = CONSENT_SOURCES.includes(String(item.source)) ? String(item.source) : application.consent_source;
      if (!source) throw new BadRequestException('Choose where the consent came from for every ticked CV');
      // The proof file is optional. Who confirmed, and when, is always saved.
      const proof = String(item.proof ?? application.consent_proof ?? '').trim().slice(0, 200) || 'Confirmed by HR';

      // Save the consent, then put the CV in the reading line
      const { error } = await this.access
        .admin()
        .from('applications')
        .update({
          notice_accepted_at: now,
          notice_confirmed_by: user.id,
          ai_consent: true,
          consent_source: source,
          consent_proof: proof,
          updated_at: now,
        })
        .eq('id', application.id);
      if (error) this.access.fail('Unable to record consent');

      const candidate = await this.access.candidateForApplication(application);
      await this.audit.log(user.id, 'notice_confirmed', 'application', application.id, {
        position_id: application.position_id,
        candidate_code: candidate?.code,
        notice_version: application.notice_version,
        consent_source: source,
        consent_proof: proof,
      });

      const { data: docs } = await this.access
        .admin()
        .from('cv_documents')
        .select('id')
        .eq('application_id', application.id)
        .eq('processing_status', 'pending');
      for (const d of docs ?? []) this.enqueue(d.id);

      confirmed.push(application.id);
    }

    return {
      message: skipped.length ? 'Confirmed. Withdrawn CVs were left out' : 'Consent confirmed. Reading starts now',
      confirmed,
      skipped,
    };
  }

  // Remove a CV that is still waiting for consent
  async removeUpload(applicationId: string, user: AuthUser) {
    requireRole(user, 'hr');
    const { application } = await this.access.assertApplicationAccess(applicationId, user, { hrOwner: true });

    // Only a CV that has not been read can be removed here
    if (!application.intake_batch || application.stage !== 'applied' || application.notice_accepted_at) {
      throw new BadRequestException('This CV is already being processed, so it cannot be removed here');
    }

    const candidate = await this.access.candidateForApplication(application);

    await this.deletion.deleteApplicationData(application.id);
    await this.audit.log(user.id, 'cv_removed', 'application', application.id, {
      position_id: application.position_id,
      candidate_code: candidate?.code,
    });

    return { message: 'CV removed' };
  }

  // Try a failed CV again
  async retry(documentId: string, user: AuthUser) {
    requireRole(user, 'hr');

    const { data: doc } = await this.access
      .admin()
      .from('cv_documents')
      .select('id, application_id, processing_status')
      .eq('id', documentId)
      .maybeSingle();
    if (!doc) throw new BadRequestException('CV not found');

    await this.access.assertApplicationAccess(doc.application_id, user, { hrOwner: true });

    const { error } = await this.access
      .admin()
      .from('cv_documents')
      .update({ processing_status: 'pending', attention_reason: null })
      .eq('id', documentId);
    if (error) this.access.fail('Unable to retry the CV');

    await this.audit.log(user.id, 'cv_retried', 'cv_document', documentId, {});
    this.enqueue(documentId);

    return { message: 'Reading again' };
  }

  // ===== Read the CV =====
  // Turn what was found into the 4 checks shown on the hidden text screen
  private buildFindings(analysis: CvAnalysis, instructions: string[]): ScanFinding[] {
    // Text runs hidden for one particular reason
    const runs = (reason: string) => analysis.hiddenRuns.filter(r => r.reason === reason);
    // Short note: how many hidden words, on which pages
    const describe = (list: typeof analysis.hiddenRuns) => {
      const totalWords = list.reduce((sum, r) => sum + r.words, 0);
      const pages = [...new Set(list.map(r => r.page).filter(Boolean))];

      return `${totalWords} word${totalWords === 1 ? '' : 's'}${pages.length ? ` · p.${pages.join(', ')}` : ''}`;
    };

    const white = runs('white_on_white');
    const micro = runs('micro_text');
    const off = runs('off_page');

    // The 4 checks: white text, tiny text, off-page text, and orders aimed at the AI
    return [
      {
        type: 'white_on_white',
        label: 'White-on-white text',
        found: white.length > 0,
        detail: white.length ? describe(white) : '0 found',
        excerpt: white[0]?.text.slice(0, 200) ?? null,
      },
      {
        type: 'micro_text',
        label: 'Micro-sized text (≤ 2 pt)',
        found: micro.length > 0,
        detail: micro.length ? describe(micro) : '0 found',
        excerpt: micro[0]?.text.slice(0, 200) ?? null,
      },
      {
        type: 'off_page',
        label: 'Off-page text & zero-width characters',
        found: off.length > 0 || analysis.zeroWidthCount > 0,
        detail:
          off.length || analysis.zeroWidthCount
            ? [off.length ? describe(off) : null, analysis.zeroWidthCount ? `${analysis.zeroWidthCount} zero-width` : null]
                .filter(Boolean)
                .join(' · ')
            : '0 found',
        excerpt: off[0]?.text.slice(0, 200) ?? null,
      },
      {
        type: 'instruction',
        label: 'Instruction-like phrases',
        found: instructions.length > 0,
        detail: instructions.length ? `${instructions.length} match${instructions.length === 1 ? '' : 'es'}` : '0 found',
        excerpt: instructions[0] ?? null,
      },
    ];
  }

  // Read and score one CV
  private async process(documentId: string) {
    const admin = this.access.admin();
    const { data: doc } = await admin
      .from('cv_documents')
      .select('id, application_id, file_name, file_path, uploaded_by, processing_status')
      .eq('id', documentId)
      .maybeSingle();

    if (!doc) return;

    // No consent means the CV is not read
    const owner = await this.access.getApplication(doc.application_id).catch(() => null);

    if (!owner || !owner.notice_accepted_at || owner.consent_withdrawn_at) return;

    // STEP 1: mark the CV as being read, so it is not read twice
    const startedAt = new Date().toISOString();
    const { data: claimed } = await admin
      .from('cv_documents')
      .update({ processing_status: 'processing', processing_started_at: startedAt, attention_reason: null })
      .eq('id', documentId)
      .in('processing_status', ['pending', 'processing'])
      .select('id')
      .maybeSingle();

    if (!claimed) return;

    try {
      const application = await this.access.getApplication(doc.application_id);
      const position = await this.access.getPosition(application.position_id);
      const { data: file, error: downloadError } = await admin.storage.from('cv-documents').download(doc.file_path);

      if (downloadError || !file) throw new CvAttentionError('The CV file could not be read from storage');

      // STEP 2: open the file, get the text and look for hidden text
      const buffer = Buffer.from(await file.arrayBuffer());
      const analysis = await this.analysis.analyse(buffer, doc.file_name, percent =>
        this.ocrProgress.set(documentId, percent),
      );
      this.ocrProgress.delete(documentId);
      const lines = this.evidence.toLines(analysis.pages);
      const instructions = findInstructionPhrases(analysis.fullText);
      const findings = this.buildFindings(analysis, instructions);
      const flaggedFinding = findings.some(f => f.found);

      // STEP 3: get the approved skills list
      const requirements: RequirementInput[] =
        position.status === 'approved' && position.requirements_version > 0
          ? (await this.access.getApprovedRequirements(position.id)).map(r => ({
              id: r.id,
              skill_name: r.skill_name,
              requirement_type: r.requirement_type,
              importance: r.importance,
              points: r.points,
            }))
          : [];

      // The AI only gets visible text, with personal details removed
      // The fixed rules read the CV first
      const rulesProfile = this.evidence.structure(lines);
      const known = await this.access.candidateForApplication(application);
      const top = lines.slice(0, 8).map(l => l.text.toLowerCase());
      // Trust a name from the file name only if the CV shows it too
      const knownName = known?.full_name && top.some(t => t.includes(known.full_name!.toLowerCase())) ? known.full_name : null;
      const aiText = blindCvText(
        lines.filter(l => !instructions.some(i => l.text.includes(i.slice(0, 40)))),
        [rulesProfile.full_name, knownName],
        rulesProfile.education.map(e => e.institution),
      );
      // STEP 4. AI CALL: the AI reads the CV.
      // If the AI is off or fails, the rules are used alone.
      const ai = await this.ai.analyseCv(aiText, requirements);

      // STEP 5: find proof for each skill and work out the score
      // Join what the rules and the AI found
      const profile = this.evidence.mergeProfile(rulesProfile, ai?.profile ?? null);
      const results = requirements.length ? this.evidence.evidence(requirements, lines, profile, ai?.evidence ?? null, aiText) : [];
      const visibleScore = this.evidence.score(
        requirements,
        new Map(results.map(r => [r.requirement_id, r.strength] as [string, Strength])),
      );

      // Also score with the hidden text, to show how much it would have cheated
      let scoreWithHidden: number | null = null;

      if (requirements.length && analysis.hiddenRuns.length) {
        const hiddenLines = this.evidence.toLines([
          ...analysis.pages,
          { page: null, lines: analysis.hiddenRuns.map(r => r.text) },
        ]);
        const hiddenResults = this.evidence.evidence(
          requirements,
          hiddenLines,
          this.evidence.structure(hiddenLines),
          null,
        );
        scoreWithHidden = this.evidence.score(
          requirements,
          new Map(hiddenResults.map(r => [r.requirement_id, r.strength] as [string, Strength])),
        ).score;
      }

      // STEP 6: save the results. First remove the old results for this CV.
      const { data: oldProfiles } = await admin.from('parsed_profiles').select('id').eq('cv_document_id', documentId);
      const oldIds = (oldProfiles ?? []).map(p => p.id);

      if (oldIds.length) {
        await admin.from('matching_results').delete().in('parsed_profile_id', oldIds);
        await admin.from('parsed_profiles').delete().in('id', oldIds);
      }

      const { data: parsed, error: profileError } = await admin
        .from('parsed_profiles')
        .insert({
          cv_document_id: documentId,
          skills: profile.skills,
          education: profile.education.map(e => [e.level, e.field].filter(Boolean).join(' ')).filter(Boolean),
          work_experience: profile.roles.map(r =>
            `${r.title}${r.company ? ', ' + r.company : ''}${r.start ? ` (${[r.start, r.end].filter(Boolean).join('–')})` : ''}`,
          ),
          certifications: profile.certifications,
          anonymised_text: `Structured profile: ${profile.roles.length} roles, ${profile.skills.length} skills${
            profile.years_experience ? `, ${profile.years_experience} years of experience` : ''
          }. Identity fields hidden for blind screening.`,
          is_anonymised: true,
          requires_human_review: true,
          structured: { ...profile, email: null, phone: null },
          years_experience: profile.years_experience,
          requirements_version: requirements.length ? position.requirements_version : 0,
          score: requirements.length ? visibleScore.score : null,
          score_with_hidden: scoreWithHidden,
          extraction_method: ai ? 'ai+rules' : 'rules',
        })
        .select('id')
        .single();

      if (profileError || !parsed) throw new Error('Unable to save the structured profile');

      if (results.length) {
        const { error: matchError } = await admin.from('matching_results').insert(
          results.map(result => ({
            parsed_profile_id: parsed.id,
            requirement_id: result.requirement_id,
            evidence: result.quote,
            evidence_status: result.strength === 'missing' ? 'unverified' : 'found',
            explanation: result.explanation,
            strength: result.strength,
            quote: result.quote,
            location: result.location,
            method: result.method,
          })),
        );

        if (matchError) throw new Error('Unable to save the evidence');
      }

      // Save the hidden text check (keep HR's earlier choice)
      const { data: existingScan } = await admin
        .from('cv_security_scans')
        .select('id, status')
        .eq('cv_document_id', documentId)
        .maybeSingle();

      const hiddenWords = analysis.hiddenRuns.reduce((sum, r) => sum + r.words, 0);
      const keepStatus =
        existingScan && ['reviewed', 'escalated'].includes(existingScan.status) && flaggedFinding;

      // One scan record per CV: update it if it already exists
      await admin.from('cv_security_scans').upsert(
        {
          cv_document_id: documentId,
          findings: { items: findings, hidden_runs: analysis.hiddenRuns.slice(0, 50) },
          flagged: flaggedFinding,
          hidden_word_count: hiddenWords,
          status: keepStatus ? existingScan.status : flaggedFinding ? 'open' : 'clear',
        },
        { onConflict: 'cv_document_id' },
      );

      // Save the candidate's details (never replace what HR typed)
      if (application.candidate_record_id) {
        const { data: candidate } = await admin
          .from('candidates')
          .select('name_source, email, phone')
          .eq('id', application.candidate_record_id)
          .maybeSingle();

        const update: Record<string, unknown> = {};

        if (candidate?.name_source === 'file' && profile.full_name) {
          update.full_name = profile.full_name;
          update.name_source = 'cv';
        }

        if (!candidate?.email && profile.email) update.email = profile.email;
        if (!candidate?.phone && profile.phone) update.phone = profile.phone.slice(0, 50);

        if (Object.keys(update).length) {
          update.updated_at = new Date().toISOString();
          await admin.from('candidates').update(update).eq('id', application.candidate_record_id);
        }
      }

      // Keep the visible text so it can be shown as proof later
      const pagesText = analysis.pages.map(p => p.lines.join('\n')).join('\n\f\n');

      await admin
        .from('cv_documents')
        .update({
          extracted_text: pagesText,
          processing_status: 'completed',
          ocr_required: analysis.ocrUsed,
          ocr_confidence: analysis.ocrConfidence,
          file_format: analysis.format,
          page_count: analysis.pageCount,
          processed_at: new Date().toISOString(),
        })
        .eq('id', documentId);

      const candidate = await this.access.candidateForApplication(application);

      await this.audit.log(doc.uploaded_by ?? null, 'cv_processed', 'cv_document', documentId, {
        position_id: position.id,
        candidate_code: candidate?.code,
        score: requirements.length ? visibleScore.score : null,
        requirements_version: requirements.length ? position.requirements_version : 0,
        extraction_method: ai ? 'ai+rules' : 'rules',
        ocr: analysis.ocrUsed,
      });

      if (flaggedFinding) {
        await this.audit.log(null, 'hidden_text_neutralised', 'cv_document', documentId, {
          actor: 'ai_system',
          position_id: position.id,
          cv_code: candidate?.cv_code,
          hidden_words: hiddenWords,
          instruction_phrases: instructions.length,
        });
      }
    // Reading failed: mark the CV "Needs attention" with the reason
    } catch (error) {
      const reason =
        error instanceof CvAttentionError
          ? error.reason
          : 'Processing failed — try re-uploading the file';

      await admin
        .from('cv_documents')
        .update({ processing_status: 'failed', attention_reason: reason, processed_at: new Date().toISOString() })
        .eq('id', documentId);

      this.ocrProgress.delete(documentId);

      if (!(error instanceof CvAttentionError)) throw error;
    }
  }

  // Score all CVs of a position again
  async rescorePosition(positionId: string, onlyOutdated = true, onlyUnscored = false): Promise<number> {
    const position = await this.access.getPosition(positionId);
    const applications = await this.access.applicationsForPositions([positionId]);
    // Skip closed and withdrawn applications
    const appIds = applications.filter(a => a.stage !== 'closed' && !a.consent_withdrawn_at).map(a => a.id);

    const documents = await this.access.selectIn<{ id: string; application_id: string; uploaded_at: string; file_path: string }>(
      appIds,
      part =>
        this.access
          .admin()
          .from('cv_documents')
          .select('id, application_id, uploaded_at, file_path')
          .eq('processing_status', 'completed')
          .in('application_id', part) as never,
      'Unable to load CVs',
    );

    // Only the newest CV of each candidate
    const latest = new Map<string, { id: string; uploaded_at: string }>();

    for (const doc of documents) {
      const current = latest.get(doc.application_id);

      if (!current || doc.uploaded_at > current.uploaded_at) latest.set(doc.application_id, doc);
    }

    // Mark them as waiting again, then put them back in the line
    let ids = [...latest.values()].map(d => d.id);

    if (onlyOutdated) {
      const profiles = await this.access.selectIn<{ cv_document_id: string; requirements_version: number }>(
        ids,
        part =>
          this.access
            .admin()
            .from('parsed_profiles')
            .select('cv_document_id, requirements_version')
            .in('cv_document_id', part) as never,
        'Unable to load profiles',
      );
      const current = new Set(
        profiles.filter(p => p.requirements_version === position.requirements_version).map(p => p.cv_document_id),
      );

      // After approving, score only CVs with no score yet
      const scored = new Set(profiles.filter(p => p.requirements_version > 0).map(p => p.cv_document_id));

      ids = ids.filter(id => !current.has(id) && !(onlyUnscored && scored.has(id)));
    }

    for (const part of chunk(ids)) {
      if (part.length) {
        await this.access.admin().from('cv_documents').update({ processing_status: 'pending' }).in('id', part);
      }
    }

    ids.forEach(id => this.enqueue(id));

    return ids.length;
  }

  // Score again with the latest skills list
  async rescore(positionId: string, user: AuthUser) {
    requireRole(user, 'hr');

    const position = await this.access.assertPositionAccess(positionId, user, { hrOwner: true });

    if (position.status !== 'approved') {
      throw new ConflictException('Approve the skills list before scoring CVs');
    }

    const count = await this.rescorePosition(positionId, true);

    await this.audit.log(user.id, 'cvs_rescored', 'position', positionId, {
      count,
      requirements_version: position.requirements_version,
    });

    return { message: count ? `${count} CVs queued for re-scoring` : 'Every CV already uses the current skills list', count };
  }
}
