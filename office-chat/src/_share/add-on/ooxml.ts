/// <reference types="office-js" />

/**
 * 简化版 OOXML 编辑器
 * 核心理念：把 OOXML 当做代码文件，使用 str_replace 方式编辑
 */

export interface IOOXMLReadOptions {
    view_range?: [number, number] | null;
    include_line_numbers?: boolean;
    return_metadata?: boolean;
    around_keyword?: string | null,     // 读取包含此关键词的区域
    context_lines?: number,    // 读取关键词上下文行数
}

export interface IOOXMLMetadata {
    total_lines: number;
    total_chars: number;
    viewed_range: [number, number];
    is_partial: boolean;
    estimated_tokens: number;
    next_range_suggestion?: [number, number];
    located_by_keyword?: string;
}

export interface IOOXMLReadResponse {
    success: boolean;
    content?: string;
    metadata?: IOOXMLMetadata;
    error?: string;
}

export interface IOOXMLReplaceOptions {
    old_str: string;
    new_str: string;
    expected_count?: number | null;
    view_range?: [number, number] | null;
    include_line_numbers?: boolean;
    return_metadata?: boolean;
}

export interface IOOXMLDiff {
    old: string;
    new: string;
    old_full_length: number;
    new_full_length: number;
}

export interface IOOXMLReplaceResponse {
    success: boolean;
    message?: string;
    diff?: IOOXMLDiff;
    old_length?: number;
    new_length?: number;
    chars_changed?: number;
    error?: string;
    suggestion?: string;
    details?: string;
    occurrences?: number;
}

export interface IDocMapOptions {
    sample_interval?: number;
    keywords?: string[];
}

export interface IDocMapResponse {
    success: boolean;
    stats?: {
        total_lines: number;
        total_chars: number;
        estimated_tokens: number;
    };
    samples?: Array<{
        line_number: number;
        preview: string;
        xml_preview: string;
    }>;
    keyword_locations?: Record<string, IKeywordLocation[]>;
    structure?: IDocumentStructure;
    usage_hint?: string;
    error?: string;
}

export interface IKeywordLocation {
    line_number: number;
    context: string;
    suggested_range: [number, number];
}

export interface IDocumentStructure {
    headings: Array<{
        level: number;
        text: string;
        line_number: number;
        suggested_range: [number, number];
    }>;
    tables: Array<{
        start_line: number;
        preview: string;
    }>;
    sections: Array<{
        line_number: number;
    }>;
}

class OOXMLFileEditor {
    private documentCache: string | null = null;  // 缓存完整文档
    private documentHash: string | null = null;   // 文档哈希
    private chunkSize: number = 50000;     // 每块50K字符
    private overlapSize: number = 500;     // 重叠区域

    constructor() { }

    /**
     * 格式化 OOXML, 在主要块级元素前添加换行，方便大模型阅读和提取
     */
    formatOOXML(xml: string): string {
        return xml.replace(/\r\n/g, '\n')
            .replace(/(<pkg:part)/g, '\n$1')
            .replace(/(<\/pkg:part>)/g, '$1\n')
            .replace(/(<w:p[ >])/g, '\n$1')
            .replace(/(<w:tbl[ >])/g, '\n$1')
            .replace(/(<w:tr[ >])/g, '\n$1')
            .replace(/(<w:sectPr[ >])/g, '\n$1')
            .replace(/^\s*\n/gm, '');
    }

    /**
     * 移除 OOXML 中经常自动变化且不影响内容的属性 (如 revision ids, paragraph ids)，以便生成稳定的哈希
     */
    normalizeOOXMLForHash(xml: string): string {
        return xml
            .replace(/ w:rsid[A-Za-z0-9]*="[^"]*"/g, '')
            .replace(/ w14:paraId="[^"]*"/g, '')
            .replace(/ w14:textId="[^"]*"/g, '');
    }

    /**
     * 计算文本哈希
     */
    async hashText(text: string): Promise<string> {
        // 尝试提取 w:body 部分进行 hash，因为整个 OOXML 包含很多容易变动的元数据
        const docPartMatch = text.match(/(<w:body>[\s\S]*?<\/w:body>)/);
        const targetToHash = docPartMatch ? docPartMatch[1] : text;

        const normalizedText = this.normalizeOOXMLForHash(targetToHash);
        // console.log(normalizedText)
        const encoder = new TextEncoder();
        const data = encoder.encode(normalizedText);
        const hashBuffer = await crypto.subtle.digest('SHA-256', data);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }

