/// <reference types="wps-jsapi-declare" />
// import {}= from "wps-jsapi-declare"
import { ITableOption } from "chat-list/types/api/sheet";
import { insertMarkdown, insertFootnoteToDoc, insertOoxml } from './mark-katex'
import { Footnote } from "chat-list/types/api/doc";
import { getDocumentSelectedText, getDocumentAllText } from './ooxml-text'
import { convertBase64ToOoxml } from 'chat-list/utils/word-to-ooxml'
import image, { flushPendingImages } from 'chat-list/utils/image';
import { parseFlatOpcMediaImages, listFlatOpcPartNames } from 'chat-list/utils/ooxml-media';
import { WordStyleConfig } from "chat-list/types/word-style";
import { getStyleConfig } from "chat-list/config/word-style";
import i18n from "chat-list/locales/i18n";
declare const wps: any;
// window.wps.WpsApplication = wps.WpsApplication;

const doc = {
    selectedText: ''
};

import { runCode as _runCode } from './code';

export { getDocumentStructure } from './doc-read';
export { setTitleStyle, setParagraphStyle, setTableStyle, setListStyle, setImageStyle } from './doc-style';

/**
 * 获取当前选择的文本的样式配置，或鼠标所在位置的默认样式配置
 */
export const getCurrentCursorStyle = async (): Promise<WordStyleConfig> => {
    // 获取默认样式配置作为基础
    const defaultConfig = getStyleConfig(i18n.resolvedLanguage as string);

    try {
        const selection = window.Application.ActiveDocument.Application.Selection;

        let font = selection.Font;
        let paragraphFormat = selection.ParagraphFormat;
        let style = selection.Style;

        const fontFamily = font.Name || defaultConfig.paragraph.fontFamily;
        const fontSize = font.Size || defaultConfig.paragraph.fontSize;
        const isBold = font.Bold === 1 || font.Bold === -1 || (font.Bold as any) === true;
        const isItalic = font.Italic === 1 || font.Italic === -1 || (font.Italic as any) === true;
        const isUnderline = font.Underline !== 0 && (font.Underline as any) !== 9999999 && font.Underline !== undefined;

        let fontColor = defaultConfig.paragraph.color;
        const colorVal = font.Color as any;
        // 9999999 is wdUndefined
        if (typeof colorVal === 'number' && colorVal !== -16777216 && colorVal !== 9999999 && colorVal !== 0xFF000000) {
            const r = colorVal & 0xFF;
            const g = (colorVal >> 8) & 0xFF;
            const b = (colorVal >> 16) & 0xFF;
            fontColor = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
        }

        let alignment: "start" | "center" | "end" | "both" = "start";
        switch (paragraphFormat.Alignment) {
            case 0: alignment = "start"; break; // wdAlignParagraphLeft
            case 1: alignment = "center"; break; // wdAlignParagraphCenter
            case 2: alignment = "end"; break; // wdAlignParagraphRight
            case 3: alignment = "both"; break; // wdAlignParagraphJustify
        }

        const spaceBefore = paragraphFormat.SpaceBefore >= 0 && (paragraphFormat.SpaceBefore as any) !== 9999999 ? paragraphFormat.SpaceBefore : defaultConfig.paragraph.spaceBefore;
        const spaceAfter = paragraphFormat.SpaceAfter >= 0 && (paragraphFormat.SpaceAfter as any) !== 9999999 ? paragraphFormat.SpaceAfter : defaultConfig.paragraph.spaceAfter;
        const lineSpacing = paragraphFormat.LineSpacing && (paragraphFormat.LineSpacing as any) !== 9999999 ? (paragraphFormat.LineSpacing / 12) : defaultConfig.paragraph.lineSpacing;
        const firstLineIndent = paragraphFormat.FirstLineIndent >= 0 && (paragraphFormat.FirstLineIndent as any) !== 9999999 ? paragraphFormat.FirstLineIndent : defaultConfig.paragraph.firstLineIndent;

        const paragraphStyle: WordStyleConfig['paragraph'] = {
            fontSize: fontSize,
            fontFamily: fontFamily,
            color: fontColor,
            alignment: alignment,
            spaceBefore: spaceBefore,
            spaceAfter: spaceAfter,
            lineSpacing: lineSpacing,
            firstLineIndent: firstLineIndent,
            bold: isBold,
            italic: isItalic,
            underline: isUnderline,
        };

        let headingLevel: number | null = null;
        try {
            const styleName = style.NameLocal || style.Name || '';
            if (typeof styleName === 'string') {
                if (styleName.includes('标题 1') || styleName.includes('Heading 1')) headingLevel = 1;
                else if (styleName.includes('标题 2') || styleName.includes('Heading 2')) headingLevel = 2;
                else if (styleName.includes('标题 3') || styleName.includes('Heading 3')) headingLevel = 3;
                else if (styleName.includes('标题 4') || styleName.includes('Heading 4')) headingLevel = 4;
                else if (styleName.includes('标题 5') || styleName.includes('Heading 5')) headingLevel = 5;
                else if (styleName.includes('标题 6') || styleName.includes('Heading 6')) headingLevel = 6;
            }
        } catch (e) {
            // ignore
        }

        const headings = { ...defaultConfig.headings };
        if (headingLevel && headingLevel >= 1 && headingLevel <= 6) {
            const headingKey = `h${headingLevel}` as keyof typeof headings;
            headings[headingKey] = {
                fontSize: String(fontSize),
                fontFamily: fontFamily,
                bold: isBold,
                alignment: alignment,
                spaceBefore: spaceBefore,
                spaceAfter: spaceAfter,
                lineSpacing: lineSpacing,
            };
        }

        const pageConfig: WordStyleConfig['page'] = {
            width: defaultConfig.page.width,
            height: defaultConfig.page.height,
            marginTop: defaultConfig.page.marginTop,
            marginBottom: defaultConfig.page.marginBottom,
            marginLeft: defaultConfig.page.marginLeft,
            marginRight: defaultConfig.page.marginRight,
        };

        return {
            headings,
            paragraph: paragraphStyle,
            numbering: defaultConfig.numbering,
            table: defaultConfig.table,
            page: pageConfig,
        };
    } catch (error) {
        console.error('获取当前样式失败:', error);
        return defaultConfig;
    }
}

