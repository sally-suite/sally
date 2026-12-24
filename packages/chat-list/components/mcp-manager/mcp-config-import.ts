/** Parse MCP config JSON (Cursor / Claude Desktop style) for desk HTTP user servers. */

export type McpImportItem = {
  name: string;
  url: string;
  authHeaders?: Record<string, string>;
  existingUserServerId?: string;
};

export function normalizeAuthHeaderValue(key: string, value: string): string {
  if (key.trim().toLowerCase() !== 'authorization') return value;
  return value.replace(/^(bearer\s+)+/i, 'Bearer ');
}

export type ParseMcpImportResult = {
  items: McpImportItem[];
  skippedStdio: string[];
};

export function parseMcpImportText(text: string): ParseMcpImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('parse_failed');
  }
  const map =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>).mcpServers ?? parsed
      : null;
  if (!map || typeof map !== 'object' || Array.isArray(map)) {
    throw new Error('no_mcp_servers');
  }

  const items: McpImportItem[] = [];
  const skippedStdio: string[] = [];

  for (const [name, raw] of Object.entries(map as Record<string, unknown>)) {
    if (!raw || typeof raw !== 'object') continue;
    const cfg = raw as Record<string, unknown>;
    const headers =
      cfg.headers && typeof cfg.headers === 'object'
        ? Object.fromEntries(
            Object.entries(cfg.headers as Record<string, string>).map(([k, v]) => [
              k,
              normalizeAuthHeaderValue(k, String(v)),
            ]),
          )
        : undefined;

    if (typeof cfg.command === 'string' && cfg.command.trim()) {
      skippedStdio.push(name);
      continue;
    }
    if (typeof cfg.url === 'string' && cfg.url.trim()) {
      items.push({
        name,
        url: cfg.url.trim(),
        authHeaders: headers && Object.keys(headers).length > 0 ? headers : undefined,
      });
    }
  }

  if (items.length === 0 && skippedStdio.length === 0) {
    throw new Error('no_import_items');
  }
  return { items, skippedStdio };
}

export function authHeadersFromDeskForm(headerName: string, secret: string): Record<string, string> | undefined {
  const trimmed = secret.trim();
  if (!trimmed) return undefined;
  let name = (headerName || 'authorization').trim();
  if (/^apikey$/i.test(name) || /^x-apikey$/i.test(name)) {
    name = 'x-api-key';
  }
  let value = trimmed;
  if (name.toLowerCase() === 'authorization' && !/^bearer\s+/i.test(value)) {
    value = `Bearer ${value}`;
  }
  return { [name]: value };
}