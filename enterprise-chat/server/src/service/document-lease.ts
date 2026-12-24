/**
 * In-memory document edit scope leases (P2/P3 MVP).
 * Prevents overlapping @docagent tool runs on the same anchor range.
 */

import { rangeLeaseKeysConflict } from './document-range';

const LEASE_TTL_MS = 5 * 60 * 1000;

export type DocumentLeaseKind = 'paragraph' | 'table' | 'bookmark' | 'range' | 'document';

export interface DocumentLeaseScope {
  kind: DocumentLeaseKind;
  /** Stable id e.g. "§3", "T2", "bm:Intro", "§1-§5", "*" for whole document */
  key: string;
}

export interface DocumentLease {
  projectId: number;
  filePath: string;
  scope: DocumentLeaseScope;
  sessionId: string;
  email: string;
  expiresAt: number;
}

type DocKey = string;

const byDoc = new Map<DocKey, DocumentLease[]>();

function docKey(projectId: number, filePath: string): DocKey {
  return `${projectId}:${filePath}`;
}

function normalizeScope(scope: DocumentLeaseScope): DocumentLeaseScope {
  const kind = scope.kind || 'paragraph';
  const key = String(scope.key || '').trim();
  return { kind, key };
}

function scopeKey(scope: DocumentLeaseScope): string {
  const s = normalizeScope(scope);
  return `${s.kind}:${s.key}`;
}

function pruneExpired(leases: DocumentLease[]): DocumentLease[] {
  const now = Date.now();
  return leases.filter((l) => l.expiresAt > now);
}

function scopesConflict(a: DocumentLeaseScope, b: DocumentLeaseScope): boolean {
  const sa = normalizeScope(a);
  const sb = normalizeScope(b);
  if (sa.kind === 'document' || sb.kind === 'document') return true;
  if (sa.kind === sb.kind && sa.key === sb.key) return true;
  if (sa.kind === 'range' && sb.kind === 'range') {
    return rangeLeaseKeysConflict(sa.key, sb.key);
  }
  return false;
}

export function listDocumentLeases(projectId: number, filePath: string): DocumentLease[] {
  const key = docKey(projectId, filePath);
  const leases = byDoc.get(key) || [];
  const alive = pruneExpired(leases);
  if (alive.length !== leases.length) {
    byDoc.set(key, alive);
  }
  return alive;
}

export function acquireDocumentLease(input: {
  projectId: number;
  filePath: string;
  sessionId: string;
  email: string;
  scope: DocumentLeaseScope;
  ttlMs?: number;
}): { ok: true; lease: DocumentLease } | { ok: false; conflict: DocumentLease } {
  const scope = normalizeScope(input.scope);
  if (!scope.key && scope.kind !== 'document') {
    throw new Error('Lease scope key required');
  }
  if (scope.kind === 'document') {
    scope.key = '*';
  }

  const key = docKey(input.projectId, input.filePath);
  const existing = listDocumentLeases(input.projectId, input.filePath);
  const conflict = existing.find(
    (l) =>
      l.sessionId !== input.sessionId &&
      scopesConflict(l.scope, scope),
  );
  if (conflict) {
    return { ok: false, conflict };
  }

  const withoutMine = existing.filter((l) => l.sessionId !== input.sessionId);
  const lease: DocumentLease = {
    projectId: input.projectId,
    filePath: input.filePath,
    scope,
    sessionId: input.sessionId,
    email: input.email,
    expiresAt: Date.now() + (input.ttlMs ?? LEASE_TTL_MS),
  };
  withoutMine.push(lease);
  byDoc.set(key, withoutMine);
  return { ok: true, lease };
}

export function releaseDocumentLease(input: {
  projectId: number;
  filePath: string;
  sessionId: string;
  scope?: DocumentLeaseScope;
}): number {
  const key = docKey(input.projectId, input.filePath);
  const existing = listDocumentLeases(input.projectId, input.filePath);
  const scopeFilter = input.scope ? scopeKey(normalizeScope(input.scope)) : null;
  const next = existing.filter((l) => {
    if (l.sessionId !== input.sessionId) return true;
    if (!scopeFilter) return false;
    return scopeKey(l.scope) !== scopeFilter;
  });
  byDoc.set(key, next);
  return existing.length - next.length;
}

export function releaseAllLeasesForSession(sessionId: string): void {
  for (const [key, leases] of byDoc.entries()) {
    const next = leases.filter((l) => l.sessionId !== sessionId);
    if (next.length === 0) {
      byDoc.delete(key);
    } else {
      byDoc.set(key, next);
    }
  }
}
