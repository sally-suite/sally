/**
 * SSRF-safe fetch for user-supplied image URLs (/api/images/proxy). Only
 * http(s); the hostname is DNS-resolved and every resolved IP must be public
 * (re-validated on each redirect hop); response is streamed with a size cap
 * and must be image/*.
 * @module utils/ssrf-fetch
 */

import dns from 'dns/promises';
import net from 'net';

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 30_000;
const MAX_REDIRECTS = 3;
const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local incl. cloud metadata 169.254.169.254
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && (b === 0 || b === 168)) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a >= 224) return true; // multicast + reserved
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const addr = ip.toLowerCase().split('%')[0];
  if (addr === '::' || addr === '::1') return true;
  if (addr.startsWith('fc') || addr.startsWith('fd')) return true; // ULA fc00::/7
  if (/^fe[89ab]/.test(addr)) return true; // link-local fe80::/10
  if (addr.startsWith('ff')) return true; // multicast
  const mapped = addr.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIPv4(mapped[1]); // IPv4-mapped
  return false;
}

function isBlockedIp(ip: string): boolean {
  return net.isIPv4(ip) ? isPrivateIPv4(ip) : isPrivateIPv6(ip);
}

async function assertPublicHost(hostname: string): Promise<void> {
  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname)) {
      throw new Error(`Blocked non-public address: ${hostname}`);
    }
    return;
  }
  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!records.length) {
    throw new Error(`DNS lookup failed for ${hostname}`);
  }
  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new Error(`Blocked non-public address: ${record.address} (${hostname})`);
    }
  }
}

function nextRedirectUrl(location: string, current: URL): URL {
  const next = new URL(location, current);
  if (!ALLOWED_PROTOCOLS.has(next.protocol)) {
    throw new Error('Only http/https URLs are allowed');
  }
  return next;
}

export interface SafeImageFetchResult {
  buffer: Uint8Array<ArrayBuffer>;
  contentType: string;
}

export async function fetchImageSafe(rawUrl: string): Promise<SafeImageFetchResult> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL');
  }
  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    throw new Error('Only http/https URLs are allowed');
  }

  for (let hops = 0; ; hops++) {
    if (hops > MAX_REDIRECTS) {
      throw new Error('Too many redirects');
    }
    await assertPublicHost(url.hostname);

    const response = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { Accept: 'image/*' },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      try { await response.body?.cancel(); } catch { /* ignore */ }
      if (!location) {
        throw new Error(`Redirect without Location header (HTTP ${response.status})`);
      }
      url = nextRedirectUrl(location, url);
      continue;
    }

    if (!response.ok) {
      throw new Error(`Failed to fetch image: HTTP ${response.status}`);
    }
    const contentType = (response.headers.get('content-type') || 'image/png').split(';')[0].trim();
    if (!contentType.startsWith('image/')) {
      throw new Error(`Blocked non-image content-type: ${contentType}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('Empty response body');
    }
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_IMAGE_BYTES) {
          throw new Error('Image exceeds size limit');
        }
        chunks.push(value);
      }
    } finally {
      try { await reader.cancel(); } catch { /* ignore */ }
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { buffer: merged, contentType };
  }
}
