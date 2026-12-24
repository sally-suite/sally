/* eslint-disable no-console */
/**
 * In-plugin debug logger for OnlyOffice Desktop.
 *
 * OnlyOffice Desktop cannot open DevTools, so API/network failures (CORS,
 * self-signed cert, wrong SERVER_URL, etc.) are invisible after install.
 * This module captures console output, uncaught errors, unhandled rejections
 * and every fetch() result, and renders them into a collapsible floating
 * panel inside the plugin page itself.
 *
 * Enabled only when the page is loaded via file:// (desktop-installed plugin)
 * or with ?debug=1 in the URL — web/CDN builds are unaffected.
 */

type LogLevel = 'log' | 'warn' | 'error' | 'net';

interface LogEntry {
    time: string;
    level: LogLevel;
    text: string;
}

const MAX_ENTRIES = 300;

function isEnabled(): boolean {
    try {
        if (window.location.protocol === 'file:') {
            return true;
        }
        return new URLSearchParams(window.location.search).get('debug') === '1';
    } catch (e) {
        return false;
    }
}

if (isEnabled()) {
    const entries: LogEntry[] = [];
    let errorCount = 0;
    let warnCount = 0;

    const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    const fmtTime = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;

    const toText = (arg: any): string => {
        if (arg instanceof Error) {
            const stack = (arg.stack || '').split('\n').slice(1, 4).join('\n');
            return stack ? `${arg.message}\n${stack}` : arg.message;
        }
        if (typeof arg === 'string') {
            return arg;
        }
        try {
            const json = JSON.stringify(arg, (_key, value) => (typeof value === 'function' ? '[Function]' : value));
            return json === undefined ? String(arg) : json.slice(0, 800);
        } catch (e) {
            return String(arg);
        }
    };

    const formatArgs = (args: any[]) => args.map(toText).join(' ');

    // ---- floating panel (plain DOM, no deps) ----
    const LEVEL_COLOR: Record<LogLevel, string> = {
        log: '#d1d5db',
        net: '#67e8f9',
        warn: '#fbbf24',
        error: '#f87171',
    };

    let boxEl: HTMLDivElement | null = null;
    let listEl: HTMLDivElement | null = null;
    let badgeEl: HTMLSpanElement | null = null;
    let openState = false;

    const metaText = () => {
        const serverUrl = (window as any).SERVER_URL;
        const href = window.location.href.length > 200 ? `${window.location.href.slice(0, 200)}...` : window.location.href;
        return `SERVER_URL: ${serverUrl}\nhref: ${href}`;
    };

    function appendRow(entry: LogEntry) {
        if (!listEl) {
            return;
        }
        const row = document.createElement('div');
        row.style.color = LEVEL_COLOR[entry.level];
        row.textContent = `${entry.time} [${entry.level}] ${entry.text}`;
        listEl.appendChild(row);
        while (listEl.childNodes.length > MAX_ENTRIES) {
            listEl.removeChild(listEl.firstChild as ChildNode);
        }
        if (openState) {
            listEl.scrollTop = listEl.scrollHeight;
        }
    }

    function updateBadge() {
        if (!badgeEl) {
            return;
        }
        const count = errorCount || warnCount;
        if (!count) {
            badgeEl.style.display = 'none';
            return;
        }
        badgeEl.style.display = 'block';
        badgeEl.style.background = errorCount ? '#ef4444' : '#f59e0b';
        badgeEl.textContent = count > 99 ? '99+' : `${count}`;
    }

    function setOpen(open: boolean) {
        openState = open;
        if (boxEl) {
            boxEl.style.display = open ? 'flex' : 'none';
            if (open) {
                listEl.scrollTop = listEl.scrollHeight;
            }
        }
    }

    function clearLogs() {
        entries.length = 0;
        errorCount = 0;
        warnCount = 0;
        if (listEl) {
            listEl.textContent = '';
        }
        updateBadge();
    }

    function fallbackCopy(text: string, done: () => void) {
        try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.cssText = 'position:fixed;left:-9999px;top:0;';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            done();
        } catch (e) {
            // clipboard unavailable — ignore
        }
    }

    function copyLogs() {
        const text = `${metaText()}\n\n${entries.map((e) => `${e.time} [${e.level}] ${e.text}`).join('\n')}`;
        const done = () => push('log', 'logs copied to clipboard');
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
        } else {
            fallbackCopy(text, done);
        }
    }

    function push(level: LogLevel, text: string) {
        const entry: LogEntry = { time: fmtTime(new Date()), level, text: text.slice(0, 2000) };
        entries.push(entry);
        if (entries.length > MAX_ENTRIES) {
            entries.shift();
        }
        if (level === 'error') {
            errorCount += 1;
        }
        if (level === 'warn') {
            warnCount += 1;
        }
        updateBadge();
        appendRow(entry);
    }

    function buildUi() {
        const wrap = document.createElement('div');
        wrap.style.cssText = [
            'position:fixed', 'right:12px', 'bottom:12px', 'z-index:2147483647',
            'font-family:Menlo,Consolas,monospace', 'font-size:11px', 'line-height:1.5',
            'color:#e5e7eb', 'text-align:left',
        ].join(';');

        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.textContent = 'LOG';
        toggle.style.cssText = [
            'width:44px', 'height:44px', 'border-radius:50%', 'border:none', 'cursor:pointer',
            'background:rgba(17,24,39,.92)', 'color:#fff', 'font:700 12px Menlo,Consolas,monospace',
            'box-shadow:0 2px 8px rgba(0,0,0,.35)', 'position:relative', 'display:block', 'float:right',
        ].join(';');
        toggle.addEventListener('click', () => setOpen(!openState));

        const badge = document.createElement('span');
        badge.style.cssText = [
            'position:absolute', 'top:-4px', 'right:-4px', 'min-width:16px', 'height:16px',
            'border-radius:8px', 'color:#fff', 'font:700 10px/16px Menlo,Consolas,monospace',
            'padding:0 4px', 'display:none', 'text-align:center',
        ].join(';');
        toggle.appendChild(badge);

        const box = document.createElement('div');
        box.style.cssText = [
            'display:none', 'flex-direction:column', 'width:min(420px,calc(100vw - 24px))', 'height:min(45vh,340px)',
            'background:rgba(17,24,39,.96)', 'border-radius:8px', 'overflow:hidden',
            'box-shadow:0 4px 16px rgba(0,0,0,.45)', 'margin-bottom:8px', 'float:right',
        ].join(';');

        const head = document.createElement('div');
        head.style.cssText = 'padding:6px 8px;background:rgba(255,255,255,.06);display:flex;align-items:center;gap:6px;flex:none;';
        const title = document.createElement('span');
        title.textContent = 'Debug Log';
        title.style.cssText = 'font-weight:700;flex:1;';
        const mkBtn = (label: string, onClick: () => void) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = label;
            btn.style.cssText = 'background:rgba(255,255,255,.12);border:none;border-radius:4px;color:#e5e7eb;font:11px Menlo,Consolas,monospace;padding:2px 8px;cursor:pointer;';
            btn.addEventListener('click', onClick);
            return btn;
        };
        head.appendChild(title);
        head.appendChild(mkBtn('copy', copyLogs));
        head.appendChild(mkBtn('clear', clearLogs));
        head.appendChild(mkBtn('hide', () => setOpen(false)));

        const meta = document.createElement('div');
        meta.style.cssText = [
            'padding:4px 8px', 'color:#9ca3af', 'white-space:pre-wrap', 'word-break:break-all',
            'border-bottom:1px solid rgba(255,255,255,.08)', 'max-height:60px', 'overflow:auto', 'flex:none',
        ].join(';');
        meta.textContent = metaText();

        const list = document.createElement('div');
        list.style.cssText = [
            'margin:0', 'padding:6px 8px', 'overflow:auto', 'flex:1 1 auto', 'min-height:0',
            'white-space:pre-wrap', 'word-break:break-all', 'font:11px/1.5 Menlo,Consolas,monospace',
        ].join(';');

        box.appendChild(head);
        box.appendChild(meta);
        box.appendChild(list);

        wrap.appendChild(box);
        wrap.appendChild(toggle);
        document.body.appendChild(wrap);

        boxEl = box;
        listEl = list;
        badgeEl = badge;
    }

    function mount() {
        if (document.body) {
            buildUi();
        } else {
            document.addEventListener('DOMContentLoaded', buildUi);
        }
    }

    // ---- capture console ----
    const originalConsole = {
        log: console.log.bind(console),
        warn: console.warn.bind(console),
        error: console.error.bind(console),
    };
    console.log = (...args: any[]) => {
        push('log', formatArgs(args));
        originalConsole.log(...args);
    };
    console.warn = (...args: any[]) => {
        push('warn', formatArgs(args));
        originalConsole.warn(...args);
    };
    console.error = (...args: any[]) => {
        push('error', formatArgs(args));
        originalConsole.error(...args);
    };

    // ---- capture uncaught errors / unhandled rejections ----
    // addEventListener so existing handlers are not clobbered
    window.addEventListener('error', (event) => {
        const msg = event.message || (event.error ? toText(event.error) : 'unknown error');
        const at = event.filename ? ` @ ${event.filename}:${event.lineno}:${event.colno}` : '';
        push('error', `[uncaught] ${msg}${at}`);
    });
    window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
        push('error', `[unhandled rejection] ${toText(event.reason)}`);
    });

    // ---- capture every fetch: URL, status, duration; CORS/cert/network failures land here ----
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        const method = ((init && init.method) || (input instanceof Request ? input.method : 'GET') || 'GET').toUpperCase();
        const startedAt = Date.now();
        try {
            const response = await originalFetch(input, init);
            push(response.ok ? 'net' : 'warn', `${method} ${url} -> ${response.status} (${Date.now() - startedAt}ms)`);
            return response;
        } catch (e) {
            push('error', `${method} ${url} -> FAILED (${toText(e)}) after ${Date.now() - startedAt}ms`);
            throw e;
        }
    };

    mount();
}