/**
 * 在WPS文档中插入文本
 * @param text 要插入的文本
 * @param options 插入选项
 * @returns Promise
 */
export const insertText = async (text: string, options: {
    type?: 'text' | 'html' | 'title' | 'paragraph' | 'markdown' | 'ooxml' | 'base64' | 'svg'
    position?: string,
    style?: WordStyleConfig
} = {
        type: 'text',
        position: 'After'
    }): Promise<void> => {
    const { type = 'html', position = 'After', style } = options;
    if (position === 'Replace') {
        // 如果是替换，先删除选中文本,使用wpsjsapi删除选中文本
        window.Application.ActiveDocument.Application.Selection.Delete();
    }
    if (type === 'html') {
        window.Application.ActiveDocument.Application.Selection.Range.InsertXML(text);
    } else if (type == 'ooxml') {
        await insertOoxml(text);
    } else {
        const curStyle = await getCurrentCursorStyle();
        await insertMarkdown(text, {
            ...style,
            ...curStyle,
        });
    }
};

export const insertFileFromBase64 = async (
    base64String: string,
    position: 'End' | 'After' | 'Replace' = 'End'
): Promise<void> => {
    try {
        // 3. 构建Flat OPC格式的XML
        const flatOpcXml = await convertBase64ToOoxml(base64String);

        // 4. 根据position参数插入内容
        const selection = window.Application.ActiveDocument.Application.Selection;

        switch (position) {
            case 'End':
                // 移动到文档末尾
                selection.EndKey(6); // wdStory = 6
                selection.Range.InsertXML(flatOpcXml);
                break;
            case 'After':
                // 在当前位置之后插入
                selection.Collapse(0); // wdCollapseEnd = 0
                selection.Range.InsertXML(flatOpcXml);
                break;
            case 'Replace':
                // 替换当前选中内容
                selection.Range.InsertXML(flatOpcXml);
                break;
            default:
                selection.Range.InsertXML(flatOpcXml);
        }

        console.log('Word文档内容插入成功');

    } catch (error) {
        console.error('处理Word文档时出错:', error);
        throw error;
    }
};

