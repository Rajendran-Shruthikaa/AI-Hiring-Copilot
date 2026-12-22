// Small differences between your computer and the live website
import { timingSafeEqual } from 'crypto';
import { waitUntil } from '@vercel/functions';

// True when running on the live website
export const ON_VERCEL = Boolean(process.env.VERCEL);

// On the live website, keep the server awake until CV reading is finished
export function keepAlive(work: Promise<unknown>) {
  if (!ON_VERCEL) return;

  try {
    waitUntil(work.catch(() => undefined));
  } catch {
    // Nothing to keep awake
  }
}

// Safely check the secret password of the daily job
export function bearerMatches(header: string | undefined, secret: string | undefined): boolean {
  if (!secret || !header) return false;

  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);

  return expected.length === given.length && timingSafeEqual(expected, given);
}
