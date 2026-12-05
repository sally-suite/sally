/**
 * Per-tool collapsed-summary registry: maps a wire tool name to a function
 * that extracts the interesting argument (path, command, query...) for the
 * single-line tool row. Unregistered tools fall back to the first string
 * argument value (or a compacted JSON snippet).
 * @module components/tool-message/summary
 */

type ArgSummarizer = (args: Record<string, unknown>) => string;

const registry = new Map<string, ArgSummarizer>();

export function registerToolSummary(name: string, summarize: ArgSummarizer): void {
  registry.set(name, summarize);
}

const firstStringValue = (args: Record<string, unknown>): string | undefined =>
  Object.values(args).find((v) => typeof v === 'string' && v.length > 0) as string | undefined;

const compactJson = (args: Record<string, unknown>): string =>
  JSON.stringify(args).slice(0, 48);

/** Resolve the collapsed summary for a tool call. Accepts raw args JSON or a parsed object. */
export function summarizeToolArgs(name: string, argsRaw?: string | Record<string, unknown>): string {
  let args: Record<string, unknown> = {};
  try {
    if (argsRaw && typeof argsRaw === 'object') {
      args = argsRaw as Record<string, unknown>;
    } else if (typeof argsRaw === 'string' && argsRaw.trim()) {
      args = JSON.parse(argsRaw);
    }
  } catch {
    return String(argsRaw || '').slice(0, 48);
  }
  const registered = registry.get(name);
  if (registered) {
    try {
      return registered(args);
    } catch {
      // fall through to generic
    }
  }
  if (name.startsWith('mcp__')) {
    return firstStringValue(args) || compactJson(args);
  }
  return firstStringValue(args) || compactJson(args);
}

// Built-in summaries for the builtin file/CLI tools.
registerToolSummary('file_read', (a) => String(a.path ?? ''));
registerToolSummary('file_map', (a) => String(a.path ?? ''));
registerToolSummary('file_edit', (a) => String(a.path ?? ''));
registerToolSummary('shell', (a) => String(a.command ?? ''));
registerToolSummary('wiki', (a) => String(a.query ?? a.keywords ?? ''));
registerToolSummary('markdown_to_word', (a) => String(a.path ?? ''));