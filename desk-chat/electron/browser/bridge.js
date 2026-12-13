/**
 * Loopback HTTP bridge: Fastify agent-loop → Main WebContentsView (Phase 0).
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
    view.setBounds(entry.bounds);
    view.setVisible(entry.visible);
  }

  return entry;
}

function applyLayout(sessionId, layout) {
  const entry = sessions.get(sessionId);
  if (!entry || !mainWindowRef || mainWindowRef.isDestroyed()) return;
  if (layout && typeof layout === 'object') {
    if (typeof layout.visible === 'boolean') entry.visible = layout.visible;
    if (typeof layout.x === 'number') entry.bounds.x = layout.x;
    if (typeof layout.y === 'number') entry.bounds.y = layout.y;
    if (typeof layout.width === 'number') entry.bounds.width = Math.max(0, layout.width);
    if (typeof layout.height === 'number') entry.bounds.height = Math.max(0, layout.height);
  }
  entry.view.setBounds(entry.bounds);
  entry.view.setVisible(entry.visible && entry.bounds.width > 0 && entry.bounds.height > 0);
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
  // /v1/sessions/:sessionId[/action]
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
      await entry.webContents.loadURL(target);
      sendJson(res, 200, { ok: true, url: entry.webContents.getURL(), title: entry.webContents.getTitle() });
      return;
    }

    if (req.method === 'POST' && action === 'snapshot') {
      const entry = ensureSession(sessionId);
      const wc = entry.webContents;
      const title = wc.getTitle();
      const pageUrl = wc.getURL();
      let text = '';
      try {
        text = await wc.executeJavaScript(
          `(() => { const t = document.body?.innerText ?? ''; return t.slice(0, 8000); })()`,
          true,
        );
      } catch (err) {
        text = `(snapshot text unavailable: ${err?.message || err})`;
      }
      sendJson(res, 200, {
        format: 'text',
        url: pageUrl,
        title,
        text,
      });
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

/**
 * @returns {{ port: number, token: string, baseUrl: string, attachWindow: Function, shutdown: Function }}
 */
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
  ipcMain.handle('browser:setLayout', async (_event, payload) => {
    const sessionId = payload?.sessionId;
    if (!sessionId) return { ok: false };
    ensureSession(sessionId);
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