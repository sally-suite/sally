/**
 * 协作模式面板（webpack.enter.config.js SubPages 独立入口，构建为 collab.html）。
 *
 * 由 doc-chat/index.tsx 的 "sally.collab" 菜单经 openSidebar() 以 panelRight
 * 打开：collab.html?projectId=&filePath=&lang=&shareToken=。文档上下文由父页面
 * 经 plugin-bridge 推送（setDocContext），面板只消费 URL 参数，不依赖插件 SDK。
 *
 * 与主应用侧边栏协作模式共用同一后端（enterprise-chat server）：
 *   - POST /api/document/presence          join/heartbeat/leave + 在线名单
 *   - GET  /api/document/thread/messages   sinceSeq 增量轮询（SSE 需要
 *          EventSource 无法带 Authorization header，插件面板用轮询替代）
 *   - POST /api/document/thread/message    发送消息（authorEmail 由服务端从 token 注入）
 *
 * 面板 iframe 与应用同源（index.html 由应用域名静态托管），localStorage 可直接
 * 读到登录 token；跨域部署时 openSidebar 会附加 sallySsoUser 参数（暂未消费）。
 */

import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';

// React / ReactDOM 由 webpack externals 映射到 window.React / window.ReactDOM
// （见 webpack.enter.config.js 的 externals），因此这里不能 import 'react-dom/client'，
// 直接用 UMD 全局对象上的 createRoot（React 18 UMD 已提供）。
const ReactDOM = (window as any).ReactDOM;
const createRoot = ReactDOM.createRoot.bind(ReactDOM);

const params = new URLSearchParams(window.location.search);
const PROJECT_ID = Number(params.get('projectId') || NaN);
const FILE_PATH = (params.get('filePath') || '').replace(/^\//, '');
const SHARE_TOKEN = (params.get('shareToken') || '').trim();
/** 父页面经 docContext 透传的登录 token（URL query）——跨域部署时 localStorage 不可读。 */
const QUERY_TOKEN = (params.get('token') || '').trim();
const LANG = (params.get('lang') || 'zh-CN').toLowerCase();

const IS_ZH = LANG.startsWith('zh');

const STR = {
    title: IS_ZH ? '文档协作' : 'Document Collaboration',
    online: IS_ZH ? '人在线' : ' online',
    inputPlaceholder: IS_ZH ? '输入消息，Enter 发送…' : 'Type a message, Enter to send…',
    send: IS_ZH ? '发送' : 'Send',
    loadFailed: IS_ZH ? '消息加载失败' : 'Failed to load messages',
    collabDisabled: IS_ZH ? '协作模式已被管理员关闭' : 'Collaboration mode has been disabled',
    notAuthenticated: IS_ZH ? '登录状态已失效，请刷新页面重新登录' : 'Session expired, please refresh and sign in again',
    empty: IS_ZH ? '还没有消息，说点什么吧' : 'No messages yet. Say hello!',
    emptyRoom: IS_ZH ? '暂无其他协作者' : 'No other collaborators yet',
};

// ---------------------------------------------------------------------------
// API helpers
// ---------------------------------------------------------------------------

/**
 * Bearer token，取值优先级：
 * 1. URL query（父页面 docContext 透传，跨域部署也能用）
 * 2. 同源 localStorage 的 'user-token'（chat-list 的 getLocalStore 会 JSON.parse，
 *    所以存的是 JSON 字符串——带引号，必须 parse 还原，否则 Bearer 头非法导致 401）
 */
function getAccessToken(): string {
    if (QUERY_TOKEN) return QUERY_TOKEN;
    try {
        const raw = window.localStorage.getItem('user-token') || '';
        if (!raw) return '';
        try {
            const parsed = JSON.parse(raw);
            return typeof parsed === 'string' ? parsed : String(parsed ?? '');
        } catch (e) {
            return raw; // 非 JSON（旧版本直接存的明文）则原样使用
        }
    } catch (e) {
        return '';
    }
}

async function apiFetch(path: string, init?: RequestInit): Promise<any> {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(init?.headers as Record<string, string>),
    };
    const token = getAccessToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(path, { ...init, headers });
    if (res.status === 401) {
        throw new Error('UNAUTHORIZED');
    }
    const body = await res.json().catch(() => null);
    if (!res.ok) {
        throw new Error(body?.message || `HTTP ${res.status}`);
    }
    return body;
}
function withShareToken(qs: URLSearchParams): void {
    if (SHARE_TOKEN) qs.set('shareToken', SHARE_TOKEN);
}

