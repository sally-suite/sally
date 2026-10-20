/**
 * Parse project Excel (.xlsx / .xls) into WordChartDataInput (wide table layout).
 */

import XLSX from 'xlsx';
import type { WordChartDataInput } from 'chat-list/utils/word-chart/types';
import { MAX_WORD_CHART_CATEGORY_VALUE_SERIES } from 'chat-list/utils/word-chart/types';

export interface ExcelChartDataSourceOptions {
  /** Project-relative path, e.g. `data/report.xlsx` (leading `/` is stripped). */
  file_path: string;
  sheet?: string | number;
  /** 1-based row index of column headers. Default 1. */
  header_row?: number;
  /** Category column: header name, Excel letter (e.g. `A`), or 0-based index. Default first column. */
  category_column?: string | number;
  /** Value series columns; omit to use all numeric columns except the category column. */
  series_columns?: (string | number)[];
  /** Excel range, e.g. `A1:D20`. Applied before header_row / column mapping. */
  data_range?: string;
  /** Max data rows after the header row. Default 500. */
  max_rows?: number;
  layout?: 'wide';
}

const DEFAULT_MAX_ROWS = 500;

export function normalizeProjectFilePath(filePath: string): string {
  return filePath.trim().replace(/^\/+/, '');
}

function columnLettersToIndex(letters: string): number {
  const u = letters.toUpperCase();
  let n = 0;
  for (let i = 0; i < u.length; i++) {
    n = n * 26 + (u.charCodeAt(i) - 64);
  }
  return n - 1;
}

function resolveColumnIndex(
  headers: unknown[],
  spec: string | number,
  fallback: number,
): number {
  if (typeof spec === 'number' && Number.isInteger(spec) && spec >= 0) {
    return spec;
  }
  if (typeof spec === 'string') {
    const trimmed = spec.trim();
    if (/^[A-Za-z]+$/.test(trimmed)) {
      return columnLettersToIndex(trimmed);
    }
    const idx = headers.findIndex((h) => String(h ?? '').trim() === trimmed);
    if (idx >= 0) return idx;
    throw new Error(`Column "${trimmed}" not found in header row: ${headers.map(String).join(', ')}`);
  }
  return fallback;
}

