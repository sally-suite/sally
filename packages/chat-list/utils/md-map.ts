import docApi from '@api/doc';

interface IMarkdownReadOptions {
    view_range?: [number, number] | null;
    include_line_numbers?: boolean;
    return_metadata?: boolean;
    around_keyword?: string | null;
    context_lines?: number;
}

interface IMarkdownMetadata {
    total_lines: number;
    total_chars: number;
    viewed_range: [number, number];
    is_partial: boolean;
    estimated_tokens: number;
    next_range_suggestion?: [number, number];
    located_by_keyword?: string;
}

interface IMarkdownReadResponse {
    success: boolean;
    content?: string;
    metadata?: IMarkdownMetadata;
    error?: string;
}

interface IMarkdownReplaceOptions {
    old_str: string;
    new_str: string;
    expected_count?: number | null;
}

interface IMarkdownDiff {
    old: string;
    new: string;
    old_full_length: number;
    new_full_length: number;
}

interface IMarkdownReplaceResponse {
    success: boolean;
    message?: string;
    diff?: IMarkdownDiff;
    old_length?: number;
    new_length?: number;
    chars_changed?: number;
    error?: string;
    suggestion?: string;
    details?: string;
    occurrences?: number;
}

interface IMarkdownDocMapOptions {
    sample_interval?: number;
    keywords?: string[];
}

interface IMarkdownKeywordLocation {
    line_number: number;
    context: string;
    suggested_range: [number, number];
}

interface IMarkdownDocumentStructure {
    headings: Array<{
        level: number;
        text: string;
        line_number: number;
        suggested_range: [number, number];
    }>;
    code_blocks: Array<{
        start_line: number;
        end_line: number;
        language?: string;
    }>;
    lists: Array<{
        start_line: number;
        type: 'ordered' | 'unordered';
    }>;
    tables: Array<{
        start_line: number;
        preview: string;
    }>;
}

interface IMarkdownDocMapResponse {
    success: boolean;
    stats?: {
        total_lines: number;
        total_chars: number;
        estimated_tokens: number;
    };
    samples?: Array<{
        line_number: number;
        preview: string;
    }>;
    keyword_locations?: Record<string, IMarkdownKeywordLocation[]>;
    structure?: IMarkdownDocumentStructure;
    usage_hint?: string;
    error?: string;
}

/**
 * Markdown 文档编辑器类
 * 提供文档映射、读取、替换等功能
 */
class MarkdownFileEditor {
    private documentCache: string | null = null;  // 缓存完整文档
    private documentHash: string | null = null;   // 文档哈希
    private chunkSize = 50000;     // 每块50K字符
    private overlapSize = 500;     // 重叠区域

    /**
     * 计算文本哈希
     */
    async hashText(text: string): Promise<string> {
        const encoder = new TextEncoder();
        const data = encoder.encode(text);
        const hashBuffer = await crypto.subtle.digest('SHA-256', data);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }

    /**
     * 添加行号前缀
     */
    addLineNumbers(content: string, startLine = 1): string {
        const lines = content.split('\n');
        const width = Math.max(4, (startLine + lines.length).toString().length);

        return lines.map((line, index) => {
            const lineNum = (startLine + index).toString().padStart(width, ' ');
            return `${lineNum}\t${line}`;
        }).join('\n');
    }

    /**
     * 移除行号前缀
     */
    removeLineNumbers(content: string): string {
        return content.replace(/\r\n/g, '\n').split('\n')
            .map(line => line.replace(/^\d+\t/, ''))
            .join('\n');
    }

    /**
     * 计算字符串出现次数
     */
    countOccurrences(text: string, search: string): number {
        let count = 0;
        let pos = 0;

        while ((pos = text.indexOf(search, pos)) !== -1) {
            count++;
            pos += search.length;
        }

        return count;
    }

    /**
     * 查找相似内容
     */
    findSimilarContent(content: string, search: string): string {
        const searchLines = search.split('\n');
        const contentLines = content.split('\n');

        if (searchLines.length === 1) {
            // 单行搜索，找相似度最高的行
            const searchTrimmed = searchLines[0].trim();
            const similarities = contentLines.map((line, idx) => {
                const lineTrimmed = line.trim();
                const similarity = this.calculateSimilarity(searchTrimmed, lineTrimmed);
                return { idx, line, similarity };
            });

            // 排序找出最相似的3行
            similarities.sort((a, b) => b.similarity - a.similarity);
            const top3 = similarities.slice(0, 3).filter(s => s.similarity > 0.5);

            if (top3.length > 0) {
                const suggestions = top3.map(s =>
                    `Line ${s.idx + 1} (${(s.similarity * 100).toFixed(0)}% match): ${s.line.substring(0, 100)}`
                ).join('\n');

                return `Similar content found:\n${suggestions}\n\nEnsure old_str matches exactly, including whitespace.`;
            }
        }

        return 'Ensure old_str matches exactly, including all whitespace. Use read_markdown to see exact content.';
    }

