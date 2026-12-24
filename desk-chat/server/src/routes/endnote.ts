/**
 * routes/endnote.ts — Local EndNote library proxy (read-only SQLite catalog).
 */

import { FastifyInstance } from 'fastify';
import path from 'path';
import fs from 'fs/promises';
import { EndNoteProjectLink } from '../models/endnote';
import { localDeskRecordEmail } from '../utils/local-data-scope';
import { resolveProjectRoot } from '../utils/project-root';
import { resolveProjectPath } from '../utils/file-utils';
import {
    countEndNoteRefs,
    getEndNoteItem,
    searchEndNoteItems,
} from '../lib/endnote/library';

const REFERENCES_DIR = 'references';

async function loadProjectLink(projectId: number): Promise<string | null> {
    const row = await EndNoteProjectLink.findOne({ where: { project_id: projectId } });
    return row?.library_path || null;
}

async function requireLibraryPath(projectId: number): Promise<string> {
    const libraryPath = await loadProjectLink(projectId);
    if (!libraryPath) {
        const err: any = new Error('EndNote library is not linked to this project');
        err.statusCode = 400;
        throw err;
    }
    return libraryPath;
}

export async function endnoteRoutes(fastify: FastifyInstance) {
    const recordEmail = () => localDeskRecordEmail();

    fastify.get('/config', async (request, reply) => {
        if (!request.userEmail) {
            return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        }
        const { projectId } = request.query as { projectId?: string };
        try {
            const link = projectId !== undefined && projectId !== ''
                ? await loadProjectLink(Number(projectId))
                : null;
            return {
                code: 0,
                data: {
                    link: link ? { library_path: link } : null,
                },
                message: 'ok',
            };
        } catch (err: any) {
            return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
        }
    });

    fastify.post('/link', async (request, reply) => {
        if (!request.userEmail) {
            return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        }
        const body = request.body as { projectId?: number; libraryPath?: string; library_path?: string };
        const projectId = body.projectId;
        const libraryPath = (body.libraryPath ?? body.library_path ?? '').trim();
        if (projectId === undefined || projectId === null || !libraryPath) {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or libraryPath' });
        }
        if (!libraryPath.toLowerCase().endsWith('.enl')) {
            return reply.code(400).send({ code: 400, data: null, message: 'libraryPath must be a .enl file' });
        }
        try {
            await countEndNoteRefs(libraryPath);
            const existing = await EndNoteProjectLink.findOne({ where: { project_id: Number(projectId) } });
            if (existing) {
                await existing.update({ library_path: libraryPath });
            } else {
                await EndNoteProjectLink.create({
                    email: recordEmail(),
                    project_id: Number(projectId),
                    library_path: libraryPath,
                });
            }
            return { code: 0, data: { saved: true }, message: 'ok' };
        } catch (err: any) {
            return reply.code(err.statusCode || 502).send({ code: err.statusCode || 502, data: null, message: err.message });
        }
    });

    fastify.post('/ping', async (request, reply) => {
        if (!request.userEmail) {
            return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        }
        const body = request.body as { projectId?: number; libraryPath?: string; library_path?: string };
        try {
            const libraryPath = (body.libraryPath ?? body.library_path)?.trim()
                || (body.projectId != null ? await requireLibraryPath(Number(body.projectId)) : '');
            if (!libraryPath) {
                return reply.code(400).send({ code: 400, data: null, message: 'Missing library path' });
            }
            const total = await countEndNoteRefs(libraryPath);
            return { code: 0, data: { ok: true, totalResults: total }, message: 'ok' };
        } catch (err: any) {
            return reply.code(err.statusCode || 502).send({ code: err.statusCode || 502, data: null, message: err.message });
        }
    });

    fastify.post('/items', async (request, reply) => {
        if (!request.userEmail) {
            return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        }
        const body = request.body as { projectId?: number; q?: string; start?: number; limit?: number };
        if (body.projectId === undefined || body.projectId === null) {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
        }
        try {
            const libraryPath = await requireLibraryPath(Number(body.projectId));
            const result = await searchEndNoteItems(libraryPath, {
                q: body.q,
                start: body.start,
                limit: body.limit,
            });
            return { code: 0, data: result, message: 'ok' };
        } catch (err: any) {
            return reply.code(err.statusCode || 502).send({ code: err.statusCode || 502, data: null, message: err.message });
        }
    });

    fastify.post('/item', async (request, reply) => {
        if (!request.userEmail) {
            return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        }
        const body = request.body as { projectId?: number; recordId?: string; itemKey?: string };
        const recordId = body.recordId ?? body.itemKey;
        if (body.projectId === undefined || !recordId) {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or recordId' });
        }
        try {
            const libraryPath = await requireLibraryPath(Number(body.projectId));
            const detail = await getEndNoteItem(libraryPath, recordId);
            return {
                code: 0,
                data: {
                    item: detail.item,
                    attachments: detail.attachments.map((a) => ({
                        key: a.id,
                        title: a.title,
                        filename: a.filename,
                        contentType: 'application/pdf',
                        linkMode: 'imported_file',
                    })),
                },
                message: 'ok',
            };
        } catch (err: any) {
            return reply.code(err.statusCode || 502).send({ code: err.statusCode || 502, data: null, message: err.message });
        }
    });

    fastify.post('/download', async (request, reply) => {
        if (!request.userEmail) {
            return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
        }
        const body = request.body as { projectId?: number; recordId?: string; itemKey?: string; attachmentTitle?: string };
        const recordId = body.recordId ?? body.itemKey;
        if (body.projectId === undefined || !recordId) {
            return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or recordId' });
        }
        try {
            const libraryPath = await requireLibraryPath(Number(body.projectId));
            const detail = await getEndNoteItem(libraryPath, recordId);
            const att = detail.attachments[0];
            if (!att) {
                return reply.code(404).send({ code: 404, data: null, message: 'No PDF attachment for this reference' });
            }

            const root = await resolveProjectRoot(Number(body.projectId));
            let filename = (body.attachmentTitle || att.filename || `${recordId}.pdf`).replace(/[/\\:*?"<>|]/g, '_');
            if (!filename.toLowerCase().endsWith('.pdf')) {
                filename += '.pdf';
            }
            const targetAbs = path.join(root, REFERENCES_DIR, filename);
            const fileAbs = resolveProjectPath(root, targetAbs);

            try {
                await fs.access(fileAbs);
                const relativePath = '/' + path.relative(root, fileAbs).split(path.sep).join('/');
                return { code: 0, data: { relativePath, cached: true }, message: 'ok' };
            } catch {
                /* copy from library */
            }

            const fileData = await fs.readFile(att.absolutePath);
            await fs.mkdir(path.dirname(fileAbs), { recursive: true });
            await fs.writeFile(fileAbs, fileData);

            const relativePath = '/' + path.relative(root, fileAbs).split(path.sep).join('/');
            return { code: 0, data: { relativePath, size: fileData.length }, message: 'ok' };
        } catch (err: any) {
            return reply.code(err.statusCode || 502).send({ code: err.statusCode || 502, data: null, message: err.message });
        }
    });
}