/**
 * Loopback HTTP bridge: Fastify agent-loop → Main WebContentsView.
 * @see desk-chat/docs/agent-embedded-browser.md
 */
const http = require('http');
const crypto = require('crypto');
const { WebContentsView } = require('electron');

const sessions = new Map();
let mainWindowRef = null;
let server = null;
let bridgeToken = '';
let bridgePort = 0;

const INTERACTIVE_SNAPSHOT_JS = `(() => {
  const refs = [];
  let i = 0;
  const sel = 'a, button, input, textarea, select, [role="button"], [onclick]';
  for (const el of document.querySelectorAll(sel)) {
    if (el.offsetParent === null && el.tagName !== 'INPUT') continue;
    const ref = 'e' + (++i);
    el.setAttribute('data-sally-ref', ref);
    const label = (el.innerText || el.value || el.getAttribute('aria-label') || el.placeholder || el.name || el.id || el.tagName || '').toString().trim().slice(0, 120);
    refs.push({ ref, tag: el.tagName.toLowerCase(), label });
    if (refs.length >= 80) break;
  }
  const text = (document.body?.innerText ?? '').slice(0, 8000);
  return { text, refs };
})()`;

function isAllowedUrl(url) {
  return typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'));
}

function ensureSession(sessionId) {
  let entry = sessions.get(sessionId);
  if (entry) return entry;

  const view = new WebContentsView({
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });
  entry = {
    view,
    webContents: view.webContents,
    visible: false,
    bounds: { x: 0, y: 0, width: 400, height: 300 },
  };
  sessions.set(sessionId, entry);

  if (mainWindowRef && !mainWindowRef.isDestroyed()) {
    mainWindowRef.contentView.addChildView(view);
    syncViewBounds(entry);
  }

  return entry;
}

function syncViewBounds(entry) {
  if (!entry?.view) return;
  entry.view.setBounds(entry.bounds);
  const show = entry.visible && entry.bounds.width > 8 && entry.bounds.height > 8;
  entry.view.setVisible(show);
}

function applyLayout(sessionId, layout) {
  const entry = sessions.get(sessionId);
  if (!entry) return;
  if (layout && typeof layout === 'object') {
    if (typeof layout.visible === 'boolean') entry.visible = layout.visible;
    if (typeof layout.x === 'number') entry.bounds.x = Math.round(layout.x);
    if (typeof layout.y === 'number') entry.bounds.y = Math.round(layout.y);
    if (typeof layout.width === 'number') entry.bounds.width = Math.max(0, Math.round(layout.width));
    if (typeof layout.height === 'number') entry.bounds.height = Math.max(0, Math.round(layout.height));
  }
  syncViewBounds(entry);
}

function revealSessionIfLaidOut(sessionId) {
  const entry = sessions.get(sessionId);
  if (!entry) return;
  if (entry.bounds.width > 8 && entry.bounds.height > 8) {
    entry.visible = true;
    syncViewBounds(entry);
  }
}

async function runPageAction(webContents, body) {
  const action = body?.action;
  const ref = body?.ref;
  const text = body?.text;
  const key = body?.key;

  if (action === 'click') {
    if (!ref) throw new Error('ref is required for click');
    return webContents.executeJavaScript(
      `(() => {
        const el = document.querySelector('[data-sally-ref="${String(ref).replace(/"/g, '')}"]');
        if (!el) return { ok: false, message: 'Element not found; run browser_snapshot first.' };
        el.click();
        return { ok: true };
      })()`,
      true,
    );
  }

  if (action === 'fill' || action === 'type') {
    if (!ref) throw new Error('ref is required for fill');
    const safeText = JSON.stringify(text ?? '');
    return webContents.executeJavaScript(
      `(() => {
        const el = document.querySelector('[data-sally-ref="${String(ref).replace(/"/g, '')}"]');
        if (!el) return { ok: false, message: 'Element not found; run browser_snapshot first.' };
        el.focus();
        if ('value' in el) {
          el.value = ${safeText};
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        } else {
          el.textContent = ${safeText};
        }
        return { ok: true };
      })()`,
      true,
    );
  }

  if (action === 'press') {
    const safeKey = JSON.stringify(key ?? 'Enter');
    return webContents.executeJavaScript(
      `(() => {
        const target = document.activeElement || document.body;
        target.dispatchEvent(new KeyboardEvent('keydown', { key: ${safeKey}, bubbles: true }));
        target.dispatchEvent(new KeyboardEvent('keyup', { key: ${safeKey}, bubbles: true }));
        return { ok: true };
      })()`,
      true,
    );
  }

  throw new Error(`Unknown action: ${action}`);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, code, body) {
  const payload = JSON.stringify(body);
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(payload);
}

function authorize(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  return token && token === bridgeToken;
}