async function fetchPresence(sessionId: string, action: 'join' | 'heartbeat' | 'leave'): Promise<any[]> {
    const body: Record<string, unknown> = {
        projectId: PROJECT_ID,
        filePath: FILE_PATH,
        sessionId,
        action,
    };
    if (SHARE_TOKEN) body.shareToken = SHARE_TOKEN;
    const res = await apiFetch('/api/document/presence', {
        method: 'POST',
        body: JSON.stringify(body),
    });
    // 响应兼容 { editors: [...] } / { members: [...] } 两种形态
    const data = res?.data || {};
    return Array.isArray(data.members) ? data.members : Array.isArray(data.editors) ? data.editors : [];
}

interface ThreadMessage {
    seq: number;
    authorEmail: string;
    message: { id?: string; content?: string; text?: string; [k: string]: unknown };
    createdAt: number;
}

async function fetchMessages(sinceSeq: number): Promise<ThreadMessage[]> {
    const qs = new URLSearchParams({
        projectId: String(PROJECT_ID),
        filePath: FILE_PATH,
    });
    if (sinceSeq > 0) qs.set('sinceSeq', String(sinceSeq));
    else qs.set('tail', '50');
    withShareToken(qs);
    const res = await apiFetch(`/api/document/thread/messages?${qs.toString()}`);
    const data = res?.data || {};
    return Array.isArray(data.messages) ? data.messages : [];
}

async function sendMessage(sessionId: string, content: string): Promise<void> {
    const body: Record<string, unknown> = {
        projectId: PROJECT_ID,
        filePath: FILE_PATH,
        browserSessionId: sessionId,
        message: {
            id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            type: 'text',
            content,
        },
    };
    if (SHARE_TOKEN) body.shareToken = SHARE_TOKEN;
    await apiFetch('/api/document/thread/message', {
        method: 'POST',
        body: JSON.stringify(body),
    });
}

// ---------------------------------------------------------------------------
// UI
// ---------------------------------------------------------------------------

function shortName(email: string, name?: string | null): string {
    if (name) return name;
    const at = (email || '').indexOf('@');
    return at > 0 ? email.slice(0, at) : email || '?';
}

