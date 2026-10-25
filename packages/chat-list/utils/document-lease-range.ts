/** Client-side lease key builders (must match server `document-range.ts`). */

export function slideLeaseKey(slideId: string | number): string {
  const n = String(slideId).trim();
  if (!n) return '';
  return `slide:${n}`;
}

export function buildSheetRangeLeaseKey(sheetName?: string, range?: string): string {
  const sheet = String(sheetName || '').trim();
  const r = String(range || '').trim().replace(/\$/g, '').toUpperCase();
  if (!r) return '';
  if (sheet) return `${sheet}!${r}`;
  return r;
}
