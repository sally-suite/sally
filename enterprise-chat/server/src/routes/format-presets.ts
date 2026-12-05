import { FastifyInstance } from 'fastify';
import FormatPreset from '../models/format_presets';

/**
 * AI 智能排版模板 — 客户端只读接口。
 * 返回启用的模板，按 sortOrder 排序；无数据时返回空列表，
 * C 端插件获取失败或为空时继续使用内置默认配置，不受影响。
 */
export async function formatPresetRoutes(fastify: FastifyInstance) {
    fastify.get('/format-presets', async () => {
        try {
            const rows = await FormatPreset.findAll({
                where: { enabled: true },
                order: [['sortOrder', 'ASC'], ['updatedAt', 'DESC']],
            });
            const list = rows.map((row) => {
                let elements: any = {};
                try {
                    elements = JSON.parse(row.config);
                } catch {
                    elements = {};
                }
                return {
                    id: row.presetId,
                    name: row.name,
                    description: row.description || '',
                    templateFile: row.templateFile || null,
                    elements: elements.elements || elements,
                };
            });
            return { code: 0, data: list, message: '' };
        } catch (err) {
            console.error('Failed to load format presets:', err);
            return { code: 0, data: [], message: '' };
        }
    });
}