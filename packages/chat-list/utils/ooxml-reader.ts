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
// ─────────────────────────────────────────────
// 类型定义
// ─────────────────────────────────────────────

export interface IReadOptions {
    view_range?: [number, number] | null;
    include_line_numbers?: boolean;
    return_metadata?: boolean;
    around_keyword?: string | null;
    context_lines?: number;
}

export interface IReadMetadata {
    total_lines: number;
    total_chars: number;
    viewed_range: [number, number];
    is_partial: boolean;
    estimated_tokens: number;
    next_range_suggestion?: [number, number];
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
    line_number: number;
    anchor: string;
    context: string;
    suggested_range: [number, number];
}

export interface IHeadingEntry {
    anchor: string;
    level: number;
    text: string;
    line_number: number;
    suggested_range: [number, number];
}

export interface ITableEntry {
    anchor: string;
    line_number: number;
    size: string;           // "列x行" 如 "3x2"
}

export interface IListEntry {
    anchor: string;
    line_number: number;
    type: 'ordered' | 'unordered';
    text_preview: string;
}

export interface IImageEntry {
    anchor: string;
    line_number: number;
}

export interface IDocStructure {
    headings: IHeadingEntry[];
    tables: ITableEntry[];
    lists: IListEntry[];
    images: IImageEntry[];
}

export interface IDocMapResponse {
    success: boolean;
    stats?: {
        total_lines: number;
        total_chars: number;
        estimated_tokens: number;
    };
    samples?: Array<{ line_number: number; preview: string }>;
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
 * 匹配: [§N|样式] 内容  /  [§N-R0|H] 内容  /  [§N|TB:3x2]
 */
function parseAnchorLine(line: string): { anchor: string; style: string; text: string } | null {
    const m = line.match(/^\s*\[§([\w\-]+)\|([^\]]+)\](.*)$/);
    if (!m) return null;
    return {
        anchor: `§${m[1]}`,
        style: m[2].trim(),
        text: m[3].trim(),
    };
}

// ─────────────────────────────────────────────
// OoxmlReader
// ─────────────────────────────────────────────

class OoxmlReader {

    // ── 辅助 ──────────────────────────────────

    private addLineNumbers(content: string, startLine = 1): string {
        const lines = content.split('\n');
        const width = Math.max(4, (startLine + lines.length).toString().length);
        return lines.map((line, i) => {
            const num = (startLine + i).toString().padStart(width, ' ');
            return `${num}\t${line}`;
        }).join('\n');
    }

    private findFirstKeywordLine(lines: string[], keyword: string): number {
        const kw = keyword.toLowerCase();
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toLowerCase().includes(kw)) return i + 1; // 1-indexed
        }
        return -1;
    }

    private findKeywordLocations(lines: string[], keyword: string): IKeywordLocation[] {
        const kw = keyword.toLowerCase();
        const locations: IKeywordLocation[] = [];

        for (let i = 0; i < lines.length; i++) {
            if (!lines[i].toLowerCase().includes(kw)) continue;

            const parsed = parseAnchorLine(lines[i]);
            locations.push({
                line_number: i + 1,
                anchor: parsed?.anchor ?? '',
                context: lines[i].substring(0, 100),
                suggested_range: [
                    Math.max(1, i - 5),
                    Math.min(lines.length, i + 50),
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
            const lineNumber = i + 1;
            const suggestedRange: [number, number] = [
                Math.max(1, lineNumber - 2),
                Math.min(lines.length, lineNumber + 50),
            ];

            // 标题 H1~H6
            const headingMatch = style.match(/^H([1-6])$/);
            if (headingMatch) {
                structure.headings.push({
                    anchor,
                    level: parseInt(headingMatch[1]),
                    text: text.substring(0, 100),
                    line_number: lineNumber,
                    suggested_range: suggestedRange,
                });
                continue;
            }

            // 表格 TB:3x2
            if (style.startsWith('TB:')) {
                structure.tables.push({
                    anchor,
                    line_number: lineNumber,
                    size: style.replace('TB:', ''),
                });
                continue;
            }

            // 列表
            if (style === 'LB' || style === 'LN') {
                structure.lists.push({
                    anchor,
                    line_number: lineNumber,
                    type: style === 'LN' ? 'ordered' : 'unordered',
                    text_preview: text.substring(0, 80),
                });
                continue;
            }

            // 图片
            if (style === 'IMG') {
                structure.images.push({ anchor, line_number: lineNumber });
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
            view_range = null,
            include_line_numbers = false,
            return_metadata = false,
            around_keyword = null,
            context_lines = 50,
        } = options;

        try {
            const fullContent = await docApi.getDocumentContent();
            const lines = fullContent.split('\n');
            const totalLines = lines.length;

            // 关键词定位
            let effectiveRange = view_range;
            if (around_keyword && !view_range) {
                const kwLine = this.findFirstKeywordLine(lines, around_keyword);
                if (kwLine === -1) {
                    return {
                        success: false,
                        error: `Keyword "${around_keyword}" not found`,
                        suggestion: 'Use get_map() to browse document structure',
                    };
                }
                effectiveRange = [
                    Math.max(1, kwLine - context_lines),
                    Math.min(totalLines, kwLine + context_lines),
                ];
            }

            let startLine: number, endLine: number, contentToReturn: string;

            if (effectiveRange) {
                startLine = Math.max(1, Math.min(effectiveRange[0], totalLines));
                endLine = Math.max(startLine, Math.min(
                    effectiveRange[1] === -1 ? totalLines : effectiveRange[1],
                    totalLines,
                ));
                contentToReturn = lines.slice(startLine - 1, endLine).join('\n');
            } else {
                startLine = 1;
                endLine = totalLines;
                contentToReturn = fullContent;
            }

            if (include_line_numbers) {
                contentToReturn = this.addLineNumbers(contentToReturn, startLine);
            }

            const response: IReadResponse = { success: true, content: contentToReturn };

            if (return_metadata || effectiveRange || around_keyword) {
                response.metadata = {
                    total_lines: totalLines,
                    total_chars: fullContent.length,
                    viewed_range: [startLine, endLine],
                    is_partial: effectiveRange !== null,
                    estimated_tokens: Math.ceil(contentToReturn.length / 4),
                };
                if (around_keyword) {
                    response.metadata.located_by_keyword = around_keyword;
                }
                if (endLine < totalLines) {
                    response.metadata.next_range_suggestion = [
                        endLine + 1,
                        Math.min(endLine + 1000, totalLines),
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
                total_lines: totalLines,
                total_chars: fullContent.length,
                estimated_tokens: Math.ceil(fullContent.length / 4),
            };

            // 间隔采样，只保留有内容的行
            const samples: Array<{ line_number: number; preview: string }> = [];
            for (let i = 0; i < totalLines; i += sample_interval) {
                const line = lines[i].trim();
                if (line) {
                    samples.push({ line_number: i + 1, preview: line.substring(0, 100) });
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
                    'Use read({ view_range }) to read a specific line range.',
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