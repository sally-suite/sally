/// <reference types="office-js" />
// @ts-ignore
import { ITableOption } from "chat-list/types/api/sheet";
import { pixelsToPoints } from './utils';
import { insertMarkdown, insertFootnoteToDoc } from './mark-katex'
import { Footnote } from "chat-list/types/api/doc";
import { runCode } from "./code";
import { convertBase64ToOoxml } from 'chat-list/utils/word-to-ooxml'
import { getDocumentSelectedText, getDocumentAllText } from './ooxml-text'
import { WordStyleConfig } from "chat-list/types/word-style";
import { getStyleConfig } from "chat-list/config/word-style";
import i18n from "chat-list/locales/i18n";
// 样式类操作已迁移到 ./doc-style.ts（与 wps-doc 侧对齐），此处 re-export 保持对外接口不变
export {
    setTitleStyle,
    setTitlesStyle,
    setParagraphStyle,
    setTableStyle,
    setImageStyle
} from './doc-style';
import { isHeadingParagraph, getWordAlignment } from './doc-style';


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

    // 纯图片选区快速通道：不取 OOXML。图片选区的 OOXML 内嵌完整 base64 字节
    // （可达数 MB），跨 bridge 传输 + DOMParser 解析是选图卡顿的根源，
    // 而占位符输出根本不需要这些字节。
    try {
        const pureImage = await Word.run(async (context) => {
            const selection = context.document.getSelection();
            selection.load(['isEmpty', 'text', 'inlinePictures']);
            await context.sync();
            const count = selection.inlinePictures?.items?.length ?? 0;
            return {
                pure: !selection.isEmpty && selection.text.trim() === '' && count > 0,
                count
            };
        });
        if (pureImage.pure) {
            return Array.from(
                { length: pureImage.count },
                (_, i) => `![image${i + 1}](placeholder)`
            ).join('\n\n');
        }
    } catch {
        // 检测失败则回退到原链路
    }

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

export const getDocumentContent = async (options?: { includeImages?: boolean }) => {
    return await getDocumentAllText(options);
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
    const DEBOUNCE_MS = 150;
    let timer: any = null;
    let running = false;
    let pending = false;
    let lastText: string | null = null;

    const process = async () => {
        // Avoid running the heavy OOXML pipeline concurrently — coalesce to
        // a single follow-up run if events arrived while we were busy.
        if (running) {
            pending = true;
            return;
        }
        running = true;
        try {
            // Cheap short-circuit: read the plain selection text first and
            // skip the expensive getOoxml/parse/image pipeline when the
            // visible text is unchanged (e.g. re-selecting the same content).
            let text: string;
            let imageCount = 0;
            let selectionText = '';
            let selectionEmpty = true;
            try {
                const sig = await Word.run(async (context) => {
                    const selection = context.document.getSelection();
                    // 图片选区没有可见文本，必须把图片数量一并读出：
                    // 1) 图片选区之间签名相同（都是空文本+1张图），不能靠文本短路区分
                    // 2) 图片选区不做短路 —— 连续点击不同图片每次都要触发新增 context item
                    selection.load(['isEmpty', 'text', 'inlinePictures']);
                    await context.sync();
                    const count = selection.inlinePictures?.items?.length ?? 0;
                    return {
                        text: selection.isEmpty ? '' : `${selection.text}\u0000${count}`,
                        imageCount: count,
                        selectionText: selection.text || '',
                        selectionEmpty: !!selection.isEmpty
                    };
                });
                text = sig.text;
                imageCount = sig.imageCount;
                selectionText = sig.selectionText;
                selectionEmpty = sig.selectionEmpty;
            } catch {
                text = '';
            }
            // 只对纯文本选区短路（避免重复文本的昂贵 OOXML 解析）；
            // 图片选区每次都触发（点不同的图要各自新增 context item）
            if (text === lastText && imageCount === 0) {
                return;
            }
            lastText = text;

            if (imageCount > 0 && !selectionEmpty && selectionText.trim() === '') {
                // 纯图片选区：签名读取时已拿到图片数量，直接拼占位符，
                // 跳过 getSelectedText 的第二次 Word.run 往返
                doc.selectedText = Array.from(
                    { length: imageCount },
                    (_, i) => `![image${i + 1}](placeholder)`
                ).join('\n\n');
            } else {
                doc.selectedText = await getSelectedText();
            }
            callback(doc.selectedText);
        } finally {
            running = false;
            if (pending) {
                pending = false;
                process();
            }
        }
    }

    const handler = () => {
        if (timer) {
            clearTimeout(timer);
        }
        timer = setTimeout(process, DEBOUNCE_MS);
    }
    Office.context?.document?.addHandlerAsync(Office.EventType.DocumentSelectionChanged, handler);
    return () => {
        if (timer) {
            clearTimeout(timer);
        }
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