/**
 * 在WPS文档中插入脚注
 * @param footnote 脚注对象
 * @returns Promise
 */
export const insertFootnote = async (footnote: Footnote) => {
    try {
        const range = window.Application.ActiveDocument.Application.Selection.Range;
        // WPS中插入脚注的实现
        await insertFootnoteToDoc(footnote, range);
        return Promise.resolve();
    } catch (error) {
        console.error("插入脚注失败:", error);
        return Promise.reject(error);
    }
};

function getExtensionFromMimeType(mimeType: string) {
    const extensions: any = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/gif': 'gif',
        'image/bmp': 'bmp',
        'image/webp': 'webp'
    };
    return extensions[mimeType.toLowerCase()] || 'png';
}

function base64ToBlob(base64Data: string) {
    // 去除Base64前缀（如"data:image/png;base64,"）
    const parts = base64Data.split(';base64,');
    const contentType = parts[0].split(':')[1];
    const raw = atob(parts[1]);
    const rawLength = raw.length;
    const uInt8Array = new Uint8Array(rawLength);

    for (let i = 0; i < rawLength; ++i) {
        uInt8Array[i] = raw.charCodeAt(i);
    }

    return new Blob([uInt8Array], { type: contentType });
}

/**
 * 在WPS文档中插入图片
 * @param base64 Base64编码的图片
 * @param width 宽度(可选)
 * @param height 高度(可选)
 * @param altTitle 替代文本标题(可选)
 * @param altDescription 替代文本描述(可选)
 * @param insertLocation 插入位置
 * @returns Promise
 */
export const insertImage = async (
    base64Data: string,
    width?: number,
    height?: number,
    altTitle?: string,
    altDescription?: string,
    // insertLocation = wps.WdInsertLocation.wdInsertAfter
) => {
    try {
        // 1. 解析Base64数据
        const parts = base64Data.split(';base64,');
        const contentType = parts[0].split(':')[1];
        const extension = getExtensionFromMimeType(contentType);

        const app = wps.WpsApplication();
        let tempDir;
        debugger;
        try {
            // 尝试使用活动工作簿的路径
            tempDir = app.ActiveDocument.Path;
            if (!tempDir) {
                tempDir = await wps.FileSystem.tmpdir();
            }
        } catch (e) {
            tempDir = await wps.FileSystem.tmpdir();
        }
        const tempFilePath = `${tempDir}/wps_temp_img_${Date.now()}.${extension}`;

        // 3. 确保目录存在
        try {
            await wps.FileSystem.mkdirSync(tempDir);
        } catch (e) {
            console.log("创建目录失败:", e);
            // 目录已存在或其他非致命错误可以忽略
        }


        // 4. 将Base64转换为二进制数据
        const binaryStr = atob(parts[1]);
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
        }

        let binaryString = '';
        bytes.forEach(byte => {
            binaryString += String.fromCharCode(byte);
        });

        await wps.FileSystem.writeAsBinaryString(tempFilePath, binaryString);

        // 5. 插入图片到Word
        app.Selection.InlineShapes.AddPicture(
            tempFilePath,
            false,
            true,
            null
        );

        // 6. 延迟删除临时文件
        setTimeout(async () => {
            try {
                await wps.FileSystem.Remove(tempFilePath);
            } catch (e) {
                console.warn("删除临时文件失败:", e);
            }
        }, 5000);

        return "图片插入成功";
    } catch (error: any) {
        console.error("插入Base64图片失败:", error);
        return "插入图片失败: " + error.message;
    }
};

/**
 * 在WPS文档中插入表格
 * @param values 表格数据
 * @param options 表格选项
 * @returns Promise
 */
