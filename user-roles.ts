// FEATURE: Roles (story SYS-01b).
// The list of roles, and the "are you allowed?" checks.
import { ForbiddenException } from '@nestjs/common';

// All roles. Candidates are only records and cannot sign in.
export const USER_ROLES = [
  'hr',
  'candidate',
  'interviewer',
  'hiring_manager',
  'management',
] as const;

// The staff roles
export const STAFF_ROLES = [
  'hr',
  'interviewer',
  'hiring_manager',
  'management',
] as const;

export type UserRole = (typeof USER_ROLES)[number];
export type StaffRole = (typeof STAFF_ROLES)[number];

// Role names shown on screen
export const ROLE_LABELS: Record<string, string> = {
  hr: 'HR Recruiter',
  interviewer: 'Interviewer',
  hiring_manager: 'Hiring Manager',
  management: 'Management',
  candidate: 'Candidate',
};

// The signed-in user
export interface AuthUser {
  id: string;
  full_name: string;
  role: UserRole;
  is_admin?: boolean;
  email?: string | null;
}

// Hide practice accounts from name lists
export const isTestAccount = (fullName: string | null | undefined): boolean => /^test\b/i.test((fullName ?? '').trim());

// Is this a real staff role?
export function isStaffRole(role: unknown): role is StaffRole {
  return (
    typeof role === 'string' &&
    (STAFF_ROLES as readonly string[]).includes(role)
  );
}

// Stop anyone who does not have the right role
export function requireRole(
  user: AuthUser,
  ...roles: UserRole[]
): void {
  if (!user || !roles.includes(user.role)) {
    throw new ForbiddenException(
      'Your role does not have access to this action',
    );
  }
}

// Stop anyone who is not the HR manager
export function requireAdmin(user: AuthUser): void {
  if (!user || user.role !== 'hr' || !user.is_admin) {
    throw new ForbiddenException(
      'Only HR admins can manage users and settings',
    );
  }
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Does this look like a real database ID?
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

// Initials of a name
export function initials(name: string | null | undefined): string {
  // No name at all: work with empty text
  let text = '';
  if (name) text = name;

  // Remove spaces from both ends
  text = text.trim();
  if (text === '') return '?';

  // Cut the name into words at each space
  const words = text.split(/\s+/);

  // Only one word: use its first two letters
  if (words.length === 1) {
    const firstTwoLetters = words[0].slice(0, 2);
    return firstTwoLetters.toUpperCase();
  }

  // Two or more words: first letter of the first word and of the last word
  const firstWord = words[0];
  const lastWord = words[words.length - 1];
  const letters = firstWord[0] + lastWord[0];

  return letters.toUpperCase();
}
