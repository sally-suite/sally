/// <reference types="office-js" />
// @ts-ignore
import { ITableOption } from "chat-list/types/api/sheet";
import { pixelsToPoints } from './utils';
import { insertMarkdown, insertFootnoteToDoc } from './mark-katex'
import { Footnote, ParagraphStyle } from "chat-list/types/api/doc";
import { runCode } from "./code";
import { convertBase64ToOoxml } from 'chat-list/utils/word-to-ooxml'
import { getDocumentSelectedText, getDocumentAllText } from './ooxml-text'
import { WordStyleConfig } from "chat-list/types/word-style";
import { getStyleConfig } from "chat-list/config/word-style";
import i18n from "chat-list/locales/i18n";
import { TableStyle as BuiltinTableStyle, BorderStyle } from "chat-list/types/table-styles";


const doc = {
    selectedText: ''
}

let i = 0;
export const insertText = async (text: string, options: {
    type?: 'text' | 'html' | 'title' | 'paragraph' | 'markdown' | 'ooxml' | 'base64' | 'svg'
    position?: Word.InsertLocation,
    style?: WordStyleConfig
} = {
        type: 'text',
        position: Word.InsertLocation.after
    }): Promise<void> => {
    const { type = 'html', position = Word.InsertLocation.after, style = {} } = options;
    if (position == "Replace") {
        // 如果是替换，先删除选中文本
        await Word.run(async (context) => {
            var range = context.document.getSelection();
            range.delete();
            await context.sync();
        })
    }
    if (type == 'html') {
        return new Promise((resolve, reject) => {
            Office.context.document.setSelectedDataAsync(
                text,
                {
                    coercionType: type == 'html' ? Office.CoercionType.Html : Office.CoercionType.Text,

                },
                (asyncResult) => {
                    if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                        resolve(null);
                    } else {
                        reject(asyncResult.error);
                    }
                }
            );
        })
    } else if (type === 'ooxml') {
        await Word.run(async (context) => {
            // 获取当前选定的范围
            var range = context.document.getSelection();
            // 在选定范围中插入文件
            range = await range.insertOoxml(text, position);
            const emptyRange = range.insertText("", Word.InsertLocation.after);
            emptyRange.select();
            await context.sync();
        })

    } else if (type === 'svg') {
        return new Promise((resolve, reject) => {
            Office.context.document.setSelectedDataAsync(
                text,
                {
                    coercionType: Office.CoercionType.XmlSvg,
                },
                (asyncResult) => {
                    if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                        resolve(null);
                    } else {
                        reject(asyncResult.error);
                    }
                }
            );
        })
    } else if (type === 'base64') {
        await Word.run(async (context) => {
            // 获取当前选定的范围
            var range = context.document.getSelection();
            // 在选定范围中插入文件
            range = await range.insertFileFromBase64(text, position);
            const emptyRange = range.insertText("", Word.InsertLocation.after);
            emptyRange.select();
            await context.sync();
        })
    } else {
        // if(style){
        //     await insertMarkdown(text, style)
        // }else{
        //     const curStyle = await getCurrentCursorStyle();
        //     await insertMarkdown(text, curStyle)
        // }
        const curStyle = await getCurrentCursorStyle();
        await insertMarkdown(text, {
            ...curStyle,
            ...style,
        });
    }

    // return await Word.run(async function (context) {
    //     // 获取当前选定的范围
    //     var range = context.document.getSelection();
    //     // 在选定范围中插入文本
    //     const instance = new MarkdownToWord();
    //     console.log('text', text)
    //     instance.insertMarkdown(text);
    //     return context.sync();
    // });
}
/**
 * 获取当前选择的文本的样式配置，或鼠标标所在位置的默认样式配置
 */
