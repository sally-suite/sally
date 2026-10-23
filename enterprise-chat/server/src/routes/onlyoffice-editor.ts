import { FastifyInstance, FastifyRequest } from 'fastify';
import fs from 'fs/promises';
import path from 'path';
import axios from 'axios';
import {
  resolveProjectRootForUser,
  resolveSandboxPath,
} from '../utils/sandbox';
import {
  assertProjectAccess,
  canEditProjectFiles,
} from '../service/project-access';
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

function onlyOfficePublicUrl(): string {
  return (process.env.ONLYOFFICE_URL || 'http://localhost:8000').replace(/\/+$/, '');
}

/**
 * Base URL for document.url / callbackUrl as seen from the Document Server process.
 * Do NOT use localhost/127.0.0.1 when DS runs in Docker — that points at the container itself.
 */
function onlyOfficeInternalApiBase(): string {
  const explicit = (process.env.ONLYOFFICE_INTERNAL_URL || '').trim();
  if (explicit) return explicit.replace(/\/+$/, '');

  const port = process.env.PORT || '3000';
  const domain = (process.env.DOMAIN_NAME || '').replace(/\/+$/, '');

  // Production: public DOMAIN_NAME (https://sally.company.com) is usually reachable from DS.
  if (domain && !/localhost|127\.0\.0\.1/i.test(domain)) {
    return domain;
  }

  // Local dev: enterprise on host, OnlyOffice in Docker (Docker Desktop Mac/Win).
  return `http://host.docker.internal:${port}`;
}

/**
 * Secret shared with OnlyOffice Document Server (JWT_SECRET in documentserver container).
 * Default matches only-chat/onlyoffice/docker-compose.yml for local dev.
 */
function effectiveOnlyOfficeJwtSecret(): string {
  const explicit = (process.env.ONLYOFFICE_JWT_SECRET || '').trim();
  if (explicit) return explicit;
  if (process.env.ONLYOFFICE_JWT_ENABLED === 'false') return '';
  // Stock only-chat/onlyoffice/docker-compose.yml default when JWT_SECRET is unset.
  return 'my-super-secret-jwt-key-change-me';
}

function shouldSignOnlyOfficeConfig(): boolean {
  if (process.env.ONLYOFFICE_JWT_ENABLED === 'false') return false;
  return Boolean(effectiveOnlyOfficeJwtSecret());
}

function wrapConfigIfNeeded(config: Record<string, unknown>): Record<string, unknown> {
  const secret = effectiveOnlyOfficeJwtSecret();
  if (!shouldSignOnlyOfficeConfig() || !secret) return config;
  return { token: signOnlyOfficePayload(config, secret) };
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
    const { projectId, filePath, mode = 'edit' } = request.body as {
      projectId?: number;
      filePath?: string;
      mode?: 'edit' | 'view';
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
      const access = await assertProjectAccess(Number(projectId), email, 'viewer');
      if (mode === 'edit' && !canEditProjectFiles(access.role)) {
        effectiveMode = 'view';
      }
      root = await resolveProjectRootForUser(Number(projectId), email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveSandboxPath(root, filePath);
    const safePath = validateRealPathWithinProject(root, resolvedPath);
    const stat = await fs.stat(safePath);
    if (!stat.isFile()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Not a file' });
    }

    const documentKey = buildDocumentKey(Number(projectId), filePath, stat.mtimeMs);
    const downloadToken = issueOnlyOfficeFileToken({
      email,
      projectId: Number(projectId),
      filePath,
      documentKey,
    });

    const apiBase = onlyOfficeInternalApiBase();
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
        jwtSigned: shouldSignOnlyOfficeConfig(),
      },
      'session created — Document Server should GET documentUrl to fetch the file',
    );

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
          edit: effectiveMode === 'edit',
          download: true,
          print: true,
          review: true,
        },
      },
      editorConfig: {
        mode: effectiveMode,
        callbackUrl,
        lang: 'zh-CN',
        user: {
          id: email,
          name: email.split('@')[0] || email,
        },
        customization: {
          forcesave: true,
        },
      },
      type: 'desktop',
    };

    return {
      code: 0,
      data: {
        documentServerUrl: onlyOfficePublicUrl(),
        config: wrapConfigIfNeeded(editorConfig),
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

    let root: string;
    try {
      root = await resolveProjectRootForUser(payload.projectId, payload.email);
    } catch (err: any) {
      ooLog(
        request,
        'error',
        { err, projectId: payload.projectId, filePath: payload.filePath },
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
    const secret = effectiveOnlyOfficeJwtSecret();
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
        const res = await axios.get<ArrayBuffer>(downloadUrl, {
          responseType: 'arraybuffer',
          timeout: 120_000,
          maxContentLength: 100 * 1024 * 1024,
        });
        const buffer = Buffer.from(res.data);

        let root: string;
        try {
          root = await resolveProjectRootForUser(payload.projectId, payload.email);
        } catch (err: any) {
          request.log.error(err, 'onlyoffice save: resolve project failed');
          return reply.send({ error: 1 });
        }

        const resolvedPath = resolveSandboxPath(root, payload.filePath);
        const safePath = validateRealPathWithinProject(root, resolvedPath);
        await fs.mkdir(path.dirname(safePath), { recursive: true });
        await fs.writeFile(safePath, new Uint8Array(buffer));
        request.log.info({ path: payload.filePath, status }, 'onlyoffice document saved');
      } catch (err) {
        request.log.error(err, 'onlyoffice save failed');
        return reply.send({ error: 1 });
      }
    }

    return reply.send({ error: 0 });
  });
}
