import { FastifyInstance, FastifyRequest } from 'fastify';
import fs from 'fs/promises';
import path from 'path';
import axios from 'axios';
import {
  resolveProjectRootForUser,
  resolveSandboxPath,
} from '../utils/sandbox';
import {
  assertDocumentFileCapabilities,
  resolveDocumentSandboxRoot,
  resolveDocumentStorageOwnerEmail,
} from '../service/document-share';
import { validateRealPathWithinProject } from '../utils/file-utils';
import {
  buildDocumentKey,
  isOnlyOfficeEditable,
  onlyOfficeDocumentType,
  onlyOfficeMimeType,
} from '../utils/onlyoffice-doc';
import {
  issueOnlyOfficeFileToken,
  peekOnlyOfficeFileToken,
} from '../service/onlyoffice-tokens';
import { signOnlyOfficePayload, verifyOnlyOfficeToken } from '../utils/onlyoffice-jwt';
import {
  getOnlyOfficeConfig,
  type OnlyOfficeRuntimeConfig,
} from '../utils/onlyoffice-config';
import { getDocChatPluginGuid } from './onlyoffice-addin';

/**
 * Base URL for Sally app → Document Server (callback save download).
 * DS returns cache URLs on its public host (e.g. localhost:8000); inside the app container
 * that must be the compose service (http://onlyoffice), not localhost.
 */
function rewriteOnlyOfficeDownloadUrl(
  downloadUrl: string,
  cfg: OnlyOfficeRuntimeConfig
): string {
  const internalBase = cfg.dsInternalUrl;
  const publicBase = cfg.publicUrl;
  if (internalBase === publicBase) return downloadUrl;
  try {
    const target = new URL(downloadUrl);
    const pub = new URL(publicBase);
    const pubPort = pub.port || (pub.protocol === 'https:' ? '443' : '80');
    const targetPort = target.port || (target.protocol === 'https:' ? '443' : '80');
    const matchesPublic =
      target.hostname === pub.hostname && targetPort === pubPort;
    const matchesLocalAlias =
      (target.hostname === 'localhost' || target.hostname === '127.0.0.1') &&
      (pub.hostname === 'localhost' || pub.hostname === '127.0.0.1');
    if (!matchesPublic && !matchesLocalAlias) return downloadUrl;
    const internal = new URL(internalBase);
    target.protocol = internal.protocol;
    target.hostname = internal.hostname;
    target.port = internal.port;
    return target.toString();
  } catch {
    return downloadUrl;
  }
}