export const getCurrentCursorStyle = async (): Promise<WordStyleConfig> => {
    // 获取默认样式配置作为基础
    const defaultConfig = getStyleConfig(i18n.resolvedLanguage);

    try {
        return await Word.run(async (context) => {
            const selection = context.document.getSelection();
            selection.load(['isEmpty', 'font', 'paragraphs']);
            await context.sync();

            // 获取段落
            const paragraphs = selection.paragraphs;
            paragraphs.load(['items']);
            await context.sync();

            let paragraph: Word.Paragraph | null = null;
            if (paragraphs.items.length > 0) {
                paragraph = paragraphs.items[0];
            }

            // 如果有选中文本，获取选中文本的字体样式
            let font: Word.Font | null = null;
            if (!selection.isEmpty) {
                font = selection.font;
                font.load(['name', 'size', 'bold', 'italic', 'underline', 'color', 'highlightColor']);
            }

            // 获取段落格式
            let paragraphFormat: {
                alignment?: Word.Alignment;
                spaceBefore?: number;
                spaceAfter?: number;
                lineSpacing?: number;
                firstLineIndent?: number;
                styleBuiltIn?: Word.BuiltInStyleName;
            } = {};

            if (paragraph) {
                paragraph.load(['alignment', 'spaceBefore', 'spaceAfter', 'lineSpacing', 'firstLineIndent', 'styleBuiltIn', 'font']);
                await context.sync();

                paragraphFormat = {
                    alignment: paragraph.alignment as Word.Alignment,
                    spaceBefore: paragraph.spaceBefore,
                    spaceAfter: paragraph.spaceAfter,
                    lineSpacing: paragraph.lineSpacing,
                    firstLineIndent: paragraph.firstLineIndent,
                    styleBuiltIn: paragraph.styleBuiltIn as Word.BuiltInStyleName,
                };

                // 如果没有选中文本，使用段落的字体
                if (!font) {
                    font = paragraph.font;
                    font.load(['name', 'size', 'bold', 'italic', 'underline', 'color', 'highlightColor']);
                }
            }

            await context.sync();

            // 获取字体属性
            const fontFamily = font?.name || defaultConfig.paragraph.fontFamily;
            const fontSize = font?.size || defaultConfig.paragraph.fontSize;
            const isBold = font?.bold || false;
            const isItalic = font?.italic || false;
            const isUnderline = font?.underline !== Word.UnderlineType.none && font?.underline !== undefined;
            const fontColor = font?.color || defaultConfig.paragraph.color;

            // 获取段落对齐方式
            const alignment = convertWordAlignment(paragraphFormat.alignment);

            // 判断是否为标题段落
            const headingLevel = getHeadingLevel(paragraphFormat.styleBuiltIn);

            // 构建段落样式
            const paragraphStyle: WordStyleConfig['paragraph'] = {
                fontSize: fontSize,
                fontFamily: fontFamily,
                color: fontColor,
                alignment: alignment,
                spaceBefore: paragraphFormat.spaceBefore ?? defaultConfig.paragraph.spaceBefore,
                spaceAfter: paragraphFormat.spaceAfter ?? defaultConfig.paragraph.spaceAfter,
                lineSpacing: paragraphFormat.lineSpacing ? paragraphFormat.lineSpacing / 12 : defaultConfig.paragraph.lineSpacing,
                firstLineIndent: paragraphFormat.firstLineIndent ?? defaultConfig.paragraph.firstLineIndent,
                bold: isBold,
                italic: isItalic,
                underline: isUnderline,
            };
            console.log(paragraphStyle)

            // 构建标题样式 - 基于当前段落是否为标题
            const headings = { ...defaultConfig.headings };

            if (headingLevel && headingLevel >= 1 && headingLevel <= 6) {
                const headingKey = `h${headingLevel}` as keyof typeof headings;
                headings[headingKey] = {
                    fontSize: String(fontSize),
                    fontFamily: fontFamily,
                    bold: isBold,
                    alignment: alignment,
                    spaceBefore: paragraphFormat.spaceBefore ?? defaultConfig.headings[headingKey].spaceBefore,
                    spaceAfter: paragraphFormat.spaceAfter ?? defaultConfig.headings[headingKey].spaceAfter,
                    lineSpacing: paragraphFormat.lineSpacing ? paragraphFormat.lineSpacing / 12 : defaultConfig.headings[headingKey].lineSpacing,
                };
            }

            // 构建页面配置 - 使用默认值，因为pageSetup在Body上不可用
            const pageConfig: WordStyleConfig['page'] = {
                width: defaultConfig.page.width,
                height: defaultConfig.page.height,
                marginTop: defaultConfig.page.marginTop,
                marginBottom: defaultConfig.page.marginBottom,
                marginLeft: defaultConfig.page.marginLeft,
                marginRight: defaultConfig.page.marginRight,
            };

            // 返回完整的样式配置
            return {
                headings,
                paragraph: paragraphStyle,
                numbering: defaultConfig.numbering,
                table: defaultConfig.table,
                page: pageConfig,
            };
        });
    } catch (error) {
        console.error('获取当前样式失败:', error);
        // 出错时返回默认配置
        return defaultConfig;
    }
}

/**
 * 将Word对齐方式转换为样式配置中的对齐方式
 */
function convertWordAlignment(alignment: Word.Alignment | undefined): "start" | "center" | "end" | "both" {
    switch (alignment) {
        case Word.Alignment.left:
            return "start";
        case Word.Alignment.centered:
            return "center";
        case Word.Alignment.right:
            return "end";
        case Word.Alignment.justified:
            return "both";
        default:
            return "start";
    }
}

/**
 * 根据内置样式名称获取标题级别
 */
function getHeadingLevel(styleBuiltIn: Word.BuiltInStyleName | undefined): number | null {
    if (!styleBuiltIn) return null;

    switch (styleBuiltIn) {
        case Word.BuiltInStyleName.title:
            return 0;
        case Word.BuiltInStyleName.heading1:
            return 1;
        case Word.BuiltInStyleName.heading2:
            return 2;
        case Word.BuiltInStyleName.heading3:
            return 3;
        case Word.BuiltInStyleName.heading4:
            return 4;
        case Word.BuiltInStyleName.heading5:
            return 5;
        case Word.BuiltInStyleName.heading6:
            return 6;
        default:
            return null;
    }
}

export const insertFileFromBase64 = async (base64String: string, position?: 'End' | 'After' | 'Replace'): Promise<void> => {
    return await Word.run(async (context) => {
        // 获取当前选定的范围
        var range = context.document.getSelection();
        // 在选定范围中插入文件
        range = await range.insertFileFromBase64(base64String, position || Word.InsertLocation.after);
        const emptyRange = range.insertText("\n", Word.InsertLocation.after);
        emptyRange.select();
        await context.sync();
    });
}

export const insertFileFromBase64_1 = async (
    base64String: string,
    position: 'End' | 'After' | 'Replace' = 'End'
): Promise<void> => {
    try {
        // 3. 构建Flat OPC格式的XML
        const flatOpcXml = await convertBase64ToOoxml(base64String);
        OfficeExtension.config.extendedErrorLogging = true;
        await Word.run(async (context) => {
            // 获取当前选定的范围
            var range = context.document.getSelection();
            // 在选定范围中插入文件
            await range.insertOoxml(flatOpcXml, position);
            await context.sync();
        });

    } catch (error) {
        console.error('处理Word文档时出错:', error);
        throw error;
    }
};

// 插入一个段落
// export const insertParagraph = async (text: string, position: Word.InsertLocation = Word.InsertLocation.after): Promise<void> => {
//     const context = await Word.run(async (context) => context);
//     const selection = context.document.getSelection();
//     const paragraph = selection.insertParagraph(text, position);
//     paragraph.font.bold = false;
//     return context.sync();
// }

export const insertFootnote = async (footnote: Footnote) => {
    return await Word.run(async function (context) {
        // 获取当前选定的范围
        var range = context.document.getSelection();
        // 在选定范围中插入文本
        await insertFootnoteToDoc(footnote, range)
        return context.sync();
    });
}