    /**
     * 简单的字符串相似度计算（Levenshtein 距离）
     */
    calculateSimilarity(str1: string, str2: string): number {
        const longer = str1.length > str2.length ? str1 : str2;
        const shorter = str1.length > str2.length ? str2 : str1;

        if (longer.length === 0) return 1.0;

        const editDistance = this.levenshteinDistance(longer, shorter);
        return (longer.length - editDistance) / longer.length;
    }

    /**
     * Levenshtein 距离（简化版）
     */
    levenshteinDistance(str1: string, str2: string): number {
        const matrix: number[][] = [];

        for (let i = 0; i <= str2.length; i++) {
            matrix[i] = [i];
        }

        for (let j = 0; j <= str1.length; j++) {
            matrix[0][j] = j;
        }

        for (let i = 1; i <= str2.length; i++) {
            for (let j = 1; j <= str1.length; j++) {
                if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
                    matrix[i][j] = matrix[i - 1][j - 1];
                } else {
                    matrix[i][j] = Math.min(
                        matrix[i - 1][j - 1] + 1,
                        matrix[i][j - 1] + 1,
                        matrix[i - 1][j] + 1
                    );
                }
            }
        }

        return matrix[str2.length][str1.length];
    }

    /**
     * 生成简单的 diff
     */
    generateDiff(oldStr: string, newStr: string): IMarkdownDiff {
        const maxPreview = 200;

        const oldPreview = oldStr.length > maxPreview
            ? oldStr.substring(0, maxPreview) + '...'
            : oldStr;
        const newPreview = newStr.length > maxPreview
            ? newStr.substring(0, maxPreview) + '...'
            : newStr;

        return {
            old: oldPreview,
            new: newPreview,
            old_full_length: oldStr.length,
            new_full_length: newStr.length
        };
    }

    /**
     * 工具: markdown_replace
     * 精确替换 Markdown 片段
     */
    async markdown_replace(options: IMarkdownReplaceOptions): Promise<IMarkdownReplaceResponse> {
        const {
            old_str,
            new_str,
            expected_count = null
        } = options;

        if (!old_str) {
            return {
                success: false,
                error: 'old_str is required'
            };
        }

        old_str = this.removeLineNumbers(old_str).trim();
        new_str = this.removeLineNumbers(new_str).trim();

        // 检查是否先读取过文档
        if (!this.documentCache) {
            return {
                success: false,
                error: 'Must call read_markdown before markdown_replace',
                suggestion: 'Call read_markdown first to cache the document'
            };
        }

        try {
            // 1. 验证文档未被外部修改
            const currentContent = await docApi.getDocumentContent();
            const currentHash = await this.hashText(currentContent);
            
            if (currentHash !== this.documentHash) {
                return {
                    success: false,
                    error: 'Document has been modified since last read',
                    suggestion: 'Call read_markdown again to refresh cache'
                };
            }

            const baseContent = this.documentCache as string;

            // 2. 检查 old_str 是否存在
            const occurrences = this.countOccurrences(baseContent, old_str);

            if (occurrences === 0) {
                return {
                    success: false,
                    error: 'old_str not found in document',
                    suggestion: this.findSimilarContent(baseContent, old_str)
                };
            }

            // 3. 验证预期数量（如果提供）
            if (expected_count !== null && occurrences !== expected_count) {
                return {
                    success: false,
                    error: `Found ${occurrences} occurrence(s), but expected ${expected_count}`,
                    suggestion: 'Use read_markdown to verify the exact content before replacing'
                };
            }

            // 4. 检查唯一性
            if (expected_count === null && occurrences > 1) {
                return {
                    success: false,
                    error: `Found ${occurrences} occurrences. old_str is not unique.`,
                    suggestion: 'Add more surrounding context to old_str to make it unique',
                    occurrences: occurrences
                };
            }

            // 5. 执行替换
            let newContent;
            if (occurrences > 1) {
                newContent = baseContent.split(old_str).join(new_str);
            } else {
                newContent = baseContent.replace(old_str, new_str);
            }

            // 6. 应用新的 Markdown 内容
            await docApi.updateDocumentContent(newContent);

            // 7. 更新缓存
            this.documentCache = newContent;
            this.documentHash = await this.hashText(newContent);

            // 8. 生成 diff
            const diff = this.generateDiff(old_str, new_str);

            return {
                success: true,
                message: 'Successfully replaced content',
                diff: diff,
                old_length: old_str.length,
                new_length: new_str.length,
                chars_changed: newContent.length - baseContent.length
            };

        } catch (error: any) {
            return {
                success: false,
                error: `Failed to replace Markdown: ${error.message}`
            };
        }
    }

    /**
     * 新工具: get_markdown_map
     * 返回文档的"目录"和关键信息分布
     */
    async get_markdown_map(options: IMarkdownDocMapOptions = {}): Promise<IMarkdownDocMapResponse> {
        const {
            sample_interval = 100,  // 每100行采样一次
            keywords = []           // 用户关心的关键词
        } = options;

        try {
            const fullContent = await docApi.getDocumentContent();

            // 缓存文档
            this.documentCache = fullContent;
            this.documentHash = await this.hashText(fullContent);

            const lines = fullContent.split('\n');
            const totalLines = lines.length;

            // 1. 基础统计
            const stats = {
                total_lines: totalLines,
                total_chars: fullContent.length,
                estimated_tokens: Math.ceil(fullContent.length / 4)
            };

            // 2. 采样关键行（每N行取一个样本）
            const samples: Array<{
                line_number: number;
                preview: string;
            }> = [];
            for (let i = 0; i < totalLines; i += sample_interval) {
                const line = lines[i].trim();

                if (line) {  // 只保留非空行
                    samples.push({
                        line_number: i + 1,
                        preview: line.substring(0, 100)  // 前100字符
                    });
                }
            }

            // 3. 查找关键词位置
            const keywordLocations: Record<string, IMarkdownKeywordLocation[]> = {};
            if (keywords.length > 0) {
                for (const keyword of keywords) {
                    const locations = this.findKeywordLines(lines, keyword);
                    if (locations.length > 0) {
                        keywordLocations[keyword] = locations;
                    }
                }
            }

            // 4. 识别文档结构（标题、代码块、列表等）
            const structure = this.analyzeMarkdownStructure(lines);

            return {
                success: true,
                stats: stats,
                samples: samples,
                keyword_locations: keywordLocations,
                structure: structure,
                usage_hint: "Use read_markdown with view_range based on this map. Example: view_range=[500, 600] to read around a keyword location."
            };

        } catch (error: any) {
            return {
                success: false,
                error: `Failed to get document map: ${error.message}`
            };
        }
    }

    /**
     * 查找关键词在哪些行
     */
    findKeywordLines(lines: string[], keyword: string): IMarkdownKeywordLocation[] {
        const locations: IMarkdownKeywordLocation[] = [];
        const keywordLower = keyword.toLowerCase();

        for (let i = 0; i < lines.length; i++) {
            const lineText = lines[i].toLowerCase();
            if (lineText.includes(keywordLower)) {
                locations.push({
                    line_number: i + 1,
                    context: lineText.substring(0, 100),
                    suggested_range: [
                        Math.max(1, i - 50),
                        Math.min(lines.length, i + 50)
                    ]
                });

                // 最多返回前5个匹配
                if (locations.length >= 5) break;
            }
        }

        return locations;
    }

    /**
     * 分析 Markdown 文档结构
     */
    analyzeMarkdownStructure(lines: string[]): IMarkdownDocumentStructure {
        const structure: IMarkdownDocumentStructure = {
            headings: [],
            code_blocks: [],
            lists: [],
            tables: []
        };

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();

            // 识别标题 (#, ##, ###, etc.)
            const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
            if (headingMatch) {
                const level = headingMatch[1].length;
                const text = headingMatch[2];

                structure.headings.push({
                    level: level,
                    text: text.substring(0, 100),
                    line_number: i + 1,
                    suggested_range: [i + 1, i + 100]
                });
            }

            // 识别代码块
            if (line.startsWith('```')) {
                const languageMatch = line.match(/^```(\w*)/);
                const language = languageMatch ? languageMatch[1] : undefined;
                
                // 找到代码块结束
                let endLine = i + 1;
                for (let j = i + 1; j < lines.length; j++) {
                    if (lines[j].trim().startsWith('```')) {
                        endLine = j + 1;
                        break;
                    }
                }
                
                structure.code_blocks.push({
                    start_line: i + 1,
                    end_line: endLine,
                    language: language
                });
                
                i = endLine - 1; // 跳过代码块内容
            }

            // 识别列表
            if (line.match(/^(\d+\.|[-*+])\s+/)) {
                const isOrdered = line.match(/^\d+\./) !== null;
                structure.lists.push({
                    start_line: i + 1,
                    type: isOrdered ? 'ordered' : 'unordered'
                });
            }

            // 识别表格（包含 | 的行）
            if (line.includes('|') && line.split('|').length >= 3) {
                structure.tables.push({
                    start_line: i + 1,
                    preview: line.substring(0, 100)
                });
            }
        }

        return structure;
    }

    /**
     * 增强版 read_markdown - 支持智能推荐范围
     */
    async read_markdown(options: IMarkdownReadOptions = {}): Promise<IMarkdownReadResponse> {
        const {
            view_range = null,
            include_line_numbers = true,
            return_metadata = false,
            // 新增: 智能定位参数
            around_keyword = null,
            context_lines = 50
        } = options;

        try {
            const fullContent = await docApi.getDocumentContent();
            this.documentCache = fullContent;
            this.documentHash = await this.hashText(fullContent);

            const lines = fullContent.split('\n');
            const totalLines = lines.length;

            // 智能定位：如果提供了 around_keyword
            let effectiveRange = view_range;
            if (around_keyword && !view_range) {
                const keywordLine = this.findFirstKeywordLine(lines, around_keyword);
                if (keywordLine !== -1) {
                    effectiveRange = [
                        Math.max(1, keywordLine - context_lines),
                        Math.min(totalLines, keywordLine + context_lines)
                    ];
                } else {
                    return {
                        success: false,
                        error: `Keyword "${around_keyword}" not found in document`,
                        suggestion: 'Use get_markdown_map to see available content'
                    };
                }
            }

            // 提取内容
            let contentToReturn;
            let startLine, endLine;

            if (effectiveRange) {
                startLine = effectiveRange[0];
                endLine = effectiveRange[1] === -1 ? totalLines : effectiveRange[1];

                startLine = Math.max(1, Math.min(startLine, totalLines));
                endLine = Math.max(startLine, Math.min(endLine, totalLines));

                const selectedLines = lines.slice(startLine - 1, endLine);
                contentToReturn = selectedLines.join('\n');

                if (include_line_numbers) {
                    contentToReturn = this.addLineNumbers(contentToReturn, startLine);
                }
            } else {
                contentToReturn = fullContent;
                startLine = 1;
                endLine = totalLines;

                if (include_line_numbers) {
                    contentToReturn = this.addLineNumbers(contentToReturn, 1);
                }
            }

            const response: IMarkdownReadResponse = {
                success: true,
                content: contentToReturn
            };

            if (return_metadata || effectiveRange || around_keyword) {
                response.metadata = {
                    total_lines: totalLines,
                    total_chars: fullContent.length,
                    viewed_range: [startLine, endLine],
                    is_partial: effectiveRange !== null,
                    estimated_tokens: Math.ceil(contentToReturn.length / 4)
                };

                if (around_keyword) {
                    response.metadata.located_by_keyword = around_keyword;
                }

                if (endLine < totalLines) {
                    response.metadata.next_range_suggestion = [
                        endLine + 1,
                        Math.min(endLine + 1000, totalLines)
                    ];
                }
            }

            return response;

        } catch (error: any) {
            return {
                success: false,
                error: `Failed to read Markdown: ${error.message}`
            };
        }
    }

    /**
     * 查找第一个包含关键词的行号
     */
    findFirstKeywordLine(lines: string[], keyword: string): number {
        const keywordLower = keyword.toLowerCase();

        for (let i = 0; i < lines.length; i++) {
            const lineText = lines[i].toLowerCase();
            if (lineText.includes(keywordLower)) {
                return i + 1; // 返回1-indexed行号
            }
        }

        return -1;
    }
}

