/**
 * OoxmlReader
 * 只负责读取和分析锚点格式文档，不做任何写操作
 *
 * 数据源: readDocument()（Office JS 读取 OOXML → 锚点格式）
 *
 * 配合 OOXMLCommandExecutor 使用:
 *   - OoxmlReader    → 读取、结构分析、关键词定位
 *   - OOXMLCommandExecutor → 执行指令、写回 Word
 */

// import { readDocument } from './ooxml-executor';
import docApi from '@api/doc';
import {
    isDocStableParaAnchor,
    normalizeStableIdToken,
    parseParagraphAnchor,
    stableIdFromParsed,
} from 'chat-list/utils/paragraph-anchor-id';
// ─────────────────────────────────────────────
// 类型定义
// ─────────────────────────────────────────────

export interface IReadOptions {
    start_anchor?: string | null;
    end_anchor?: string | null;
    return_metadata?: boolean;
    around_keyword?: string | null;
    context_blocks?: number;
    /** 是否提取图片到项目文件夹并返回文件路径（默认 false，仅输出占位符） */
    include_images?: boolean;
}

export interface IReadMetadata {
    total_blocks: number;
    total_chars: number;
    viewed_range?: [string, string];
    is_partial: boolean;
    estimated_tokens: number;
    next_range_suggestion?: [string, string];
    located_by_keyword?: string;
}

export interface IReadResponse {
    success: boolean;
    content?: string;
    metadata?: IReadMetadata;
    error?: string;
    suggestion?: string;
}

export interface IDocMapOptions {
    sample_interval?: number;
    keywords?: string[];
}

export interface IKeywordLocation {
    anchor: string;
    context: string;
    suggested_range: [string, string];
}

export interface IHeadingEntry {
    anchor: string;
    level: number;
    text: string;
    suggested_range: [string, string];
}

export interface ITableEntry {
    anchor: string;
    size: string;           // "列x行" 如 "3x2"
}

export interface IListEntry {
    anchor: string;
    type: 'ordered' | 'unordered';
    text_preview: string;
}

export interface IImageEntry {
    anchor: string;
}

export interface IDocStructure {
    title?: string;
    subtitle?: string;
    headings: IHeadingEntry[];
    tables: ITableEntry[];
    lists: IListEntry[];
    images: IImageEntry[];
}

export interface IDocMapResponse {
    success: boolean;
    stats?: {
        total_blocks: number;
        total_chars: number;
        estimated_tokens: number;
    };
    samples?: Array<{ anchor: string; preview: string }>;
    keyword_locations?: Record<string, IKeywordLocation[]>;
    structure?: IDocStructure;
    usage_hint?: string;
    error?: string;
}

// ─────────────────────────────────────────────
// 工具函数
// ─────────────────────────────────────────────

/**
 * 解析单行锚点格式
 * 匹配:
 *   - 普通锚点: [§N|样式] 内容
 *   - 表格头:   [T1:3x2]          （分隔符为 `:`，无 § 前缀）
 *   - 表格行:   [T1-R0|H] 内容     （可选带样式）
 *               [T1-R1] 内容       （无样式）
 * 说明: 表头统一映射为 style="TB:3x2"，以便复用结构分析中的表格判断。
 */
function parseAnchorLine(line: string): {
    anchor: string;
    stableId?: string;
    style: string;
    text: string;
} | null {
    // 表格头 [T1:3x2]
    let m = line.match(/^\s*\[(T\d+):([^\]]+)\](.*)$/);
    if (m) {
        return {
            anchor: m[1],
            style: `TB:${m[2].trim()}`,
            text: m[3].trim(),
        };
    }

    // 表格行 [T1-R0|H] / [T1-R1]
    m = line.match(/^\s*\[(T\d+-[Rr]\d+)(?:\|([^\]]+))?\](.*)$/);
    if (m) {
        return {
            anchor: m[1],
            style: m[2] ? `TB-R|${m[2].trim()}` : 'TB-R',
            text: m[3].trim(),
        };
    }

    // 普通锚点 [§N|样式] 或 [§N|@…|样式]
    m = line.match(/^\s*\[§(\d+)\|(?:@([\w-]+)\|)?([^\]]+)\](.*)$/);
    if (!m) return null;
    const stableId = m[2] ? normalizeStableIdToken(m[2]) : undefined;
    return {
        anchor: `§${m[1]}`,
        stableId,
        style: m[3].trim(),
        text: m[4].trim(),
    };
}

