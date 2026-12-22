// FEATURE: Hiring stages, and which moves are allowed (story HR-07)
export const STAGES = [
  'applied',
  'screened',
  'shortlisted',
  'interview',
  'manager_review',
  'offer',
  'hired',
  'closed',
] as const;

export type Stage = (typeof STAGES)[number];

// Names of the hiring stages
export const STAGE_LABELS: Record<Stage, string> = {
  applied: 'Applied',
  screened: 'Screened',
  shortlisted: 'Shortlisted',
  interview: 'Interview',
  manager_review: 'Manager review',
  offer: 'Offer',
  hired: 'Hired',
  closed: 'Closed',
};

// Which stage a candidate can move to next.
// Hired and Closed are final.
// Example: from "shortlisted" you can only go to "interview" or "closed".
export const STAGE_TRANSITIONS: Record<Stage, Stage[]> = {
  applied: ['screened', 'shortlisted', 'closed'],
  screened: ['shortlisted', 'applied', 'closed'],
  shortlisted: ['interview', 'closed'],
  interview: ['manager_review', 'offer', 'shortlisted', 'closed'],
  manager_review: ['offer', 'interview', 'closed'],
  offer: ['hired', 'manager_review', 'closed'],
  hired: [],
  closed: [],
};

// Interviews and decisions happen only in these stages
export const POST_SHORTLIST_STAGES: Stage[] = [
  'shortlisted',
  'interview',
  'manager_review',
  'offer',
  'hired',
];

// The stages in order
export const FUNNEL_ORDER: Stage[] = [
  'applied',
  'screened',
  'shortlisted',
  'interview',
  'manager_review',
  'offer',
  'hired',
];

// Is this one of our hiring stages?
export function isStage(value: unknown): value is Stage {
  return typeof value === 'string' && (STAGES as readonly string[]).includes(value);
}

// Readable name of a stage
export function stageLabel(stage: string): string {
  // Known stage: give its readable label
  if (isStage(stage)) {
    return STAGE_LABELS[stage];
  }

  // Unknown stage: show it as it is
  return stage;
}
