import { FastifyInstance } from 'fastify';
import fs from 'fs';
import path from 'path';
import { Op } from 'sequelize';
import randomstring from 'randomstring';
import FormatPreset from '../models/format_presets';
import { parseDocxTemplate } from '../service/format-template';

/**
 * AI 智能排版模板管理路由。注册在 admin 插件内，
 * 继承 /api/admin/* 的 isAdmin 守卫（见 routes/admin.ts）。
 */

const ELEMENT_KEYS = ['title', 'H1', 'H2', 'H3', 'H4', 'paragraph', 'image', 'list', 'table'];

// 保存上传的 Word 模板的目录（server/public 会被静态托管在站点根路径）
function templateDir(): string {
    // 开发模式运行于 src/routes，生产 bundle 运行于 dist
    return path.resolve(__dirname, process.env.NODE_ENV === 'development' ? '../../public/format-templates' : '../public/format-templates');
}

/** 校验并规范化 config JSON（elements 结构），不合法时返回 null */
function normalizeConfig(config: any): any | null {
    if (!config || typeof config !== 'object') return null;
    const elements = (config as any).elements || config;
    if (typeof elements !== 'object') return null;
    const normalized: any = {};
    for (const key of ELEMENT_KEYS) {
        normalized[key] = (elements as any)[key] || null;
    }
    // 关键元素必须存在
    for (const key of ['title', 'H1', 'H2', 'H3', 'H4', 'paragraph', 'image']) {
        if (!normalized[key] || typeof normalized[key] !== 'object') return null;
    }
    return { elements: normalized };
}

export async function registerAdminFormatPresetRoutes(fastify: FastifyInstance) {
    // POST /api/admin/format-presets/list - 模板列表
    fastify.post('/format-presets/list', async (request) => {
        const body = (request.body as any) || {};
        const keyword = (body.keyword || '').toString().trim();
        const offset = Math.max(0, Number(body.offset) || 0);
        const limit = Math.min(Math.max(1, Number(body.limit) || 100), 500);

        const where: any = {};
        if (keyword) {
            where[Op.or] = [
                { name: { [Op.like]: '%' + keyword + '%' } },
                { presetId: { [Op.like]: '%' + keyword + '%' } },
                { description: { [Op.like]: '%' + keyword + '%' } },
            ];
        }

        const { rows, count } = await FormatPreset.findAndCountAll({
            where,
            order: [['sortOrder', 'ASC'], ['updatedAt', 'DESC']],
            limit,
            offset,
        });

        return { code: 0, data: { list: rows, total: count }, message: '' };
    });

    fastify.get('/format-presets/list', async () => ({ code: 0, data: { list: [], total: 0 }, message: '' }));

    // POST /api/admin/format-presets/save - 新建或更新（按 presetId 幂等）
    fastify.post('/format-presets/save', async (request) => {
        const body = (request.body as any) || {};
        const { presetId, name, description, templateFile, enabled = true, sortOrder = 0 } = body;

        if (!presetId || !String(presetId).trim()) {
            return { code: 1, data: null, message: 'presetId is required' };
        }
        if (!name || !String(name).trim()) {
            return { code: 1, data: null, message: 'name is required' };
        }

        let config: any;
        if (typeof body.config === 'string') {
            try {
                config = JSON.parse(body.config);
            } catch {
                return { code: 1, data: null, message: 'config must be valid JSON' };
            }
        } else {
            config = body.config;
        }
        const normalized = normalizeConfig(config);
        if (!normalized) {
            return {
                code: 1,
                data: null,
                message: 'config is invalid: elements must contain title/H1/H2/H3/H4/paragraph/image objects',
            };
        }

        const values = {
            presetId: String(presetId).trim(),
            name: String(name).trim(),
            description: description || '',
            config: JSON.stringify(normalized),
            templateFile: templateFile || null,
            enabled: enabled === false || enabled === 'false' ? false : true,
            sortOrder: Number(sortOrder) || 0,
        };

        try {
            const existing = await FormatPreset.findOne({ where: { presetId: values.presetId } });
            if (existing) {
                // 未重新上传模板时保留原模板文件
                if (!values.templateFile) values.templateFile = existing.templateFile;
                await existing.update(values);
                return { code: 0, data: existing, message: 'Updated' };
            }
            const created = await FormatPreset.create(values);
            return { code: 0, data: created, message: 'Created' };
        } catch (err: any) {
            return { code: 1, data: null, message: err?.message || 'Failed to save format preset' };
        }
    });

    fastify.get('/format-presets/save', async () => ({ code: 0, data: null, message: '' }));

    // POST /api/admin/format-presets/remove - 删除
    fastify.post('/format-presets/remove', async (request) => {
        const { id } = (request.body as any) || {};
        if (!id) return { code: 1, data: null, message: 'id is required' };
        await FormatPreset.destroy({ where: { id } });
        return { code: 0, data: 1, message: 'Deleted' };
    });

    fastify.get('/format-presets/remove', async () => ({ code: 0, data: 0, message: '' }));

    // POST /api/admin/format-presets/upload-template - 上传 Word 模板
    // 模板文件保留在服务器上，同时解析其中的样式生成初始配置 JSON
    fastify.post('/format-presets/upload-template', async (request, reply) => {
        const file = await (request as any).file();
        if (!file) {
            return reply.code(400).send({ code: 1, data: null, message: 'No file uploaded' });
        }

        const originalName = file.filename || 'template.docx';
        if (!/\.(docx|doc)$/i.test(originalName)) {
            return reply.code(400).send({ code: 1, data: null, message: 'Only .docx/.doc files are supported' });
        }

        const chunks: Uint8Array[] = [];
        for await (const chunk of file.file) {
            chunks.push(new Uint8Array(chunk as Buffer));
        }
        const buffer = Buffer.concat(chunks as any);

        // 保存模板文件（保留原件）
        const dir = templateDir();
        fs.mkdirSync(dir, { recursive: true });
        const safeBase = originalName.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-60);
        const fileName = `${Date.now()}_${randomstring.generate(6)}_${safeBase}`;
        fs.writeFileSync(path.join(dir, fileName), new Uint8Array(buffer) as any);
        const url = `/format-templates/${fileName}`;

        // 解析样式生成初始配置；失败时返回 config=null，前端回退默认配置
        const parsed = /\.docx$/i.test(originalName) ? await parseDocxTemplate(buffer) : null;

        return {
            code: 0,
            data: {
                url,
                fileName,
                size: buffer.length,
                config: parsed ? parsed.config : null,
                parsed: !!parsed,
            },
            message: parsed ? 'OK' : 'Template saved, but style parsing failed. Please configure manually.',
        };
    });

    fastify.get('/format-presets/upload-template', async () => ({ code: 0, data: null, message: '' }));
}