import { randomUUID } from 'crypto';
import { LRUCache } from 'lru-cache';

export interface OnlyOfficeFileTokenPayload {
  /** Acting user (OO co-author display / audit). */
  email: string;
  /** Sandbox owner — file bytes live under this user's project root (required for share guests). */
  sandboxOwnerEmail: string;
  projectId: number;
  filePath: string;
  documentKey: string;
}

const fileTokens = new LRUCache<string, OnlyOfficeFileTokenPayload>({
  max: 2000,
  ttl: 15 * 60 * 1000,
});

export function issueOnlyOfficeFileToken(payload: OnlyOfficeFileTokenPayload): string {
  const token = randomUUID().replace(/-/g, '');
  fileTokens.set(token, payload);
  return token;
}

export function consumeOnlyOfficeFileToken(token: string): OnlyOfficeFileTokenPayload | undefined {
  const payload = fileTokens.get(token);
  if (!payload) return undefined;
  return payload;
}

export function peekOnlyOfficeFileToken(token: string): OnlyOfficeFileTokenPayload | undefined {
  return fileTokens.get(token);
}