export const insertTable = async (values: string[][], options: ITableOption) => {
    const {
        headerRowColor = '#80cf9c',
        headerFontColor = '#000000',
        firstRowColor = '#ffffff',
        secondRowColor = '#eaf8f0',
        footerRowColor = '#bbe7cc',
        borderColor = '#EDEDED',
        rowFontColor = '#000000',
        theme = 'LIGHT_GREY',
    } = options;

    // 检查是否有数据
    if (!values || values.length === 0) {
        console.error('Table values cannot be empty');
        return;
    }

    // 生成HTML表格
    let tableHtml = `<table style="border-collapse: collapse; width: 100%; border: 1px solid ${borderColor};">`;

    // 表头行（第一行）
    if (values.length > 0) {
        tableHtml += `<tr style="background-color: ${headerRowColor};">`;
        values[0].forEach(cell => {
            tableHtml += `<th style="padding: 8px; text-align: left; border: 1px solid ${borderColor}; color: ${headerFontColor};">${cell}</th>`;
        });
        tableHtml += '</tr>';
    }

    // 数据行（从第二行开始）
    for (let i = 1; i < values.length; i++) {
        // 为最后一行应用页脚样式
        const isLastRow = i === values.length - 1;
        const rowColor = isLastRow ? footerRowColor : (i % 2 === 0 ? secondRowColor : firstRowColor);

        tableHtml += `<tr style="background-color: ${rowColor};">`;
        values[i].forEach(cell => {
            tableHtml += `<td style="padding: 8px; text-align: left; border: 1px solid ${borderColor}; color: ${rowFontColor};">${cell}</td>`;
        });
        tableHtml += '</tr>';
    }

    tableHtml += '</table>';


    try {

        await window.Application.ActiveDocument.Application.Selection.Range.InsertXML(tableHtml);
        return true;
    } catch (error) {
        console.error('Failed to insert table:', error);
        return false;
    }
};


/**
 * 选区内含图片时，返回图片 markdown 形式（与 Word 版 getSelectedText 行为一致），
 * 使组件层可以用同样的规则识别纯图片选区。
 */
const getSelectedImagePlaceholder = (selRange?: any, selection?: any): string => {
    try {
        const count = selRange?.InlineShapes?.Count || selection?.InlineShapes?.Count || 0;
        console.log(`[wps-select] imagePlaceholder check: selRange.InlineShapes.Count=${selRange?.InlineShapes?.Count} selection.InlineShapes.Count=${selection?.InlineShapes?.Count} -> ${count > 0 ? 'IMAGE' : 'EMPTY'}`);
        return count > 0 ? '![image](placeholder)' : '';
    } catch (e) {
        console.log(`[wps-select] imagePlaceholder check failed: ${e}`);
        return '';
    }
};

/**
 * 获取当前选中的文本
 * @returns Promise<string>
 */
export const getSelectedText = async (range?: { start: number, end: number }): Promise<string> => {

    try {

        const app = wps.WpsApplication() as typeof window.Application;
        const selection = app.ActiveDocument.Application.Selection;

        // 优先使用调用方传入的固定选区范围，避免多次读取 Selection 导致的竞态
        const selStart = range ? range.start : selection.Start;
        const selEnd = range ? range.end : selection.End;
        const selectionType = range ? 2 : selection.Type;

        // 折叠的光标（打字/光标移动）视为无选择
        if (selStart === selEnd) {
            return "";
        }

        const selRange = app.ActiveDocument.Range(selStart, selEnd) as any;

        // 判断选择类型
        switch (selectionType) {
            case 7: // 内嵌图片选择
            case 8: // 浮动图片选择
                return getSelectedImagePlaceholder(selRange, selection);
            case 2: // 常规文本选择
                const result = await getDocumentSelectedText({ start: selStart, end: selEnd });;
                if (result) {
                    return result;
                }
                const plainText = (selRange.Text || '').trim();
                if (plainText) {
                    return plainText;
                }
                // 纯图片选区：文本为空但选区内有图片，返回图片 markdown 形式
                return getSelectedImagePlaceholder(selRange, selection);
            case 4:    // 整行选择
            case 5: // 整列选择
            // case 7: // 内嵌图片 InlineShape
            //     {
            //         const shape = selection.InlineShapes.Item(1);

            //         // 方法1: 使用Range获取图片数据
            //         const range = shape.Range;
            //         const base64Data = range.ExportAsFixedFormat(
            //            "",
            //           wps.Enum.wdExportFormatPNG,
            //             UseDocumentTextColor: false,
            //             IncludeMarkup: false
            //         );
            //         const inlineShape = selection.InlineShapes.Item(1);
            //         const imageBase64 = inlineShape.ImageData.GetPictureBase64();
            //         return "data:image/png;base64," + imageBase64;
            //     }

            // case 8: // 浮动图片 Shape
            //     {
            //         const shape = selection.ShapeRange.Item(1);
            //         const imageBase64 = shape.ImageData.GetPictureBase64();
            //         return "data:image/png;base64," + imageBase64;
            //     }
            case 6:  // 表格块选择
                return getTableSelectionText(selection);
            default:
                return "";
        }

        function getTableSelectionText(sel: any): string {
            try {
                // 尝试获取表格对象
                const table = sel.Tables.Item(1);
                let content = "";

                // 获取选择范围内的行和列
                const rows = sel.Rows.Count > 0 ? sel.Rows : table.Rows;
                const cols = sel.Columns.Count > 0 ? sel.Columns : table.Columns;

                for (let i = 1; i <= rows.Count; i++) {
                    const row = rows.Item(i);
                    for (let j = 1; j <= cols.Count; j++) {
                        const cell = row.Cells.Item(j);
                        content += cell.Range.Text.replace(/\r\a/g, "") + "\t"; // 移除单元格结束标记
                    }
                    content = content.trimEnd() + "\n"; // 移除行末多余制表符
                }
                return content.trimEnd(); // 移除最后多余换行
            } catch (error) {
                console.error("获取表格内容失败:", error);
                return "";
            }
        }
    } catch (error) {
        console.error("获取选中文本失败:", error);
        return "";
    }
};

