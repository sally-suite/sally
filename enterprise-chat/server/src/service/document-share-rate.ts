import { httpError } from '../utils/sandbox';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

/** In-memory rate limit for share edit requests (per process). */
export function assertShareRequestRateLimit(
  key: string,
  maxRequests = 5,
  windowMs = 60 * 60 * 1000,
): void {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  if (bucket.count > maxRequests) {
    throw httpError(429, '申请过于频繁，请稍后再试');
  }
}