export const insertImage = async (
    base64: string,
    width?: number,
    height?: number,
    altTitle?: string,
    altDescription?: string,
    insertLocation = Word.InsertLocation.after
) => {
    return await Word.run(async function (context) {
        let range;

        if (insertLocation === Word.InsertLocation.end) {
            range = context.document.body.getRange(Word.InsertLocation.end);
        } else {
            range = context.document.getSelection();
        }

        const img = base64.split(',')[1];

        const picture = range.insertInlinePictureFromBase64(img, insertLocation);

        picture.load(["width", "height"]);
        await context.sync();

        if (altTitle) {
            picture.altTextTitle = altTitle;
        }

        if (altDescription) {
            picture.altTextDescription = altDescription;
        }

        if (width && height) {
            picture.width = Math.round(pixelsToPoints(width));
            picture.height = Math.round(pixelsToPoints(height));
        }

        // ⭐ 关键：设置所在段落居中
        const paragraph = picture.paragraph;
        paragraph.alignment = Word.Alignment.centered;

        await context.sync();
    });
};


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
    const context = await Word.run(async (context) => context);
    // 获取当前文档的内容
    var body = context.document.getSelection();

    // 插入一个新的表格
    var table = body.insertTable(values.length, values[0].length, Word.InsertLocation.after, values);

    table.getBorder(Word.BorderLocation.all).color = borderColor;

    for (let i = 0; i < values.length; i++) {
        if (i == 0) {
            for (let j = 0; j < values[i].length; j++) {
                let cell = table.getCell(i, j);
                cell.parentRow.font.color = headerFontColor;
                cell.parentRow.font.bold = true;
                cell.shadingColor = headerRowColor;
                cell.parentRow.setCellPadding(Word.CellPaddingLocation.top, 5);
                cell.parentRow.setCellPadding(Word.CellPaddingLocation.bottom, 5);
                cell.parentRow.setCellPadding(Word.CellPaddingLocation.left, 5);
                cell.parentRow.setCellPadding(Word.CellPaddingLocation.right, 5);
            }
            continue
        }
        for (let j = 0; j < values[i].length; j++) {
            let cell = table.getCell(i, j);
            cell.parentRow.font.color = rowFontColor;
            cell.parentRow.font.bold = false;
            cell.parentRow.setCellPadding(Word.CellPaddingLocation.top, 5);
            cell.parentRow.setCellPadding(Word.CellPaddingLocation.bottom, 5);
            cell.parentRow.setCellPadding(Word.CellPaddingLocation.left, 5);
            cell.parentRow.setCellPadding(Word.CellPaddingLocation.right, 5);
            if (i % 2 == 0) {
                cell.shadingColor = secondRowColor;
            } else {
                cell.shadingColor = firstRowColor;
            }
        }
    }
    // 执行 Word 操作
    return context.sync();

}

export const getSelectedText = async (): Promise<string> => {

    const selected = await getDocumentSelectedText();
    if (selected) {
        return selected;
    }

    const context = await Word.run(async (context) => context)
    var selection = context.document.getSelection();
    selection.load(['isEmpty', 'text', 'inlinePictures'])

    await context.sync()
    if (selection.isEmpty) {
        return "";
    } else {
        return selection.text?.trim();
    }
}

export const getDocumentContent = async () => {
    return await getDocumentAllText();
}

/**
 * 读取文档中已存在的内置标题样式（Title / Heading 1-6）。
 *
 * 用于「快路径」：若文档已经用内置标题样式排版，直接复用其结构（标题 + 各级标题），
 * 避免再走大模型分析。检测到至少一个内置标题时返回 { title, headings }，否则返回 null。
 */
export const getDocumentStructure = async (): Promise<{
    title: string;
    headings: { level: number; text: string; index: number }[];
} | null> => {
    return await Word.run(async (context) => {
        try {
            const paragraphs = context.document.body.paragraphs;
            paragraphs.load(['items', 'text', 'styleBuiltIn']);
            await context.sync();

            let title = '';
            const headings: { level: number; text: string; index: number }[] = [];
            let index = 0;

            for (let i = 0; i < paragraphs.items.length; i++) {
                const paragraph = paragraphs.items[i];
                const text = (paragraph.text || '').trim();
                if (!text) continue;

                const level = getHeadingLevel(paragraph.styleBuiltIn as Word.BuiltInStyleName | undefined);
                if (level === null) continue;

                if (level === 0) {
                    if (!title) title = text;
                } else if (level >= 1 && level <= 6) {
                    headings.push({ level, text, index: index++ });
                }
            }

            return headings.length > 0 ? { title, headings } : null;
        } catch (error) {
            console.error("读取文档结构失败，回退大模型分析:", error);
            return null;
        }
    });
}

export const updateDocumentContent = async (content: string) => {
    return "";
}

export const registSelectEvent = (callback: (text: string) => void) => {
    const handler = async () => {
        // 获取当前选定的图片
        // Word.run(async (context) => {
        //     const range = context.document.getSelection();
        //     await context.sync();
        //     // 获取图片
        //     const images = range.inlinePictures;
        //     await context.load(images);
        //     await context.sync();
        //     console.log(images.items.length)
        //     if (images.items.length > 0) {
        //         const image = images.items[0];
        //         image.load(['altTextTitle', 'altTextDescription', 'width', 'height']);
        //         await context.sync();
        //         console.log("Selected image: " + image.altTextTitle);
        //         const result = image.getBase64ImageSrc();
        //         await context.sync();
        //         console.log(result)
        //         console.log(('data' + result.value))
        //     }
        //     callback('');
        // })

        // 处理文档选择文本事件
        // Office.context.document.getSelectedDataAsync(Office.CoercionType.Html, function (result: any) {
        //     if (result.status === Office.AsyncResultStatus.Succeeded) {
        //         doc.selectedText = result.value;
        //         console.log(result.value)
        //         callback(result.value);
        //     } else {
        //         console.error("Error getting selected text: " + result.error.message);
        //     }
        // });
        // const start = new Date().getTime();
        doc.selectedText = await getSelectedText();

        // const end = new Date().getTime();
        // console.log("getSelectedText time: " + (end - start) + "ms");

        callback(doc.selectedText);
    }
    Office.context?.document?.addHandlerAsync(Office.EventType.DocumentSelectionChanged, handler);
    return () => {
        Office.context.document.removeHandlerAsync(Office.EventType.DocumentSelectionChanged, {
            handler
        });
    }
}

export const getSelectedImageInfo = (): Promise<{ title: string, description: string }> => {
    return Word.run(async (context) => {
        const range = context.document.getSelection();
        await context.sync();

        const images = range.inlinePictures;
        await context.load(images);

        await context.sync();
        if (images.items.length > 0) {
            const image = images.items[0];
            image.load(['altTextTitle', 'altTextDescription']);
            await context.sync();
            const result = image.getBase64ImageSrc();
            await context.sync();
            // console.log(result)
            const mimeType = "image/png";
            const dataUrl = `data:${mimeType};base64,${result.value}`;
            return {
                title: image.altTextTitle,
                description: image.altTextDescription,
                src: dataUrl
            }
        }
        return null;
    });
}