/**
 * 运行代码
 */
export const runCode = _runCode;
/**
 * 获取文档内容
 * @param options.includeImages 为 true 时提取文档图片到项目文件夹并返回路径（默认 false，仅输出占位符）
 * @returns 文档内容文本
 */
export const getDocumentContent = async (options?: { includeImages?: boolean }): Promise<string> => {
    return await getDocumentAllText(options);
};

/**
 * 注册文本选择事件
 * @param callback 选择文本变化时的回调函数
 * @returns 取消注册的函数
 */
export const registSelectEvent = (callback: (text: string) => void) => {
    // 使用WPS的事件模型
    let eventHandler: any;
    let debounceTimer: any = null;

    try {
        const app = wps.WpsApplication() as typeof window.Application;

        async function OnSelectionChanged(doc: any) {
            // 打字、移动光标会连续触发 WindowSelectionChange，先做防抖
            if (debounceTimer) {
                clearTimeout(debounceTimer);
                debounceTimer = null;
            }

            let sel: any;
            try {
                sel = app.ActiveDocument.Application.Selection;
            } catch (error) {
                return;
            }
            if (!sel) {
                return;
            }

            const selectionType = sel.Type;
            const start = sel.Start;
            const end = sel.End;

            // 折叠的光标（打字/光标移动）或非常规文本选择，不视为用户主动选择。
            // 2=文本选择，7=内嵌图片，8=浮动图片：图片选择也要回调，供组件提示添加图片
            const isValidSelection = selectionType === 2 || selectionType === 7 || selectionType === 8;
            if (!isValidSelection || start === end) {
                doc.selectedText = "";
                callback("");
                return;
            }

            debounceTimer = setTimeout(async () => {
                try {
                    // 300ms 后校验选区没有变化：
                    // 打字/输入法（IME）组词过程中 Start/End 会持续变化，此时忽略
                    const cur = app.ActiveDocument.Application.Selection;
                    const curValid = cur && (cur.Type === 2 || cur.Type === 7 || cur.Type === 8);
                    if (!curValid || cur.Start !== start || cur.End !== end) {
                        return;
                    }
                    // 传入固定的选区范围，避免多次读取 Selection 导致的竞态
                    const text = await getSelectedText({ start, end });
                    const trimmed = (text || '').trim();
                    console.log(`[wps-select] type=${selectionType} range=[${start},${end}] len=${trimmed.length} isImg=${trimmed === '![image](placeholder)'} preview=${trimmed.slice(0, 50)}`);
                    doc.selectedText = trimmed;
                    callback(trimmed);
                } catch (error) {
                    console.error("处理选择变化失败:", error);
                }
            }, 300);
        }

        // 在WPS加载项开发中
        wps.ApiEvent.AddApiEventListener("WindowSelectionChange", OnSelectionChanged);


        // 返回清理函数
        return () => {
            try {
                if (debounceTimer) {
                    clearTimeout(debounceTimer);
                    debounceTimer = null;
                }
                if (OnSelectionChanged) {
                    wps.ApiEvent.RemoveApiEventListener("WindowSelectionChange", OnSelectionChanged);
                }
            } catch (error) {
                console.error("移除选择事件处理器失败:", error);
            }
        };
    } catch (error) {
        console.error("注册选择事件失败:", error);
        return () => { }; // 返回空函数作为回退
    }
};

