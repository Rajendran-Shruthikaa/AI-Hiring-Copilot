// The standard message wording, used when HR has not saved their own (HR-08).
// FEATURE: Ready-made wording for messages (story HR-08).
// Used when there is no saved template.
export type OutcomeKind = 'offer' | 'not_chosen' | 'not_shortlisted' | 'withdrew' | 'position_filled' | 'consent_withdrawn';
export type Tone = 'warm' | 'formal' | 'short';

export const TONES: Tone[] = ['warm', 'formal', 'short'];

// The three kinds of outcome message
export const KIND_LABELS: Record<OutcomeKind, string> = {
  offer: 'Offer',
  not_chosen: 'Not chosen after interview',
  not_shortlisted: 'Not shortlisted',
  withdrew: 'Candidate withdrew',
  position_filled: 'Position filled',
  consent_withdrawn: 'Consent withdrawn',
};

// Reasons for closing, and the message for each
export const CLOSE_REASONS: { label: string; kind: OutcomeKind }[] = [
  { label: 'Not shortlisted after review', kind: 'not_shortlisted' },
  { label: 'Candidate withdrew', kind: 'withdrew' },
  { label: 'Position filled', kind: 'position_filled' },
  { label: 'Consent withdrawn', kind: 'consent_withdrawn' },
];

// Details needed to write a message
export interface DraftContext {
  position: string;
  sender: string;
  interviewers?: string[];
  highlight?: string | null;
  location?: string | null;
}

// Join names into one phrase
function list(names: string[]) {
  // Writes names as "A, B and C"
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];

  const allButLast = names.slice(0, -1);
  const last = names[names.length - 1];

  return `${allButLast.join(', ')} and ${last}`;
}

// A nice sentence about the candidate, for the offer
function highlightSentence(text?: string | null) {
  let clean = '';
  if (text) clean = text;

  clean = clean.replace(/^[^:]{1,30}:\s*/, ''); // remove a label such as "Strength:" at the start
  clean = clean.replace(/\s+/g, ' '); // many spaces become one
  clean = clean.trim();
  clean = clean.replace(/[.!]+$/, ''); // remove the full stop at the end

  // Too short to quote: use a general sentence
  if (clean.length < 8) return 'We enjoyed hearing about your work and the choices behind it.';

  const firstLetter = clean.charAt(0).toLowerCase();
  const rest = clean.slice(1);

  return `What stood out to us: ${firstLetter}${rest}.`;
}