export function deselect() {
    doc.selectedText = '';
}

export const runScript = runCode;


export async function insertTitle(titleText: string, headingLevel: number) {
    return await Word.run(async (context) => {
        const doc = context.document;
        const body = doc.body;

        let headingStyle: any;
        switch (headingLevel) {
            case 0:
                headingStyle = Word.BuiltInStyleName.title
                break;
            case 0.5:
                headingStyle = Word.BuiltInStyleName.subtitle
                break;
            case 1:
                headingStyle = Word.BuiltInStyleName.heading1;
                break;
            case 2:
                headingStyle = Word.BuiltInStyleName.heading2;
                break;
            case 3:
                headingStyle = Word.BuiltInStyleName.heading3;
                break;
            case 4:
                headingStyle = Word.BuiltInStyleName.heading4;
                break;
            case 5:
                headingStyle = Word.BuiltInStyleName.heading5;
                break;
            case 6:
                headingStyle = Word.BuiltInStyleName.heading6;
                break;
            default:
                headingStyle = Word.BuiltInStyleName.normal;
        }

        const paragraph = body.insertParagraph(titleText, Word.InsertLocation.end);
        paragraph.styleBuiltIn = headingStyle;
        paragraph.spaceAfter = 6;
        paragraph.spaceBefore = 6;
        await context.sync();
    });
}

export async function setTitleStyle(headerText: string, {
    level,
    fontSize, // pt
    lineSpacing, // 行距，根据lineSpacingUnit决定单位
    lineSpacingUnit = 'lines', // 'lines' | 'points' - 指定行距单位
    fontFamily,
    spacingBefore, // 可以是行数或磅数
    spacingAfter, // 可以是行数或磅数
    spacingUnit = 'points', // 'lines' | 'points' - 指定间距单位
    fontWeight,
    color,
    textAlignment = 'left',
    matchMode = 'contain' // 新增：匹配模式 'exact' | 'contain' | 'start'，默认为 contain 以支持 "2.1 XX" 匹配 "XX"
}: {
    level: number,
    fontSize: number, // pt
    lineSpacing: number, // 行距，根据lineSpacingUnit决定单位
    lineSpacingUnit?: 'lines' | 'points', // 行距单位，默认为points
    fontFamily: string,
    spacingBefore: number, // 段前间距
    spacingAfter: number, // 段后间距
    spacingUnit?: 'lines' | 'points', // 间距单位，默认为points
    fontWeight: string,
    color: string,
    textAlignment?: 'left' | 'center' | 'right',
    matchMode?: 'exact' | 'contain' | 'start' // 匹配模式
}) {
    return await Word.run(async (context) => {
        try {
            // 方案一：使用更精确的搜索条件
            const searchResults = context.document.body.search(headerText, {
                ignorePunct: false,
                ignoreSpace: false,
                matchCase: false,
                matchPrefix: false,
                matchSuffix: false,
                matchWholeWord: true, // 改为true，确保完整词匹配
                matchWildcards: false
            });

            searchResults.load(['items']);
            await context.sync();

            let processedCount = 0;
            const validMatches: { paragraph: Word.Paragraph, foundRange: Word.Range }[] = [];

            // 验证每个匹配结果
            for (let i = 0; i < searchResults.items.length; i++) {
                const foundRange = searchResults.items[i];

                // 获取包含该范围的段落
                const paragraphs = foundRange.paragraphs;
                paragraphs.load(['items', 'text']);
                await context.sync();

                for (let j = 0; j < paragraphs.items.length; j++) {
                    const paragraph = paragraphs.items[j];
                    const paragraphText = paragraph.text.trim();
                    console.log(paragraphText);

                    // 验证段落是否符合标题条件
                    let isValidTitle = false;

                    switch (matchMode) {
                        case 'exact':
                            // 精确匹配：段落文本完全等于标题文本
                            isValidTitle = paragraphText === headerText.trim();
                            break;
                        case 'start':
                            // 开头匹配：段落以标题文本开头
                            isValidTitle = paragraphText.startsWith(headerText.trim());
                            break;
                        case 'contain':
                        default:
                            // 包含匹配：段落包含标题文本（原始行为）
                            isValidTitle = paragraphText.includes(headerText.trim());
                            break;
                    }

                    // 额外验证：检查段落长度是否合理（标题通常不会太长）
                    const isReasonableLength = paragraphText.length <= 200; // 可调整

                    // 额外验证：检查是否在表格中（表格中的文本通常不是标题）
                    let isInTable = false;
                    try {
                        const parentTable = paragraph.parentTable;
                        parentTable.load();
                        await context.sync();
                        isInTable = true;
                    } catch (e) {
                        // 如果获取parentTable失败，说明不在表格中
                        isInTable = false;
                    }

                    if (isValidTitle && isReasonableLength && !isInTable) {
                        validMatches.push({ paragraph, foundRange });
                    }
                }
            }

            // 处理验证通过的匹配项
            for (const { paragraph, foundRange } of validMatches) {
                // 设置为标题样式
                const builtInStyle = getBuiltInHeadingStyle(level);
                if (builtInStyle) {
                    paragraph.styleBuiltIn = builtInStyle;
                }

                // 设置整个段落的字体格式（而不仅仅是搜索到的文本范围）
                paragraph.font.name = fontFamily;
                paragraph.font.size = fontSize;
                paragraph.font.bold = fontWeight === 'bold' || fontWeight === '700';
                paragraph.font.color = color;
                paragraph.font.italic = false;

                // 计算段前段后间距（转换单位）
                const spacingUnitValue = spacingUnit || 'points';
                const spaceBeforePoints = spacingUnitValue === 'lines' ? spacingBefore * fontSize * 1.2 : spacingBefore;
                const spaceAfterPoints = spacingUnitValue === 'lines' ? spacingAfter * fontSize * 1.2 : spacingAfter;

                // 计算行距（转换单位）
                const lineSpacingUnitValue = lineSpacingUnit || 'points';
                const lineSpacingPoints = lineSpacingUnitValue === 'lines' ? lineSpacing * 12 : lineSpacing;

                // 设置段落格式
                paragraph.spaceAfter = spaceAfterPoints;
                paragraph.spaceBefore = spaceBeforePoints;
                paragraph.lineSpacing = lineSpacingPoints;
                paragraph.lineUnitAfter = 0;
                paragraph.lineUnitBefore = 0;

                if (textAlignment) {
                    paragraph.alignment = getWordAlignment(textAlignment);
                }

                processedCount++;
            }

            await context.sync();

            if (processedCount > 0) {
                return {
                    success: true,
                    message: `成功设置 ${processedCount} 个匹配的标题段落为 ${level} 级标题`,
                    matchCount: processedCount,
                    totalFound: searchResults.items.length
                };
            } else {
                return {
                    success: false,
                    message: `未找到符合条件的标题段落："${headerText}"（共找到 ${searchResults.items.length} 个文本匹配，但均不符合标题条件）`,
                    matchCount: 0,
                    totalFound: searchResults.items.length
                };
            }

        } catch (error) {
            console.error('设置标题时出错:', error);
            return {
                success: false,
                message: `设置标题时出错: ${error.message}`,
                matchCount: 0
            };
        }
    });
}


