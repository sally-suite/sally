/** Sanitized console diagnostics for image generate/edit (set IMAGE_GEN_DEBUG=1 to force on in production). */
export function imageGenDebugEnabled(): boolean {
  const flag = process.env.IMAGE_GEN_DEBUG;
  if (flag === '1' || flag === 'true' || flag === 'on') return true;
  return process.env.NODE_ENV !== 'production';
}

function shrinkDataUrl(value: string): string {
  if (value.length <= 120) return value;
  const prefix = value.startsWith('data:') ? value.slice(0, value.indexOf(',') + 1) : '';
  const rest = value.slice(prefix.length);
  return `${prefix}[base64 ${rest.length} chars]`;
}

export function sanitizeForImageLog(obj: unknown): unknown {
  if (obj == null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(sanitizeForImageLog);
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
    if (key === 'apiKey' || key === 'authorization') {
      out[key] = val ? '[redacted]' : val;
      continue;
    }
    if (key === 'b64_json' && typeof val === 'string') {
      out[key] = `[base64 ${val.length} chars]`;
      continue;
    }
    if (key === 'image' && typeof val === 'string') {
      out[key] = shrinkDataUrl(val);
      continue;
    }
    if (key === 'images' && Array.isArray(val)) {
      out[key] = val.map((item) => sanitizeForImageLog(item));
      continue;
    }
    out[key] = typeof val === 'object' ? sanitizeForImageLog(val) : val;
  }
  return out;
}

export function logImageGen(tag: string, payload: unknown): void {
  if (!imageGenDebugEnabled()) return;
  console.log(`[image-gen] ${tag}`, JSON.stringify(sanitizeForImageLog(payload), null, 2));
}