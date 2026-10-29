import type { DocumentLeaseScope } from 'chat-list/utils/document-lease.enter';
import { buildSheetRangeLeaseKey, slideLeaseKey } from 'chat-list/utils/document-lease-range';
import { paragraphAnchorLeaseKey } from 'chat-list/utils/paragraph-anchor-id';

/** Tools that only read the document — no lease in multi-user mode. */
const READ_ONLY_TOOLS = new Set([
  'get_document_map',
  'read_document',
  'get_page_content',
  'get_comments',
  'get_style',
  'search',
  'code_interpreter',
  'get_node_ooxml',
  'read_ooxml',
  'get_values_by_range',
  'get_values',
  'get_active_range',
  'get_sheet_info',
  'get_slides_overview',
  'get_slide_detail',
  'get_selection',
  'get_pivot_tables',
  'get_table_style',
]);

const DOCUMENT_SCOPE_TOOLS = new Set([
  'edit_slide',
  'create_slide',
  'reorder_slides',
  'apply_theme',
  'create_by_data',
  'create_table',
  'create-by-condition',
  'generate_table',
  'init_sheet',
  'run_script',
]);

const DOC_MUTATING_NO_ANCHOR = new Set([
  'insert_element',
  'delete_element',
  'replace_text',
  'replace_cell',
  'apply_style',
  'commit_text_insert',
  'append_text_chunk',
  'execute_commands',
  'ensure_bookmark',
  'add_cross_ref',
  'insert_page_break',
  'set_page_layout',
  'insert_toc',
  'reply_to_comments',
  'delete_comments',
  'add_comment',
  'ooxml_replace',
]);

function parseAnchorScope(anchor: unknown): DocumentLeaseScope | null {
  if (anchor == null) return null;
  const a = String(anchor).trim();
  if (!a) return null;
  const upper = a.toUpperCase();
  if (upper.startsWith('T') && /^T\d+/.test(upper)) {
    return { kind: 'table', key: upper.match(/^T\d+/)![0] };
  }
  const paraKey = paragraphAnchorLeaseKey(a);
  if (paraKey) {
    return { kind: 'paragraph', key: paraKey };
  }
  if (a.toLowerCase().startsWith('bm:')) {
    return { kind: 'bookmark', key: a };
  }
  return null;
}

function slideScopeFromArgs(args: Record<string, unknown>): DocumentLeaseScope | null {
  for (const field of ['slideId', 'slide_id', 'duplicateFromId', 'afterSlideId']) {
    const raw = args[field];
    if (raw == null || raw === '') continue;
    const key = slideLeaseKey(String(raw));
    if (key) return { kind: 'range', key };
  }
  return null;
}

function sheetRangeScopeFromArgs(args: Record<string, unknown>): DocumentLeaseScope | null {
  const range = args.range ?? args.address ?? args.a1_notation;
  const sheet = args.sheet_name ?? args.sheetName;
  const key = buildSheetRangeLeaseKey(
    sheet != null ? String(sheet) : undefined,
    range != null ? String(range) : undefined,
  );
  if (!key) return null;
  return { kind: 'range', key };
}

function scopeFromArgs(args: Record<string, unknown>): DocumentLeaseScope[] {
  const scopes: DocumentLeaseScope[] = [];
  const seen = new Set<string>();
  const add = (scope: DocumentLeaseScope | null) => {
    if (!scope) return;
    const id = `${scope.kind}:${scope.key}`;
    if (seen.has(id)) return;
    seen.add(id);
    scopes.push(scope);
  };
  add(parseAnchorScope(args.anchor));
  add(parseAnchorScope(args.start_anchor));
  add(parseAnchorScope(args.end_anchor));
  add(slideScopeFromArgs(args));
  add(sheetRangeScopeFromArgs(args));
  if (args.paragraph_index != null) {
    const n = Number(args.paragraph_index);
    if (Number.isFinite(n)) add({ kind: 'paragraph', key: `§${n}` });
  }
  if (args.table_index != null) {
    const n = Number(args.table_index);
    if (Number.isFinite(n)) add({ kind: 'table', key: `T${n}` });
  }
  if (args.shapeId != null && String(args.shapeId).trim()) {
    // Shape edits without slide id still need coordination on that shape.
    add({ kind: 'bookmark', key: `shape:${String(args.shapeId).trim()}` });
  }
  return scopes;
}

/**
 * Lease scopes to hold for the duration of a document-agent tool call (multi-user).
 */
export function inferDocumentToolLeaseScopes(
  toolName: string,
  args: Record<string, unknown>,
): DocumentLeaseScope[] {
  if (READ_ONLY_TOOLS.has(toolName)) {
    return [];
  }
  const scopes = scopeFromArgs(args);
  if (scopes.length > 0) {
    return scopes;
  }
  if (DOCUMENT_SCOPE_TOOLS.has(toolName) || DOC_MUTATING_NO_ANCHOR.has(toolName)) {
    return [{ kind: 'document', key: '*' }];
  }
  const sheetMutators = [
    'set_values_by_range',
    'set_values',
    'insert_text',
    'insert_table',
    'append_rows',
    'set_formula',
    'transpose_table',
    'highlight_rows_with_color',
    'clear_highlight_rows',
    'insert_image',
    'create_pivot_table',
    'create_pivot_chart',
    'create_slicer',
    'copy_sheet',
    'active_sheet',
  ];
  if (sheetMutators.includes(toolName)) {
    return [{ kind: 'document', key: '*' }];
  }
  const slideMutators = [
    'add_slide',
    'delete_slide',
    'clear_slide',
    'add_shape',
    'update_shape',
    'delete_shape',
    'set_text',
    'set_text_style',
    'find_replace_text',
    'set_shape_style',
    'set_shape_geometry',
    'set_slide_background',
    'insert_image',
    'add_table',
    'update_table',
  ];
  if (slideMutators.includes(toolName)) {
    return [{ kind: 'document', key: '*' }];
  }
  return [];
}

export function isDocumentMutatingTool(toolName: string): boolean {
  return !READ_ONLY_TOOLS.has(toolName);
}