    /**
     * 添加行号前缀
     */
    addLineNumbers(content: string, startLine: number = 1): string {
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
            .map(line => line.replace(/^ *\d+\t/, ''))
            .join('\n');
    }



    /**
     * 工具2: ooxml_replace
     * 精确替换 OOXML 片段
     */
    async ooxml_replace(options: IOOXMLReplaceOptions): Promise<IOOXMLReplaceResponse> {
        let {
            old_str,
            new_str,
            expected_count = null  // 预期匹配数量（用于验证）
        } = options;

        if (!old_str) {
            return {
                success: false,
                error: 'old_str is required'
            };
        }

        old_str = this.formatOOXML(this.removeLineNumbers(old_str)).trim();
        new_str = this.formatOOXML(this.removeLineNumbers(new_str)).trim();

        // 检查是否先读取过文档
        if (!this.documentCache) {
            return {
                success: false,
                error: 'Must call read_ooxml before ooxml_replace',
                suggestion: 'Call read_ooxml first to cache the document'
            };
        }

        return Word.run(async (context: Word.RequestContext) => {
            const body = context.document.body;

            // 1. 验证文档未被外部修改
            const currentOoxml = body.getOoxml();
            await context.sync();
            const currentContent = currentOoxml.value;
            const currentHash = await this.hashText(currentContent);
            console.log(this.documentHash, currentHash);
            if (currentHash !== this.documentHash) {
                return {
                    success: false,
                    error: 'Document has been modified since last read',
                    suggestion: 'Call read_ooxml again to refresh cache'
                };
            }

            // 因为每次获取的ooxml里面的属性会有变化（如rsid等），避免搜索目标不匹配，
            // 这里使用上次读取的缓存来进行替换
            const baseContent = this.documentCache as string;

            // 2. 检查 old_str 是否存在于格式化后的上下文
            const formattedContent = this.formatOOXML(baseContent);

            // 提取 /word/document.xml 中的 <w:body> 节点上下文
            const docPartRegex = /(<w:body>[\s\S]*?<\/w:body>)/;
            const docPartMatch = formattedContent.match(docPartRegex);

            let searchContext = formattedContent;
            let isNodeReplacement = false;


            if (docPartMatch) {
                searchContext = docPartMatch[1];
                isNodeReplacement = true;
            }
            console.log('searchContext')
            console.log(searchContext)

            // 2. 检查 old_str 是否存在
            const occurrencesFormatted = this.countOccurrences(searchContext, old_str);

            if (occurrencesFormatted === 0) {
                return {
                    success: false,
                    error: 'old_str not found in document node',
                    suggestion: this.findSimilarContent(searchContext, old_str)
                };
            }

            // 3. 验证预期数量（如果提供）
            if (expected_count !== null && occurrencesFormatted !== expected_count) {
                return {
                    success: false,
                    error: `Found ${occurrencesFormatted} occurrence(s), but expected ${expected_count}`,
                    suggestion: 'Use read_ooxml to verify the exact content before replacing'
                };
            }

            // 4. 检查唯一性
            if (expected_count === null && occurrencesFormatted > 1) {
                return {
                    success: false,
                    error: `Found ${occurrencesFormatted} occurrences. old_str is not unique.`,
                    suggestion: 'Add more surrounding context to old_str to make it unique',
                    occurrences: occurrencesFormatted
                };
            }

            // 5. 执行替换
            let newSearchContext;
            if (occurrencesFormatted > 1) {
                newSearchContext = searchContext.split(old_str).join(new_str);
            } else {
                newSearchContext = searchContext.replace(old_str, new_str);
            }

            let newContent;
            if (isNodeReplacement) {
                newContent = formattedContent.replace(searchContext, newSearchContext);
            } else {
                newContent = newSearchContext;
            }

            // 6. 验证 XML 有效性
            const validationError = this.validateXML(newContent);
            if (validationError) {
                return {
                    success: false,
                    error: 'Replacement would create invalid XML',
                    details: validationError,
                    suggestion: 'Check that new_str contains valid XML syntax'
                };
            }
            console.log('newContent')
            console.log(newContent)
            // 7. 应用新的 OOXML
            body.insertOoxml(newContent, Word.InsertLocation.replace);
            await context.sync();

            // 8. 更新缓存
            this.documentCache = newContent;
            this.documentHash = await this.hashText(newContent);

            // 9. 生成 diff
            const diff = this.generateDiff(old_str, new_str);

            return {
                success: true,
                message: 'Successfully replaced content',
                diff: diff,
                old_length: old_str.length,
                new_length: new_str.length,
                chars_changed: newContent.length - baseContent.length
            };

        }).catch((error: Error) => ({
            success: false,
            error: `Failed to replace OOXML: ${error.message}`
        }));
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
        // 尝试找到最相似的行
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

                return `Similar content found:\n${suggestions}\n\nEnsure old_str matches exactly, including whitespace and XML tags.`;
            }
        }

        return 'Ensure old_str matches exactly, including all whitespace, tabs, and XML tags. Use read_ooxml to see exact content.';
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
     * 验证 XML 格式
     */
    validateXML(xmlString: string): string | null {
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(xmlString, 'text/xml');

            const parseError = doc.querySelector('parsererror');
            if (parseError) {
                return parseError.textContent;
            }

            return null;
        } catch (e: any) {
            return e.message;
        }
    }

    /**
     * 生成简单的 diff
     */
    generateDiff(oldStr: string, newStr: string): IOOXMLDiff {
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
    * 新工具: get_document_map
    * 返回文档的"目录"和关键信息分布
    */
    async get_document_map(options: IDocMapOptions = {}): Promise<IDocMapResponse> {
        const {
            sample_interval = 100,  // 每100行采样一次
            keywords = []           // 用户关心的关键词
        } = options;

        return Word.run(async (context: Word.RequestContext) => {
            const body = context.document.body;
            const ooxml = body.getOoxml();
            await context.sync();

            const fullContent = ooxml.value;
            // console.log('new')
            // console.log(fullContent)
            // 缓存文档
            this.documentCache = fullContent;
            this.documentHash = await this.hashText(fullContent);

            // 提取并格式化目标节点 <w:body>
            const docPartMatch = fullContent.match(/(<w:body>[\s\S]*?<\/w:body>)/);
            let targetContent = docPartMatch ? docPartMatch[1] : fullContent;
            targetContent = this.formatOOXML(targetContent);

            const lines = targetContent.split('\n');
            const totalLines = lines.length;

            // 1. 基础统计
            const stats = {
                total_lines: totalLines,
                total_chars: targetContent.length,
                estimated_tokens: Math.ceil(targetContent.length / 4)
            };

            // 2. 采样关键行（每N行取一个样本）
            const samples: Array<{
                line_number: number;
                preview: string;
                xml_preview: string;
            }> = [];
            for (let i = 0; i < totalLines; i += sample_interval) {
                const line = lines[i];
                const preview = this.extractTextFromXML(line);

                if (preview.trim()) {  // 只保留有文本内容的行
                    samples.push({
                        line_number: i + 1,
                        preview: preview.substring(0, 100),  // 前100字符
                        xml_preview: line.substring(0, 150)   // XML片段
                    });
                }
            }

            // 3. 查找关键词位置
            const keywordLocations: Record<string, IKeywordLocation[]> = {};
            if (keywords.length > 0) {
                for (const keyword of keywords) {
                    const locations = this.findKeywordLines(lines, keyword);
                    if (locations.length > 0) {
                        keywordLocations[keyword] = locations;
                    }
                }
            }

            // 4. 识别文档结构（标题、段落、表格等）
            const structure = this.analyzeDocumentStructure(lines);

            return {
                success: true,
                stats: stats,
                samples: samples,
                keyword_locations: keywordLocations,
                structure: structure,
                usage_hint: "Use read_ooxml with view_range based on this map. Example: view_range=[500, 600] to read around a keyword location."
            };

        }).catch((error: Error) => ({
            success: false,
            error: `Failed to get document map: ${error.message}`
        }));
    }

    /**
     * 从 XML 中提取纯文本（用于预览）
     */
    extractTextFromXML(xmlLine: string): string {
        // 提取 <w:t>...</w:t> 标签中的文本
        const textMatches = xmlLine.match(/<w:t[^>]*>([^<]+)<\/w:t>/g);
        if (!textMatches) return '';

        return textMatches.map(match => {
            const content = match.match(/>([^<]+)</);
            return content ? content[1] : '';
        }).join(' ');
    }

    /**
     * 查找关键词在哪些行
     */
    findKeywordLines(lines: string[], keyword: string): IKeywordLocation[] {
        const locations: IKeywordLocation[] = [];
        const keywordLower = keyword.toLowerCase();

        for (let i = 0; i < lines.length; i++) {
            const lineText = this.extractTextFromXML(lines[i]).toLowerCase();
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
     * 分析文档结构
     */
    analyzeDocumentStructure(lines: string[]): IDocumentStructure {
        const structure: IDocumentStructure = {
            headings: [],
            tables: [],
            sections: []
        };

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];

            // 识别标题
            if (line.includes('<w:pStyle w:val="Heading')) {
                const level = line.match(/Heading(\d)/)?.[1] || '1';
                const text = this.extractTextFromXML(lines[i + 1] || '');

                structure.headings.push({
                    level: parseInt(level),
                    text: text.substring(0, 100),
                    line_number: i + 1,
                    suggested_range: [i + 1, i + 100]
                });
            }

            // 识别表格
            if (line.includes('<w:tbl>')) {
                structure.tables.push({
                    start_line: i + 1,
                    preview: 'Table detected'
                });
            }

            // 识别分节符
            if (line.includes('<w:sectPr>')) {
                structure.sections.push({
                    line_number: i + 1
                });
            }
        }

        return structure;
    }

    /**
     * 增强版 read_ooxml - 支持智能推荐范围
     *     async read_ooxml(options: IOOXMLReadOptions = {}): Promise<IOOXMLReadResponse> {

     */
    async read_ooxml(options: IOOXMLReadOptions = {}): Promise<IOOXMLReadResponse> {
        const {
            view_range = null,
            include_line_numbers = true,
            return_metadata = false,
            // 新增: 智能定位参数
            around_keyword = null,     // 读取包含此关键词的区域
            context_lines = 50         // 关键词前后的行数
        } = options;

        return Word.run(async (context: Word.RequestContext) => {
            const body = context.document.body;
            const ooxml = body.getOoxml();
            await context.sync();

            const fullContent = ooxml.value;
            this.documentCache = fullContent;
            // console.log('old')
            // console.log(fullContent)
            this.documentHash = await this.hashText(fullContent);
            // console.log('old', this.documentHash)

            // 提取 <w:body> 节点
            const docPartMatch = fullContent.match(/(<w:body>[\s\S]*?<\/w:body>)/);
            let targetContent = docPartMatch ? docPartMatch[1] : fullContent;

            // 格式化，添加换行符
            targetContent = this.formatOOXML(targetContent);
            console.log('old')
            console.log(targetContent)

            const lines = targetContent.split('\n');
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
                        suggestion: 'Use get_document_map to see available content'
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
                contentToReturn = targetContent;
                startLine = 1;
                endLine = totalLines;

                if (include_line_numbers) {
                    contentToReturn = this.addLineNumbers(contentToReturn, 1);
                }
            }

            const response: IOOXMLReadResponse = {
                success: true,
                content: contentToReturn
            };
            console.log('content');
            console.log(contentToReturn);
            if (return_metadata || effectiveRange || around_keyword) {
                response.metadata = {
                    total_lines: totalLines,
                    total_chars: targetContent.length,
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

        }).catch((error: Error) => ({
            success: false,
            error: `Failed to read OOXML: ${error.message}`
        }));
    }

    /**
     * 查找第一个包含关键词的行号
     */
    findFirstKeywordLine(lines: string[], keyword: string): number {
        const keywordLower = keyword.toLowerCase();

        for (let i = 0; i < lines.length; i++) {
            const lineText = this.extractTextFromXML(lines[i]).toLowerCase();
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
const ooxmlEditor = new OOXMLFileEditor();


export const readOoxml = async ({
    view_range = null,        // [start_line, end_line] 或 null (全部)
    include_line_numbers = true,
    return_metadata = false   // 是否返回元数据（文档总行数等）
}: IOOXMLReadOptions = {}): Promise<IOOXMLReadResponse> => {
    const result = await ooxmlEditor.read_ooxml({
        view_range,
        include_line_numbers,
        return_metadata
    });
    console.log('result.content', result)
    return result;
};

export const ooxmlReplace = async ({
    old_str,
    new_str,
    view_range = null,        // [start_line, end_line] 或 null (全部)
    include_line_numbers = true,
    return_metadata = false   // 是否返回元数据（文档总行数等）
}: IOOXMLReplaceOptions): Promise<IOOXMLReplaceResponse> => {
    // console.log(old_str, new_str, view_range, include_line_numbers, return_metadata)
    console.log('old_str', old_str)
    console.log('new_str', new_str)
    console.log('view_range', view_range)
    console.log('include_line_numbers', include_line_numbers)
    console.log('return_metadata', return_metadata)
    const result = await ooxmlEditor.ooxml_replace({
        old_str,
        new_str,
        view_range,
        include_line_numbers,
        return_metadata
    } as IOOXMLReplaceOptions);
    console.log(result)
    return result;
}

export const getDocumentMap = async (options: IDocMapOptions = {}): Promise<IDocMapResponse> => {
    console.log(options)
    const result = await ooxmlEditor.get_document_map(options);
    console.log(result)
    return result;
};