export async function setParagraphStyle(options: ParagraphStyle) {
    return await Word.run(async (context) => {
        try {
            const paragraphs = context.document.body.paragraphs;
            paragraphs.load(['items']);
            await context.sync();

            let processedCount = 0;
            let skippedHeadings = 0;
            let skippedEmpty = 0;
            let skippedTables = 0;
            let skippedLists = 0; // 新增：跳过的列表段落计数

            for (let i = 0; i < paragraphs.items.length; i++) {
                const paragraph = paragraphs.items[i];

                // 加载段落信息，包括 parentTableCell 和 isListItem
                paragraph.load(['styleBuiltIn', 'text', 'parentTableCellOrNullObject', 'isListItem']);
                await context.sync();

                const text = paragraph.text;
                // console.log(text)
                if (text.includes('\u000B')) {
                    // 替换成换行符或空格，根据需要调整
                    const newText = text.replace(/\u000B/g, '\n'); // 或使用 ' ' 空格

                    // 替换段落内容（注意：样式会保留）
                    paragraph.insertText(newText, Word.InsertLocation.replace);
                    await context.sync();
                }

                // 检查是否为标题段落
                if (isHeadingParagraph(paragraph)) {
                    skippedHeadings++;
                    continue;
                }

                // 计算各种间距
                const spacingUnitValue = options.spacingUnit || 'points';
                const spaceBeforePoints = spacingUnitValue === 'lines' ? options.spacingBefore * 12 : options.spacingBefore;
                const spaceAfterPoints = spacingUnitValue === 'lines' ? options.spacingAfter * 12 : options.spacingAfter;

                const lineSpacingUnitValue = options.lineSpacingUnit || 'points';
                const lineSpacingPoints = lineSpacingUnitValue === 'lines' ? options.lineSpacing * 12 : options.lineSpacing;

                const indentUnitValue = options.firstLineIndentUnit || 'characters';
                const firstLineIndentPoints = indentUnitValue === 'characters' ? options.firstLineIndent * options.fontSize : options.firstLineIndent;


                // 检查是否在表格中
                if (options.skipTables !== false) {
                    // 尝试访问 parentTableCell，如果段落在表格中则不会抛出错误
                    const tableCell = paragraph.parentTableCellOrNullObject;
                    if (!tableCell.isNullObject) {
                        // 如果到达这里，说明段落在表格中
                        paragraph.font.name = options.fontFamily;
                        paragraph.font.size = options.fontSize;
                        paragraph.spaceAfter = 0;
                        paragraph.spaceBefore = 0;
                        paragraph.lineSpacing = lineSpacingPoints;
                        skippedTables++;
                        continue;
                    }
                }


                // 检查是否为列表段落
                if (options.skipLists !== false && paragraph.isListItem) {
                    paragraph.font.name = options.fontFamily;
                    paragraph.font.size = options.fontSize;
                    paragraph.spaceAfter = 0;
                    paragraph.spaceBefore = 0;
                    paragraph.lineSpacing = lineSpacingPoints;
                    skippedLists++;
                    continue;
                }

                // 检查是否为空段落
                if (options.skipEmptyParagraphs && paragraph.text.trim().length === 0) {
                    skippedEmpty++;
                    continue;
                }

                // 直接设置字体格式（不检查ContentControl）
                paragraph.font.name = options.fontFamily;
                paragraph.font.size = options.fontSize;
                paragraph.font.bold = options.fontWeight === 'bold' || options.fontWeight === '700';
                paragraph.font.color = options.color;
                paragraph.font.italic = false;

                // 设置段落格式
                paragraph.spaceAfter = spaceAfterPoints;
                paragraph.spaceBefore = spaceBeforePoints;
                paragraph.lineSpacing = lineSpacingPoints;
                paragraph.firstLineIndent = firstLineIndentPoints;

                if (options.textAlignment) {
                    paragraph.alignment = getWordAlignment(options.textAlignment);
                }

                paragraph.lineUnitAfter = 0;
                paragraph.lineUnitBefore = 0;

                processedCount++;
            }

            await context.sync();

            return {
                success: true,
                message: `成功设置 ${processedCount} 个段落的格式`,
                processedCount: processedCount,
                skippedHeadings: skippedHeadings,
                skippedEmpty: skippedEmpty,
                skippedTables: skippedTables,
                skippedLists: skippedLists, // 新增：返回跳过的列表段落数
                totalParagraphs: paragraphs.items.length
            };

        } catch (error) {
            console.error('设置段落格式时出错:', error);
            return {
                success: false,
                message: `设置段落格式时出错: ${error.message}`,
                processedCount: 0,
                skippedHeadings: 0,
                skippedEmpty: 0,
                skippedTables: 0,
                skippedLists: 0, // 新增
                totalParagraphs: 0
            };
        }
    });
}

// ── 表格样式辅助函数 ──────────────────────────────────────

function toWordBorderType(type: string | undefined): Word.BorderType {
    switch (type) {
        case 'double': return Word.BorderType.double;
        case 'thick': return Word.BorderType.single; // Word.BorderType 无 thick，用粗单线替代
        case 'nil': return Word.BorderType.none;
        default: return Word.BorderType.single;
    }
}

