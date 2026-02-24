import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { getChunks, clearChunks, getFormat } from '../ooxml-chunk-store';
import { markdownToWordOOXML } from 'chat-list/utils/mark-to-ooxml';

/**
 * 生成唯一的占位符字符串
 * 使用时间戳和随机字符串确保唯一性
 */
function generateUniquePlaceholder(): string {
    const timestamp = Date.now().toString(36);
    const randomStr = Math.random().toString(36).substring(2, 10);
    return `[[PLACEHOLDER_${timestamp}_${randomStr}]]`;
}

/**
 * 从完整的 OOXML package 中提取 body 内容
 * 用于 ooxmlReplace，它只需要文档片段而不是完整的 package
 */
function extractBodyFromOOXML(ooxmlPackage: string): string {
    // 尝试提取 <w:body>...</w:body> 之间的内容
    const bodyMatch = ooxmlPackage.match(/<w:body[^>]*>([\s\S]*?)<\/w:body>/i);
    if (bodyMatch && bodyMatch[1]) {
        // 移除末尾的 sectPr（section properties），因为这是文档级别的设置
        let bodyContent = bodyMatch[1];
        bodyContent = bodyContent.replace(/<w:sectPr[^>]*>[\s\S]*?<\/w:sectPr>/gi, '');
        bodyContent = bodyContent.replace(/<w:p>\s*<\/w:p>$/gi, ''); // 移除末尾空段落
        return bodyContent.trim();
    }
    // 如果没有找到 body 标签，返回原内容（可能是片段格式）
    return ooxmlPackage;
}

export const main: ITool['func'] = async ({ context, old_str, expected_count, use_insert }: any): Promise<any> => {
    const new_str = getChunks();
    const format = getFormat();
    
    if (!new_str) {
        return "Error: No replacement chunks found. Please call `append_ooxml_chunk` first.";
    }

    try {
        // use_insert 模式：先用占位符替换定位光标，然后插入完整内容
        // 适用于 Markdown 包含图片/mermaid 等需要完整 OOXML package 的场景
        if (use_insert && format === 'markdown') {
            // 第一步：生成唯一占位符
            const placeholder = generateUniquePlaceholder();
            
            // 第二步：用包含占位符的段落替换 old_str
            const placeholderParagraph = `<w:p><w:pPr><w:pStyle w:val="Normal"/></w:pPr><w:r><w:t>${placeholder}</w:t></w:r></w:p>`;
            await docApi.ooxmlReplace({
                old_str,
                new_str: placeholderParagraph,
                expected_count
            });
            
            // 第三步：调用 moveCursor 定位到占位符并删除它
            await docApi.moveCursor(placeholder);
            
            // 第四步：转换 Markdown 并在光标位置插入完整内容
            const ooxmlResults = await markdownToWordOOXML(new_str);
            if (ooxmlResults && ooxmlResults.length > 0) {
                await docApi.insertText(ooxmlResults[0].ooxml, {
                    type: 'ooxml',
                    position: 'Replace'  // 替换当前光标位置
                });
            }
            
            clearChunks();
            return { success: true, message: "Content replaced successfully using insert mode (supports images/mermaid)." };
        }
        
        // 默认模式：直接替换
        let finalOoxml = new_str;
        
        // 如果格式是 markdown，需要转换为 OOXML
        if (format === 'markdown') {
            const ooxmlResults = await markdownToWordOOXML(new_str);
            if (ooxmlResults && ooxmlResults.length > 0) {
                // 提取 body 内容用于替换
                finalOoxml = extractBodyFromOOXML(ooxmlResults[0].ooxml);
            }
        }
        
        const result = await docApi.ooxmlReplace({
            old_str,
            new_str: finalOoxml,
            expected_count
        });
        // Clear chunks after successful replacement
        clearChunks();
        return result;
    } catch (e: any) {
        return `Error: ${e.message}`;
    }
};

export default {
    "name": "commit_ooxml_replace",
    "description": "Execute the OOXML replacement using the chunks accumulated via `append_ooxml_chunk`. For Markdown content with images/mermaid diagrams, set use_insert=true to use a two-step approach: first replace old_str with an empty paragraph to position cursor, then insert the full OOXML package at that location.",
    "parameters": {
        "type": "object",
        "properties": {
            "old_str": {
                "type": "string",
                "description": "Exact string to replace (copy from read_ooxml output, excluding line numbers)"
            },
            "expected_count": {
                "type": "integer",
                "description": "Optional: expected occurrences for validation",
                "default": null
            },
            "use_insert": {
                "type": "boolean",
                "description": "Set to true when Markdown content contains images, mermaid diagrams, or other complex elements that require full OOXML package support. This uses a two-step approach: replace old_str with empty paragraph first, then insert full content at cursor position. Only works with format='markdown'. Default is false.",
                "default": false
            }
        },
        "required": ["old_str"]
    },
    func: main
} as unknown as ITool;
