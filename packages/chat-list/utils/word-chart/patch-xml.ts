/**
 * Low-level OOXML chart XML helpers (DrawingML chart namespace).
 */

import { DOMParser, XMLSerializer } from '@xmldom/xmldom';

const C_NS = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
const A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main';

export function parseChartXml(xml: string): Document {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const err = doc.getElementsByTagName('parsererror');
  if (err.length) {
    throw new Error(`chart XML parse error: ${err[0].textContent}`);
  }
  return doc;
}

export function serializeChartXml(doc: Document): string {
  const raw = new XMLSerializer().serializeToString(doc);
  return raw.replace(/^\uFEFF?<\?xml[^?]*\?>\s*/i, '').trim();
}

export function escapeXmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Update or clear chart title (c:title / a:t). */
export function patchChartTitle(doc: Document, title?: string): void {
  const chart = doc.getElementsByTagNameNS(C_NS, 'chart')[0];
  if (!chart) return;

  if (!title || !title.trim()) {
    let auto = doc.getElementsByTagNameNS(C_NS, 'autoTitleDeleted')[0];
    if (!auto) {
      auto = doc.createElementNS(C_NS, 'autoTitleDeleted');
      chart.insertBefore(auto, chart.firstChild);
    }
    auto.setAttribute('val', '1');
    return;
  }

  let auto = doc.getElementsByTagNameNS(C_NS, 'autoTitleDeleted')[0];
  if (auto) auto.setAttribute('val', '0');

  const titles = doc.getElementsByTagNameNS(C_NS, 'title');
  if (!titles.length) return;
  const titleEl = titles[0];

  let t = titleEl.getElementsByTagNameNS(A_NS, 't')[0];
  if (!t) {
    const paragraphs = titleEl.getElementsByTagNameNS(A_NS, 'p');
    const p = paragraphs[0] || titleEl.ownerDocument!.createElementNS(A_NS, 'p');
    if (!paragraphs[0]) titleEl.appendChild(p);
    const r = titleEl.ownerDocument!.createElementNS(A_NS, 'r');
    t = titleEl.ownerDocument!.createElementNS(A_NS, 't');
    r.appendChild(t);
    p.appendChild(r);
  }
  t.textContent = title;
}

function getElementsByLocal(parent: Element | Document, ns: string, local: string): Element[] {
  const out: Element[] = [];
  const list = parent.getElementsByTagNameNS(ns, local);
  for (let i = 0; i < list.length; i++) out.push(list[i]);
  return out;
}

function patchStrCache(parent: Element, values: string[]): void {
  const caches = getElementsByLocal(parent, C_NS, 'strCache');
  if (!caches.length) return;
  const cache = caches[0];
  let ptCount = cache.getElementsByTagNameNS(C_NS, 'ptCount')[0];
  if (!ptCount) {
    ptCount = parent.ownerDocument!.createElementNS(C_NS, 'ptCount');
    cache.insertBefore(ptCount, cache.firstChild);
  }
  ptCount.setAttribute('val', String(values.length));
  const existing = getElementsByLocal(cache, C_NS, 'pt');
  existing.forEach((pt) => cache.removeChild(pt));
  values.forEach((v, idx) => {
    const pt = parent.ownerDocument!.createElementNS(C_NS, 'pt');
    pt.setAttribute('idx', String(idx));
    const vEl = parent.ownerDocument!.createElementNS(C_NS, 'v');
    vEl.textContent = v;
    pt.appendChild(vEl);
    cache.appendChild(pt);
  });
}

function patchNumCache(parent: Element, values: number[]): void {
  const caches = getElementsByLocal(parent, C_NS, 'numCache');
  if (!caches.length) return;
  const cache = caches[0];
  let ptCount = cache.getElementsByTagNameNS(C_NS, 'ptCount')[0];
  if (!ptCount) {
    ptCount = parent.ownerDocument!.createElementNS(C_NS, 'ptCount');
    cache.insertBefore(ptCount, cache.firstChild);
  }
  ptCount.setAttribute('val', String(values.length));
  const existing = getElementsByLocal(cache, C_NS, 'pt');
  existing.forEach((pt) => cache.removeChild(pt));
  values.forEach((v, idx) => {
    const pt = parent.ownerDocument!.createElementNS(C_NS, 'pt');
    pt.setAttribute('idx', String(idx));
    const vEl = parent.ownerDocument!.createElementNS(C_NS, 'v');
    vEl.textContent = String(v);
    pt.appendChild(vEl);
    cache.appendChild(pt);
  });
}

function patchStrRef(parent: Element, categories: string[]): void {
  const cat = getElementsByLocal(parent, C_NS, 'cat')[0];
  if (!cat) return;
  const f = cat.getElementsByTagNameNS(C_NS, 'f')[0];
  if (f) {
    const endRow = 1 + categories.length;
    f.textContent = `Sheet1!$A$2:$A$${endRow}`;
  }
  patchStrCache(cat, categories);
}

function patchValRef(parent: Element, values: number[], colLetter: string): void {
  const val = getElementsByLocal(parent, C_NS, 'val')[0];
  if (!val) return;
  const f = val.getElementsByTagNameNS(C_NS, 'f')[0];
  if (f) {
    const endRow = 1 + values.length;
    f.textContent = `Sheet1!$${colLetter}$2:$${colLetter}$${endRow}`;
  }
  patchNumCache(val, values);
}

