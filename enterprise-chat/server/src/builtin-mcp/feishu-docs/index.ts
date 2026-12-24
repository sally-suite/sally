/**
 * Built-in Feishu (Lark) Docs MCP service.
 * Thin proxy to Feishu's official remote MCP endpoint
 * (https://mcp.feishu.cn/mcp, Docs scenario, JSON-RPC 2.0 over POST).
 *
 * Dual credential modes resolved from the per-call auth headers:
 *   - TAT mode:  "cli_xxx:app_secret" → the service exchanges a
 *                tenant_access_token (cached, auto-refreshed) and sends it
 *                as the X-Lark-MCP-TAT header (app identity; documents must
 *                be shared with the app).
 *   - UAT mode:  "u-gxxx" → sent as X-Lark-MCP-UAT (user identity).
 *   - URL mode:  "https://..." → personal one-click MCP URL from the Feishu
 *                open platform; requests are forwarded to that URL directly.
 *                Note: personal URLs expire (~7 days) — refresh the credential.
 * Legacy "t-gxxx" (raw TAT) values are accepted too.
 *
 * Fallback: FEISHU_APP_ID / FEISHU_APP_SECRET from config.json env.
 * Tools are transparently forwarded; per the official docs, argument shapes
 * may change, so schemas stay permissive and args pass through untouched.
 */
import type { BuiltinMCPService, BuiltinMCPContext, CallToolResult } from '../types';

const FEISHU_MCP_ENDPOINT = 'https://mcp.feishu.cn/mcp';
const FEISHU_TOKEN_ENDPOINT = 'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal';
const REQUEST_TIMEOUT_MS = 120_000;
/** Official tools (Docs scenario). Kept in one place: also used for X-Lark-MCP-Allowed-Tools. */
const ALLOWED_TOOLS = [
    'fetch-doc', 'create-doc', 'update-doc', 'list-docs', 'get-comments', 'add-comments',
    'search-doc', 'fetch-file', 'get-user', 'search-user',
];

const FEISHU_TOOLS = [
    {
        name: 'fetch-doc',
        description: '查看飞书云文档：根据文档链接获取文档完整内容（超长内容可分段读取）。用于阅读文档后总结、翻译、问答。',
        inputSchema: { type: 'object', properties: { url: { type: 'string', description: '文档链接' } }, required: ['url'], additionalProperties: true },
    },
    {
        name: 'create-doc',
        description: '创建飞书云文档：在"我的文档库"或指定知识空间节点下创建新文档，可携带初始内容。',
        inputSchema: { type: 'object', properties: {}, additionalProperties: true },
    },
    {
        name: 'update-doc',
        description: '更新飞书云文档：在指定位置插入、追加或替换内容（长文本分批写入）。',
        inputSchema: { type: 'object', properties: {}, additionalProperties: true },
    },
    {
        name: 'list-docs',
        description: '列出飞书知识空间节点下的云文档列表（支持分页）。',
        inputSchema: { type: 'object', properties: {}, additionalProperties: true },
    },
    {
        name: 'get-comments',
        description: '查看指定飞书云文档的全文评论和划词评论。',
        inputSchema: { type: 'object', properties: {}, additionalProperties: true },
    },
    {
        name: 'add-comments',
        description: '在指定飞书云文档中添加全文评论。',
        inputSchema: { type: 'object', properties: {}, additionalProperties: true },
    },
    {
        name: 'search-doc',
        description: '搜索飞书云文档（按关键词、创建者等条件）。仅支持用户身份（UAT / 个人版凭证）。',
        inputSchema: { type: 'object', properties: { query: { type: 'string', description: '搜索关键词' } }, additionalProperties: true },
    },
    {
        name: 'fetch-file',
        description: '获取飞书文档内嵌资源（图片/附件）的二进制内容，文件大小限 5MB。',
        inputSchema: { type: 'object', properties: {}, additionalProperties: true },
    },
    {
        name: 'get-user',
        description: '获取飞书用户的姓名、头像、open id。',
        inputSchema: { type: 'object', properties: {}, additionalProperties: true },
    },
    {
        name: 'search-user',
        description: '按关键词搜索企业内飞书用户（仅用户身份 UAT / 个人版凭证）。',
        inputSchema: { type: 'object', properties: { query: { type: 'string', description: '姓名或邮箱关键词' } }, additionalProperties: true },
    },
];

/** tenant_access_token cache: appId → { token, expireAt } (refresh 5 min early). */
const tatCache = new Map<string, { token: string; expireAt: number }>();

type Credential =
    | { mode: 'tat'; appId: string; appSecret: string; raw: string }
    | { mode: 'uat'; token: string }
    | { mode: 'url'; url: string };