/**
 * 获取所选图片的信息
 * @returns 图片标题和描述
 */
export const getSelectedImageInfo = async (): Promise<{ title: string, description: string } | null> => {
    try {
        const app = wps.WpsApplication();
        const selection = app.ActiveDocument.Application.Selection;

        // 检查选区中是否有图片
        if (selection.InlineShapes.Count > 0) {
            const image = selection.InlineShapes.Item(1);

            // WPS中可能使用不同的属性名获取替代文本
            // 假设WPS API中的替代文本属性
            const altText = image.AlternativeText || "";

            // 尝试从替代文本中提取标题和描述
            // WPS可能将标题和描述存储在一个字符串中
            let title = "";
            let description = "";

            if (altText.includes(":")) {
                const parts = altText.split(":");
                title = parts[0].trim();
                description = parts.slice(1).join(":").trim();
            } else {
                title = altText;
            }

            return {
                title: title,
                description: description
            };
        }

        return null;
    } catch (error) {
        console.error("获取所选图片信息失败:", error);
        return null;
    }
};

/**
 * 取消选择
 */
export function deselect() {
    try {
        const app = wps.WpsApplication();
        // 在WPS中取消选择通常是将光标移动到文档起始位置
        const selection = app.ActiveDocument.Application.Selection;
        selection.Collapse(1); // 折叠选区到起始位置
        doc.selectedText = '';
    } catch (error) {
        console.error("取消选择失败:", error);
    }
}

/**
 * 运行脚本（复用之前定义的runCode函数）
 */
export const runScript = runCode;

/**
 * 插入标题
 * @param titleText 标题文本
 * @param headingLevel 标题级别
 */
export async function insertTitle(titleText: string, headingLevel: number) {
    try {
        const app = wps.WpsApplication();
        const document = app.ActiveDocument;
        const selection = document.Application.Selection;

        // 移动到文档末尾
        selection.EndOf(6, 0); // 6 代表 wdStory (整个文档)，0 代表不扩展选区

        // 插入段落
        selection.TypeParagraph();
        selection.TypeText(titleText);

        // 获取刚插入的段落并设置样式
        const paragraph = selection.Paragraphs.Item(1);

        // 设置标题样式
        let styleName: string;
        switch (headingLevel) {
            case 0:
                styleName = "标题"; // Title
                break;
            case 0.5:
                styleName = "副标题"; // Subtitle
                break;
            case 1:
                styleName = "标题 1"; // Heading 1
                break;
            case 2:
                styleName = "标题 2"; // Heading 2
                break;
            case 3:
                styleName = "标题 3"; // Heading 3
                break;
            case 4:
                styleName = "标题 4"; // Heading 4
                break;
            case 5:
                styleName = "标题 5"; // Heading 5
                break;
            case 6:
                styleName = "标题 6"; // Heading 6
                break;
            default:
                styleName = "正文"; // Normal
        }

        paragraph.Style = styleName;

        // 设置段前段后间距
        paragraph.SpaceBefore = 6;
        paragraph.SpaceAfter = 6;

        return Promise.resolve();
    } catch (error) {
        console.error("插入标题失败:", error);
        return Promise.reject(error);
    }
}

/**
 * 插入段落
 * @param paragraphText 段落文本，可以是字符串或字符串数组
 * @returns Promise
 */
