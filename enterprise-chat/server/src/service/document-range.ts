/**
 * A1 range parsing for document scope leases (sheet parallel @docagent).
 */

export interface CellBounds {
  sheet: string;
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

const SLIDE_KEY_RE = /^slide:(\d+)$/i;

export function isSlideLeaseKey(key: string): boolean {
  return SLIDE_KEY_RE.test(String(key || '').trim());
}

export function slideLeaseKey(slideId: string | number): string {
  const n = String(slideId).trim();
  if (!n) return '';
  return `slide:${n}`;
}

/** Normalize lease range key: optional `Sheet'!A1:B2` or `A1`, uppercased cells. */
export function buildSheetRangeLeaseKey(sheetName?: string, range?: string): string {
  const sheet = String(sheetName || '').trim();
  const r = String(range || '').trim().replace(/\$/g, '').toUpperCase();
  if (!r) return '';
  if (sheet) return `${sheet}!${r}`;
  return r;
}

function colLettersToNumber(col: string): number {
  let n = 0;
  for (let i = 0; i < col.length; i++) {
    n = n * 26 + (col.charCodeAt(i) - 64);
  }
  return n;
}

function parseCellRef(ref: string): { row: number; col: number } | null {
  const m = /^([A-Z]+)(\d+)$/.exec(ref.trim().toUpperCase());
  if (!m) return null;
  return { col: colLettersToNumber(m[1]), row: parseInt(m[2], 10) };
}

function parseA1Part(part: string): CellBounds | null {
  const p = part.trim().replace(/\$/g, '').toUpperCase();
  if (!p) return null;
  const bits = p.split('!');
  let sheet = '';
  let cells = p;
  if (bits.length === 2) {
    sheet = bits[0].replace(/^'|'$/g, '');
    cells = bits[1];
  }
  const [a, b] = cells.split(':');
  const start = parseCellRef(a);
  if (!start) return null;
  const end = b ? parseCellRef(b) : start;
  if (!end) return null;
  return {
    sheet,
    r1: Math.min(start.row, end.row),
    c1: Math.min(start.col, end.col),
    r2: Math.max(start.row, end.row),
    c2: Math.max(start.col, end.col),
  };
}

export function parseRangeLeaseKey(key: string): CellBounds | null {
  const k = String(key || '').trim();
  if (!k || isSlideLeaseKey(k)) return null;
  return parseA1Part(k);
}

function boundsOverlap(a: CellBounds, b: CellBounds): boolean {
  if (a.sheet && b.sheet && a.sheet !== b.sheet) return false;
  return !(a.r2 < b.r1 || b.r2 < a.r1 || a.c2 < b.c1 || b.c2 < a.c1);
}

/** True when two `range` lease keys refer to overlapping sheet cells or the same slide. */
export function rangeLeaseKeysConflict(keyA: string, keyB: string): boolean {
  const a = String(keyA || '').trim();
  const b = String(keyB || '').trim();
  if (!a || !b) return false;
  if (a === b) return true;
  if (isSlideLeaseKey(a) && isSlideLeaseKey(b)) {
    return a.toLowerCase() === b.toLowerCase();
  }
  const ba = parseRangeLeaseKey(a);
  const bb = parseRangeLeaseKey(b);
  if (!ba || !bb) return a === b;
  return boundsOverlap(ba, bb);
}