function parseNumericCell(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const n = Number(String(value).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : null;
}

function isRowEmpty(row: unknown[]): boolean {
  return row.every((c) => c === null || c === undefined || String(c).trim() === '');
}

function pickSheet(workbook: XLSX.WorkBook, sheet?: string | number): XLSX.WorkSheet {
  const names = workbook.SheetNames;
  if (!names.length) {
    throw new Error('Workbook has no sheets.');
  }
  if (sheet === undefined || sheet === '') {
    const ws = workbook.Sheets[names[0]];
    if (!ws) throw new Error(`Sheet "${names[0]}" is missing.`);
    return ws;
  }
  if (typeof sheet === 'number') {
    const name = names[sheet];
    if (!name) throw new Error(`Sheet index ${sheet} is out of range (0..${names.length - 1}).`);
    const ws = workbook.Sheets[name];
    if (!ws) throw new Error(`Sheet "${name}" is missing.`);
    return ws;
  }
  const ws = workbook.Sheets[sheet];
  if (!ws) {
    throw new Error(`Sheet "${sheet}" not found. Available: ${names.join(', ')}`);
  }
  return ws;
}

function sheetToMatrix(sheet: XLSX.WorkSheet, dataRange?: string): unknown[][] {
  const opts: XLSX.Sheet2JSONOpts = { header: 1, defval: '' };
  if (dataRange?.trim()) {
    opts.range = dataRange.trim();
  }
  const data = XLSX.utils.sheet_to_json(sheet, opts) as unknown[][];
  return data.map((row) => (Array.isArray(row) ? row : []));
}

/**
 * Parse Excel bytes into chart data (wide layout). Does not validate chart kind rules.
 */
export function readExcelChartDataFromBuffer(
  buffer: Uint8Array,
  options: Omit<ExcelChartDataSourceOptions, 'file_path'>,
): WordChartDataInput {
  if (options.layout && options.layout !== 'wide') {
    throw new Error(`Unsupported layout "${options.layout}". Only "wide" is supported.`);
  }

  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheet = pickSheet(workbook, options.sheet);
  const matrix = sheetToMatrix(sheet, options.data_range);
  if (!matrix.length) {
    throw new Error('Sheet is empty.');
  }

  const headerRow1 = options.header_row ?? 1;
  if (headerRow1 < 1) {
    throw new Error('header_row must be >= 1.');
  }
  const headerIdx = headerRow1 - 1;
  if (headerIdx >= matrix.length) {
    throw new Error(`header_row ${headerRow1} is beyond sheet length (${matrix.length} rows).`);
  }

  const headers = matrix[headerIdx] as unknown[];
  const maxRows = options.max_rows ?? DEFAULT_MAX_ROWS;
  const bodyRows = matrix.slice(headerIdx + 1).filter((r) => !isRowEmpty(r as unknown[])).slice(0, maxRows);

  if (!bodyRows.length) {
    throw new Error('No data rows found below the header row.');
  }

  const categoryIdx = resolveColumnIndex(headers, options.category_column ?? 0, 0);
  const width = Math.max(headers.length, ...bodyRows.map((r) => (r as unknown[]).length));

  let seriesIndices: number[];
  if (options.series_columns?.length) {
    seriesIndices = options.series_columns.map((spec) => resolveColumnIndex(headers, spec, -1));
  } else {
    seriesIndices = [];
    for (let col = 0; col < width; col++) {
      if (col === categoryIdx) continue;
      const hasNumber = bodyRows.some((row) => {
        const r = row as unknown[];
        return parseNumericCell(r[col]) !== null;
      });
      if (hasNumber) seriesIndices.push(col);
    }
  }

  if (!seriesIndices.length) {
    throw new Error('No series columns found. Set series_columns explicitly.');
  }
  if (seriesIndices.length > MAX_WORD_CHART_CATEGORY_VALUE_SERIES) {
    throw new Error(
      `Too many series (${seriesIndices.length}). Maximum is ${MAX_WORD_CHART_CATEGORY_VALUE_SERIES}. ` +
        'Pass series_columns to select a subset.',
    );
  }

  const categories: (string | number)[] = [];
  const seriesValues: number[][] = seriesIndices.map(() => []);

  for (const row of bodyRows) {
    const r = row as unknown[];
    const cat = r[categoryIdx];
    categories.push(cat === null || cat === undefined ? '' : typeof cat === 'number' ? cat : String(cat));

    for (let s = 0; s < seriesIndices.length; s++) {
      const col = seriesIndices[s];
      const num = parseNumericCell(r[col]);
      if (num === null) {
        const header = headers[col] ?? `column ${col}`;
        throw new Error(
          `Non-numeric value in series column "${header}" at category "${categories[categories.length - 1]}".`,
        );
      }
      seriesValues[s].push(num);
    }
  }

  const series = seriesIndices.map((colIdx, i) => {
    const header = headers[colIdx];
    const name =
      header === null || header === undefined || String(header).trim() === ''
        ? `Series ${i + 1}`
        : String(header).trim();
    return { name, values: seriesValues[i] };
  });

  return { categories, series };
}

export async function readExcelChartDataFromProject(
  readBinary: (path: string) => Promise<Uint8Array>,
  options: ExcelChartDataSourceOptions,
): Promise<WordChartDataInput> {
  const path = normalizeProjectFilePath(options.file_path);
  if (!path) {
    throw new Error('data_source.file_path is required.');
  }
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  if (!['xlsx', 'xls', 'xlsm'].includes(ext)) {
    throw new Error(`Unsupported file type ".${ext}". Use .xlsx or .xls.`);
  }
  const buffer = await readBinary(path);
  const { file_path: _fp, ...rest } = options;
  return readExcelChartDataFromBuffer(buffer, rest);
}