// ─────────────────────────────────────────────
// OoxmlReader
// ─────────────────────────────────────────────

class OoxmlReader {

    // ── 辅助 ──────────────────────────────────

    private getAnchorByIndex(lines: string[], index: number): string | null {
        if (index < 0 || index >= lines.length) return null;
        const parsed = parseAnchorLine(lines[index]);
        return parsed ? parsed.anchor : null;
    }

    private findIndexByAnchor(lines: string[], anchor: string): number {
        if (!anchor) return -1;

        const trimmed = anchor.trim();
        const parsedQuery = parseParagraphAnchor(
            trimmed.startsWith('@')
                ? trimmed
                : trimmed.startsWith('§') || trimmed.startsWith('T') || /^T\d+/.test(trimmed)
                  ? trimmed
                  : `§${trimmed.replace(/^§/, '')}`,
        );
        const queryStable = stableIdFromParsed(parsedQuery);

        if (queryStable) {
            for (let i = 0; i < lines.length; i++) {
                const parsed = parseAnchorLine(lines[i]);
                if (parsed?.stableId && parsed.stableId === queryStable) return i;
            }
            return -1;
        }

        // 表格锚点（T1 / T1-R0）本身不带 § 前缀，保持原样；其余统一补 §
        let normalizedAnchor: string;
        if (anchor.startsWith('§') || /^T\d+/.test(anchor)) {
            normalizedAnchor = anchor;
        } else {
            normalizedAnchor = `§${anchor.replace('§', '')}`;
        }
        for (let i = 0; i < lines.length; i++) {
            const parsed = parseAnchorLine(lines[i]);
            if (parsed && parsed.anchor === normalizedAnchor) {
                return i;
            }
        }
        return -1;
    }

