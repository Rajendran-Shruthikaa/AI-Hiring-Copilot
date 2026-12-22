// FEATURE: Management dashboard and reports (stories MGT-01 and MGT-02).
// Shows totals only, never candidate names.
import { Injectable, BadRequestException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { AccessService, ApplicationRow, PositionRow, sourceLabel } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/access-rules.service';
import { AuditService } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/audit-log-writer.service';
import { AuthUser, requireRole } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/user-roles';
import { FUNNEL_ORDER, Stage, STAGE_LABELS } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/hiring-stages';
import { ON_VERCEL } from '../../../../01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/live-site-helpers';

const DAY_MS = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// The reports that can be chosen
export const REPORTS = [
  { key: 'time_to_hire', label: 'Time-to-hire', description: 'by position and month' },
  { key: 'pipeline_funnel', label: 'Pipeline funnel', description: 'stage-by-stage conversion' },
  { key: 'source_of_hire', label: 'Source of hire', description: 'channel mix and hires' },
  { key: 'interviewer_consistency', label: 'Interviewer scoring consistency', description: 'spread of scores by interviewer' },
] as const;

type ReportKey = (typeof REPORTS)[number]['key'];

// Data the reports are built from
interface Dataset {
  positions: PositionRow[];
  applications: ApplicationRow[];
  history: { application_id: string; to_stage: string; changed_at: string }[];
  scores: { interviewer_id: string; score: number; submitted_at: string }[];
  names: Map<string, { full_name: string; role: string }>;
  scored: Set<string>;
}

// One report table
interface Table {
  title: string;
  columns: string[];
  rows: (string | number)[][];
}

// Short version of a name
function shortName(name: string): string {
  // Cut the name into words at each space
  const words = name.trim().split(/\s+/);

  // Two or more words: "Sophie Brown" becomes "Sophie B."
  if (words.length > 1) {
    const firstName = words[0];
    const lastName = words[words.length - 1];
    return `${firstName} ${lastName[0]}.`;
  }

  // Only one word
  return words[0];
}

// Round a number
function round(value: number, digits = 1): number {
  // digits = 1 keeps one decimal place, digits = 2 keeps two
  const times = 10 ** digits; // 10 or 100
  const bigger = value * times;
  const rounded = Math.round(bigger);

  return rounded / times;
}

// How spread out the scores are
function stdDev(values: number[]): number | null {
  // One score cannot be "spread out"
  if (values.length < 2) return null;

  // Step 1: the average score
  let total = 0;
  for (const value of values) {
    total = total + value;
  }
  const average = total / values.length;

  // Step 2: how far each score is from the average, squared, all added up
  let sumOfSquares = 0;
  for (const value of values) {
    const difference = value - average;
    sumOfSquares = sumOfSquares + difference ** 2;
  }

  // Step 3: divide by (count - 1) and take the square root
  return Math.sqrt(sumOfSquares / (values.length - 1));
}

// Make text safe for CSV
function csvCell(value: unknown): string {
  let text = '';
  if (value !== null && value !== undefined) text = String(value);

  // Excel runs a cell starting with = + - @ as a formula, so put ' in front
  const first = text.charAt(0);
  if (first === '=' || first === '+' || first === '-' || first === '@' || first === '\t' || first === '\r') {
    text = "'" + text;
  }

  // A cell with a quote, comma or new line must be wrapped in quotes
  if (text.includes('"') || text.includes(',') || text.includes('\n')) {
    const doubled = text.replace(/"/g, '""');
    return `"${doubled}"`;
  }

  return text;
}

// Dashboard numbers and report files
@Injectable()
export class ReportsService implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  // When the server starts
  onModuleInit() {
    // On the live website the daily job runs the reports instead
    if (process.env.REPORT_SCHEDULER_ENABLED === 'false' || ON_VERCEL) return;

    this.timer = setInterval(() => this.runSchedules().catch(() => undefined), 6 * 60 * 60 * 1000);
  }

  // Stop the timer when the server closes
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  // Work out the date range
  private parseRange(range: string | undefined, from?: string, to?: string): { from: Date; to: Date; months: number } {
    // The end date: the "to" date if a real one was given, otherwise now
    let end = new Date();
    if (to && !Number.isNaN(Date.parse(to))) {
      const day = to.slice(0, 10);
      end = new Date(`${day}T23:59:59Z`);
    }

    // A "from" date was given: use exactly those dates
    if (from && !Number.isNaN(Date.parse(from))) {
      const day = from.slice(0, 10);
      const start = new Date(`${day}T00:00:00Z`);

      if (start > end) throw new BadRequestException('"From" must be before "To"');

      const length = end.getTime() - start.getTime();
      const months = Math.max(1, Math.round(length / (30 * DAY_MS)));

      return { from: start, to: end, months: months };
    }

    // "Last 30 days"
    if (range === '30d') {
      const start = new Date(end.getTime() - 30 * DAY_MS);
      return { from: start, to: end, months: 1 };
    }

    // Otherwise 3, 6 or 12 months (6 if nothing was chosen)
    let months = 6;
    if (range === '12m') months = 12;
    if (range === '3m') months = 3;

    // "Last 6 months" starts on the first day of the month
    const year = end.getUTCFullYear();
    const firstMonth = end.getUTCMonth() - (months - 1);
    const start = new Date(Date.UTC(year, firstMonth, 1));

    return { from: start, to: end, months: months };
  }

  // Get all the data once
  private async dataset(department: string | undefined): Promise<Dataset> {
    const admin = this.access.admin();
    let positions = await this.access.selectAll<PositionRow>(
      (from, to) => admin.from('positions').select('id, title, department, created_at, closed_at, status, reference').range(from, to) as never,
      'Unable to load positions',
    );

    if (department?.startsWith('position:')) positions = positions.filter(p => p.id === department.slice(9));
    else if (department && department !== 'all') positions = positions.filter(p => (p.department ?? 'Other') === department);

    const applications = await this.access.applicationsForPositions(positions.map(p => p.id));
    const history = await this.access.selectIn<{ application_id: string; to_stage: string; changed_at: string }>(
      applications.map(a => a.id),
      part => admin.from('application_stage_history').select('application_id, to_stage, changed_at').in('application_id', part) as never,
      'Unable to load stage history',
    );
    const evaluations = await this.access.selectIn<{ id: string; interviewer_id: string; submitted_at: string }>(
      applications.map(a => a.id),
      part => admin.from('interview_evaluations').select('id, interviewer_id, submitted_at').in('application_id', part) as never,
      'Unable to load evaluations',
    );
    const scoreRows = await this.access.selectIn<{ evaluation_id: string; score: number }>(
      evaluations.map(e => e.id),
      part => admin.from('interview_scores').select('evaluation_id, score').in('evaluation_id', part) as never,
      'Unable to load scores',
    );
    const evalMap = new Map(evaluations.map(e => [e.id, e]));
    const docs = await this.access.selectIn<{ id: string; application_id: string; processing_status: string }>(
      applications.map(a => a.id),
      part => admin.from('cv_documents').select('id, application_id, processing_status').in('application_id', part) as never,
      'Unable to load CVs',
    );

    return {
      positions,
      applications,
      history,
      scores: scoreRows.map(s => ({
        interviewer_id: evalMap.get(s.evaluation_id)!.interviewer_id,
        submitted_at: evalMap.get(s.evaluation_id)!.submitted_at,
        score: s.score,
      })),
      names: await this.access.getProfileNames(evaluations.map(e => e.interviewer_id)),
      scored: new Set(docs.filter(d => d.processing_status === 'completed').map(d => d.application_id)),
    };
  }

  // Stages an application has reached
  private reached(application: ApplicationRow, data: Dataset): Set<Stage> {
    // Everyone has at least applied
    const reached = new Set<Stage>(['applied']);

    // Collect the current stage and every stage in this candidate's history
    const stagesSeen: string[] = [application.stage];
    for (const step of data.history) {
      if (step.application_id === application.id) stagesSeen.push(step.to_stage);
    }

    // Reaching a stage means all the earlier stages were reached too
    for (const stage of stagesSeen) {
      const place = FUNNEL_ORDER.indexOf(stage as Stage); // -1 if not in the funnel
      for (let i = 0; i <= place; i++) {
        reached.add(FUNNEL_ORDER[i]);
      }
    }

    // A CV that was read successfully counts as "screened"
    if (data.scored.has(application.id)) reached.add('screened');

    return reached;
  }

  // Time to hire: days from applying to being hired
  private hires(data: Dataset, from: Date, to: Date) {
    const result: { application: ApplicationRow; at: Date; days: number }[] = [];

    for (const application of data.applications) {
      if (application.stage !== 'hired') continue;

      // When were they hired? Use the history; if it is not there, use the last stage change
      let hiredAt = application.stage_updated_at;
      for (const step of data.history) {
        if (step.application_id === application.id && step.to_stage === 'hired') {
          if (step.changed_at) hiredAt = step.changed_at;
          break;
        }
      }

      const at = new Date(hiredAt);
      // Days from applying to being hired
      const days = (Date.parse(hiredAt) - Date.parse(application.applied_at)) / DAY_MS;

      // Keep only hires inside the chosen dates
      if (at >= from && at <= to && days >= 0) {
        result.push({ application: application, at: at, days: days });
      }
    }

    return result;
  }

  // Average days to hire, number of applications, shortlist rate and how much interviewers' scores differ
  private metrics(data: Dataset, from: Date, to: Date) {
    // Applications received inside the chosen dates
    const inRange: ApplicationRow[] = [];
    for (const application of data.applications) {
      const appliedOn = new Date(application.applied_at);
      if (appliedOn >= from && appliedOn <= to) inRange.push(application);
    }

    const hires = this.hires(data, from, to);

    // How many of them got as far as the shortlist
    let shortlisted = 0;
    for (const application of inRange) {
      if (this.reached(application, data).has('shortlisted')) shortlisted = shortlisted + 1;
    }

    // Put each interviewer's scores together
    const byInterviewer = new Map<string, number[]>();
    for (const s of data.scores) {
      const submittedOn = new Date(s.submitted_at);
      if (submittedOn >= from && submittedOn <= to) {
        let list = byInterviewer.get(s.interviewer_id);
        if (!list) {
          list = [];
          byInterviewer.set(s.interviewer_id, list);
        }
        list.push(s.score);
      }
    }

    // How spread out each interviewer's scores are
    const spreads: { id: string; name: string; sd: number; n: number }[] = [];
    for (const [id, values] of byInterviewer.entries()) {
      const sd = stdDev(values);
      if (sd === null) continue;

      let fullName = 'Interviewer';
      const person = data.names.get(id);
      if (person && person.full_name != null) fullName = person.full_name;

      spreads.push({ id: id, name: shortName(fullName), sd: sd, n: values.length });
    }
    spreads.sort((a, b) => a.sd - b.sd); // smallest spread first

    // Average days to hire
    let timeToHire: number | null = null;
    if (hires.length > 0) {
      let totalDays = 0;
      for (const hire of hires) {
        totalDays = totalDays + hire.days;
      }
      timeToHire = Math.round(totalDays / hires.length);
    }

    // Percentage of applications that were shortlisted
    let shortlistRate: number | null = null;
    if (inRange.length > 0) shortlistRate = round((shortlisted / inRange.length) * 100);

    // Average spread across all interviewers
    let spread: number | null = null;
    if (spreads.length > 0) {
      let totalSpread = 0;
      for (const item of spreads) {
        totalSpread = totalSpread + item.sd;
      }
      spread = round(totalSpread / spreads.length, 2);
    }

    return {
      inRange: inRange,
      hires: hires,
      timeToHire: timeToHire,
      applications: inRange.length,
      shortlistRate: shortlistRate,
      spreads: spreads,
      spread: spread,
    };
  }

  // Department list
  async departments(user: AuthUser) {
    requireRole(user, 'management', 'hr');

    const { data } = await this.access.admin().from('positions').select('department');

    return [...new Set((data ?? []).map(d => (d.department as string | null) ?? 'Other'))].sort();
  }

  // The dashboard numbers, compared with the time before
  async dashboard(user: AuthUser, range: string, department: string) {
    requireRole(user, 'management');

    const { from, to, months } = this.parseRange(range);
    const prevFrom = new Date(from.getTime() - (to.getTime() - from.getTime()));
    const data = await this.dataset(department);
    const current = this.metrics(data, from, to);
    const previous = this.metrics(data, prevFrom, from);

    // Time to hire for each month
    const series: { label: string; value: number | null }[] = [];
    const end = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 1));
    const monthCount = Math.max(months, 1) === 1 ? 4 : Math.max(months, 1);

    for (let i = monthCount - 1; i >= 0; i--) {
      const start = monthCount === 4 && months === 1
        ? new Date(to.getTime() - (i + 1) * 7 * DAY_MS)
        : new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - i, 1));
      const stop = monthCount === 4 && months === 1
        ? new Date(to.getTime() - i * 7 * DAY_MS)
        : new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
      const hires = this.hires(data, start, stop);

      series.push({
        label: months === 1 ? `W${4 - i}` : MONTHS[start.getUTCMonth()],
        value: hires.length ? Math.round(hires.reduce((s, h) => s + h.days, 0) / hires.length) : null,
      });
    }

    const funnel = FUNNEL_ORDER.filter(s => s !== 'manager_review').map(stage => ({
      stage,
      label: STAGE_LABELS[stage],
      count: current.inRange.filter(a => this.reached(a, data).has(stage)).length,
    }));

    const sources = new Map<string, { applications: number; hires: number }>();

    for (const a of current.inRange) {
      const label = sourceLabel(a.source);
      const entry = sources.get(label) ?? { applications: 0, hires: 0 };

      entry.applications++;
      if (a.stage === 'hired') entry.hires++;
      sources.set(label, entry);
    }

    const totalApps = current.inRange.length || 1;

    // Screen 35 headline numbers: CVs, hires, offers and whether everyone got a reply.
    const offers = current.inRange.filter(a => this.reached(a, data).has('offer')).length;
    const finished = current.inRange.filter(a => a.stage === 'closed' || a.stage === 'hired');
    const sent = await this.access.selectIn<{ application_id: string }>(
      finished.map(a => a.id),
      part => this.access.admin().from('outcome_messages').select('application_id').in('application_id', part).eq('status', 'sent') as never,
      'Unable to load messages',
    );
    const replied = new Set(sent.map(m => m.application_id));
    const repliedCount = finished.filter(a => a.stage === 'hired' || replied.has(a.id)).length;
    const hireSources = new Map<string, number>();

    for (const h of current.hires) hireSources.set(sourceLabel(h.application.source), (hireSources.get(sourceLabel(h.application.source)) ?? 0) + 1);

    const firstMonth = series.find(x => x.value !== null) ?? null;
    const positionsWithCvs = new Set(current.inRange.map(a => a.position_id)).size;

    return {
      headline: {
        time_to_hire: current.timeToHire,
        compared_with: firstMonth && firstMonth !== series[series.length - 1] ? { label: firstMonth.label, value: firstMonth.value } : null,
        cvs: current.applications,
        positions: positionsWithCvs,
        hires: current.hires.length,
        offers,
        replied_pct: finished.length ? Math.round((repliedCount / finished.length) * 100) : null,
        finished: finished.length,
      },
      hire_sources: [...hireSources.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
      positions: (((await this.access.admin().from('positions').select('id, title, status')).data ?? []) as { id: string; title: string; status: string }[])
        .filter(p => p.status !== 'draft')
        .map(p => ({ id: p.id, title: p.title }))
        .sort((a, b) => a.title.localeCompare(b.title)),
      range: { from: from.toISOString(), to: to.toISOString(), key: range || '6m' },
      department: department || 'all',
      kpis: {
        time_to_hire: current.timeToHire,
        time_to_hire_delta: current.timeToHire !== null && previous.timeToHire !== null ? current.timeToHire - previous.timeToHire : null,
        applications: current.applications,
        applications_delta_pct: previous.applications ? round(((current.applications - previous.applications) / previous.applications) * 100, 0) : null,
        shortlist_rate: current.shortlistRate,
        shortlist_rate_delta: current.shortlistRate !== null && previous.shortlistRate !== null ? round(current.shortlistRate - previous.shortlistRate) : null,
        interviewer_spread: current.spread,
      },
      time_to_hire_series: series,
      funnel,
      interviewer_consistency: current.spreads.map(s => ({ name: s.name, sd: round(s.sd, 2), scores: s.n })),
      sources: [...sources.entries()]
        .map(([label, v]) => ({ label, pct: round((v.applications / totalApps) * 100, 0), applications: v.applications, hires: v.hires }))
        .sort((a, b) => b.pct - a.pct),
      departments: await this.departments(user),
    };
  }

  // ===== Download reports =====
  // Make one table for each report ticked
  private async tables(reports: ReportKey[], from: Date, to: Date, department: string | undefined): Promise<Table[]> {
    const data = await this.dataset(department);
    const m = this.metrics(data, from, to);
    const tables: Table[] = [];

    for (const key of reports) {
      if (key === 'time_to_hire') {
        tables.push({
          title: 'Time-to-hire',
          columns: ['Position', 'Department', 'Avg days', 'Hires'],
          rows: data.positions
            .map(p => {
              const hires = m.hires.filter(h => h.application.position_id === p.id);

              return [p.title, p.department ?? 'Other', hires.length ? Math.round(hires.reduce((s, h) => s + h.days, 0) / hires.length) : '—', hires.length] as (string | number)[];
            })
            .filter(r => r[3] !== 0 || data.applications.some(a => a.position_id === data.positions.find(p => p.title === r[0])?.id)),
        });
      } else if (key === 'pipeline_funnel') {
        const stages = FUNNEL_ORDER.filter(s => s !== 'manager_review');
        const counts = stages.map(stage => m.inRange.filter(a => this.reached(a, data).has(stage)).length);

        tables.push({
          title: 'Pipeline funnel',
          columns: ['Stage', 'Candidates', 'Conversion from previous'],
          rows: stages.map((stage, i) => [
            stage === 'interview' ? 'Interviewed' : STAGE_LABELS[stage],
            counts[i],
            i === 0 ? '—' : counts[i - 1] ? `${round((counts[i] / counts[i - 1]) * 100, 0)}%` : '—',
          ]),
        });
      } else if (key === 'source_of_hire') {
        const sources = new Map<string, { a: number; h: number }>();

        for (const a of m.inRange) {
          const label = sourceLabel(a.source);
          const e = sources.get(label) ?? { a: 0, h: 0 };

          e.a++;
          if (a.stage === 'hired') e.h++;
          sources.set(label, e);
        }

        tables.push({
          title: 'Source of hire',
          columns: ['Channel', 'Applications', 'Share', 'Hires'],
          rows: [...sources.entries()]
            .sort((x, y) => y[1].a - x[1].a)
            .map(([label, v]) => [label, v.a, `${round((v.a / (m.inRange.length || 1)) * 100, 0)}%`, v.h]),
        });
      } else if (key === 'interviewer_consistency') {
        tables.push({
          title: 'Interviewer scoring consistency',
          columns: ['Interviewer', 'Scores given', 'Std. deviation'],
          rows: m.spreads.map((s, i) => [`Interviewer ${i + 1}`, s.n, round(s.sd, 2)]),
        });
      }
    }

    return tables;
  }

  // Check which reports were chosen
  private parseReports(value: unknown): ReportKey[] {
    const keys: ReportKey[] = [];

    if (Array.isArray(value)) {
      for (const item of value) {
        // Keep only reports that exist, and each one only once
        const exists = REPORTS.some(report => report.key === item);
        if (exists && !keys.includes(item)) keys.push(item);
      }
    }

    if (keys.length === 0) throw new BadRequestException('Select at least one report');

    return keys;
  }

  // Turn a table into CSV file text
  private csv(table: Table): string {
    return '﻿' + [table.columns, ...table.rows].map(r => r.map(csvCell).join(',')).join('\n');
  }

  // Build the PDF
  private async pdf(tables: Table[], from: Date, to: Date, department: string): Promise<Buffer> {
    const scopeTitle = department.startsWith('position:')
      ? ((await this.access.admin().from('positions').select('title').eq('id', department.slice(9)).maybeSingle()).data?.title as string | undefined)
      : undefined;
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];

    doc.on('data', (c: Buffer) => chunks.push(c));

    const done = new Promise<Buffer>(resolve => doc.on('end', () => resolve(Buffer.concat(chunks))));

    doc.fillColor('#E11D48').fontSize(10).text('HIRELENS · HIRING REPORT');
    doc.moveDown(0.3).fillColor('#111827').fontSize(18).text('Hiring report');
    doc
      .fontSize(10)
      .fillColor('#6B7280')
      .text(`${from.toISOString().slice(0, 10)} to ${to.toISOString().slice(0, 10)} · ${department === 'all' ? 'All positions' : department.startsWith('position:') ? scopeTitle ?? 'One position' : department} · totals only, no personal data`);

    for (const table of tables) {
      doc.moveDown(1.2).fillColor('#111827').fontSize(13).text(table.title);
      doc.moveDown(0.4);

      const width = (doc.page.width - 100) / table.columns.length;
      // Draw one row of the table in the PDF
      const drawRow = (cells: (string | number)[], bold: boolean) => {
        const y = doc.y;

        cells.forEach((cell, i) => {
          doc
            .font(bold ? 'Helvetica-Bold' : 'Helvetica')
            .fontSize(9)
            .fillColor(bold ? '#6B7280' : '#111827')
            .text(String(cell), 50 + i * width, y, { width: width - 6 });
        });
        doc.moveDown(0.6);

        if (doc.y > doc.page.height - 80) doc.addPage();
      };

      drawRow(table.columns, true);
      table.rows.forEach(r => drawRow(r, false));

      if (table.rows.length === 0) doc.font('Helvetica').fontSize(9).fillColor('#6B7280').text('No data in this range.', 50);

      doc.font('Helvetica');
    }

    doc.end();

    return done;
  }

  // Make a CSV, PDF or zip file, save a record and write in the history log
  async exportReports(
    user: AuthUser | null,
    body: { reports?: unknown; from?: string; to?: string; department?: string; format?: string },
    scheduled = false,
    record = true,
  ): Promise<{ fileName: string; contentType: string; buffer: Buffer; id: string }> {
    if (user) requireRole(user, 'management');

    const reports = this.parseReports(body.reports);
    const format = body.format === 'pdf' ? 'pdf' : body.format === 'both' ? 'both' : 'csv';
    const { from, to } = this.parseRange(undefined, body.from, body.to);
    const department = body.department || 'all';
    const tables = await this.tables(reports, from, to, department);
    const stamp = to.toISOString().slice(0, 10);
    const base = reports.length === 1 ? reports[0] : 'hiring_reports';

    let fileName: string;
    let contentType: string;
    let buffer: Buffer;

    if (format === 'csv') {
      // One file Excel can open: each section under its own title.
      fileName = `${base}_${stamp}.csv`;
      contentType = 'text/csv; charset=utf-8';
      buffer = Buffer.from(
        tables.length === 1 ? this.csv(tables[0]) : '\ufeff' + tables.map(t => `${csvCell(t.title)}\n${this.csv(t).replace(/^\ufeff/, '')}`).join('\n\n'),
        'utf8',
      );
    } else if (format === 'pdf') {
      fileName = `${base}_${stamp}.pdf`;
      contentType = 'application/pdf';
      buffer = await this.pdf(tables, from, to, department);
    } else {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const JSZip = require('jszip');
      const zip = new JSZip();

      tables.forEach((t, i) => zip.file(`${reports[i]}_${stamp}.csv`, this.csv(t)));

      if (format === 'both') zip.file(`${base}_${stamp}.pdf`, await this.pdf(tables, from, to, department));

      fileName = `${base}_${stamp}.zip`;
      contentType = 'application/zip';
      buffer = await zip.generateAsync({ type: 'nodebuffer' });
    }

    if (!record) return { fileName, contentType, buffer, id: '' };

    const { data, error } = await this.access
      .admin()
      .from('report_exports')
      .insert({
        reports,
        format: format === 'csv' ? 'csv' : 'pdf',
        range_from: from.toISOString().slice(0, 10),
        range_to: to.toISOString().slice(0, 10),
        department,
        filename: fileName,
        scheduled,
        created_by: user?.id ?? null,
      })
      .select('id')
      .single();

    if (error || !data) this.access.fail('Unable to record the export');

    await this.audit.log(user?.id ?? null, 'report_exported', 'report_export', data.id, {
      actor: user ? undefined : 'system',
      reports,
      format,
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
      department,
      scheduled,
    });

    return { fileName, contentType, buffer, id: data.id };
  }

  // Once a month, make the scheduled reports
  async runSchedules() {
    const { data } = await this.access.admin().from('report_schedules').select('*').eq('active', true);
    const now = new Date();

    for (const schedule of data ?? []) {
      const last = schedule.last_run_at ? new Date(schedule.last_run_at) : null;

      if (last && last.getUTCMonth() === now.getUTCMonth() && last.getUTCFullYear() === now.getUTCFullYear()) continue;

      const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
      const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
      await this.exportReports(
        null,
        {
          reports: schedule.reports,
          from: from.toISOString().slice(0, 10),
          to: to.toISOString().slice(0, 10),
          department: schedule.department,
          format: schedule.format,
        },
        true,
      );

      await this.access.admin().from('report_schedules').update({ last_run_at: now.toISOString() }).eq('id', schedule.id);
    }
  }
}
