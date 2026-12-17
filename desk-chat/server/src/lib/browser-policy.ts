/**
 * Embedded browser navigation and snapshot safety (desk agent).
 * @module lib/browser-policy
 */

import type { ApprovalRisk } from '../services/agent-loop/permissions';

export function privateNavigationAllowed(): boolean {
  return process.env.SALLY_BROWSER_ALLOW_PRIVATE === '1';
}

function normalizeHostname(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
}

export function isPrivateOrLocalHost(hostname: string): boolean {
  const h = normalizeHostname(hostname);
  if (!h) return false;
  if (h === 'localhost' || h.endsWith('.localhost')) return true;
  if (h === '0.0.0.0') return true;

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 127) return true;
    if (a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 0) return true;
  }
  if (h === '::1' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true;
  return false;
}

export type BrowserNavigationValidation =
  | { ok: true; url: string; needsApproval: boolean; reason: string; risk: ApprovalRisk }
  | { ok: false; error: string };

const HIGH_RISK_HOST_SNIPPETS = [
  'paypal.com',
  'pay.google.com',
  'checkout.stripe.com',
  'buy.apple.com',
  'amazon.com/gp/buy',
  'alipay.com',
  'weixin.qq.com/cgi-bin',
];

export function isHighRiskBrowserUrl(url: string): { highRisk: boolean; reason: string } {
  try {
    const u = new URL(url);
    const hostPath = `${u.hostname.toLowerCase()}${u.pathname.toLowerCase()}`;
    for (const snippet of HIGH_RISK_HOST_SNIPPETS) {
      if (hostPath.includes(snippet.replace(/^https?:\/\//, ''))) {
        return { highRisk: true, reason: `navigation targets a payment or checkout host (${u.hostname})` };
      }
    }
  } catch {
    /* ignore */
  }
  return { highRisk: false, reason: '' };
}

export function validateBrowserNavigationUrl(rawUrl: string): BrowserNavigationValidation {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { ok: false, error: 'url is required' };
  if (!/^https?:\/\//i.test(trimmed)) {
    return { ok: false, error: 'Only http and https URLs are allowed' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http and https URLs are allowed' };
  }
  if (!privateNavigationAllowed() && isPrivateOrLocalHost(parsed.hostname)) {
    return {
      ok: false,
      error:
        'Navigation to localhost or private network hosts is blocked. Set SALLY_BROWSER_ALLOW_PRIVATE=1 for local development only.',
    };
  }
  const riskInfo = isHighRiskBrowserUrl(parsed.href);
  return {
    ok: true,
    url: parsed.href,
    needsApproval: riskInfo.highRisk,
    reason: riskInfo.reason || 'Opens an external web page in the embedded browser',
    risk: riskInfo.highRisk ? 'destructive' : 'network',
  };
}

const SENSITIVE_KV = /\b(password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth(?:orization)?)\b\s*[:=]\s*(\S+)/gi;

export function redactBrowserSnapshotContent(text: string): string {
  if (!text) return text;
  let out = text.replace(SENSITIVE_KV, (_m, key: string) => `${key}=[redacted]`);
  out = out.replace(
    /(<input[^>]*type\s*=\s*["']?password["']?[^>]*value\s*=\s*["'])[^"']*(["'])/gi,
    '$1[redacted]$2',
  );
  return out;
}

export function browserPartitionForProject(projectId: number | undefined): string {
  if (projectId != null && Number.isFinite(projectId)) {
    return `persist:sally-browser-project-${Math.trunc(projectId)}`;
  }
  return 'persist:sally-embedded-browser';
}