/** Same-origin public base of this app as seen by the browser (for plugin autostart URLs). */
function requestPublicBase(request: FastifyRequest): string {
  const proto =
    (request.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim() ||
    request.protocol;
  const host =
    (request.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() ||
    (request.headers.host as string | undefined) ||
    '';
  return `${proto}://${host}`;
}

/**
 * Secret shared with OnlyOffice Document Server (JWT_SECRET in documentserver container).
 * Resolved via the admin-config layer (DB → env fallback).
 */
function wrapConfigIfNeeded(
  config: Record<string, unknown>,
  cfg: OnlyOfficeRuntimeConfig
): Record<string, unknown> {
  if (!cfg.jwtEnabled || !cfg.jwtSecret) return config;
  // OnlyOffice convention: sign the entire editor config and attach it as
  // `token` on the SAME object. The browser still needs the plain config
  // (document / editorConfig) to render the editor — returning only the
  // token yields an empty editor that hangs on the skeleton loader.
  return { ...config, token: signOnlyOfficePayload(config, cfg.jwtSecret) };
}

function onlyOfficeDebugEnabled(): boolean {
  return process.env.ONLYOFFICE_DEBUG === '1' || process.env.ONLYOFFICE_DEBUG === 'true';
}

function ooLog(
  request: FastifyRequest,
  level: 'info' | 'warn' | 'error',
  fields: Record<string, unknown>,
  message: string,
) {
  request.log[level](fields, message);
  if (onlyOfficeDebugEnabled()) {
    // eslint-disable-next-line no-console
    console.log(`[onlyoffice] ${message}`, fields);
  }
}

function maskToken(token: string): string {
  if (!token) return '';
  if (token.length <= 12) return `${token.slice(0, 4)}…`;
  return `${token.slice(0, 8)}…${token.slice(-4)}`;
}

function parseCallbackBody(raw: unknown, secret: string): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') return {};
  const body = raw as Record<string, unknown>;
  if (secret && typeof body.token === 'string') {
    const decoded = verifyOnlyOfficeToken(body.token, secret);
    if (decoded) return decoded;
  }
  return body;
}

export async function onlyofficeEditorRoutes(fastify: FastifyInstance) {
  // POST /api/onlyoffice/session — create editor config (authenticated)
  fastify.post('/session', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId, filePath, mode = 'edit', shareToken, embed = 'workspace' } = request.body as {
      projectId?: number;
      filePath?: string;
      mode?: 'edit' | 'view';
      shareToken?: string;
      embed?: 'workspace' | 'preview';
    };
    if (projectId === undefined || projectId === null || !filePath) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    }
    if (!isOnlyOfficeEditable(filePath)) {
      return reply.code(400).send({ code: 400, data: null, message: 'File type is not supported for OnlyOffice editing' });
    }

    let root: string;
    let effectiveMode = mode;
    try {
      const caps = await assertDocumentFileCapabilities(
        Number(projectId),
        filePath,
        email,
        mode === 'edit' ? 'edit' : 'view',
        shareToken?.trim() || undefined,
      );
      if (mode === 'edit' && !caps.canEdit) {
        effectiveMode = 'view';
      }
      root = await resolveDocumentSandboxRoot(
        Number(projectId),
        email,
        shareToken?.trim() || undefined,
      );
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({
        code: err.statusCode || 500,
        data: null,
        message: err.message,
      });
    }

    const resolvedPath = resolveSandboxPath(root, filePath);
    const safePath = validateRealPathWithinProject(root, resolvedPath);
    const stat = await fs.stat(safePath);
    if (!stat.isFile()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Not a file' });
    }

    const documentKey = buildDocumentKey(Number(projectId), filePath, stat.mtimeMs);
    const sandboxOwnerEmail = await resolveDocumentStorageOwnerEmail(
      Number(projectId),
      email,
      shareToken?.trim() || undefined,
    );
    const downloadToken = issueOnlyOfficeFileToken({
      email,
      sandboxOwnerEmail,
      projectId: Number(projectId),
      filePath,
      documentKey,
    });

    const oo = await getOnlyOfficeConfig();
    const apiBase = oo.internalUrl;
    const fileUrl = `${apiBase}/api/onlyoffice/file/${downloadToken}`;
    const callbackUrl = `${apiBase}/api/onlyoffice/callback?token=${downloadToken}`;
    const fileName = path.basename(filePath);

    ooLog(
      request,
      'info',
      {
        projectId,
        filePath,
        fileName,
        documentKey,
        downloadToken: maskToken(downloadToken),
        documentUrl: fileUrl,
        callbackUrl,
        internalApiBase: apiBase,
        jwtSigned: oo.jwtEnabled && Boolean(oo.jwtSecret),
      },
      'session created — Document Server should GET documentUrl to fetch the file',
    );

    const isPreviewEmbed = embed === 'preview';
    if (isPreviewEmbed) {
      effectiveMode = 'view';
    }

    // Minimal chrome for side-panel preview (Sally toolbar owns share/edit/close).
    // Standard branding: leftMenu/toolbar/statusBar booleans; white-label also reads layout.*.
    const previewCustomization: Record<string, unknown> = {
      integrationMode: 'embed',
      compactHeader: true,
      compactToolbar: true,
      toolbar: false,
      toolbarNoTabs: true,
      toolbarHideFileName: true,
      leftMenu: false,
      rightMenu: false,
      statusBar: false,
      hideRightMenu: true,
      hideRulers: true,
      hideNotes: true,
      chat: false,
      comments: false,
      feedback: false,
      help: false,
      about: false,
      plugins: false,
      close: { visible: false },
      layout: {
        header: {
          editMode: false,
          save: false,
          user: false,
          users: false,
        },
        leftMenu: false,
        rightMenu: false,
        statusBar: false,
        toolbar: false,
      },
    };

    const workspaceCustomization = {
      forcesave: true,
    };

    // Enterprise DS does not license the Automation API, so the AI side-panel
    // talks to the editor through an autostart plugin (hosted by this app,
    // same-origin with the parent page). The plugin relays callCommand /
    // executeMethod to the parent page over postMessage (plugin bridge).
    // OnlyOffice protocol: `autostart` references the plugin by guid while
    // `pluginsData` carries the config.json URL the editor fetches it from.
    const docChatPluginGuid = oo.edition === 'enterprise' ? getDocChatPluginGuid() : null;
    const enterprisePlugins =
      docChatPluginGuid && !isPreviewEmbed
        ? {
            plugins: {
              autostart: [docChatPluginGuid],
              pluginsData: [
                `${requestPublicBase(request)}/only-chat/doc-chat/config.json`,
              ],
            },
          }
        : {};

    // Core config is JWT-signed when Document Server has JWT enabled.
    // width/height stay outside the token (OnlyOffice embedding convention).
    const editorConfig: Record<string, unknown> = {
      documentType: onlyOfficeDocumentType(filePath),
      document: {
        fileType: path.extname(fileName).replace(/^\./, ''),
        key: documentKey,
        title: fileName,
        url: fileUrl,
        permissions: {
          edit: !isPreviewEmbed && effectiveMode === 'edit',
          download: !isPreviewEmbed,
          print: !isPreviewEmbed,
          review: !isPreviewEmbed,
        },
      },
      editorConfig: {
        mode: effectiveMode,
        ...(isPreviewEmbed ? {} : { callbackUrl }),
        lang: 'zh-CN',
        user: {
          id: email,
          name: email.split('@')[0] || email,
        },
        customization: isPreviewEmbed ? previewCustomization : workspaceCustomization,
        ...enterprisePlugins,
      },
      type: isPreviewEmbed ? 'embedded' : 'desktop',
    };

    return {
      code: 0,
      data: {
        documentServerUrl: oo.publicUrl,
        edition: oo.edition,
        collaboration: oo.collaboration,
        config: wrapConfigIfNeeded(editorConfig, oo),
        width: '100%',
        height: '100%',
      },
      message: '',
    };
  });

  // GET /api/onlyoffice/file/:token — Document Server downloads source file (no JWT cookie)
  fastify.get('/file/:token', async (request, reply) => {
    const { token } = request.params as { token: string };
    const clientIp =
      (request.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || request.ip;
    const userAgent = request.headers['user-agent'] as string | undefined;

    ooLog(
      request,
      'info',
      {
        token: maskToken(token),
        clientIp,
        userAgent,
      },
      'GET /file/:token — download requested',
    );

    const payload = peekOnlyOfficeFileToken(token);
    if (!payload) {
      ooLog(
        request,
        'warn',
        { token: maskToken(token), clientIp },
        'GET /file/:token — invalid or expired token (404)',
      );
      return reply.code(404).send({ code: 404, data: null, message: 'Invalid or expired token' });
    }

    const storageEmail = payload.sandboxOwnerEmail || payload.email;
    let root: string;
    try {
      root = await resolveProjectRootForUser(payload.projectId, storageEmail);
    } catch (err: any) {
      ooLog(
        request,
        'error',
        { err, projectId: payload.projectId, filePath: payload.filePath, storageEmail },
        'GET /file/:token — resolve project failed',
      );
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveSandboxPath(root, payload.filePath);
    const safePath = validateRealPathWithinProject(root, resolvedPath);
    let buffer: Buffer;
    try {
      buffer = await fs.readFile(safePath);
    } catch (err) {
      ooLog(
        request,
        'error',
        { err, safePath, filePath: payload.filePath },
        'GET /file/:token — readFile failed',
      );
      return reply.code(500).send({ code: 500, data: null, message: 'Failed to read file' });
    }
    const mime = onlyOfficeMimeType(payload.filePath);
    ooLog(
      request,
      'info',
      {
        projectId: payload.projectId,
        filePath: payload.filePath,
        bytes: buffer.length,
        mime,
        clientIp,
      },
      'GET /file/:token — sending file to Document Server (200)',
    );
    return reply
      .header('Content-Type', mime)
      .header('Content-Length', buffer.length)
      .header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(payload.filePath))}`)
      .send(buffer);
  });

  // POST /api/onlyoffice/callback — save from Document Server
  fastify.post('/callback', async (request, reply) => {
    const oo = await getOnlyOfficeConfig();
    const secret = oo.jwtSecret;
    const query = request.query as { token?: string };
    const saveToken = query.token;
    const clientIp =
      (request.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || request.ip;

    if (!saveToken) {
      ooLog(request, 'warn', { clientIp }, 'POST /callback — missing token query');
      return reply.send({ error: 1 });
    }
    const payload = peekOnlyOfficeFileToken(saveToken);
    if (!payload) {
      ooLog(
        request,
        'warn',
        { token: maskToken(saveToken), clientIp },
        'POST /callback — invalid or expired token',
      );
      return reply.send({ error: 1 });
    }

    const body = parseCallbackBody(request.body, secret);
    const status = Number(body.status);
    ooLog(
      request,
      'info',
      {
        status,
        filePath: payload.filePath,
        projectId: payload.projectId,
        clientIp,
        hasDownloadUrl: typeof body.url === 'string' && body.url.length > 0,
      },
      'POST /callback',
    );
    const key = typeof body.key === 'string' ? body.key : '';

    if (key && key !== payload.documentKey) {
      request.log.warn({ key, expected: payload.documentKey }, 'onlyoffice callback key mismatch');
    }

    // 2 = must save, 6 = editing + save, 7 = force save
    if (status === 2 || status === 6 || status === 7) {
      const downloadUrl = typeof body.url === 'string' ? body.url : '';
      if (!downloadUrl) {
        return reply.send({ error: 1 });
      }
      try {
        const fetchUrl = rewriteOnlyOfficeDownloadUrl(downloadUrl, oo);
        if (fetchUrl !== downloadUrl && onlyOfficeDebugEnabled()) {
          ooLog(
            request,
            'info',
            { downloadUrl, fetchUrl },
            'callback save — rewrote Document Server download URL for in-container fetch',
          );
        }
        const res = await axios.get<ArrayBuffer>(fetchUrl, {
          responseType: 'arraybuffer',
          timeout: 120_000,
          maxContentLength: 100 * 1024 * 1024,
        });
        const buffer = Buffer.from(res.data);

        const storageEmail = payload.sandboxOwnerEmail || payload.email;
        let root: string;
        try {
          root = await resolveProjectRootForUser(payload.projectId, storageEmail);
        } catch (err: any) {
          request.log.error(err, 'onlyoffice save: resolve project failed');
          return reply.send({ error: 1 });
        }

        const resolvedPath = resolveSandboxPath(root, payload.filePath);
        const safePath = validateRealPathWithinProject(root, resolvedPath);
        await fs.mkdir(path.dirname(safePath), { recursive: true });
        await fs.writeFile(safePath, new Uint8Array(buffer));
        request.log.info({ path: payload.filePath, status }, 'onlyoffice document saved');
        const collaborator = payload.email.trim().toLowerCase();
        const ownerSandbox = storageEmail.trim().toLowerCase();
        if (collaborator !== ownerSandbox) {
          const { recordAudit } = await import('../service/audit-log');
          void recordAudit({
            email: collaborator,
            path: '/api/onlyoffice/callback/guest-save',
            method: 'POST',
            body: {
              projectId: payload.projectId,
              filePath: payload.filePath,
              storageOwnerEmail: ownerSandbox,
            },
            ip: clientIp,
            success: true,
          });
        }
      } catch (err) {
        request.log.error(err, 'onlyoffice save failed');
        return reply.send({ error: 1 });
      }
    }

    return reply.send({ error: 0 });
  });
}