function resolveCredential(args: { authHeaders?: Record<string, string>; env?: Record<string, string> }): Credential | null {
    const headers = args.authHeaders || {};
    let raw = '';
    for (const name of ['x-lark-mcp-tat', 'x-lark-mcp-uat', 'authorization', 'x-api-key']) {
        const value = headers[name];
        if (value && value.trim()) { raw = value.trim().replace(/^Bearer\s+/i, '').trim(); break; }
    }
    if (!raw) {
        const appId = (args.env?.FEISHU_APP_ID || '').trim();
        const appSecret = (args.env?.FEISHU_APP_SECRET || '').trim();
        if (appId && appSecret) return { mode: 'tat', appId, appSecret, raw: `${appId}:${appSecret}` };
        return null;
    }
    if (/^https?:\/\//i.test(raw)) return { mode: 'url', url: raw };
    if (/^t-g/i.test(raw)) return { mode: 'uat', token: raw }; // raw TAT from user; same endpoint, TAT header
    if (raw.includes(':')) {
        const [appId, ...rest] = raw.split(':');
        const appSecret = rest.join(':').trim();
        if (appId && appSecret) return { mode: 'tat', appId: appId.trim(), appSecret, raw };
    }
    return { mode: 'uat', token: raw }; // u-gxxx personal token or other opaque credential
}

async function exchangeTenantToken(appId: string, appSecret: string): Promise<string> {
    const cached = tatCache.get(appId);
    if (cached && Date.now() < cached.expireAt) return cached.token;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
        const res = await fetch(FEISHU_TOKEN_ENDPOINT, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
            signal: controller.signal,
        });
        const data: any = await res.json().catch(() => null);
        const token = data?.tenant_access_token;
        if (!res.ok || !token) {
            throw new Error(
                data?.msg ? `获取 tenant_access_token 失败: ${data.msg} (code ${data?.code})`
                    : `获取 tenant_access_token 失败: HTTP ${res.status}`
            );
        }
        const ttlMs = Math.max(60, Number(data?.expire) || 7200) * 1000 - 5 * 60 * 1000;
        tatCache.set(appId, { token, expireAt: Date.now() + ttlMs });
        return token;
    } finally {
        clearTimeout(timer);
    }
}

/** Extract the JSON-RPC payload from a response that may be plain JSON or SSE. */
async function parseRpcResponse(res: Response): Promise<any> {
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('text/event-stream')) {
        const text = await res.text();
        const lines = text.split('\n').filter((l) => l.startsWith('data:'));
        for (let i = lines.length - 1; i >= 0; i--) {
            try { return JSON.parse(lines[i].slice(5).trim()); } catch { /* keep scanning */ }
        }
        throw new Error('飞书 MCP 返回了无法解析的 SSE 响应');
    }
    return res.json();
}

async function callFeishuMcp(credential: Credential, method: string, params?: Record<string, unknown>): Promise<any> {
    const url = credential.mode === 'url' ? credential.url : FEISHU_MCP_ENDPOINT;
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (credential.mode === 'tat') {
        headers['x-lark-mcp-tat'] = await exchangeTenantToken(credential.appId, credential.appSecret);
    } else if (credential.mode === 'uat') {
        headers[credential.token.startsWith('t-') ? 'x-lark-mcp-tat' : 'x-lark-mcp-uat'] = credential.token;
    }
    headers['x-lark-mcp-allowed-tools'] = ALLOWED_TOOLS.join(',');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
        const res = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, ...(params ? { params } : {}) }),
            signal: controller.signal,
        });
        if (res.status === 401 || res.status === 403) {
            throw new Error(
                credential.mode === 'tat'
                    ? '飞书认证失败 (401/403)：请检查 App ID / App Secret，并确认应用已开通云文档相关权限且发布版本。'
                    : '飞书认证失败 (401/403)：凭证无效或已过期，请更新凭证（个人版 URL 约 7 天有效期）。'
            );
        }
        if (!res.ok) {
            const text = await res.text().catch(() => '');
            throw new Error(`飞书 MCP 请求失败: HTTP ${res.status} ${text.slice(0, 300)}`);
        }
        return await parseRpcResponse(res);
    } finally {
        clearTimeout(timer);
    }
}

export function createFeishuDocsService(): BuiltinMCPService {
    return {
        id: 'feishu-docs-mcp',
        name: '飞书文档',
        description: '飞书官方 MCP（云文档场景）：搜索、阅读、创建、更新文档与评论',
        tag: 'Docs',
        tools: FEISHU_TOOLS,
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
            if (!ALLOWED_TOOLS.includes(name)) {
                return fail(`Unknown tool "${name}" for feishu-docs-mcp.`);
            }
            const credential = resolveCredential({ authHeaders: ctx?.authHeaders, env });
            if (!credential) {
                return fail(
                    '飞书凭证未配置。请在连接器设置中填写：自建应用凭证 "App ID:App Secret"，或在飞书开放平台生成的个人版 MCP URL / 个人版 token（u- 开头）。'
                );
            }
            try {
                const rpc = await callFeishuMcp(credential, 'tools/call', { name, arguments: args || {} });
                if (rpc?.error) {
                    return fail(`飞书 MCP 错误: ${rpc.error.message || JSON.stringify(rpc.error)}`);
                }
                const result = rpc?.result;
                if (result?.isError) {
                    const text = Array.isArray(result?.content)
                        ? result.content.map((c: any) => c?.text || '').join('\n').slice(0, 1000)
                        : '工具执行失败';
                    return fail(`飞书工具执行失败: ${text}`);
                }
                const content = Array.isArray(result?.content) ? result.content : [];
                const text = content
                    .map((c: any) => (c?.type === 'text' ? c.text : `[${c?.type || 'content'}]`))
                    .join('\n\n');
                return { content: [{ type: 'text', text: text || '(空结果)' }] };
            } catch (error: any) {
                const message = error?.name === 'AbortError'
                    ? `飞书 MCP 请求超时 (${REQUEST_TIMEOUT_MS / 1000}s)`
                    : error?.message || '未知错误';
                return fail(`Error executing tool '${name}': ${message}`);
            }
        },
    };
}