export async function insertParagraph(paragraphText: string | string[]) {
    try {
        const app = wps.WpsApplication();
        const document = app.ActiveDocument;
        const selection = document.Application.Selection;

        // 移动到文档末尾
        selection.EndOf(6, 0); // 6 代表 wdStory (整个文档)

        // 处理字符串类型的参数
        if (typeof paragraphText === 'string') {
            const paragraphs = paragraphText.split('\n');

            for (let i = 0; i < paragraphs.length; i++) {
                // 插入新段落
                selection.TypeParagraph();
                selection.TypeText(paragraphs[i]);

                // 设置段落样式
                const paragraph = selection.Paragraphs.Item(1);
                paragraph.Style = "正文"; // "Normal" 样式
                paragraph.SpaceAfter = 6;
                paragraph.SpaceBefore = 6;
            }
        }
        // 处理字符串数组类型的参数
        else if (Array.isArray(paragraphText)) {
            for (let i = 0; i < paragraphText.length; i++) {
                // 插入新段落
                selection.TypeParagraph();
                selection.TypeText(paragraphText[i]);

                // 设置段落样式
                const paragraph = selection.Paragraphs.Item(1);
                paragraph.Style = "正文"; // "Normal" 样式
                paragraph.SpaceAfter = 6;
                paragraph.SpaceBefore = 6;
            }
        }

        return Promise.resolve();
    } catch (error) {
        console.error("插入段落失败:", error);
        return Promise.reject(error);
    }
}

/**
 * 移除换行符
 * @returns Promise
 */
export function removeLineBreaks(): Promise<any> {
    return Promise.resolve();
}

/**
 * 打开对话框
 * @param fullUrl 对话框URL
 * @param options 对话框选项
 * @param callback 回调函数
 * @returns Promise
 */
export const openDialog = async (
    fullUrl: string,
    options: any = {},
    callback?: (result: any) => void
): Promise<void> => {
    const { height = 600, width = 300 } = options;
    const app = window.Application;//.ShowDialog(Util.GetUrlPath() + "dialog", "这是一个对话框网页", 400 * window.devicePixelRatio, 400 * window.devicePixelRatio, false)

    try {
        // WPS加载项对话框的实现
        // 假设WPS提供了类似的API，名称可能不同
        // app.ShowDialog({
        //     url: fullUrl,
        //     width: width,
        //     height: height
        // });

        const result = app.ShowDialog(fullUrl, "", width, height, false);
        console.log(result);
    } catch (error) {
        console.error("打开对话框失败:", error);
        throw error;
    }
}

export const showSidePanel = async (name: string, type: any) => {

}

export const getOoxml = async () => {
    const app = wps.WpsApplication() as typeof window.Application;
    const document = app.ActiveDocument;

    // 获取选中范围
    const range = document.Content;
    const plainText = range.Text;
    const xmlContent = range.WordOpenXML;
    return xmlContent;
}

export const updateOoxml = async (ooxml: string) => {
    await insertOoxml(ooxml);
}

export interface WpsExtractedImage {
    /** 图片在本次提取中的名称（image1、image2…） */
    name: string;
    /** 虚拟文件系统中的路径，可直接用于 markdown 或视觉读取 */
    path: string;
}

/**
 * 提取 WPS 文档图片并存入虚拟文件系统。
 *
 * - scope 'selection'（默认）：当前选区中的图片
 * - scope 'all'：整篇文档的所有媒体图片（按文档出现顺序）
 *
 * 通过 Flat OPC（Range.WordOpenXML）解析 /word/media/*，
 * 与 Word 版 extractImages 的 scope 'all' 路径使用同一套解析逻辑。
 */