async function handleRequest(req, res) {
  if (!authorize(req)) {
    sendJson(res, 401, { error: { code: 'unauthorized', message: 'Invalid token' } });
    return;
  }

  const url = new URL(req.url, 'http://127.0.0.1');
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts[0] !== 'v1' || parts[1] !== 'sessions' || !parts[2]) {
    sendJson(res, 404, { error: { code: 'not_found', message: 'Unknown route' } });
    return;
  }

  const sessionId = decodeURIComponent(parts[2]);
  const action = parts[3] || null;

  try {
    if (req.method === 'GET' && !action) {
      const entry = sessions.get(sessionId);
      if (!entry) {
        sendJson(res, 404, { error: { code: 'no_session', message: 'Session not found' } });
        return;
      }
      const wc = entry.webContents;
      sendJson(res, 200, {
        url: wc.getURL(),
        title: wc.getTitle(),
        loading: wc.isLoading(),
        visible: entry.visible,
      });
      return;
    }

    if (req.method === 'PUT' && !action) {
      ensureSession(sessionId);
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'DELETE' && !action) {
      const entry = sessions.get(sessionId);
      if (entry && mainWindowRef && !mainWindowRef.isDestroyed()) {
        try {
          mainWindowRef.contentView.removeChildView(entry.view);
        } catch {
          /* already removed */
        }
      }
      sessions.delete(sessionId);
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'POST' && action === 'navigate') {
      const body = await readJson(req);
      const target = body.url;
      if (!isAllowedUrl(target)) {
        sendJson(res, 400, { error: { code: 'invalid_url', message: 'Only http(s) URLs allowed' } });
        return;
      }
      const entry = ensureSession(sessionId);
      revealSessionIfLaidOut(sessionId);
      await entry.webContents.loadURL(target);
      sendJson(res, 200, {
        ok: true,
        url: entry.webContents.getURL(),
        title: entry.webContents.getTitle(),
        hint: 'Open the project Browser source in the sidebar if the page is not visible yet.',
      });
      return;
    }

    if (req.method === 'POST' && action === 'snapshot') {
      const entry = ensureSession(sessionId);
      const wc = entry.webContents;
      const title = wc.getTitle();
      const pageUrl = wc.getURL();
      let payload = { text: '', refs: [] };
      try {
        payload = await wc.executeJavaScript(INTERACTIVE_SNAPSHOT_JS, true);
      } catch (err) {
        payload = { text: `(snapshot failed: ${err?.message || err})`, refs: [] };
      }
      sendJson(res, 200, {
        format: 'text+refs',
        url: pageUrl,
        title,
        text: payload.text || '',
        refs: payload.refs || [],
      });
      return;
    }

    if (req.method === 'POST' && action === 'act') {
      const body = await readJson(req);
      const entry = ensureSession(sessionId);
      revealSessionIfLaidOut(sessionId);
      const result = await runPageAction(entry.webContents, body);
      if (result && result.ok === false) {
        sendJson(res, 400, { error: { code: 'act_failed', message: result.message || 'Action failed' } });
        return;
      }
      sendJson(res, 200, { ok: true, result });
      return;
    }

    sendJson(res, 404, { error: { code: 'not_found', message: 'Unknown action' } });
  } catch (err) {
    sendJson(res, 500, { error: { code: 'internal', message: String(err?.message || err) } });
  }
}

function findAvailablePort(preferredPort) {
  const net = require('net');
  return new Promise((resolve, reject) => {
    const tryListen = (port, fallback) => {
      const s = net.createServer();
      s.unref();
      s.on('error', (e) => {
        if (fallback && e.code === 'EADDRINUSE') tryListen(0, false);
        else reject(e);
      });
      s.listen(port, '127.0.0.1', () => {
        const picked = s.address().port;
        s.close(() => resolve(picked));
      });
    };
    tryListen(preferredPort, true);
  });
}

async function initBrowserBridge(options = {}) {
  if (server) {
    return {
      port: bridgePort,
      token: bridgeToken,
      baseUrl: `http://127.0.0.1:${bridgePort}`,
      attachWindow: attachMainWindow,
      shutdown: shutdownBridge,
    };
  }

  bridgeToken = crypto.randomBytes(24).toString('hex');
  const preferred = Number(options.preferredPort) || 39217;
  bridgePort = await findAvailablePort(preferred);

  server = http.createServer((req, res) => {
    void handleRequest(req, res);
  });

  await new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(bridgePort, '127.0.0.1', resolve);
  });

  console.log(`[browser-bridge] listening on 127.0.0.1:${bridgePort}`);

  return {
    port: bridgePort,
    token: bridgeToken,
    baseUrl: `http://127.0.0.1:${bridgePort}`,
    attachWindow: attachMainWindow,
    shutdown: shutdownBridge,
  };
}

function attachMainWindow(win) {
  mainWindowRef = win;
  for (const [sessionId, entry] of sessions) {
    if (!win.isDestroyed()) {
      win.contentView.addChildView(entry.view);
      applyLayout(sessionId, { ...entry.bounds, visible: entry.visible });
    }
  }
}

function shutdownBridge() {
  for (const [, entry] of sessions) {
    try {
      if (mainWindowRef && !mainWindowRef.isDestroyed()) {
        mainWindowRef.contentView.removeChildView(entry.view);
      }
    } catch {
      /* ignore */
    }
  }
  sessions.clear();
  if (server) {
    server.close();
    server = null;
  }
}

function registerBrowserIpc(ipcMain) {
  ipcMain.handle('browser:setLayout', async (event, payload) => {
    const sessionId = payload?.sessionId;
    if (!sessionId) return { ok: false };
    ensureSession(sessionId);
    // Renderer rects are viewport-relative; Sally desk fills the window content area.
    applyLayout(sessionId, payload);
    return { ok: true };
  });
}

module.exports = {
  initBrowserBridge,
  registerBrowserIpc,
  applyLayout,
  ensureSession,
};