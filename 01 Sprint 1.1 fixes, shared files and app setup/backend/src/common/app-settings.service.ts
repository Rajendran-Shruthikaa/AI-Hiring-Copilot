// App settings saved in the database
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { SupabaseService } from '../database-connection/database-connection.service';

// One point on the AI-use notice
export interface NoticePoint {
  title: string;
  text: string;
}

// The AI-use notice
export interface NoticeSettings {
  version: string;
  points: NoticePoint[];
}

export interface PipelineSettings {
  stalled_days: number;
}

// Limits for checking how accurate the AI is
export interface ValidationThresholds {
  spearman: number;
  top_overlap: number;
  top_k: number;
  kappa: number;
  max_rank_gap: number;
}

// Candidates must always be told how to say no later
const WITHDRAW_POINT: NoticePoint = {
  title: 'How to withdraw your consent',
  text: 'You can withdraw at any time. Reply to the email this notice came with, or contact HR. Your CV is then removed from ranking straight away.',
};

// The standard AI-use notice
export const DEFAULT_NOTICE: NoticeSettings = {
  version: '1.1',
  points: [
    {
      title: 'AI reads and ranks CVs',
      text: 'An AI system reads your CV, extracts your skills and experience and ranks applications against the skills list for the role.',
    },
    {
      title: 'People make every hiring decision',
      text: 'Recruiters and hiring managers decide who is shortlisted, interviewed and hired. AI never accepts or rejects you.',
    },
    {
      title: 'Identity is hidden during screening',
      text: 'Your name, gender, age, photo and university are hidden from the ranking process.',
    },
    {
      title: 'How long we keep your data',
      text: 'Kept for 6–12 months after the position closes, then deleted unless you consent to keep it.',
    },
    WITHDRAW_POINT,
  ],
};

// Settings used until someone changes them
const DEFAULTS: Record<string, unknown> = {
  ai_notice: DEFAULT_NOTICE,
  pipeline: { stalled_days: 5 },
  validation_thresholds: {
    spearman: 0.75,
    top_overlap: 7,
    top_k: 10,
    kappa: 0.7,
    max_rank_gap: 12,
  },
  retention: { months: Number(process.env.DATA_RETENTION_MONTHS) || 12 },
  // Days to wait for consent before an unread CV is deleted
  consent: { pending_days: 14 },
};

export const PENDING_CONSENT_DAYS = [7, 14, 30];

// Read and save settings. They are remembered for 30 seconds.
@Injectable()
export class SettingsService {
  private cache = new Map<string, { value: unknown; at: number }>();

  constructor(private readonly supabaseService: SupabaseService) {}

  // Read one setting
  async get<T>(key: string): Promise<T> {
    const cached = this.cache.get(key);

    if (cached && Date.now() - cached.at < 30_000) {
      return cached.value as T;
    }

    const { data, error } = await this.supabaseService
      .getAdminClient()
      .from('app_settings')
      .select('value')
      .eq('key', key)
      .maybeSingle();

    const fallback = DEFAULTS[key];
    const value =
      !error && data?.value
        ? fallback && typeof fallback === 'object' && !Array.isArray(fallback)
          ? { ...(fallback as object), ...(data.value as object) }
          : data.value
        : fallback;

    this.cache.set(key, { value, at: Date.now() });

    return value as T;
  }

  // Save one setting
  async set(key: string, value: unknown, userId: string | null): Promise<void> {
    const { error } = await this.supabaseService
      .getAdminClient()
      .from('app_settings')
      .upsert({
        key,
        value,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      });

    if (error) {
      throw new InternalServerErrorException('Unable to save settings');
    }

    this.cache.delete(key);
  }

  // Add the "how to say no" text to an older notice
  async notice(): Promise<NoticeSettings> {
    const saved = await this.get<NoticeSettings>('ai_notice');

    if (saved.points.some(p => /withdraw/i.test(`${p.title} ${p.text}`))) return saved;

    return { version: `${saved.version}.1`, points: [...saved.points, WITHDRAW_POINT] };
  }

  // Settings for the hiring stages
  pipeline(): Promise<PipelineSettings> {
    return this.get<PipelineSettings>('pipeline');
  }

  // Limits used to check the ranking
  thresholds(): Promise<ValidationThresholds> {
    return this.get<ValidationThresholds>('validation_thresholds');
  }

  // Days to wait for consent
  async pendingConsentDays(): Promise<number> {
    const value = await this.get<{ pending_days: number }>('consent');
    const days = Number(value?.pending_days);

    return PENDING_CONSENT_DAYS.includes(days) ? days : 14;
  }

  // Months before data is deleted
  async retentionMonths(): Promise<number> {
    const value = await this.get<{ months: number }>('retention');
    const months = Number(value?.months);

    return Number.isFinite(months) && months >= 1 && months <= 60 ? months : 12;
  }
}
