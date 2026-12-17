/**
 * Loopback HTTP bridge: Fastify agent-loop → Main WebContentsView.
 * @see desk-chat/docs/agent-embedded-browser.md
 */
const http = require('http');
const crypto = require('crypto');
const { WebContentsView } = require('electron');

const sessions = new Map();
/** One physical WebContentsView per main window; all sessionIds alias to it. */
let embeddedBrowserView = null;
const EMBEDDED_BROWSER_SINGLETON_KEY = '__sally_embedded_browser_singleton__';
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

/** Max wait for navigation to settle before navigate returns. */
const NAVIGATE_SETTLE_MS = 20000;
/** Before snapshot: wait for in-flight loads (cap). */
const SNAPSHOT_READY_MS = 8000;
/** Cap for executeJavaScript in snapshot (page script may still run in renderer). */
const SNAPSHOT_EXEC_MS = 18000;
/** When hidden with no tools/nav, load about:blank after this idle period. */
const BROWSER_IDLE_RECYCLE_MS = Number(process.env.SALLY_BROWSER_IDLE_MS) || 15 * 60 * 1000;

let idleRecycleTimer = null;

function isAllowedUrl(url) {
  return typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'));
}

function privateNavigationAllowed() {
  return process.env.SALLY_BROWSER_ALLOW_PRIVATE === '1';
}

function isPrivateOrLocalHost(hostname) {
  const h = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return false;
  if (h === 'localhost' || h.endsWith('.localhost')) return true;
  if (h === '0.0.0.0') return true;
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 127) return true;
    if (a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 0) return true;
  }
  if (h === '::1' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true;
  return false;
}

function assertNavigableUrl(url) {
  if (!isAllowedUrl(url)) throw new Error('Only http(s) URLs allowed');
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Invalid URL');
  }
  if (!privateNavigationAllowed() && isPrivateOrLocalHost(parsed.hostname)) {
    throw new Error(
      'Navigation to localhost or private network hosts is blocked (set SALLY_BROWSER_ALLOW_PRIVATE=1 for dev)',
    );
  }
  return parsed.href;
}

let activePartition = null;

function destroyEmbeddedBrowserView() {
  if (!embeddedBrowserView || !mainWindowRef || mainWindowRef.isDestroyed()) {
    embeddedBrowserView = null;
    sessions.clear();
    activePartition = null;
    return;
  }
  try {
    mainWindowRef.contentView.removeChildView(embeddedBrowserView.view);
  } catch {
    /* ignore */
  }
  try {
    embeddedBrowserView.webContents.close();
  } catch {
    /* ignore */
  }
  embeddedBrowserView = null;
  sessions.clear();
  activePartition = null;
}

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 3;
const ZOOM_STEP = 1.1;

function clampZoomFactor(factor) {
  const n = Number(factor);
  if (!Number.isFinite(n)) return 1;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(n * 100) / 100));
}

function applySessionZoom(entry, factor) {
  const zoomFactor = clampZoomFactor(factor);
  entry.zoomFactor = zoomFactor;
  entry.webContents.setZoomFactor(zoomFactor);
  return zoomFactor;
}

function getSessionZoom(entry) {
  try {
    const fromContents = entry.webContents.getZoomFactor();
    if (Number.isFinite(fromContents) && fromContents > 0) {
      entry.zoomFactor = clampZoomFactor(fromContents);
      return entry.zoomFactor;
    }
  } catch {
    /* ignore */
  }
  return clampZoomFactor(entry.zoomFactor ?? 1);
}

function pruneOrphanBrowserViews(keepEntry) {
  if (!mainWindowRef || mainWindowRef.isDestroyed() || !keepEntry) return;
  for (const [id, entry] of [...sessions]) {
    if (entry === keepEntry) continue;
    try {
      mainWindowRef.contentView.removeChildView(entry.view);
    } catch {
      /* ignore */
    }
    try {
      entry.webContents.close();
    } catch {
      /* ignore */
    }
    sessions.delete(id);
  }
}

function registerSessionAlias(sessionId, entry) {
  sessions.set(sessionId, entry);
  sessions.set(EMBEDDED_BROWSER_SINGLETON_KEY, entry);
}