// The wording of each message
export function outcomeText(kind: OutcomeKind, tone: Tone, ctx: DraftContext): { subject: string; body: string } {
  // Who they met
  let met = 'meet us';
  if (ctx.interviewers && ctx.interviewers.length > 0) met = `meet ${list(ctx.interviewers)}`;

  // Where the job is
  let where = '';
  if (ctx.location) where = ` in ${ctx.location}`;

  // Top and bottom of the message
  let greeting = 'Hi {{first_name}},';
  let signoff = `Kind regards,\n${ctx.sender}\nSurge Global`;

  if (tone === 'formal') {
    greeting = 'Dear {{candidate_name}},';
    signoff = `Yours sincerely,\n${ctx.sender}\nSurge Global`;
  }

  // Puts the greeting above the paragraphs and the sign-off below them
  function letter(...paragraphs: string[]) {
    return [greeting, ...paragraphs, signoff].join('\n\n');
  }

  switch (kind) {
    // Offering the job
    case 'offer': {
      const subject = 'We would like to offer you the job';
      const offer = `We would like to offer you the role of {{position}}${where}.`;

      if (tone === 'short') {
        return { subject: subject, body: letter(offer, 'I will call you tomorrow to go through the details. There is no need to decide before then.') };
      }

      const thanks = `Thank you for taking the time to ${met}. ${highlightSentence(ctx.highlight)}`;
      let nextStep = 'I will call you tomorrow to go through the details and answer your questions. There is no need to decide before then.';

      if (tone === 'formal') {
        nextStep = 'I will telephone you tomorrow to discuss the details and answer any questions. You do not need to make a decision before then.';
      }

      return { subject: subject, body: letter(thanks, offer, nextStep) };
    }

    // Interviewed but not chosen
    case 'not_chosen': {
      const subject = 'Your application for {{position}}';

      if (tone === 'short') {
        return {
          subject: subject,
          body: letter('Thank you for interviewing with us. We have decided not to offer you the {{position}} role this time, because another candidate showed more of the experience the role needs right now.', 'You are welcome to apply for future roles with us.'),
        };
      }

      let future = 'We will keep your details in line with our privacy notice, and you are very welcome to apply for future roles with us.';

      if (tone === 'formal') {
        future = 'We will keep your details in line with our privacy notice, and we would welcome a future application from you.';
      }

      return {
        subject: subject,
        body: letter(
          `Thank you for taking the time to ${met} for the {{position}} role. After careful thought, we have decided not to offer you the role this time.`,
          'The decision was close. We chose a candidate whose interview showed more of the experience this role needs right now.',
          future,
        ),
      };
    }

    // Closed before an interview
    case 'not_shortlisted': {
      const subject = 'Your application for {{position}}';

      if (tone === 'short') {
        return {
          subject: subject,
          body: letter('Thank you for applying. We will not be taking your application for {{position}} further, because other applications matched the skills list more closely.', 'You are welcome to apply for future roles.'),
        };
      }

      let future = 'We will keep your details in line with our privacy notice, and you are welcome to apply for future roles.';

      if (tone === 'formal') {
        future = 'We will keep your details in line with our privacy notice, and we would welcome a future application from you.';
      }

      return {
        subject: subject,
        body: letter(
          'Thank you for applying for the {{position}} role. After reviewing every application against the same skills list, we will not be taking yours further this time.',
          'Other applications showed more of the must-have skills for this role.',
          future,
        ),
      };
    }

    // The candidate pulled out
    case 'withdrew': {
      let ending = 'We will keep your details only as long as our privacy notice says, and you are welcome to apply again in future.';
      if (tone === 'short') ending = 'You are welcome to apply again in future.';

      return {
        subject: 'Your application for {{position}}',
        body: letter('Thank you for letting us know that you would like to withdraw your application for the {{position}} role. We have closed it, because you asked us to.', ending),
      };
    }

    // Someone else already has the job
    case 'position_filled': {
      let ending = 'We will keep your details in line with our privacy notice, and you are welcome to apply for future roles with us.';
      if (tone === 'short') ending = 'You are welcome to apply for future roles.';

      return {
        subject: 'Your application for {{position}}',
        body: letter('Thank you for your interest in the {{position}} role. The position has now been filled, so we have closed your application.', ending),
      };
    }

    // The candidate took back their consent
    case 'consent_withdrawn': {
      return {
        subject: 'Your application for {{position}}',
        body: letter(
          'We have received your request to withdraw your consent, so we have closed your application for the {{position}} role.',
          'Your CV and personal data will be deleted in line with our privacy notice. You do not need to do anything else.',
        ),
      };
    }
  }
}

const COLD = /\b(unfortunately you (were|are) unsuccessful|rejected|reject(ion)?|not good enough|failed|unsuitable|regret to inform)\b/i;
const OUTCOME = /\b(offer|not (to )?offer|not be taking|closed|withdraw|filled|decided|invite)\b/i;
const REASON = /\b(because|as |since|stood out|showed|chose|matched|asked us|filled|request)\b/i;
const NEXT = /\b(will|next|call|contact|welcome to apply|do not need|no need|apply (again|for future))\b/i;

// Four simple checks on the message (no AI)
export function qualityChecks(body: string, hasBias: boolean) {
  // Take off the greeting line ("Hi ..." or "Dear ...")
  const withoutGreeting = body.replace(/^(hi|dear) [^\n]*\n+/i, '');

  // Cut the text into sentences and keep the first three
  const sentences = withoutGreeting.split(/(?<=[.!?])\s+/);
  const firstThree = sentences.slice(0, 3).join(' ');

  // Each check looks for certain words
  const saysOutcome = OUTCOME.test(firstThree);
  const givesReason = REASON.test(body);
  const saysNext = NEXT.test(body);

  let noBias = false;
  if (!hasBias) noBias = !COLD.test(body);

  return [
    { key: 'outcome_first', label: 'Says the outcome in the first lines', ok: saysOutcome },
    { key: 'real_reason', label: 'Gives a real reason', ok: givesReason },
    { key: 'next_steps', label: 'Says what happens next', ok: saysNext },
    { key: 'no_bias', label: 'No biased or cold wording', ok: noBias },
  ];
}