    private findFirstKeywordLineIndex(lines: string[], keyword: string): number {
        const kw = keyword.toLowerCase();
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toLowerCase().includes(kw)) return i; // 0-indexed
        }
        return -1;
    }

    private findKeywordLocations(lines: string[], keyword: string): IKeywordLocation[] {
        const kw = keyword.toLowerCase();
        const locations: IKeywordLocation[] = [];

        for (let i = 0; i < lines.length; i++) {
            if (!lines[i].toLowerCase().includes(kw)) continue;

            const parsed = parseAnchorLine(lines[i]);
            if (!parsed) continue;

            const startIdx = Math.max(0, i - 5);
            const endIdx = Math.min(lines.length - 1, i + 50);

            locations.push({
                anchor: parsed.anchor,
                context: lines[i].substring(0, 100),
                suggested_range: [
                    this.getAnchorByIndex(lines, startIdx) || '',
                    this.getAnchorByIndex(lines, endIdx) || '',
                ],
            });

            if (locations.length >= 5) break;
        }

        return locations;
    }

    private analyzeStructure(lines: string[]): IDocStructure {
        const structure: IDocStructure = {
            headings: [],
            tables: [],
            lists: [],
            images: [],
        };

        for (let i = 0; i < lines.length; i++) {
            const parsed = parseAnchorLine(lines[i]);
            if (!parsed) continue;

            const { anchor, style, text } = parsed;

            const startIdx = Math.max(0, i - 2);
            const endIdx = Math.min(lines.length - 1, i + 50);
            const suggestedRange: [string, string] = [
                this.getAnchorByIndex(lines, startIdx) || '',
                this.getAnchorByIndex(lines, endIdx) || '',
            ];

            // 标题 H1~H6, Title, Subtitle
            const headingMatch = style.match(/^H([1-6])$/);
            if (headingMatch || style === 'Title' || style === 'Subtitle') {
                let level = 1;
                if (headingMatch) {
                    level = parseInt(headingMatch[1], 10);
                } else if (style === 'Title') {
                    level = 0;
                    structure.title = text;
                } else if (style === 'Subtitle') {
                    level = 0.5;
                    structure.subtitle = text;
                }
                structure.headings.push({
                    anchor,
                    level,
                    text: text.substring(0, 100),
                    suggested_range: suggestedRange,
                });
                continue;
            }

            // 表格 TB:3x2
            if (style.startsWith('TB:')) {
                structure.tables.push({
                    anchor,
                    size: style.replace('TB:', ''),
                });
                continue;
            }

            // 列表
            if (style.startsWith('LB') || style.startsWith('LN')) {
                structure.lists.push({
                    anchor,
                    type: style === 'LN' ? 'ordered' : 'unordered',
                    text_preview: text.substring(0, 80),
                });
                continue;
            }

            // 图片
            if (style.startsWith('IMG')) {
                structure.images.push({ anchor });
                continue;
            }
        }

        return structure;
    }

    // ── read ──────────────────────────────────

    /**
     * 读取当前文档的锚点格式，支持分段读取和关键词定位
     * 每次调用都从 Word 重新读取，§N 始终是最新状态
     */
    async read(options: IReadOptions = {}): Promise<IReadResponse> {
        const {
            start_anchor = null,
            end_anchor = null,
            return_metadata = false,
            around_keyword = null,
            context_blocks = 50,
        } = options;

        try {
            const fullContent = await docApi.getDocumentContent(
                options.include_images ? { includeImages: true } : undefined
            );
            const lines = fullContent.split('\n');
            const totalBlocks = lines.length;

            let startIdx = 0;
            let endIdx = totalBlocks - 1;
            let isPartial = false;

            // 关键词定位
            if (around_keyword && !start_anchor && !end_anchor) {
                const kwIndex = this.findFirstKeywordLineIndex(lines, around_keyword);
                if (kwIndex === -1) {
                    return {
                        success: false,
                        error: `Keyword "${around_keyword}" not found`,
                        suggestion: 'Use get_map() to browse document structure',
                    };
                }
                startIdx = Math.max(0, kwIndex - context_blocks);
                endIdx = Math.min(totalBlocks - 1, kwIndex + context_blocks);
                isPartial = true;
            } else if (start_anchor || end_anchor) {
                if (
                    (start_anchor && isDocStableParaAnchor(start_anchor)) ||
                    (end_anchor && isDocStableParaAnchor(end_anchor))
                ) {
                    return {
                        success: false,
                        error:
                            'read_document range must use §N or table anchors (Tn, Tn-Rx), not @token.',
                        suggestion:
                            'Use the §N from the same line as the @token in read output (e.g. start_anchor="§12"), or use around_keyword.',
                    };
                }
                isPartial = true;
                let startOk = !start_anchor;
                let endOk = !end_anchor;
                if (start_anchor) {
                    const idx = this.findIndexByAnchor(lines, start_anchor);
                    if (idx !== -1) {
                        startIdx = idx;
                        startOk = true;
                    }
                }
                if (end_anchor) {
                    const idx = this.findIndexByAnchor(lines, end_anchor);
                    if (idx !== -1) {
                        endIdx = idx;
                        endOk = true;
                    }
                }
                if (!startOk || !endOk) {
                    const missing: string[] = [];
                    if (!startOk) missing.push(`start_anchor "${start_anchor}"`);
                    if (!endOk) missing.push(`end_anchor "${end_anchor}"`);
                    return {
                        success: false,
                        error: `${missing.join(' and ')} not found in the current document read view.`,
                        suggestion:
                            'Use §N or table anchors (Tn, Tn-Rx) from the latest read_document output for ranges. @token is for write tools only — map tokens to §N on the same line, or use around_keyword.',
                    };
                }
                // Ensure valid range
                if (startIdx > endIdx) {
                    endIdx = totalBlocks - 1;
                }
            }

            const contentToReturn = lines.slice(startIdx, endIdx + 1).join('\n');
            const response: IReadResponse = { success: true, content: contentToReturn };

            if (return_metadata || isPartial || around_keyword) {
                const actualStartAnchor = this.getAnchorByIndex(lines, startIdx) || '';
                const actualEndAnchor = this.getAnchorByIndex(lines, endIdx) || '';

                response.metadata = {
                    total_blocks: totalBlocks,
                    total_chars: fullContent.length,
                    viewed_range: [actualStartAnchor, actualEndAnchor],
                    is_partial: isPartial,
                    estimated_tokens: Math.ceil(contentToReturn.length / 4),
                };
                if (around_keyword) {
                    response.metadata.located_by_keyword = around_keyword;
                }
                if (endIdx < totalBlocks - 1) {
                    const nextStartIdx = endIdx + 1;
                    const nextEndIdx = Math.min(nextStartIdx + 1000, totalBlocks - 1);
                    response.metadata.next_range_suggestion = [
                        this.getAnchorByIndex(lines, nextStartIdx) || '',
                        this.getAnchorByIndex(lines, nextEndIdx) || ''
                    ];
                }
            }

            return response;

        } catch (e: any) {
            return { success: false, error: `read failed: ${e.message}` };
        }
    }

    // ── get_map ───────────────────────────────

    /**
     * 返回文档结构概览：标题列表、表格、列表、图片位置、关键词定位
     * 适合在发给 LLM 之前先做一次快速扫描，节省 token
     */
    async get_map(options: IDocMapOptions = {}): Promise<IDocMapResponse> {
        const { sample_interval = 100, keywords = [] } = options;

        try {
            const fullContent = await docApi.getDocumentContent();
            const lines = fullContent.split('\n');
            const totalLines = lines.length;

            const stats = {
                total_blocks: totalLines,
                total_chars: fullContent.length,
                estimated_tokens: Math.ceil(fullContent.length / 4),
            };

            // 间隔采样，只保留有内容的行
            const samples: Array<{ anchor: string; preview: string }> = [];
            for (let i = 0; i < totalLines; i += sample_interval) {
                const line = lines[i].trim();
                const parsed = parseAnchorLine(line);
                if (line) {
                    samples.push({ anchor: parsed?.anchor || '', preview: line.substring(0, 100) });
                }
            }

            // 关键词定位
            const keyword_locations: Record<string, IKeywordLocation[]> = {};
            for (const kw of keywords) {
                const locs = this.findKeywordLocations(lines, kw);
                if (locs.length > 0) keyword_locations[kw] = locs;
            }

            // 文档结构
            const structure = this.analyzeStructure(lines);

            return {
                success: true,
                stats,
                samples,
                keyword_locations,
                structure,
                usage_hint: [
                    'Use read({ start_anchor, end_anchor }) to read a specific range.',
                    'Use read({ around_keyword }) to jump to content.',
                    'Use executeCommands([...]) from OOXMLCommandExecutor to modify the document.',
                ].join(' '),
            };

        } catch (e: any) {
            return { success: false, error: `get_map failed: ${e.message}` };
        }
    }
}

// ─────────────────────────────────────────────
// 导出
// ─────────────────────────────────────────────

const editor = new OoxmlReader();

export const readDoc = (options?: IReadOptions) =>
    editor.read(options);

export const getDocMap = (options?: IDocMapOptions) =>
    editor.get_map(options);

export default OoxmlReader;