function isAbortedLoadError(err) {
  const msg = String(err?.message || err);
  return msg.includes('ERR_ABORTED') || msg.includes('(-3)');
}

function waitForLoadSettle(webContents, timeoutMs = NAVIGATE_SETTLE_MS) {
  return new Promise((resolve) => {
    if (webContents.isDestroyed?.() || !webContents.isLoading()) {
      resolve();
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      webContents.removeListener('did-finish-load', finish);
      webContents.removeListener('did-stop-loading', finish);
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    webContents.once('did-finish-load', finish);
    webContents.once('did-stop-loading', finish);
  });
}

function sanitizePageTitle(title, url) {
  const t = String(title || '').trim();
  if (!t || /^ERR_/i.test(t) || t.includes('ERR_ABORTED') || t.includes('(-3)')) {
    try {
      return new URL(url).hostname || url;
    } catch {
      return url;
    }
  }
  return t;
}

/** Swallow ERR_ABORTED when a newer in-flight navigation superseded this loadURL. */
async function loadUrlResilient(webContents, url) {
  try {
    await webContents.loadURL(url);
  } catch (err) {
    if (!isAbortedLoadError(err)) throw err;
    if (webContents.isLoading()) return;
    const current = webContents.getURL();
    if (current && current !== 'about:blank' && !current.startsWith('chrome-error://')) return;
    throw err;
  }
  await waitForLoadSettle(webContents);
}

async function navigateWebContentsTo(webContents, url) {
  try {
    webContents.setBackgroundThrottling?.(false);
  } catch {
    /* ignore */
  }
  await loadUrlResilient(webContents, url);
  const finalUrl = webContents.getURL();
  return {
    url: finalUrl,
    title: sanitizePageTitle(webContents.getTitle(), finalUrl || url),
  };
}

function executeJavaScriptWithTimeout(webContents, code, timeoutMs) {
  if (webContents.isDestroyed?.()) {
    return Promise.reject(new Error('Browser view was destroyed'));
  }
  return Promise.race([
    webContents.executeJavaScript(code, true),
    new Promise((_, reject) => {
      setTimeout(
        () => reject(new Error(`snapshot timed out after ${timeoutMs}ms`)),
        timeoutMs,
      );
    }),
  ]);
}

async function recycleBrowserContents(entry) {
  if (!entry?.webContents || entry.webContents.isDestroyed?.()) return;
  try {
    entry.webContents.setBackgroundThrottling?.(true);
  } catch {
    /* ignore */
  }
  try {
    const url = entry.webContents.getURL();
    if (url && url !== 'about:blank' && !url.startsWith('chrome-error://')) {
      await loadUrlResilient(entry.webContents, 'about:blank');
    }
  } catch {
    try {
      entry.webContents.loadURL('about:blank');
    } catch {
      /* ignore */
    }
  }
}

function touchBrowserActivity(entry) {
  if (!entry) return;
  entry.lastActivityAt = Date.now();
  scheduleIdleRecycleCheck();
}

function scheduleIdleRecycleCheck() {
  if (idleRecycleTimer) clearTimeout(idleRecycleTimer);
  idleRecycleTimer = setTimeout(() => {
    void checkIdleRecycle();
  }, 60_000);
  idleRecycleTimer.unref?.();
}

async function checkIdleRecycle() {
  idleRecycleTimer = null;
  const entry = embeddedBrowserView;
  if (!entry || entry.webContents.isDestroyed?.()) return;
  if (entry.visible) {
    scheduleIdleRecycleCheck();
    return;
  }
  const last = entry.lastActivityAt || 0;
  if (Date.now() - last < BROWSER_IDLE_RECYCLE_MS) {
    scheduleIdleRecycleCheck();
    return;
  }
  await recycleBrowserContents(entry);
}

async function runInteractiveSnapshot(webContents) {
  await waitForLoadSettle(webContents, SNAPSHOT_READY_MS);
  return executeJavaScriptWithTimeout(webContents, INTERACTIVE_SNAPSHOT_JS, SNAPSHOT_EXEC_MS);
}

function attachNavigationNoiseHandlers(webContents) {
  if (!webContents || webContents._sallyNavNoise) return;
  webContents._sallyNavNoise = true;
  webContents.on('did-fail-load', (_event, errorCode, _desc, _validatedURL, isMainFrame) => {
    if (!isMainFrame) return;
    // Chromium: navigation aborted because another navigation replaced it.
    if (errorCode === -3) return;
  });
}

/** Keep `window.open` / `target="_blank"` in the embedded view so Agent snapshot sees the page. */
function attachInPlaceNavigation(webContents) {
  if (!webContents || webContents._sallyInPlaceNavigation) return;
  webContents._sallyInPlaceNavigation = true;
  attachNavigationNoiseHandlers(webContents);

  webContents.setWindowOpenHandler((details) => {
    const url = details?.url;
    setImmediate(() => {
      try {
        const target = assertNavigableUrl(url);
        void loadUrlResilient(webContents, target);
      } catch {
        /* ignore blocked URLs */
      }
    });
    return { action: 'deny' };
  });
}

function resolveSessionPartition(sessionId, options = {}) {
  if (options.partition) return options.partition;
  if (activePartition) return activePartition;
  const existing = sessions.get(sessionId) || sessions.get(EMBEDDED_BROWSER_SINGLETON_KEY);
  if (existing?.partition) return existing.partition;
  return 'persist:sally-embedded-browser';
}

function ensureSession(sessionId, options = {}) {
  const partition = resolveSessionPartition(sessionId, options);
  if (embeddedBrowserView && activePartition !== partition) {
    destroyEmbeddedBrowserView();
  }

  if (embeddedBrowserView) {
    attachInPlaceNavigation(embeddedBrowserView.webContents);
    registerSessionAlias(sessionId, embeddedBrowserView);
    pruneOrphanBrowserViews(embeddedBrowserView);
    return embeddedBrowserView;
  }

  const existing = sessions.get(sessionId) || sessions.get(EMBEDDED_BROWSER_SINGLETON_KEY);
  if (existing && activePartition === partition) {
    embeddedBrowserView = existing;
    attachInPlaceNavigation(existing.webContents);
    registerSessionAlias(sessionId, existing);
    pruneOrphanBrowserViews(existing);
    return existing;
  }

  const view = new WebContentsView({
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      partition,
    },
  });
  activePartition = partition;
  const entry = {
    view,
    webContents: view.webContents,
    visible: false,
    bounds: { x: 0, y: 0, width: 400, height: 300 },
    zoomFactor: 1,
    agentHandoffPaused: false,
    partition,
    lastActivityAt: Date.now(),
  };
  applySessionZoom(entry, 1);
  attachInPlaceNavigation(entry.webContents);
  embeddedBrowserView = entry;
  registerSessionAlias(sessionId, entry);
  touchBrowserActivity(entry);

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

function hideBrowserSession(sessionId, options = {}) {
  const entry = sessions.get(sessionId);
  if (!entry) return;
  entry.visible = false;
  entry.bounds.width = 0;
  entry.bounds.height = 0;
  syncViewBounds(entry);
  if (options.recycle) {
    touchBrowserActivity(entry);
    void recycleBrowserContents(entry);
  }
  scheduleIdleRecycleCheck();
}

function hideAllBrowserSessions() {
  for (const sessionId of sessions.keys()) {
    hideBrowserSession(sessionId);
  }
}

let mainUiNavigationHooked = false;

function hookMainUiNavigation(win) {
  if (!win?.webContents || mainUiNavigationHooked) return;
  mainUiNavigationHooked = true;
  win.webContents.on('did-start-navigation', (_event, _url, _isInPlace, isMainFrame) => {
    if (isMainFrame) hideAllBrowserSessions();
  });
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
    try {
      entry.webContents.setBackgroundThrottling?.(false);
    } catch {
      /* ignore */
    }
    syncViewBounds(entry);
    touchBrowserActivity(entry);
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
      const body = await readJson(req).catch(() => ({}));
      ensureSession(sessionId, { partition: body?.partition });
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'DELETE' && !action) {
      hideBrowserSession(sessionId, { recycle: true });
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'POST' && action === 'navigate') {
      const body = await readJson(req);
      let target;
      try {
        target = assertNavigableUrl(body.url);
      } catch (err) {
        sendJson(res, 400, { error: { code: 'invalid_url', message: err?.message || 'Invalid URL' } });
        return;
      }
      const entry = ensureSession(sessionId);
      if (body.agent === true) {
        entry.agentHandoffPaused = false;
      } else {
        entry.agentHandoffPaused = true;
      }
      revealSessionIfLaidOut(sessionId);
      const meta = await navigateWebContentsTo(entry.webContents, target);
      touchBrowserActivity(entry);
      sendJson(res, 200, {
        ok: true,
        url: meta.url,
        title: meta.title,
        hint: 'Open the project Browser source in the sidebar if the page is not visible yet.',
      });
      return;
    }

    if (req.method === 'POST' && action === 'snapshot') {
      const entry = ensureSession(sessionId);
      const wc = entry.webContents;
      touchBrowserActivity(entry);
      const title = wc.getTitle();
      const pageUrl = wc.getURL();
      let payload = { text: '', refs: [] };
      try {
        payload = await runInteractiveSnapshot(wc);
      } catch (err) {
        const message = err?.message || String(err);
        if (message.includes('timed out')) {
          sendJson(res, 504, {
            error: {
              code: 'snapshot_timeout',
              message: `${message}. Try browser_navigate again, wait for the page to settle, then snapshot.`,
            },
          });
          return;
        }
        payload = { text: `(snapshot failed: ${message})`, refs: [] };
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
      if (entry.agentHandoffPaused) {
        sendJson(res, 403, {
          error: {
            code: 'handoff',
            message:
              'Agent browser actions are paused (user handoff). Resume from the browser toolbar or end handoff before click/type.',
          },
        });
        return;
      }
      revealSessionIfLaidOut(sessionId);
      const result = await runPageAction(entry.webContents, body);
      if (result && result.ok === false) {
        sendJson(res, 400, { error: { code: 'act_failed', message: result.message || 'Action failed' } });
        return;
      }
      touchBrowserActivity(entry);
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
  hookMainUiNavigation(win);
  hideAllBrowserSessions();
  for (const [sessionId, entry] of sessions) {
    if (!win.isDestroyed()) {
      try {
        win.contentView.addChildView(entry.view);
      } catch {
        /* already attached */
      }
      syncViewBounds(entry);
    }
  }
}

function shutdownBridge() {
  const toRemove = embeddedBrowserView ? [embeddedBrowserView] : [...sessions.values()];
  for (const entry of toRemove) {
    try {
      if (mainWindowRef && !mainWindowRef.isDestroyed()) {
        mainWindowRef.contentView.removeChildView(entry.view);
      }
    } catch {
      /* ignore */
    }
    try {
      entry.webContents.close();
    } catch {
      /* ignore */
    }
  }
  sessions.clear();
  embeddedBrowserView = null;
  if (server) {
    server.close();
    server = null;
  }
}

async function navigateBrowserSession(sessionId, url, options = {}) {
  if (!sessionId) throw new Error('sessionId is required');
  const target = assertNavigableUrl(url);
  const entry = ensureSession(sessionId);
  if (options.userInitiated) {
    entry.agentHandoffPaused = true;
  }
  revealSessionIfLaidOut(sessionId);
  const meta = await navigateWebContentsTo(entry.webContents, target);
  touchBrowserActivity(entry);
  return {
    ok: true,
    url: meta.url,
    title: meta.title,
  };
}

function navigationStateForSession(sessionId) {
  const entry = sessions.get(sessionId);
  if (!entry || entry.webContents.isDestroyed?.()) {
    return {
      ok: true,
      url: '',
      title: '',
      loading: false,
      canGoBack: false,
      canGoForward: false,
    };
  }
  const wc = entry.webContents;
  const rawUrl = wc.getURL();
  return {
    ok: true,
    url: rawUrl && rawUrl !== 'about:blank' ? rawUrl : '',
    title: wc.getTitle(),
    loading: wc.isLoading(),
    canGoBack: wc.canGoBack(),
    canGoForward: wc.canGoForward(),
  };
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

  ipcMain.handle('browser:navigate', async (_event, payload) => {
    try {
      return await navigateBrowserSession(payload?.sessionId, payload?.url, { userInitiated: true });
    } catch (err) {
      return { ok: false, message: err?.message || String(err) };
    }
  });

  ipcMain.handle('browser:getNavigationState', async (_event, payload) => {
    const sessionId = payload?.sessionId;
    if (!sessionId) return { ok: false };
    return navigationStateForSession(sessionId);
  });

  ipcMain.handle('browser:goBack', async (_event, payload) => {
    const sessionId = payload?.sessionId;
    if (!sessionId) return { ok: false };
    const entry = sessions.get(sessionId) || ensureSession(sessionId);
    if (entry.webContents.canGoBack()) {
      entry.webContents.goBack();
      touchBrowserActivity(entry);
    }
    return navigationStateForSession(sessionId);
  });

  ipcMain.handle('browser:goForward', async (_event, payload) => {
    const sessionId = payload?.sessionId;
    if (!sessionId) return { ok: false };
    const entry = sessions.get(sessionId) || ensureSession(sessionId);
    if (entry.webContents.canGoForward()) {
      entry.webContents.goForward();
      touchBrowserActivity(entry);
    }
    return navigationStateForSession(sessionId);
  });

  ipcMain.handle('browser:reload', async (_event, payload) => {
    const sessionId = payload?.sessionId;
    if (!sessionId) return { ok: false };
    const entry = sessions.get(sessionId) || ensureSession(sessionId);
    entry.webContents.reload();
    touchBrowserActivity(entry);
    return navigationStateForSession(sessionId);
  });

  ipcMain.handle('browser:setHandoff', async (_event, payload) => {
    const sessionId = payload?.sessionId;
    if (!sessionId) return { ok: false, paused: false };
    const entry = ensureSession(sessionId);
    if (typeof payload?.paused === 'boolean') {
      entry.agentHandoffPaused = payload.paused;
    }
    return { ok: true, paused: Boolean(entry.agentHandoffPaused) };
  });

  ipcMain.handle('browser:getHandoff', async (_event, payload) => {
    const sessionId = payload?.sessionId;
    if (!sessionId) return { ok: false, paused: false };
    const entry = sessions.get(sessionId);
    return { ok: true, paused: Boolean(entry?.agentHandoffPaused) };
  });

  ipcMain.handle('browser:getZoom', async (_event, payload) => {
    const sessionId = payload?.sessionId;
    if (!sessionId) return { ok: false, zoomFactor: 1 };
    const entry = sessions.get(sessionId);
    if (!entry) return { ok: true, zoomFactor: 1 };
    return { ok: true, zoomFactor: getSessionZoom(entry) };
  });

  ipcMain.handle('browser:setZoom', async (_event, payload) => {
    const sessionId = payload?.sessionId;
    if (!sessionId) return { ok: false, zoomFactor: 1 };
    const entry = ensureSession(sessionId);
    let factor = getSessionZoom(entry);
    const action = payload?.action;
    if (action === 'in') factor = clampZoomFactor(factor * ZOOM_STEP);
    else if (action === 'out') factor = clampZoomFactor(factor / ZOOM_STEP);
    else if (action === 'reset') factor = 1;
    else if (typeof payload?.factor === 'number') factor = clampZoomFactor(payload.factor);
    else if (typeof payload?.delta === 'number') factor = clampZoomFactor(factor + payload.delta);
    return { ok: true, zoomFactor: applySessionZoom(entry, factor) };
  });

  ipcMain.on('browser:hide-all', () => {
    hideAllBrowserSessions();
  });

  ipcMain.handle('browser:hideAll', async () => {
    hideAllBrowserSessions();
    return { ok: true };
  });

  ipcMain.handle('browser:hideSession', async (_event, payload) => {
    const sessionId = payload?.sessionId;
    if (!sessionId) return { ok: false };
    hideBrowserSession(sessionId, { recycle: true });
    return { ok: true };
  });
}

module.exports = {
  initBrowserBridge,
  registerBrowserIpc,
  applyLayout,
  ensureSession,
  navigateBrowserSession,
  hideAllBrowserSessions,
  hideBrowserSession,
};