// 颜色统一转为 #RRGGBB 形式（Word 边框/底纹/字体均接受）
function toWordColor(color: string | undefined): string {
    if (!color) return '';
    return color.indexOf('#') === 0 ? color : '#' + color;
}

// size 单位为 1/8 磅，转成磅
function toWordBorderSize(size: number | undefined): number {
    return size ? size / 8 : 0.5;
}

function applyTableBorderStyle(border: Word.TableBorder, style?: BorderStyle) {
    if (!style || style.type === 'nil') {
        border.type = Word.BorderType.none;
        return;
    }
    border.type = toWordBorderType(style.type);
    if (style.color) border.color = toWordColor(style.color);
    if (style.size) border.size = toWordBorderSize(style.size);
}

export async function setTableStyle(options: { theme?: string; config?: BuiltinTableStyle }): Promise<void> {
    const config = options?.config;
    if (!config) return;

    await Word.run(async (context) => {
        const tables = context.document.body.tables;
        tables.load('items');
        await context.sync();

        const borders = config.borders || {};
        const cells = config.cells || {};
        const dataRows = cells.dataRows || {};

        for (let t = 0; t < tables.items.length; t++) {
            const table = tables.items[t];
            table.load(['rowCount', 'columnCount']);
            await context.sync();

            const rowCount = table.rowCount;
            const colCount = table.columnCount;

            // 表格级整体边框（外框 + 内线）
            applyTableBorderStyle(table.getBorder(Word.BorderLocation.top), borders.headerTop || borders.outer);
            applyTableBorderStyle(table.getBorder(Word.BorderLocation.bottom), borders.tableBottom || borders.outer);
            applyTableBorderStyle(table.getBorder(Word.BorderLocation.left), borders.outer);
            applyTableBorderStyle(table.getBorder(Word.BorderLocation.right), borders.outer);
            applyTableBorderStyle(table.getBorder(Word.BorderLocation.insideHorizontal), borders.innerHorizontal);
            applyTableBorderStyle(table.getBorder(Word.BorderLocation.insideVertical), borders.innerVertical);

            for (let i = 0; i < rowCount; i++) {
                const isHeader = i === 0;
                const isLastRow = i === rowCount - 1;

                for (let j = 0; j < colCount; j++) {
                    const cell = table.getCell(i, j);

                    // 单元格级边框（精确处理表头上下线 / 末行底线）
                    // 上边框
                    applyTableBorderStyle(
                        cell.getBorder(Word.BorderLocation.top),
                        isHeader ? (borders.headerTop || borders.outer) : borders.innerHorizontal
                    );
                    // 下边框
                    if (isLastRow) {
                        applyTableBorderStyle(cell.getBorder(Word.BorderLocation.bottom), borders.tableBottom || borders.innerHorizontal);
                    } else if (isHeader) {
                        applyTableBorderStyle(cell.getBorder(Word.BorderLocation.bottom), borders.headerBottom || borders.innerHorizontal);
                    } else {
                        applyTableBorderStyle(cell.getBorder(Word.BorderLocation.bottom), borders.innerHorizontal);
                    }
                    // 左右边框
                    applyTableBorderStyle(cell.getBorder(Word.BorderLocation.left), j === 0 ? borders.outer : borders.innerVertical);
                    applyTableBorderStyle(cell.getBorder(Word.BorderLocation.right), j === colCount - 1 ? borders.outer : borders.innerVertical);

                    // 单元格底纹与字体
                    if (isHeader) {
                        const h = cells.header;
                        if (h) {
                            if (h.backgroundColor) cell.shadingColor = toWordColor(h.backgroundColor);
                            if (h.bold) cell.parentRow.font.bold = true;
                            if (h.fontColor) cell.parentRow.font.color = toWordColor(h.fontColor);
                        }
                    } else {
                        let rowStyle;
                        if (dataRows.odd && dataRows.even) {
                            rowStyle = i % 2 === 0 ? dataRows.odd : dataRows.even;
                        } else {
                            rowStyle = dataRows.default;
                        }
                        if (rowStyle) {
                            if (rowStyle.backgroundColor) cell.shadingColor = toWordColor(rowStyle.backgroundColor);
                            if (rowStyle.fontColor) cell.parentRow.font.color = toWordColor(rowStyle.fontColor);
                        }
                    }
                }
            }

            await context.sync();
        }
    });
}

