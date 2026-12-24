/**
 * Built-in DeepSeek Search MCP service.
 * Wraps DeepSeek's official Search & Fetch JSON APIs
 * (https://api-docs.deepseek.com/guides/search/) as MCP tools:
 *   - deepseek_web_search  → POST /v1/tools/search
 *   - deepseek_fetch_url   → POST /v1/tools/fetch
 *
 * Credentials: per-server auth headers saved from the connectors UI
 * (ctx.authHeaders, e.g. { authorization: "Bearer sk-..." }) take precedence;
 * falls back to DEEPSEEK_API_KEY from config.json env.
 */
import type { BuiltinMCPService, BuiltinMCPContext, CallToolResult } from '../types';

const DEEPSEEK_BASE_URL = 'https://api.deepseek.com';
const REQUEST_TIMEOUT_MS = 60_000;

const DEEPSEEK_TOOLS = [
    {
        name: 'deepseek_web_search',
        description:
            'Search the web with DeepSeek\'s search engine. Returns a ranked list of results with title, url, snippet and a model-oriented summary. Use for real-time information, news, and anything beyond the model\'s knowledge. Query supports operators like site:, -site: and "quoted phrases".',
        inputSchema: {
            type: 'object',
            properties: {
                query: {
                    type: 'string',
                    description: 'The search query (1-128 characters). Supports site:, -site:, "quoted phrases".',
                },
                count: {
                    type: 'integer',
                    description: 'Number of results to return, 1-50. Defaults to 10.',
                },
                need_content: {
                    type: 'boolean',
                    description: 'Also return full page content for each result. Slower and heavier; default false (use deepseek_fetch_url instead for a specific page).',
                },
                ori_question: {
                    type: 'string',
                    description: 'The user\'s original question, to improve query understanding. Optional.',
                },
            },
            required: ['query'],
        },
    },
    {
        name: 'deepseek_fetch_url',
        description:
            'Fetch a single web page and return its title and content as Markdown. Use after deepseek_web_search to read a specific result, or to read any public URL.',
        inputSchema: {
            type: 'object',
            properties: {
                url: {
                    type: 'string',
                    description: 'The HTTP(S) URL to fetch.',
                },
            },
            required: ['url'],
        },
    },
];

function resolveApiKey(args: { env?: Record<string, string>; ctx?: BuiltinMCPContext }): string {
    const headers = args.ctx?.authHeaders || {};
    for (const name of ['authorization', 'x-api-key']) {
        const raw = headers[name];
        if (!raw) continue;
        // UI saves "Bearer <key>" for the authorization header; strip it.
        return raw.replace(/^Bearer\s+/i, '').trim();
    }
    const fromEnv = args.env?.DEEPSEEK_API_KEY;
    return (fromEnv || '').trim();
}

async function callDeepSeek(apiKey: string, path: string, body: Record<string, unknown>): Promise<any> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
        const res = await fetch(`${DEEPSEEK_BASE_URL}${path}`, {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify(body),
            signal: controller.signal,
        });
        if (!res.ok) {
            const text = await res.text().catch(() => '');
            if (res.status === 401) {
                throw new Error('DeepSeek API key is invalid or missing (401). Configure it in the connector settings.');
            }
            throw new Error(`DeepSeek API error HTTP ${res.status}: ${text.slice(0, 500)}`);
        }
        return await res.json();
    } finally {
        clearTimeout(timer);
    }
}

function formatSearchResults(results: any[]): string {
    if (!Array.isArray(results) || results.length === 0) {
        return 'No results found for this query.';
    }
    return results
        .map((r, i) => {
            const lines = [
                `${i + 1}. ${r.title || '(no title)'}`,
                `   URL: ${r.url || '-'}`,
            ];
            const meta: string[] = [];
            if (r.site_name) meta.push(`site: ${r.site_name}`);
            if (r.date) meta.push(`date: ${String(r.date).slice(0, 10)}`);
            if (typeof r.rerank_score === 'number') meta.push(`score: ${r.rerank_score.toFixed(2)}`);
            if (meta.length > 0) lines.push(`   ${meta.join(' | ')}`);
            if (r.summary) lines.push(`   Summary: ${r.summary}`);
            if (r.content) lines.push(`   Content: ${r.content}`);
            if (r.snippet && !r.summary) lines.push(`   Snippet: ${r.snippet}`);
            return lines.join('\n');
        })
        .join('\n\n');
}

export function createDeepSeekSearchService(): BuiltinMCPService {
    return {
        id: 'deepseek-search-mcp',
        name: 'DeepSeek 搜索',
        description: 'DeepSeek 自研搜索引擎：网页搜索与网页抓取',
        tag: 'Search',
        tools: DEEPSEEK_TOOLS,
        async handleToolCall(
            name: string,
            args: any,
            env?: Record<string, string>,
            ctx?: BuiltinMCPContext
        ): Promise<CallToolResult> {
            const fail = (message: string): CallToolResult => ({
                content: [{ type: 'text', text: message }],
                isError: true,
            });

            const apiKey = resolveApiKey({ env, ctx });
            if (!apiKey) {
                return fail(
                    'DeepSeek API key is not configured. Open the connector settings and set your DeepSeek API key (https://platform.deepseek.com/).'
                );
            }

            try {
                if (name === 'deepseek_web_search') {
                    const query = String(args?.query || '').trim();
                    if (!query) return fail('Parameter "query" is required.');
                    const count = Math.max(1, Math.min(50, Number(args?.count) || 10));
                    const body: Record<string, unknown> = { query: query.slice(0, 128), count };
                    if (args?.need_content === true) body.need_content = true;
                    if (args?.ori_question) body.ori_question = String(args.ori_question).slice(0, 128);
                    const data = await callDeepSeek(apiKey, '/v1/tools/search', body);
                    return { content: [{ type: 'text', text: formatSearchResults(data?.results || []) }] };
                }

                if (name === 'deepseek_fetch_url') {
                    const url = String(args?.url || '').trim();
                    if (!url) return fail('Parameter "url" is required.');
                    const data = await callDeepSeek(apiKey, '/v1/tools/fetch', { url });
                    const title = data?.title || '(no title)';
                    const content = data?.content || '';
                    return { content: [{ type: 'text', text: `# ${title}\n\n${content || '(empty page)'}` }] };
                }

                return fail(`Unknown tool "${name}" for deepseek-search-mcp.`);
            } catch (error: any) {
                const message = error?.name === 'AbortError'
                    ? `DeepSeek API request timed out after ${REQUEST_TIMEOUT_MS / 1000}s`
                    : error?.message || 'Unknown error';
                return fail(`Error executing tool '${name}': ${message}`);
            }
        },
    };
}