/**
 * 全局实例
 */
const markdownEditor = new MarkdownFileEditor();

/**
 * 读取 Markdown 文档
 * @param options - 读取选项
 * @returns 读取结果
 */
export const readMarkdown = async ({
    view_range = null,
    include_line_numbers = true,
    return_metadata = false,
    around_keyword = null,
    context_lines = 50
}: IMarkdownReadOptions = {}): Promise<IMarkdownReadResponse> => {
    const result = await markdownEditor.read_markdown({
        view_range,
        include_line_numbers,
        return_metadata,
        around_keyword,
        context_lines
    });
    return result;
};

/**
 * 替换 Markdown 内容
 * @param options - 替换选项
 * @returns 替换结果
 */
export const markdownReplace = async ({
    old_str,
    new_str,
    expected_count = null
}: IMarkdownReplaceOptions): Promise<IMarkdownReplaceResponse> => {
    const result = await markdownEditor.markdown_replace({
        old_str,
        new_str,
        expected_count
    });
    return result;
};

/**
 * 获取 Markdown 文档映射
 * @param options - 映射选项
 * @returns 文档映射结果
 */
export const getMarkdownMap = async (options: IMarkdownDocMapOptions = {}): Promise<IMarkdownDocMapResponse> => {
    const result = await markdownEditor.get_markdown_map(options);
    return result;
};