export async function setParagraphs2(options: {
    fontSize: number,
    lineSpacing: number,
    lineSpacingUnit?: 'lines' | 'points',
    fontFamily: string,
    spacingBefore: number,
    spacingAfter: number,
    spacingUnit?: 'lines' | 'points',
    fontWeight: string,
    color: string,
    firstLineIndent: number,
    firstLineIndentUnit?: 'characters' | 'points',
    textAlignment?: 'left' | 'center' | 'right' | 'justify',
    skipEmptyParagraphs?: boolean, // 是否跳过空段落
}) {
    return await Word.run(async (context) => {
        try {
            const paragraphs = context.document.body.paragraphs;
            paragraphs.load(['items']);
            await context.sync();

            let processedCount = 0;
            let skippedHeadings = 0;
            let skippedEmpty = 0;

            for (let i = 0; i < paragraphs.items.length; i++) {
                const paragraph = paragraphs.items[i];

                // 加载段落信息
                paragraph.load(['styleBuiltIn', 'text']);
                await context.sync();
                const text = paragraph.text;
                if (text.includes('\u000B')) {
                    // 替换成换行符或空格，根据需要调整
                    const newText = text.replace(/\u000B/g, '\n'); // 或使用 ' ' 空格

                    // 替换段落内容（注意：样式会保留）
                    paragraph.insertText(newText, Word.InsertLocation.replace);
                    await context.sync();
                }

                // 检查是否为标题段落
                if (isHeadingParagraph(paragraph)) {
                    skippedHeadings++;
                    continue;
                }

                // 检查是否为空段落
                if (options.skipEmptyParagraphs && paragraph.text.trim().length === 0) {
                    skippedEmpty++;
                    continue;
                }

                // 直接设置字体格式（不检查ContentControl）
                paragraph.font.name = options.fontFamily;
                paragraph.font.size = options.fontSize;
                paragraph.font.bold = options.fontWeight === 'bold' || options.fontWeight === '700';
                paragraph.font.color = options.color;
                paragraph.font.italic = false;
                // 计算各种间距
                const spacingUnitValue = options.spacingUnit || 'points';
                const spaceBeforePoints = spacingUnitValue === 'lines' ? options.spacingBefore * 12 : options.spacingBefore;
                const spaceAfterPoints = spacingUnitValue === 'lines' ? options.spacingAfter * 12 : options.spacingAfter;

                const lineSpacingUnitValue = options.lineSpacingUnit || 'points';
                const lineSpacingPoints = lineSpacingUnitValue === 'lines' ? options.lineSpacing * 12 : options.lineSpacing;

                const indentUnitValue = options.firstLineIndentUnit || 'characters';
                const firstLineIndentPoints = indentUnitValue === 'characters' ? options.firstLineIndent * options.fontSize : options.firstLineIndent;

                // 设置段落格式
                paragraph.spaceAfter = spaceAfterPoints;
                paragraph.spaceBefore = spaceBeforePoints;
                paragraph.lineSpacing = lineSpacingPoints;
                paragraph.firstLineIndent = firstLineIndentPoints;

                if (options.textAlignment) {
                    paragraph.alignment = getWordAlignment(options.textAlignment);
                }

                paragraph.lineUnitAfter = 0;
                paragraph.lineUnitBefore = 0;

                processedCount++;
            }

            await context.sync();

            return {
                success: true,
                message: `成功设置 ${processedCount} 个段落的格式`,
                processedCount: processedCount,
                skippedHeadings: skippedHeadings,
                skippedEmpty: skippedEmpty,
                totalParagraphs: paragraphs.items.length
            };

        } catch (error) {
            console.error('设置段落格式时出错:', error);
            return {
                success: false,
                message: `设置段落格式时出错: ${error.message}`,
                processedCount: 0,
                skippedHeadings: 0,
                skippedEmpty: 0,
                totalParagraphs: 0
            };
        }
    });
}
function isHeadingParagraph(paragraph: Word.Paragraph): boolean {
    const headingStyles = [
        Word.BuiltInStyleName.title,
        Word.BuiltInStyleName.heading1,
        Word.BuiltInStyleName.heading2,
        Word.BuiltInStyleName.heading3,
        Word.BuiltInStyleName.heading4,
        Word.BuiltInStyleName.heading5,
        Word.BuiltInStyleName.heading6,
        Word.BuiltInStyleName.heading7,
        Word.BuiltInStyleName.heading8,
        Word.BuiltInStyleName.heading9,
    ];

    return headingStyles.includes(paragraph.styleBuiltIn as any);
}
function getWordAlignment(alignment: string): Word.Alignment {
    switch (alignment) {
        case 'left':
            return Word.Alignment.left;
        case 'center':
            return Word.Alignment.centered;
        case 'right':
            return Word.Alignment.right;
        case 'justify':
            return Word.Alignment.justified;
        default:
            return Word.Alignment.left;
    }
}

// 辅助函数：根据级别获取内置标题样式
function getBuiltInHeadingStyle(level: number): Word.BuiltInStyleName | null {
    switch (level) {
        case 0:
            return Word.BuiltInStyleName.title;
        case 1:
            return Word.BuiltInStyleName.heading1;
        case 2:
            return Word.BuiltInStyleName.heading2;
        case 3:
            return Word.BuiltInStyleName.heading3;
        case 4:
            return Word.BuiltInStyleName.heading4;
        case 5:
            return Word.BuiltInStyleName.heading5;
        case 6:
            return Word.BuiltInStyleName.heading6;
        case 7:
            return Word.BuiltInStyleName.heading7;
        case 8:
            return Word.BuiltInStyleName.heading8;
        case 9:
            return Word.BuiltInStyleName.heading9;
        default:
            return Word.BuiltInStyleName.heading1; // 默认使用1级标题
    }
}
export async function setImageStyle(style: {
    alignment: "left" | "center" | "right"
    width?: number
    height?: number
    caption?: boolean
}): Promise<boolean> {
    try {
        // 获取Word应用程序上下文
        await Word.run(async (context) => {
            // console.log("context", context)

            // 获取文档中的所有图片
            const pictures = context.document.body.inlinePictures
            context.load(pictures)

            // 使用默认的页面可用宽度
            // A4页面宽度约595点，减去左右边距各72点，可用宽度约451点
            const availableWidth = 451 // 约6.25英寸，适用于大多数标准文档
            // console.log("Using default available page width:", availableWidth)
            pictures.load("items")
            await context.sync()
            // 遍历所有图片并应用样式
            for (let i = 0; i < pictures.items.length; i++) {
                const picture = pictures.items[i]

                // 加载图片的当前尺寸信息
                context.load(picture, ["width", "height"])
                await context.sync()

                // console.log(`Picture ${i + 1} - Original width: ${picture.width}, Available width: ${availableWidth}`)

                // 应用对齐方式
                switch (style.alignment) {
                    case "left":
                        picture.paragraph.alignment = Word.Alignment.left
                        break
                    case "center":
                        picture.paragraph.alignment = Word.Alignment.centered
                        break
                    case "right":
                        picture.paragraph.alignment = Word.Alignment.right
                        break
                }

                // 处理宽度设置
                let targetWidth = style.width

                // 如果设置了具体宽度，检查是否超过页面宽度
                if (targetWidth && targetWidth > availableWidth) {
                    console.log(`Specified width (${targetWidth}) exceeds page width, setting to 100%`)
                    targetWidth = availableWidth
                }
                // 如果没有设置宽度，但图片当前宽度超过页面宽度
                else if (!targetWidth && picture.width > availableWidth) {
                    console.log(`Picture width (${picture.width}) exceeds page width, setting to 100%`)
                    targetWidth = availableWidth * 0.9;
                }

                // 应用宽度
                if (targetWidth) {
                    // 如果需要保持宽高比，计算对应的高度
                    if (!style.height && picture.width > 0 && picture.height > 0) {
                        const aspectRatio = picture.height / picture.width
                        const newHeight = targetWidth * aspectRatio
                        picture.height = newHeight
                        console.log(`Maintaining aspect ratio - New height: ${newHeight}`)
                    }
                    picture.width = targetWidth
                }

                // 如果有高度设置，应用高度
                if (style.height) {
                    picture.height = style.height
                }

                console.log(`Picture ${i + 1} - Final width: ${targetWidth || picture.width}`)
            }

            // 同步更改到文档
            await context.sync()
        })

        return true
    } catch (error) {
        console.error("Error applying image style:", error)
        return false
    }
}