function patchSeriesName(ser: Element, name: string, colLetter: string): void {
  const tx = ser.getElementsByTagNameNS(C_NS, 'tx')[0];
  if (!tx) return;
  const f = tx.getElementsByTagNameNS(C_NS, 'f')[0];
  if (f) {
    f.textContent = `Sheet1!$${colLetter}$1`;
  }
  patchStrCache(tx, [name]);
}

/** Excel column letter for series value column: series 0 → B, 1 → C, … 25 → Z, 26 → AA. */
export function seriesValueColumnLetter(seriesIndex: number): string {
  let n = seriesIndex + 2;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Clone c:ser nodes so the chart has at least targetCount series (column / line / scatter). */
export function ensureChartSeriesCount(doc: Document, targetCount: number): void {
  if (targetCount <= 0) return;
  if (getElementsByLocal(doc, C_NS, 'pieChart').length) return;

  let seriesEls = getElementsByLocal(doc, C_NS, 'ser');
  if (!seriesEls.length) return;

  const prototype = seriesEls[0];
  const parent = prototype.parentNode;
  if (!parent) return;

  while (seriesEls.length < targetCount) {
    const clone = prototype.cloneNode(true) as Element;
    parent.appendChild(clone);
    seriesEls = getElementsByLocal(doc, C_NS, 'ser');
  }

  seriesEls.forEach((ser, i) => {
    const idx = ser.getElementsByTagNameNS(C_NS, 'idx')[0];
    const order = ser.getElementsByTagNameNS(C_NS, 'order')[0];
    if (idx) idx.setAttribute('val', String(i));
    if (order) order.setAttribute('val', String(i));
  });
}

/** Remove extra c:ser nodes (templates ship with 3 series; input may have 1–N). */
export function trimChartSeries(doc: Document, keepCount: number): void {
  const seriesEls = getElementsByLocal(doc, C_NS, 'ser');
  for (let i = seriesEls.length - 1; i >= keepCount; i--) {
    const ser = seriesEls[i];
    ser.parentNode?.removeChild(ser);
  }
  const remaining = getElementsByLocal(doc, C_NS, 'ser');
  remaining.forEach((ser, i) => {
    const idx = ser.getElementsByTagNameNS(C_NS, 'idx')[0];
    const order = ser.getElementsByTagNameNS(C_NS, 'order')[0];
    if (idx) idx.setAttribute('val', String(i));
    if (order) order.setAttribute('val', String(i));
  });
}

/** Pie slices: trim c:dPt when category count < template slice count. */
export function trimPieDataPoints(doc: Document, categoryCount: number): void {
  const ser = getElementsByLocal(doc, C_NS, 'ser')[0];
  if (!ser) return;
  const dPts = getElementsByLocal(ser, C_NS, 'dPt');
  for (let i = dPts.length - 1; i >= categoryCount; i--) {
    dPts[i].parentNode?.removeChild(dPts[i]);
  }
}

/** Bar / line / pie: patch c:ser nodes in document order. */
export function patchCategoryValueSeries(
  doc: Document,
  categories: string[],
  series: { name: string; values: number[] }[],
): void {
  ensureChartSeriesCount(doc, series.length);
  const seriesEls = getElementsByLocal(doc, C_NS, 'ser');
  for (let i = 0; i < series.length; i++) {
    const ser = seriesEls[i];
    const s = series[i];
    const col = seriesValueColumnLetter(i);
    patchSeriesName(ser, s.name, col);
    patchStrRef(ser, categories.map(String));
    patchValRef(ser, s.values, col);
  }
  trimChartSeries(doc, series.length);
  if (series.length === 1 && getElementsByLocal(doc, C_NS, 'pieChart').length) {
    trimPieDataPoints(doc, categories.length);
  }
}

/** Scatter: patch c:xVal / c:yVal per series. */
export function patchScatterSeries(
  doc: Document,
  series: { name: string; values: number[]; x_values: number[] }[],
): void {
  ensureChartSeriesCount(doc, series.length);
  const seriesEls = getElementsByLocal(doc, C_NS, 'ser');
  for (let i = 0; i < series.length; i++) {
    const ser = seriesEls[i];
    const s = series[i];
    patchSeriesName(ser, s.name, 'B');
    const xVal = ser.getElementsByTagNameNS(C_NS, 'xVal')[0];
    const yVal = ser.getElementsByTagNameNS(C_NS, 'yVal')[0];
    if (xVal) {
      const f = xVal.getElementsByTagNameNS(C_NS, 'f')[0];
      if (f) {
        const n = s.x_values.length;
        f.textContent = `Sheet1!$A$2:$A$${1 + n}`;
      }
      patchNumCache(xVal, s.x_values);
    }
    if (yVal) {
      const f = yVal.getElementsByTagNameNS(C_NS, 'f')[0];
      if (f) {
        const n = s.values.length;
        f.textContent = `Sheet1!$B$2:$B$${1 + n}`;
      }
      patchNumCache(yVal, s.values);
    }
  }
  trimChartSeries(doc, series.length);
}

/** Replace chart relationship id in document paragraph drawing. */
export function patchDocumentParagraphChartRel(paragraphXml: string, relId: string): string {
  return paragraphXml.replace(/r:id="[^"]+"/g, `r:id="${relId}"`);
}

export function patchDocumentParagraphExtent(
  paragraphXml: string,
  cx: number,
  cy: number,
): string {
  return paragraphXml
    .replace(/cx="\d+"/, `cx="${cx}"`)
    .replace(/cy="\d+"/, `cy="${cy}"`);
}