export const extractImages = async (options?: {
    scope?: 'selection' | 'all';
}): Promise<WpsExtractedImage[]> => {
    const scope = options?.scope ?? 'selection';
    const t0 = performance.now();
    const app = wps.WpsApplication() as typeof window.Application;
    const document = app.ActiveDocument;
    const range = scope === 'all' ? document.Content : document.Application.Selection.Range;

    const ooxml: string = range.WordOpenXML;
    if (!ooxml) {
        console.warn(`[wps-extract] scope=${scope} WordOpenXML is EMPTY`);
        return [];
    }
    console.log(`[wps-extract] scope=${scope} WordOpenXML len=${ooxml.length} fetch=${(performance.now() - t0).toFixed(1)}ms hasBinaryData=${ooxml.includes('binaryData')} hasMedia=${ooxml.includes('/word/media/')}`);

    const medias = parseFlatOpcMediaImages(ooxml);
    console.log(`[wps-extract] parsed medias=${medias.length} parse=${(performance.now() - t0).toFixed(1)}ms targets=${medias.map(m => m.target).join(',')}`);
    if (medias.length === 0) {
        // 打印 XML 结构摘要，便于线上排查 Flat OPC 里媒体缺失的原因
        console.warn(`[wps-extract] no media found. parts: ${listFlatOpcPartNames(ooxml).slice(0, 500)}`);
        console.warn(`[wps-extract] xml head: ${ooxml.slice(0, 400)}`);
    }
    const out: WpsExtractedImage[] = [];
    for (let i = 0; i < medias.length; i++) {
        const b64Len = medias[i].base64.length;
        const path = image.setLazy(`data:image/png;base64,${medias[i].base64}`);
        out.push({ name: `image${i + 1}`, path });
        console.log(`[wps-extract] image${i + 1} target=${medias[i].target} base64Len=${b64Len} path=${path}`);
    }
    await flushPendingImages();
    console.log(`[wps-extract] done images=${out.length} total=${(performance.now() - t0).toFixed(1)}ms`);
    return out;
}


export interface ReplacementResult {
    success: boolean;
    successCount: number;
    failedReplacements: Array<{
        oldText: string;
        newText: string;
        comment?: string;
        reason: string;
    }>;
    message?: string;
}

export const replaceTextAndComment = async (replacements: { oldText: string; newText: string; comment?: string; }[]): Promise<ReplacementResult> => {
    try {
        const doc = window.Application.ActiveDocument;
        let successCount = 0;
        const failedReplacements: Array<{
            oldText: string;
            newText: string;
            comment?: string;
            reason: string;
        }> = [];

        // Define a function to delay execution slightly
        const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

        for (const replacement of replacements) {
            const { oldText, newText, comment } = replacement;
            if (!oldText) {
                failedReplacements.push({
                    oldText: oldText || '',
                    newText,
                    comment,
                    reason: 'oldText is empty'
                });
                continue;
            }

            const searchRange = doc.Content;

            searchRange.Find.ClearFormatting();
            searchRange.Find.Forward = true;
            searchRange.Find.MatchCase = true;
            searchRange.Find.MatchWholeWord = false; // Set to false to match substrings

            let found = (searchRange.Find.Execute as any)(oldText);

            if (!found) {
                failedReplacements.push({
                    oldText,
                    newText,
                    comment,
                    reason: 'Text not found'
                });
                continue;
            }

            let replacedInThisTurn = false;
            while (found) {
                searchRange.Text = newText;

                if (comment) {
                    doc.Comments.Add(searchRange, comment);
                }
                replacedInThisTurn = true;

                const currentPos = searchRange.End;
                const newSearchRange = doc.Range(currentPos, doc.Content.End) as any;

                newSearchRange.Find.ClearFormatting();
                newSearchRange.Find.Forward = true;
                newSearchRange.Find.MatchCase = true;
                newSearchRange.Find.MatchWholeWord = false;

                found = (newSearchRange.Find.Execute as any)(oldText);
                await sleep(100);
            }
            if (replacedInThisTurn) {
                successCount++;
            }
        }

        const result: ReplacementResult = {
            success: failedReplacements.length === 0,
            successCount,
            failedReplacements,
            message: ''
        };

        if (failedReplacements.length > 0) {
            const failMessages = failedReplacements.map(f => `"${f.oldText}" (${f.reason})`);
            result.message = `Replaced ${successCount} texts successfully. Failed to find: ${failMessages.join('; ')}`;
        } else {
            result.message = `Successfully replaced ${successCount} texts.`;
        }

        return result;
    } catch (error: any) {
        console.error("Error replacing text with WPS: " + error);
        return {
            success: false,
            successCount: 0,
            failedReplacements: replacements.map(r => ({
                oldText: r.oldText,
                newText: r.newText,
                comment: r.comment,
                reason: `Error: ${error.message}`
            })),
            message: `Error: ${error.message}`
        };
    }
};

export const updateDocumentContent = async (content: string) => {
    await insertOoxml(content);
}