async function removeVerticalTabsInPlace() {
    await Word.run(async (context) => {
        const paragraphs = context.document.body.paragraphs;
        paragraphs.load("items");
        await context.sync();

        for (const para of paragraphs.items) {
            const text = para.text;

            // 检查是否包含垂直制表符
            if (text.includes('\u000B')) {
                // 替换成换行符或空格，根据需要调整
                const newText = text.replace(/\u000B/g, '\n'); // 或使用 ' ' 空格

                // 替换段落内容（注意：样式会保留）
                para.insertText(newText, Word.InsertLocation.replace);
            }
        }

        await context.sync();
    });
}

export async function insertParagraph(paragraphText: string | string[]) {
    return await Word.run(async (context) => {
        const doc = context.document;
        const body = doc.body;
        if (typeof paragraphText === 'string') {
            const ps = paragraphText.split('\n');

            for (let i = 0; i < ps.length; i++) {
                const paragraph = body.insertParagraph(ps[i], Word.InsertLocation.end);
                paragraph.styleBuiltIn = 'Normal';
                paragraph.spaceAfter = 6;
                paragraph.spaceBefore = 6;
            }
        } else if (Array.isArray(paragraphText)) {
            for (let i = 0; i < paragraphText.length; i++) {
                const paragraph = body.insertParagraph(paragraphText[i], Word.InsertLocation.end);
                paragraph.styleBuiltIn = 'Normal';
                paragraph.spaceAfter = 6;
                paragraph.spaceBefore = 6;
            }
        }

        await context.sync();
    });
}


export function removeLineBreaks(): Promise<any> {
    return Word.run(async function (context) {
        // 获取当前选定的内容
        const selection = context.document.getSelection();
        selection.load("paragraphs/items");

        await context.sync();

        // 临时存储内容和图片
        const contentToInsert = [];

        for (const paragraph of selection.paragraphs.items) {
            paragraph.load("inlinePictures, text");
            await context.sync();

            // 临时保存文本和图片
            let text = paragraph.text;
            const pictures = paragraph.inlinePictures.items;

            // 将文本中的换行符移除
            text = text.replace(/[\r\n]+/g, '');
            contentToInsert.push({ type: 'text', content: text });

            // 按顺序保存图片
            for (const picture of pictures) {
                const base64Image = await picture.getBase64ImageSrc();
                await context.sync();
                contentToInsert.push({ type: 'image', content: base64Image.value });
            }
        }

        // 反转内容顺序以确保正确插入顺序
        contentToInsert.reverse();

        // 在选区后插入处理后的内容
        for (const item of contentToInsert) {
            if (item.type === 'text') {
                selection.insertText(item.content, "After");
            } else if (item.type === 'image') {
                selection.insertInlinePictureFromBase64(item.content, "After");
            }
        }
        selection.delete()
        await context.sync();
    }).catch(function (error) {
        console.log("Error: " + error);
        if (error instanceof OfficeExtension.Error) {
            console.log("Debug info: " + JSON.stringify(error.debugInfo));
        }
    });
}


export const openDialog = async (fullUrl: string, options: any = {}, callback?: (result: any) => void): Promise<void> => {
    const { height = 60, width = 30 } = options;
    let loginDialog: Office.Dialog;
    Office.context.ui.displayDialogAsync(fullUrl, { height, width }, function (result) {
        console.log("Dialog has initialized. Wiring up events");
        loginDialog = result.value;
        loginDialog.addEventHandler(Office.EventType.DialogMessageReceived, (event: {
            message: string;
            origin: string;
        }) => {

            loginDialog.close();
            if (callback) {
                callback(event.message);
            }
        });
    });
}

/**
 * 删除指定锚点字符串，并将光标定位到该字符串原来的结尾位置
 * @param anchorText 唯一锚点字符串
 */
export async function moveCursor(anchorText: string) {
    await Word.run(async (context) => {

        const body = context.document.body;

        // 搜索 anchor
        const results = body.search(anchorText, {
            matchCase: true,
            matchWholeWord: false
        });

        results.load("items");
        await context.sync();

        if (results.items.length === 0) {
            console.warn("未找到 anchor:", anchorText);
            return false;
        }

        const anchorRange = results.items[0];

        // 删除 anchor
        anchorRange.delete();

        // 光标定位到删除位置（原字符串结尾）
        anchorRange.select("Start");

        await context.sync();

        return true;
    });
}

export const getOoxml = async () => {
    return Word.run(async (context) => {
        const ooxml = await context.document.body.getOoxml();
        await context.sync();
        return ooxml.value;
    });
}

export const updateOoxml = async (ooxml: string) => {
    return Word.run(async (context) => {
        OfficeExtension.config.extendedErrorLogging = true;
        try {
            await context.document.body.insertOoxml(ooxml, Word.InsertLocation.replace);
            await context.sync();
        } catch (error) {
            console.error("Error updating OOXML:", error);
            if (error instanceof OfficeExtension.Error) {
                console.error("Debug info:", JSON.stringify(error.debugInfo));
            }
        }
    });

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
    return await Word.run(async (context) => {
        let successCount = 0;
        const failedReplacements: Array<{
            oldText: string;
            newText: string;
            comment?: string;
            reason: string;
        }> = [];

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

            const searchResults = context.document.body.search(oldText, { matchCase: true, matchWholeWord: false });
            searchResults.load('items');
            await context.sync();

            if (searchResults.items.length === 0) {
                failedReplacements.push({
                    oldText,
                    newText,
                    comment,
                    reason: 'Text not found'
                });
                continue;
            }

            for (let i = 0; i < searchResults.items.length; i++) {
                const targetRange = searchResults.items[i];
                const newRange = targetRange.insertText(newText, Word.InsertLocation.replace);
                if (comment) {
                    newRange.insertComment(comment);
                }
            }
            successCount++;
        }

        await context.sync();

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
    }).catch(error => {
        console.error("Error replacing text: " + error);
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
    });
};