function formatTime(ts: number): string {
    try {
        return new Date(ts).toLocaleTimeString(IS_ZH ? 'zh-CN' : 'en-US', {
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch (e) {
        return '';
    }
}

interface Member {
    email: string;
    name?: string | null;
    online?: boolean;
}

const CollabPanel: React.FC = () => {
    const sessionIdRef = useRef<string>('');
    if (!sessionIdRef.current) {
        try {
            sessionIdRef.current =
                sessionStorage.getItem('sally-collab-session') ||
                `p-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
            sessionStorage.setItem('sally-collab-session', sessionIdRef.current);
        } catch (e) {
            sessionIdRef.current = `p-${Date.now()}-fallback`;
        }
    }
    const sessionId = sessionIdRef.current;

    const [members, setMembers] = useState<Member[]>([]);
    const [messages, setMessages] = useState<ThreadMessage[]>([]);
    const [input, setInput] = useState('');
    const [error, setError] = useState<string>('');
    const [sending, setSending] = useState(false);
    const listRef = useRef<HTMLDivElement | null>(null);
    const lastSeqRef = useRef(0);
    const errorRef = useRef<string>('');
    errorRef.current = error;

    const scrollToEnd = useCallback(() => {
        requestAnimationFrame(() => {
            const el = listRef.current;
            if (el) el.scrollTop = el.scrollHeight;
        });
    }, []);

    // 轮询：presence（15s）+ 消息增量（3s）。失败静默保留旧数据，401/403 显示横幅。
    useEffect(() => {
        if (!Number.isFinite(PROJECT_ID) || !FILE_PATH) {
            setError('Missing document context');
            return;
        }
        let stopped = false;

        const runPresence = async () => {
            try {
                const list = await fetchPresence(sessionId, 'join');
                if (!stopped) setMembers(list);
            } catch (e: any) {
                if (!stopped) setError(String(e?.message || e));
            }
        };

        const runMessages = async () => {
            try {
                const list = await fetchMessages(lastSeqRef.current);
                if (stopped) return;
                if (list.length > 0) {
                    setMessages((prev) => {
                        const seen = new Set(prev.map((m) => m.seq));
                        const merged = [...prev, ...list.filter((m) => !seen.has(m.seq))];
                        merged.sort((a, b) => a.seq - b.seq);
                        return merged;
                    });
                    const maxSeq = list.reduce((acc, m) => Math.max(acc, Number(m.seq) || 0), 0);
                    if (maxSeq > lastSeqRef.current) lastSeqRef.current = maxSeq;
                    scrollToEnd();
                }
                setError('');
            } catch (e: any) {
                const msg = String(e?.message || e);
                if (!stopped) {
                    if (msg === 'UNAUTHORIZED') setError(STR.notAuthenticated);
                    else if (!errorRef.current) setError(`${STR.loadFailed}: ${msg}`);
                }
            }
        };

        runPresence();
        runMessages();
        const presenceTimer = window.setInterval(async () => {
            try {
                const list = await fetchPresence(sessionId, 'heartbeat');
                if (!stopped) setMembers(list);
            } catch (e) {
                // 心跳失败不置错误横幅（轮询消息已报错）
            }
        }, 15000);
        const msgTimer = window.setInterval(runMessages, 3000);

        const onUnload = () => {
            // 离开房间（best-effort，页面卸载时无法 await）
            try {
                void fetchPresence(sessionId, 'leave');
            } catch (e) { /* ignore */ }
        };
        window.addEventListener('pagehide', onUnload);

        return () => {
            stopped = true;
            window.clearInterval(presenceTimer);
            window.clearInterval(msgTimer);
            window.removeEventListener('pagehide', onUnload);
            void fetchPresence(sessionId, 'leave').catch(() => undefined);
        };
    }, [sessionId, scrollToEnd]);

    const onlineMembers = useMemo(
        () => members.filter((m) => m.online !== false),
        [members]
    );

    const handleSend = useCallback(async () => {
        const text = input.trim();
        if (!text || sending) return;
        setSending(true);
        setInput('');
        try {
            await sendMessage(sessionId, text);
            // 立即拉一次增量（不等 3s 轮询），保证发送者马上看到自己的消息
            const list = await fetchMessages(lastSeqRef.current);
            if (list.length > 0) {
                setMessages((prev) => {
                    const seen = new Set(prev.map((m) => m.seq));
                    return [...prev, ...list.filter((m) => !seen.has(m.seq))]
                        .sort((a, b) => a.seq - b.seq);
                });
                const maxSeq = list.reduce((acc, m) => Math.max(acc, Number(m.seq) || 0), 0);
                if (maxSeq > lastSeqRef.current) lastSeqRef.current = maxSeq;
                scrollToEnd();
            }
        } catch (e: any) {
            setInput(text); // 发送失败恢复输入内容
            setError(String(e?.message || e));
        } finally {
            setSending(false);
        }
    }, [input, sending, sessionId, scrollToEnd]);

    const banner = error ? (
        <div
            style={{
                padding: '6px 12px',
                fontSize: 12,
                lineHeight: 1.5,
                background: error === STR.collabDisabled ? '#fff7e6' : '#fff1f0',
                color: error === STR.collabDisabled ? '#ad6800' : '#cf1322',
                borderBottom: '1px solid rgba(0,0,0,0.06)',
            }}
        >
            {error}
        </div>
    ) : null;

    return (
        <div
            style={{
                height: '100vh',
                display: 'flex',
                flexDirection: 'column',
                background: '#fff',
                fontFamily:
                    "-apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif",
                fontSize: 13,
            }}
        >
            {/* 头部：标题 + 在线协作者 */}
            <div
                style={{
                    padding: '10px 12px 8px',
                    borderBottom: '1px solid rgba(0,0,0,0.08)',
                    flexShrink: 0,
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 600, fontSize: 14 }}>{STR.title}</span>
                    <span style={{ color: '#888', fontSize: 12 }}>
                        {onlineMembers.length} {STR.online}
                    </span>
                </div>
                <div
                    style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 6,
                        marginTop: 6,
                    }}
                >
                    {onlineMembers.length === 0 ? (
                        <span style={{ color: '#aaa', fontSize: 12 }}>{STR.emptyRoom}</span>
                    ) : (
                        onlineMembers.map((m) => (
                            <span
                                key={m.email}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    padding: '2px 8px',
                                    borderRadius: 999,
                                    background: 'rgba(22,119,255,0.08)',
                                    color: '#1677ff',
                                    fontSize: 12,
                                    maxWidth: 180,
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                }}
                                title={m.email}
                            >
                                <span
                                    style={{
                                        width: 6,
                                        height: 6,
                                        borderRadius: 3,
                                        background: '#52c41a',
                                        flexShrink: 0,
                                    }}
                                />
                                {shortName(m.email, m.name)}
                            </span>
                        ))
                    )}
                </div>
            </div>

            {banner}

            {/* 消息列表 */}
            <div
                ref={listRef}
                style={{
                    flex: 1,
                    overflowY: 'auto',
                    padding: '10px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                }}
            >
                {messages.length === 0 ? (
                    <div style={{ color: '#aaa', textAlign: 'center', marginTop: 40 }}>
                        {STR.empty}
                    </div>
                ) : (
                    messages.map((m) => (
                        <div key={m.seq} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            <div style={{ fontSize: 11, color: '#999' }}>
                                {shortName(m.authorEmail)}
                                <span style={{ marginLeft: 6 }}>{formatTime(m.createdAt)}</span>
                            </div>
                            <div
                                style={{
                                    alignSelf: 'flex-start',
                                    maxWidth: '92%',
                                    padding: '7px 10px',
                                    borderRadius: 8,
                                    background: '#f4f5f7',
                                    color: '#262626',
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'break-word',
                                    lineHeight: 1.5,
                                }}
                            >
                                {String(m.message?.content || m.message?.text || '')}
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* 输入区 */}
            <div
                style={{
                    borderTop: '1px solid rgba(0,0,0,0.08)',
                    padding: '8px 12px',
                    display: 'flex',
                    gap: 8,
                    alignItems: 'flex-end',
                    flexShrink: 0,
                }}
            >
                <textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            void handleSend();
                        }
                    }}
                    placeholder={STR.inputPlaceholder}
                    rows={2}
                    style={{
                        flex: 1,
                        resize: 'none',
                        border: '1px solid #d9d9d9',
                        borderRadius: 6,
                        padding: '6px 8px',
                        fontSize: 13,
                        lineHeight: 1.4,
                        outline: 'none',
                        fontFamily: 'inherit',
                    }}
                />
                <button
                    onClick={() => void handleSend()}
                    disabled={sending || !input.trim()}
                    style={{
                        padding: '6px 14px',
                        borderRadius: 6,
                        border: 'none',
                        background: sending || !input.trim() ? '#a8c7fa' : '#1677ff',
                        color: '#fff',
                        fontSize: 13,
                        cursor: sending || !input.trim() ? 'default' : 'pointer',
                        flexShrink: 0,
                    }}
                >
                    {STR.send}
                </button>
            </div>
        </div>
    );
};

// DS 面板窗口（PluginWindow type=panelRight）加载完会被 DS 当作插件窗口握手，
// 并调用 Asc.plugin.init()；未定义时会报 "plugin.init is not a function"。
// 面板本身不需要响应初始化事件，留空实现即可（alert.tsx 同样定义了 init）。
const Asc = (window as any).Asc;
if (Asc?.plugin) {
    Asc.plugin.init = function () { /* 面板无需初始化逻辑 */ };
}

// 挂载（模板 collab.html 由插件框架加载，重复执行前先清掉 loading 占位与旧节点是幂等的）
const rootEl = document.getElementById('root');
if (rootEl) {
    document.getElementById('loading')?.remove();
    createRoot(rootEl).render(<CollabPanel />);
}
