import { httpError } from '../utils/sandbox';

const INVITE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Validates invite target email (exported for tests). */
export function parseDocumentShareInviteEmail(raw: string, ownerEmail: string): string {
  const guest = normalizeEmail(raw);
  if (!guest || !INVITE_EMAIL_RE.test(guest)) {
    throw httpError(400, 'Invalid email address');
  }
  if (guest === normalizeEmail(ownerEmail)) {
    throw httpError(400, 'Cannot invite yourself');
  }
  return guest;
}

export function buildDocumentShareInviteEmailPath(
  token: string,
  linkMode: 'view_only' | 'request_edit',
  invitedAs: 'edit' | 'view',
): string {
  const edit = linkMode === 'request_edit' && invitedAs !== 'view';
  const suffix = edit ? '/edit' : '';
  return `/chat#/share/d/${encodeURIComponent(token.trim())}${suffix}`;
}
