/// <reference types="office-js" />
// import { Footnote, ListBulletFormat, ListNumberFormat, ListStyle, ParagraphStyle } from "chat-list/types/api/doc";
interface BaseStyle {
    fontSize: number;
    lineSpacing: number;
    lineSpacingUnit?: 'lines' | 'points';
    fontFamily: string;
    spacingBefore: number;
    spacingAfter: number;
    spacingUnit?: 'lines' | 'points';
    fontWeight: string;
    color: string;
    textAlignment?: 'left' | 'center' | 'right' | 'justify';
}

// 使用示例函数
export async function exampleUsages() {
    // 示例1：创建标准阿拉伯数字编号列表 "1. 2. 3."
    await setListStyle({
        fontSize: 12,
        fontFamily: '宋体',
        lineSpacing: 1.5,
        spacingBefore: 0,
        spacingAfter: 6,
        fontWeight: 'normal',
        color: '#000000',
        textAlignment: 'left',
        listType: 'numbered',
        numberFormat: 'arabic',
        startNumber: 1,
        leftIndent: 2,
        leftIndentUnit: 'characters'
    });

    // 示例2：创建自定义格式的编号列表 "1) 2) 3)"
    await setListStyle({
        fontSize: 12,
        fontFamily: '宋体',
        lineSpacing: 1.5,
        spacingBefore: 0,
        spacingAfter: 6,
        fontWeight: 'normal',
        color: '#000000',
        listType: 'numbered',
        numberFormat: {
            format: 'arabic',
            template: '%1)'  // 使用模板：数字 + 右括号
        }
    });

    // 示例3：创建带前后缀的编号列表 "第1条、第2条、第3条"
    await setListStyle({
        fontSize: 12,
        fontFamily: '宋体',
        lineSpacing: 1.5,
        spacingBefore: 0,
        spacingAfter: 6,
        fontWeight: 'normal',
        color: '#000000',
        listType: 'numbered',
        numberFormat: {
            format: 'arabic',
            prefix: '第',
            suffix: '条、'
        }
    });

    // 示例4：创建多级列表，每级使用不同的自定义格式
    await setListStyle({
        fontSize: 12,
        fontFamily: '宋体',
        lineSpacing: 1.5,
        spacingBefore: 0,
        spacingAfter: 6,
        fontWeight: 'normal',
        color: '#000000',
        levelFormat: {
            0: {
                numberFormat: {
                    format: 'upperRoman',
                    template: '%1.'  // "I. II. III."
                }
            },
            1: {
                numberFormat: {
                    format: 'arabic',
                    template: '%1)'  // "1) 2) 3)"
                }
            },
            2: {
                numberFormat: {
                    format: 'lowerLetter',
                    template: '(%1)'  // "(a) (b) (c)"
                }
            }
        }
    });

    // 示例5：创建复杂的多级编号 "1.1 1.2 1.3"
    await setListStyle({
        fontSize: 12,
        fontFamily: '宋体',
        lineSpacing: 1.5,
        spacingBefore: 0,
        spacingAfter: 6,
        fontWeight: 'normal',
        color: '#000000',
        levelFormat: {
            0: {
                numberFormat: {
                    format: 'arabic',
                    template: '%1.'  // "1."
                }
            },
            1: {
                numberFormat: {
                    format: 'arabic',
                    template: '%1.%2'  // "1.1" (%1是上级编号，%2是当前级别编号)
                }
            }
        }
    });

    // 示例6：创建法律文档样式的编号 "（一）（二）（三）"
    await setListStyle({
        fontSize: 12,
        fontFamily: '宋体',
        lineSpacing: 1.5,
        spacingBefore: 0,
        spacingAfter: 6,
        fontWeight: 'normal',
        color: '#000000',
        listType: 'numbered',
        numberFormat: {
            format: 'upperRoman',
            template: '（%1）'  // 中文括号包围的罗马数字
        }
    });

    // 示例7：创建项目符号列表
    await setListStyle({
        fontSize: 12,
        fontFamily: '宋体',
        lineSpacing: 1.5,
        spacingBefore: 0,
        spacingAfter: 6,
        fontWeight: 'normal',
        color: '#000000',
        listType: 'bulleted',
        bulletFormat: 'bullet'
    });
}

// 普通段落样式接口
interface ParagraphStyle extends BaseStyle {
    firstLineIndent: number;
    firstLineIndentUnit?: 'characters' | 'points';
}

// 表格样式接口（无首行缩进）
interface TableStyle extends BaseStyle {
    // 表格样式不需要首行缩进
}

// 列表编号格式类型
type ListNumberFormat =
    | 'arabic'          // 阿拉伯数字：1, 2, 3...
    | 'upperRoman'      // 大写罗马数字：I, II, III...
    | 'lowerRoman'      // 小写罗马数字：i, ii, iii...
    | 'upperLetter'     // 大写字母：A, B, C...
    | 'lowerLetter'     // 小写字母：a, b, c...
    | 'ordinal'         // 序数：1st, 2nd, 3rd...
    | 'cardinalText'    // 基数文本：One, Two, Three...
    | 'ordinalText'     // 序数文本：First, Second, Third...
    | 'hex'             // 十六进制：1, 2, 3, 4, 5, 6, 7, 8, 9, A, B, C, D, E, F, 10, 11...
    | 'chicagoManual'   // 芝加哥手册：*, †, ‡, §, ǁ, ¶, #, **, ††...
    | 'chosung'         // 韩文初声
    | 'ganada'          // 韩文加那达
    | 'decimal'         // 十进制数字
    | 'decimalEnclosedCircle'    // 圆圈包围的数字：①, ②, ③...
    | 'decimalEnclosedParen'      // 括号包围的数字：(1), (2), (3)...
    | 'decimalEnclosedFullstop'   // 句号包围的数字：1., 2., 3....

// 项目符号格式类型  
type ListBulletFormat =
    | 'bullet'          // 实心圆点 •
    | 'none'            // 无符号
    | 'square'          // 方形 ■
    | 'diamond'         // 菱形 ♦
    | 'arrow'           // 箭头 →
    | 'checkmark'       // 复选标记 ✓

// 列表类型
type ListType = 'numbered' | 'bulleted';

type CustomNumberFormat = {
    format: ListNumberFormat;
    prefix?: string;
    suffix?: string;
    template?: string;
}

// 列表样式接口（使用左缩进）
interface ListStyle extends BaseStyle {
    leftIndent?: number;
    leftIndentUnit?: 'characters' | 'points';
    listType?: ListType;                    // 列表类型：编号列表或项目符号列表
    numberFormat?: ListNumberFormat | CustomNumberFormat;        // 编号格式（仅用于编号列表）
    bulletFormat?: ListBulletFormat;        // 项目符号格式（仅用于项目符号列表）
    startNumber?: number;                   // 起始编号（仅用于编号列表）
    levelFormat?: {                         // 多级列表格式配置
        [level: number]: {
            numberFormat?: ListNumberFormat | CustomNumberFormat;
            bulletFormat?: ListBulletFormat;
        };
    };
}

// 设置列表格式的辅助函数
function applyListFormat(list: Word.List, options: ListStyle) {
    if (options.listType === 'numbered') {
        // 设置编号列表
        if (options.numberFormat) {
            applyNumberFormat(list, 0, options.numberFormat);
        }

        // 设置起始编号
        if (options.startNumber !== undefined) {
            list.setLevelStartingNumber(0, options.startNumber);
        }
    } else if (options.listType === 'bulleted') {
        // 设置项目符号列表
        if (options.bulletFormat) {
            const bulletFormat = getWordBulletFormat(options.bulletFormat);
            list.setLevelBullet(0, bulletFormat);
        }
    }

    // 设置多级列表格式
    if (options.levelFormat) {
        Object.entries(options.levelFormat).forEach(([levelStr, format]) => {
            const level = parseInt(levelStr);
            if (format.numberFormat) {
                applyNumberFormat(list, level, format.numberFormat);
            }
            if (format.bulletFormat) {
                const bulletFormat = getWordBulletFormat(format.bulletFormat);
                list.setLevelBullet(level, bulletFormat);
            }
            list.setLevelIndents(level, options.leftIndent * options.fontSize, 0);
        });
    }
}

// 应用编号格式（支持自定义格式字符串）
function applyNumberFormat(list: Word.List, level: number, format: ListNumberFormat | CustomNumberFormat) {
    if (typeof format === 'string') {
        // 简单格式
        const numberFormat = getWordNumberFormat(format);
        list.setLevelNumbering(level, numberFormat);
    } else {
        // 自定义格式
        const numberFormat = getWordNumberFormat(format.format);

        // 构建格式字符串数组
        const formatString: Array<string | number> = [];

        if (format.template) {
            // 使用自定义模板
            // %1 代表当前级别的数字，%2 代表上一级别的数字，以此类推
            formatString.push(format.template);
        } else {
            // 构建默认格式字符串
            if (format.prefix) {
                formatString.push(format.prefix);
            }

            // 添加数字占位符（%1 表示当前级别）
            formatString.push(level);

            if (format.suffix) {
                formatString.push(format.suffix);
            }
        }
        console.log(level)
        console.log(formatString)
        list.setLevelNumbering(level, numberFormat, formatString);
    }
}

// 转换自定义格式到 Word API 格式
function getWordNumberFormat(format: ListNumberFormat): Word.ListNumbering {
    const formatMap: { [key in ListNumberFormat]: Word.ListNumbering } = {
        'arabic': Word.ListNumbering.arabic,
        'upperRoman': Word.ListNumbering.upperRoman,
        'lowerRoman': Word.ListNumbering.lowerRoman,
        'upperLetter': Word.ListNumbering.upperLetter,
        'lowerLetter': Word.ListNumbering.lowerLetter
    };

    return formatMap[format] || Word.ListNumbering.arabic;
}

// 转换自定义项目符号格式到 Word API 格式
function getWordBulletFormat(format: ListBulletFormat): Word.ListBullet {
    const formatMap: { [key in ListBulletFormat]: Word.ListBullet } = {
        'bullet': Word.ListBullet.solid,
        'none': Word.ListBullet.solid,
        'square': Word.ListBullet.square,
        'diamond': Word.ListBullet.diamonds,
        'arrow': Word.ListBullet.arrow,
        'checkmark': Word.ListBullet.checkmark
    };

    return formatMap[format] || Word.ListBullet.solid;
}
function applyBaseStyle(paragraph: Word.Paragraph, options: BaseStyle) {
    paragraph.font.size = options.fontSize;
    paragraph.font.name = options.fontFamily;
    paragraph.font.bold = options.fontWeight === 'bold';
    paragraph.font.color = options.color;

    if (options.textAlignment) {
        paragraph.alignment = Word.Alignment[options.textAlignment];
    }

    // 设置行间距
    const lineSpacingUnit = options.lineSpacingUnit || 'lines';
    if (lineSpacingUnit === 'lines') {
        paragraph.lineSpacing = options.lineSpacing;
        paragraph.lineUnitAfter = 0;
        paragraph.lineUnitBefore = 0;
    } else {
        paragraph.lineSpacing = options.lineSpacing;
    }

    // 设置段前段后间距
    const spacingUnit = options.spacingUnit || 'points';
    if (spacingUnit === 'points') {
        paragraph.spaceAfter = options.spacingAfter;
        paragraph.spaceBefore = options.spacingBefore;
    } else {
        paragraph.lineUnitAfter = options.spacingAfter;
        paragraph.lineUnitBefore = options.spacingBefore;
    }
}

// 设置列表样式 - 优化版本使用 context.document.body.lists
export async function setListStyle(options: ListStyle & {
    skipEmptyParagraphs?: boolean;
}) {
    return await Word.run(async (context) => {
        try {
            // 使用 lists 属性获取所有列表
            const lists = context.document.body.lists;
            lists.load(['items']);
            await context.sync();

            let processedCount = 0;
            let skippedEmpty = 0;
            let totalParagraphs = 0;
            console.log('lists.items.length', lists.items.length)
            // 遍历所有列表
            for (let listIndex = 0; listIndex < lists.items.length; listIndex++) {
                const list = lists.items[listIndex];

                console.log('list', list)
                // 应用列表格式设置
                if (options.listType || options.numberFormat || options.bulletFormat || options.levelFormat) {
                    applyListFormat(list, options);
                    await context.sync();
                }

                // 获取列表中的所有段落
                const listParagraphs = list.paragraphs;
                listParagraphs.load(['items']);
                await context.sync();

                // 遍历列表中的每个段落
                for (let paragraphIndex = 0; paragraphIndex < listParagraphs.items.length; paragraphIndex++) {
                    const paragraph = listParagraphs.items[paragraphIndex];

                    paragraph.load(['text']);
                    await context.sync();

                    totalParagraphs++;

                    // 获取列表级别
                    paragraph.listItem.load(['level']);
                    await context.sync();

                    const currentLevel = paragraph.listItem.level;
                    console.log('currentLevel', currentLevel)
                    // 处理特殊字符
                    const text = paragraph.text;
                    console.log(text)
                    if (text.includes('\u000B')) {
                        const newText = text.replace(/\u000B/g, '\n');
                        paragraph.insertText(newText, Word.InsertLocation.replace);
                        await context.sync();
                    }

                    // 检查是否为空段落
                    if (options.skipEmptyParagraphs && paragraph.text.trim().length === 0) {
                        skippedEmpty++;
                        continue;
                    }

                    // 应用基础样式
                    applyBaseStyle(paragraph, options);

                    // 列表段落不设置首行缩进，设置左缩进
                    paragraph.firstLineIndent = 0;
                    // list.setLevelIndents
                    if (options.leftIndent !== undefined) {
                        const leftIndentUnitValue = options.leftIndentUnit || 'characters';
                        const leftIndentPoints = leftIndentUnitValue === 'characters'
                            ? options.leftIndent * options.fontSize
                            : options.leftIndent;
                        paragraph.leftIndent = (currentLevel + 1) * leftIndentPoints;
                    }

                    processedCount++;
                }
            }

            await context.sync();

            return {
                success: true,
                message: `成功设置 ${processedCount} 个列表段落的格式`,
                processedCount,
                skippedEmpty,
                skippedNonList: 0, // 使用 lists 属性时，所有段落都是列表项
                totalParagraphs,
                totalLists: lists.items.length
            };

        } catch (error) {
            console.error('设置列表段落格式时出错:', error);
            return {
                success: false,
                message: `设置列表段落格式时出错: ${error.message}`,
                processedCount: 0,
                skippedEmpty: 0,
                skippedNonList: 0,
                totalParagraphs: 0,
                totalLists: 0
            };
        }
    });
}

// 如果你需要更细粒度的控制，还可以按列表级别来设置样式
export async function setListStyleByLevel(options: ListStyle & {
    skipEmptyParagraphs?: boolean;
    targetLevel?: number; // 指定要处理的列表级别，如果不指定则处理所有级别
}) {
    return await Word.run(async (context) => {
        try {
            const lists = context.document.body.lists;
            lists.load(['items']);
            await context.sync();

            let processedCount = 0;
            let skippedEmpty = 0;
            let skippedLevel = 0;
            let totalParagraphs = 0;

            for (let listIndex = 0; listIndex < lists.items.length; listIndex++) {
                const list = lists.items[listIndex];

                // 应用列表格式设置
                if (options.listType || options.numberFormat || options.bulletFormat || options.levelFormat) {
                    applyListFormat(list, options);
                    await context.sync();
                }

                const listParagraphs = list.paragraphs;
                listParagraphs.load(['items']);
                await context.sync();

                for (let paragraphIndex = 0; paragraphIndex < listParagraphs.items.length; paragraphIndex++) {
                    const paragraph = listParagraphs.items[paragraphIndex];
                    paragraph.load(['text', 'listItem']);
                    await context.sync();

                    totalParagraphs++;

                    // 如果指定了目标级别，检查当前段落的列表级别
                    if (options.targetLevel !== undefined) {
                        paragraph.listItem.load(['level']);
                        await context.sync();

                        if (paragraph.listItem.level !== options.targetLevel) {
                            skippedLevel++;
                            continue;
                        }
                    }

                    // 处理特殊字符
                    const text = paragraph.text;
                    if (text.includes('\u000B')) {
                        const newText = text.replace(/\u000B/g, '\n');
                        paragraph.insertText(newText, Word.InsertLocation.replace);
                        await context.sync();
                    }

                    // 检查是否为空段落
                    if (options.skipEmptyParagraphs && paragraph.text.trim().length === 0) {
                        skippedEmpty++;
                        continue;
                    }

                    // 应用基础样式
                    applyBaseStyle(paragraph, options);

                    // 列表段落设置
                    paragraph.firstLineIndent = 0;

                    if (options.leftIndent !== undefined) {
                        const leftIndentUnitValue = options.leftIndentUnit || 'characters';
                        const leftIndentPoints = leftIndentUnitValue === 'characters'
                            ? options.leftIndent * options.fontSize
                            : options.leftIndent;
                        paragraph.leftIndent = leftIndentPoints;
                    }

                    processedCount++;
                }
            }

            await context.sync();

            return {
                success: true,
                message: `成功设置 ${processedCount} 个列表段落的格式`,
                processedCount,
                skippedEmpty,
                skippedLevel,
                skippedNonList: 0,
                totalParagraphs,
                totalLists: lists.items.length
            };

        } catch (error) {
            console.error('设置列表段落格式时出错:', error);
            return {
                success: false,
                message: `设置列表段落格式时出错: ${error.message}`,
                processedCount: 0,
                skippedEmpty: 0,
                skippedLevel: 0,
                skippedNonList: 0,
                totalParagraphs: 0,
                totalLists: 0
            };
        }
    });
}
// ═════════════════════════════════════════════
// 以下为从 doc.ts 迁移过来的样式类操作（与 wps-doc/src/_share/add-on/doc-style.ts 对齐）：
//   setTitleStyle / setParagraphStyle / setTableStyle / setImageStyle
// 迁移时同步带上 wps-doc 侧的三个修复：
//   1) 对齐设置放入独立 try/catch，避免字体属性异常导致对齐被跳过，并输出 对齐: 目标=X 实际=Y 校验日志；
//   2) forceRepaint 强制重绘，样式修改后无需鼠标滑过即可看到效果；
//   3) 表格边框：预设未声明的边框显式清除（nil），避免残留上一个样式的边框。
// ═════════════════════════════════════════════

import { ParagraphStyle as ChatParagraphStyle } from "chat-list/types/api/doc";
import { TableStyle as BuiltinTableStyle, BorderStyle } from "chat-list/types/table-styles";

/** 详细诊断日志开关（生产可置为 false） */
const DS_DEBUG = true;

// 开启 Office JS 扩展错误信息：报错时会附带 debugInfo（errorLocation / statement 等），便于定位具体是哪条调用失败
if (typeof OfficeExtension !== 'undefined' && OfficeExtension.config) {
    OfficeExtension.config.extendedErrorLogging = true;
}

function dsLog(...args: any[]) {
    if (DS_DEBUG) console.log('[doc-style]', ...args);
}

/** 强制重绘：样式修改后触发一次选区变化，保证立即刷新（与 wps-doc 侧一致） */
async function forceRepaint(context: any, items: any[]): Promise<void> {
    try {
        const target = items.filter(Boolean).pop();
        if (!target) return;
        const range = typeof target.getRange === 'function' ? target.getRange('Whole') : target;
        if (typeof range.select !== 'function') return; // Word.Table 等对象没有 select，跳过
        range.select();
        await context.sync();
    } catch (e) {
        // 重绘失败不影响样式应用结果
    }
}

export function getWordAlignment(alignment: string): Word.Alignment {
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

export function isHeadingParagraph(paragraph: Word.Paragraph): boolean {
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
    matchMode = 'contain' // 匹配模式 'exact' | 'contain' | 'start'
}: {
    level: number,
    fontSize: number,
    lineSpacing: number,
    lineSpacingUnit?: 'lines' | 'points',
    fontFamily: string,
    spacingBefore: number,
    spacingAfter: number,
    spacingUnit?: 'lines' | 'points',
    fontWeight: string,
    color: string,
    textAlignment?: 'left' | 'center' | 'right',
    matchMode?: 'exact' | 'contain' | 'start'
}) {
    return await Word.run(async (context) => {
        try {
            const searchResults = context.document.body.search(headerText, {
                ignorePunct: false,
                ignoreSpace: false,
                matchCase: false,
                matchPrefix: false,
                matchSuffix: false,
                matchWholeWord: true,
                matchWildcards: false
            });

            searchResults.load(['items']);
            await context.sync();

            // 性能优化：一次性批量 load 所有搜索结果的段落属性（text + 所在表格信息），
            // 只需 1 次 sync 即可取回全部验证所需的数据，避免逐结果/逐段落往返。
            const searchItems = searchResults.items;
            for (let i = 0; i < searchItems.length; i++) {
                searchItems[i].paragraphs.load(['items', 'text', 'parentTableCellOrNullObject', 'styleBuiltIn']);
            }
            await context.sync();

            let processedCount = 0;
            const validMatches: Word.Paragraph[] = [];
            const trimmedHeader = headerText.trim();

            // 验证阶段：纯 JS 判断，不再有任何 context.sync
            for (let i = 0; i < searchItems.length; i++) {
                const paragraphs = searchItems[i].paragraphs;

                for (let j = 0; j < paragraphs.items.length; j++) {
                    const paragraph = paragraphs.items[j];
                    const paragraphText = paragraph.text.trim();

                    // 验证段落是否符合标题条件
                    let isValidTitle = false;

                    switch (matchMode) {
                        case 'exact':
                            isValidTitle = paragraphText === trimmedHeader;
                            break;
                        case 'start':
                            isValidTitle = paragraphText.startsWith(trimmedHeader);
                            break;
                        case 'contain':
                        default:
                            isValidTitle = paragraphText.includes(trimmedHeader);
                            break;
                    }

                    const isReasonableLength = paragraphText.length <= 200;

                    // 检查是否在表格中（表格中的文本通常不是标题）
                    // 性能优化：改用 parentTableCellOrNullObject 一次性批量 load 后本地判断，
                    // 替代原来逐段落 parentTable.load() + sync 的 try/catch 探测（每次一个往返）
                    const isInTable = !paragraph.parentTableCellOrNullObject.isNullObject;

                    if (isValidTitle && isReasonableLength && !isInTable) {
                        validMatches.push(paragraph);
                    }
                }
            }

            // 样式赋值阶段：全部批量排队，最后统一 sync 一次
            for (const paragraph of validMatches) {
                // 设置为标题样式
                const builtInStyle = getBuiltInHeadingStyle(level);
                if (builtInStyle) {
                    paragraph.styleBuiltIn = builtInStyle;
                }

                paragraph.font.name = fontFamily;
                paragraph.font.size = fontSize;
                paragraph.font.bold = fontWeight === 'bold' || fontWeight === '700';
                paragraph.font.color = color;
                paragraph.font.italic = false;

                const spacingUnitValue = spacingUnit || 'points';
                const spaceBeforePoints = spacingUnitValue === 'lines' ? spacingBefore * fontSize * 1.2 : spacingBefore;
                const spaceAfterPoints = spacingUnitValue === 'lines' ? spacingAfter * fontSize * 1.2 : spacingAfter;

                const lineSpacingUnitValue = lineSpacingUnit || 'points';
                const lineSpacingPoints = lineSpacingUnitValue === 'lines' ? lineSpacing * 12 : lineSpacing;

                paragraph.spaceAfter = spaceAfterPoints;
                paragraph.spaceBefore = spaceBeforePoints;
                paragraph.lineSpacing = lineSpacingPoints;
                paragraph.lineUnitAfter = 0;
                paragraph.lineUnitBefore = 0;

                // 对齐：直接排队赋值（与字体等属性同一批次提交），失败会被外层 catch 捕获，
                // 不会像旧版那样因逐段 sync 而拖慢整体速度
                if (textAlignment) {
                    paragraph.alignment = getWordAlignment(textAlignment);
                }

                processedCount++;
            }

            await context.sync();

            // 对齐校验：只回读最后一个段落（所有段落设置的都是同一个目标值，逐段回读是冗余往返）
            if (textAlignment && validMatches.length > 0) {
                const lastParagraph = validMatches[validMatches.length - 1];
                try {
                    const actual = lastParagraph.alignment;
                    console.log(`[doc-style] setTitleStyle "${headerText}" 对齐: 目标=${textAlignment} 实际=${actual}`);
                } catch (alignError) {
                    console.warn(`[doc-style] setTitleStyle "${headerText}" 读取对齐失败:`, alignError);
                }
            }

            // 强制重绘
            await forceRepaint(context, validMatches);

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
            console.error('[doc-style] 设置标题时出错:', error);
            return {
                success: false,
                message: `设置标题时出错: ${error.message}`,
                matchCount: 0
            };
        }
    });
}

// ── 批量标题样式（一次 Word.run 处理所有标题，供 ai-format applyPresetConfig 使用）──

export interface TitleStyleItem {
    text: string;
    level: number;
    fontSize: number;
    lineSpacing: number;
    lineSpacingUnit?: 'lines' | 'points';
    fontFamily: string;
    spacingBefore: number;
    spacingAfter: number;
    spacingUnit?: 'lines' | 'points';
    fontWeight: string;
    color: string;
    textAlignment?: 'left' | 'center' | 'right' | 'justify';
    matchMode?: 'exact' | 'contain' | 'start';
}

export interface TitleStyleResult {
    text: string;
    level: number;
    matchCount: number;
    success: boolean;
}

/** 单个标题段落的样式赋值（只排队赋值，不做 sync），setTitleStyle / setTitlesStyle 共用同一套赋值规则 */
function applyTitleStyleToParagraph(paragraph: Word.Paragraph, item: TitleStyleItem) {
    const {
        level,
        fontSize, // pt
        lineSpacing, // 行距，根据lineSpacingUnit决定单位
        lineSpacingUnit = 'lines', // 'lines' | 'points'
        fontFamily,
        spacingBefore, // 可以是行数或磅数
        spacingAfter, // 可以是行数或磅数
        spacingUnit = 'points', // 'lines' | 'points'
        fontWeight,
        color,
        textAlignment
    } = item;

    // 设置为标题样式
    // 编号保护：段落已经是目标标题样式时，跳过 styleBuiltIn 赋值（该赋值在某些 Word 版本
    // 会重置段落 pPr、连带清掉原有的自动列表编号 "1. 2."）。同级别重刷只需更新
    // 字体/间距/对齐等直接格式即可；只有普通段落→标题或标题级别变更时才真正赋值。
    const builtInStyle = getBuiltInHeadingStyle(level);
    if (builtInStyle) {
        if (paragraph.styleBuiltIn === builtInStyle) {
            dsLog(`applyTitleStyleToParagraph 段落已是目标标题样式(${builtInStyle})，跳过 styleBuiltIn 赋值以保留编号`);
        } else {
            paragraph.styleBuiltIn = builtInStyle;
        }
    }

    paragraph.font.name = fontFamily;
    paragraph.font.size = fontSize;
    paragraph.font.bold = fontWeight === 'bold' || fontWeight === '700';
    paragraph.font.color = color;
    paragraph.font.italic = false;

    const spacingUnitValue = spacingUnit || 'points';
    const spaceBeforePoints = spacingUnitValue === 'lines' ? spacingBefore * fontSize * 1.2 : spacingBefore;
    const spaceAfterPoints = spacingUnitValue === 'lines' ? spacingAfter * fontSize * 1.2 : spacingAfter;

    const lineSpacingUnitValue = lineSpacingUnit || 'points';
    const lineSpacingPoints = lineSpacingUnitValue === 'lines' ? lineSpacing * 12 : lineSpacing;

    paragraph.spaceAfter = spaceAfterPoints;
    paragraph.spaceBefore = spaceBeforePoints;
    paragraph.lineSpacing = lineSpacingPoints;
    paragraph.lineUnitAfter = 0;
    paragraph.lineUnitBefore = 0;

    // 对齐：直接排队赋值，与其它属性同一批次提交
    if (textAlignment) {
        paragraph.alignment = getWordAlignment(textAlignment);
    }
}

/** 单个标题段落的验证（纯 JS 判断，无 sync），数据需已批量 load，setTitleStyle / setTitlesStyle 共用同一套验证规则 */
function isValidTitleParagraph(paragraph: Word.Paragraph, headerText: string, matchMode: TitleStyleItem['matchMode']): boolean {
    const paragraphText = paragraph.text.trim();

    let isValidTitle = false;
    switch (matchMode) {
        case 'exact':
            isValidTitle = paragraphText === headerText;
            break;
        case 'start':
            isValidTitle = paragraphText.startsWith(headerText);
            break;
        case 'contain':
        default:
            isValidTitle = paragraphText.includes(headerText);
            break;
    }

    const isReasonableLength = paragraphText.length <= 200;
    // 检查是否在表格中（表格中的文本通常不是标题）
    const isInTable = !paragraph.parentTableCellOrNullObject.isNullObject;

    return isValidTitle && isReasonableLength && !isInTable;
}

/**
 * 批量设置标题样式：一次 Word.run 内为多个标题（文档大标题 + 各级小标题）分别搜索、
 * 验证并应用各自的样式配置。相比逐个调用 setTitleStyle（每个标题一个独立 Word 会话），
 * Word 宿主往返次数从 N×4~5 次降为固定 4 次左右，标题越多提升越明显。
 *
 * @param items 每个元素为一个标题：text + level（0=文档大标题 title，1-9=heading1-9）+ 该级别的样式配置
 * @returns 每个标题的匹配数量与成功标志
 */
export async function setTitlesStyle(items: TitleStyleItem[]): Promise<TitleStyleResult[]> {
    const results: TitleStyleResult[] = items.map(item => ({
        text: item.text,
        level: item.level,
        matchCount: 0,
        success: true
    }));

    const validItems = items
        .map((item, index) => ({ item, index, searchText: (item.text || '').trim() }))
        .filter(x => x.searchText.length > 0);

    if (validItems.length === 0) {
        return results;
    }

    return await Word.run(async (context) => {
        try {
            // 批次1：为每个标题排队一次全文搜索，一次 sync 取回全部搜索结果
            const searchResults = validItems.map(x =>
                context.document.body.search(x.searchText, {
                    ignorePunct: false,
                    ignoreSpace: false,
                    matchCase: false,
                    matchPrefix: false,
                    matchSuffix: false,
                    matchWholeWord: true,
                    matchWildcards: false
                })
            );
            for (const searchResult of searchResults) {
                searchResult.load(['items']);
            }
            await context.sync();

            // 批次2：一次性批量 load 所有搜索结果的段落属性，1 次 sync 取回全部验证所需数据
            for (const searchResult of searchResults) {
                for (const foundRange of searchResult.items) {
                    foundRange.paragraphs.load(['items', 'text', 'parentTableCellOrNullObject', 'styleBuiltIn']);
                }
            }
            await context.sync();

            // 验证阶段：纯 JS 判断，不再有任何 context.sync
            const matched: { paragraph: Word.Paragraph; itemIndex: number }[] = [];
            for (let k = 0; k < validItems.length; k++) {
                const { item, index, searchText } = validItems[k];
                for (const foundRange of searchResults[k].items) {
                    for (const paragraph of foundRange.paragraphs.items) {
                        if (isValidTitleParagraph(paragraph, searchText, item.matchMode)) {
                            matched.push({ paragraph, itemIndex: index });
                            results[index].matchCount++;
                        }
                    }
                }
            }

            // 样式赋值阶段：按各自标题的样式配置批量排队，最后统一 sync 一次
            for (const { paragraph, itemIndex } of matched) {
                applyTitleStyleToParagraph(paragraph, items[itemIndex]);
            }

            await context.sync();

            // 对齐校验：只回读最后一个匹配段落（各标题对齐目标可能不同，按其归属项记录）
            if (matched.length > 0) {
                const last = matched[matched.length - 1];
                try {
                    const actual = last.paragraph.alignment;
                    const target = items[last.itemIndex].textAlignment ?? 'left';
                    console.log(`[doc-style] setTitlesStyle "${items[last.itemIndex].text}" 对齐: 目标=${target} 实际=${actual}`);
                } catch (alignError) {
                    console.warn('[doc-style] setTitlesStyle 读取对齐失败:', alignError);
                }
            }

            // 强制重绘（一次）
            await forceRepaint(context, matched.map(m => m.paragraph));

            dsLog('setTitlesStyle 完成:',
                JSON.stringify(results.map(r => ({ text: r.text.slice(0, 20), level: r.level, matchCount: r.matchCount })))
            );

            return results;
        } catch (error) {
            console.error('[doc-style] 批量设置标题时出错:', error);
            for (const result of results) {
                result.success = false;
            }
            return results;
        }
    });
}

export async function setParagraphStyle(options: ChatParagraphStyle) {
    return await Word.run(async (context) => {
        try {
            const paragraphs = context.document.body.paragraphs;
            // 性能优化：集合级一次性 load 所有段落属性，1 次 sync 取回全文档数据，
            // 替代原来逐段落 load + sync（N 个段落 = N 次与 Word 宿主的往返）
            paragraphs.load(['styleBuiltIn', 'text', 'parentTableCellOrNullObject', 'isListItem']);
            await context.sync();

            let processedCount = 0;
            let skippedHeadings = 0;
            let skippedEmpty = 0;
            let skippedTables = 0;
            let skippedLists = 0;

            // 计算各种间距（与段落无关，循环外只算一次）
            const spacingUnitValue = options.spacingUnit || 'points';
            const spaceBeforePoints = spacingUnitValue === 'lines' ? options.spacingBefore * 12 : options.spacingBefore;
            const spaceAfterPoints = spacingUnitValue === 'lines' ? options.spacingAfter * 12 : options.spacingAfter;

            const lineSpacingUnitValue = options.lineSpacingUnit || 'points';
            const lineSpacingPoints = lineSpacingUnitValue === 'lines' ? options.lineSpacing * 12 : options.lineSpacing;

            const indentUnitValue = options.firstLineIndentUnit || 'characters';
            const firstLineIndentPoints = indentUnitValue === 'characters' ? options.firstLineIndent * options.fontSize : options.firstLineIndent;

            const targetAlignment = options.textAlignment ? getWordAlignment(options.textAlignment) : undefined;
            const isBold = options.fontWeight === 'bold' || options.fontWeight === '700';
            const skipTables = options.skipTables !== false;
            const skipLists = options.skipLists !== false;

            // 循环内为纯 JS 判断 + 排队赋值，不再有任何 context.sync
            for (let i = 0; i < paragraphs.items.length; i++) {
                const paragraph = paragraphs.items[i];

                let text = paragraph.text;
                if (text.includes('\u000B')) {
                    // 特殊字符替换：只排队 insertText，不单独 sync，统一在最后提交。
                    // 用替换后的文本继续后续判断，与旧版行为一致。
                    const newText = text.replace(/\u000B/g, '\n');
                    paragraph.insertText(newText, Word.InsertLocation.replace);
                    text = newText;
                }

                // 检查是否为标题段落
                if (isHeadingParagraph(paragraph)) {
                    skippedHeadings++;
                    continue;
                }

                // 检查是否在表格中
                if (skipTables && !paragraph.parentTableCellOrNullObject.isNullObject) {
                    paragraph.font.name = options.fontFamily;
                    paragraph.font.size = options.fontSize;
                    paragraph.spaceAfter = 0;
                    paragraph.spaceBefore = 0;
                    paragraph.lineSpacing = lineSpacingPoints;
                    skippedTables++;
                    continue;
                }

                // 检查是否为列表段落
                if (skipLists && paragraph.isListItem) {
                    paragraph.font.name = options.fontFamily;
                    paragraph.font.size = options.fontSize;
                    paragraph.spaceAfter = 0;
                    paragraph.spaceBefore = 0;
                    paragraph.lineSpacing = lineSpacingPoints;
                    skippedLists++;
                    continue;
                }

                // 检查是否为空段落
                if (options.skipEmptyParagraphs && text.trim().length === 0) {
                    skippedEmpty++;
                    continue;
                }

                paragraph.font.name = options.fontFamily;
                paragraph.font.size = options.fontSize;
                paragraph.font.bold = isBold;
                paragraph.font.color = options.color;
                paragraph.font.italic = false;

                paragraph.spaceAfter = spaceAfterPoints;
                paragraph.spaceBefore = spaceBeforePoints;
                paragraph.lineSpacing = lineSpacingPoints;
                paragraph.firstLineIndent = firstLineIndentPoints;

                // 对齐：直接排队赋值（与其它属性同一批次提交），失败由外层 catch 捕获
                if (targetAlignment !== undefined) {
                    paragraph.alignment = targetAlignment;
                }

                paragraph.lineUnitAfter = 0;
                paragraph.lineUnitBefore = 0;

                processedCount++;
            }

            // 全部修改统一一次 sync 提交
            await context.sync();

            // 对齐校验：只回读最后一个被处理的段落（所有段落设置的是同一个目标值，
            // 逐段 sync 回读是冗余往返；赋值已提交，直接读客户端值即可）
            if (targetAlignment !== undefined && processedCount > 0) {
                try {
                    let actual: any = null;
                    for (let i = paragraphs.items.length - 1; i >= 0; i--) {
                        const paragraph = paragraphs.items[i];
                        if (isHeadingParagraph(paragraph)) continue;
                        if (skipTables && !paragraph.parentTableCellOrNullObject.isNullObject) continue;
                        if (skipLists && paragraph.isListItem) continue;
                        actual = paragraph.alignment;
                        break;
                    }
                    console.log(`[doc-style] setParagraphStyle 对齐: 目标=${options.textAlignment} 实际=${actual}`);
                } catch (alignError) {
                    console.warn('[doc-style] setParagraphStyle 读取对齐失败:', alignError);
                }
            }

            // 强制重绘：选中最后一个被处理的段落触发刷新
            if (processedCount > 0) {
                await forceRepaint(context, [paragraphs.items[paragraphs.items.length - 1]]);
            }

            return {
                success: true,
                message: `成功设置 ${processedCount} 个段落的格式`,
                processedCount: processedCount,
                skippedHeadings: skippedHeadings,
                skippedEmpty: skippedEmpty,
                skippedTables: skippedTables,
                skippedLists: skippedLists,
                totalParagraphs: paragraphs.items.length
            };

        } catch (error) {
            console.error('[doc-style] 设置段落格式时出错:', error);
            return {
                success: false,
                message: `设置段落格式时出错: ${error.message}`,
                processedCount: 0,
                skippedHeadings: 0,
                skippedEmpty: 0,
                skippedTables: 0,
                skippedLists: 0,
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

// 未声明的边框一律按 nil 处理：显式清除，避免残留上一个预设的边框
const NIL_BORDER1 = { type: 'nil' } as BorderStyle;

function applyTableBorderStyle1(border: Word.TableBorder, style?: BorderStyle) {
    const s = style ?? NIL_BORDER;
    if (s.type === 'nil') {
        // 注意：Word JS 运行时拒绝给 TableBorder.type 赋值 "None"（会抛 InvalidArgument，"None"/"Mixed" 仅作读取值），
        // 且枚举中无 "Nil"。因此"清除边框"用白色 0.25pt 细线代替：视觉上无边框，且能覆盖上一个预设残留的边框。
        border.type = Word.BorderType.single;
        border.width = 0.25;
        border.color = '#FFFFFF';
        return;
    }
    border.type = toWordBorderType(s.type);
    if (s.color) border.color = toWordColor(s.color);
    // TableBorder 的属性是 width（磅），不存在 size；size 单位为 1/8 磅
    if (s.size) border.width = toWordBorderSize(s.size);
}

export async function setTableStyle1(options: { theme?: string; config?: BuiltinTableStyle }): Promise<void> {
    const config = options?.config;
    if (!config) return;
    dsLog('setTableStyle 入参 theme=', options?.theme, 'config=', JSON.stringify(config));

    await Word.run(async (context) => {
        const tables = context.document.body.tables;
        tables.load('items');
        await context.sync();

        const borders = config.borders || {};
        const cells = config.cells || {};
        const dataRows = cells.dataRows || {};

        for (let t = 0; t < tables.items.length; t++) {
            let step = 'load rowCount/columns';
            try {
            const table = tables.items[t];
            // 注意：Word.Table 没有 columnCount 属性，列数需通过 table.columns 集合获取（仅适用于规则表格）
            table.load('rowCount');
            table.columns.load('items');
            await context.sync();
            dsLog(`setTableStyle 表格#${t} 开始, rowCount=${table.rowCount} columnCount=${table.columns.items.length}`);

            const rowCount = table.rowCount;
            const colCount = table.columns.items.length;
            if (colCount === 0) {
                // 非规则表格（合并单元格等）拿不到列信息，跳过该表避免异常
                console.warn(`[doc-style] setTableStyle 表格#${t} 无法获取列数（可能含合并单元格），已跳过`);
                continue;
            }

            // 注意：不使用表格级 table.getBorder() 设置边框 —— Word JS 对 TableBorder.type 赋值不可靠
            // （"None" 直接抛 InvalidArgument，部分位置/部分版本下真实样式也会被拒）。
            // 改为完全通过下方逐单元格 top/bottom/left/right 边框设置，可完整覆盖外框 + 内线，
            // 并对预设未声明的边框用白色细线显式覆盖，避免残留上一个预设的边框。

            for (let i = 0; i < rowCount; i++) {
                const isHeader = i === 0;
                const isLastRow = i === rowCount - 1;

                for (let j = 0; j < colCount; j++) {
                    step = `单元格[${i},${j}]`;
                    const cell = table.getCell(i, j);

                    // 单元格级边框（精确处理表头上下线 / 末行底线）；未声明的边框显式清除
                    // 上边框
                    applyTableBorderStyle(
                        cell.getBorder(Word.BorderLocation.top),
                        isHeader
                            ? (borders.headerTop ?? borders.outer ?? NIL_BORDER)
                            : (borders.innerHorizontal ?? NIL_BORDER)
                    );
                    // 下边框
                    if (isLastRow) {
                        applyTableBorderStyle(cell.getBorder(Word.BorderLocation.bottom), borders.tableBottom ?? borders.innerHorizontal ?? NIL_BORDER);
                    } else if (isHeader) {
                        applyTableBorderStyle(cell.getBorder(Word.BorderLocation.bottom), borders.headerBottom ?? borders.innerHorizontal ?? NIL_BORDER);
                    } else {
                        applyTableBorderStyle(cell.getBorder(Word.BorderLocation.bottom), borders.innerHorizontal ?? NIL_BORDER);
                    }
                    // 左右边框
                    applyTableBorderStyle(
                        cell.getBorder(Word.BorderLocation.left),
                        j === 0 ? (borders.outer ?? NIL_BORDER) : (borders.innerVertical ?? NIL_BORDER)
                    );
                    applyTableBorderStyle(
                        cell.getBorder(Word.BorderLocation.right),
                        j === colCount - 1 ? (borders.outer ?? NIL_BORDER) : (borders.innerVertical ?? NIL_BORDER)
                    );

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

            step = `sync 表格#${t}（处理至行 ${rowCount - 1}/${rowCount}）`;
            await context.sync();
            dsLog(`setTableStyle 表格#${t} 完成`);
            } catch (e) {
                // 单个表格处理失败（如含合并单元格的表格索引越界）不影响其他表格
                console.error(`[doc-style] setTableStyle 表格#${t} 处理失败 (step=${step}):`, e, (e as any)?.debugInfo);
            }
        }
        // 不对 Table 调用 forceRepaint：Word.Table 没有 getRange/select，边框变更 Word 会自动重绘
    });
}

// ═════════════════════════════════════════════
// setTableStyle 修复版 v4（背景色清除 + 边框防白杠版）
// 变更点（相对 v3 批次隔离版）：
//   1) 【修复】底纹/字体不再用 if(backgroundColor) 判断真假才赋值，改为无条件赋值：
//      三线表等主题的 backgroundColor 配置为空字符串 ""，之前被当成"没配置"直接
//      跳过，导致上一个主题残留的底纹从未被清除。现在空值本身就代表"清除"，
//      每次都会显式写入（清空或着色），不会有历史底色残留。
//   2) 【修复】nil 边框不再无脑写死"白色细线"，改为：
//        a) 优先尝试真正的 Word.BorderType.none（横边框、竖边框都会先试这个）——
//           这是唯一不受背景色影响、真正"无边框"的方案；
//        b) 如果这个环境不支持真 None（sync 时整批抛错），捕获后改用
//           "与该单元格所在行实际背景色相同"的细线重新提交一次，而不是白色——
//           这就是"非白色背景下中间边框显示白色"问题的修复：白线只在白色背景下
//           才是隐形的，换成有色背景必须换成同色线才能达到同样的隐形效果。
//      局限：如果真 None 不支持、且上下相邻两行背景色本身不同（比如斑马纹），
//      边界处依然会有轻微色差，这是没有真 None 时的物理限制，无法进一步消除。
//   3) 沿用 v3 的批次隔离思路：横边框/底纹/字体、竖边框（单元格级）、
//      竖边框（表级/OOXML 兜底）三层互不连累，任意一层失败只降级不影响其它层。
// ═════════════════════════════════════════════

// 未声明的"内部"边框按 nil 处理：显式清除，避免残留上一个预设的边框
const NIL_BORDER = { type: 'nil' } as BorderStyle;

/**
 * @param nilBlendColor 当 style 为 nil 且无法使用真 None 时，用什么颜色的细线来"伪装隐形"。
 *                       必须传入该边框所在行/单元格的实际背景色，而不能写死白色——
 *                       否则在带底色的主题（如三线表配深色表头、斑马纹数据行）下，
 *                       白线会在有色背景上显示成一道刺眼的杠，这正是"中间边框显示白色"的成因。
 * @param useRealNone    true 时优先尝试真正的 Word.BorderType.none（不受背景色影响，效果最好）；
 *                       如果这个环境不支持（会在 context.sync() 时整体抛出 InvalidArgument），
 *                       调用方需要捕获异常后用 useRealNone=false 重新整批提交一次作为兜底。
 */
function applyTableBorderStyle(border: Word.TableBorder, style: BorderStyle, nilBlendColor: string = '#FFFFFF', useRealNone: boolean = false) {
    if (style.type === 'nil') {
        if (useRealNone) {
            border.type = Word.BorderType.none;
            return;
        }
        // 兜底：真 None 不支持时，画一条与所在行背景色相同的细线，尽量做到视觉隐形。
        // 注意：这只能保证在"同一行内部"看起来隐形；如果上下两行背景色本身不同
        // （比如斑马纹交替色），边界处依然会有轻微色差，这是没有真 None 支持时的固有限制。
        border.type = Word.BorderType.single;
        border.width = 0.25;
        border.color = nilBlendColor;
        return;
    }
    border.type = toWordBorderType(style.type);
    if (style.color) border.color = toWordColor(style.color);
    if (style.size) border.width = toWordBorderSize(style.size);
}

/** 解析某一行应使用的背景色（十六进制，带 #）；未配置背景色时按页面默认的白色处理，
 *  用于：1) 实际填充该行底纹 2) 作为该行 nil 边框兜底细线的混色目标 */
function resolveRowBackgroundHex(rowIndex: number, isHeader: boolean, cells: any, dataRows: any): string {
    if (isHeader) {
        const bg = cells?.header?.backgroundColor;
        return bg ? toWordColor(bg) : '#FFFFFF';
    }
    let rowStyle;
    if (dataRows?.odd && dataRows?.even) {
        rowStyle = rowIndex % 2 === 0 ? dataRows.odd : dataRows.even;
    } else {
        rowStyle = dataRows?.default;
    }
    const bg = rowStyle?.backgroundColor;
    return bg ? toWordColor(bg) : '#FFFFFF';
}

/**
 * 设置横向边框（top/bottom）+ 底纹 + 字体，一次性排队、一次 sync 提交。
 * 抽成独立函数是因为需要支持"先尝试真 None，失败了整批换成同色细线重试"，
 * 两次尝试的赋值逻辑必须完全一致，抽出来避免复制粘贴出偏差。
 *
 * 底纹/字体全部改为无条件赋值（不再 if(backgroundColor) 判断真假），
 * 因为空字符串本身就代表"清除"——这正是修复"三线表背景色没清空"问题的关键：
 * 之前只有配置了非空 backgroundColor 才会赋值，导致上一个主题残留的底纹从未被清除。
 */
async function applyHorizontalBordersAndShading(
    context: Word.RequestContext,
    table: Word.Table,
    rowCount: number,
    colCount: number,
    borders: any,
    cells: any,
    dataRows: any,
    useRealNone: boolean
): Promise<void> {
    for (let i = 0; i < rowCount; i++) {
        const isHeader = i === 0;
        const isLastRow = i === rowCount - 1;
        const rowBg = resolveRowBackgroundHex(i, isHeader, cells, dataRows);

        for (let j = 0; j < colCount; j++) {
            const cell = table.getCell(i, j);

            // ── 上边框：只在第 0 行设置一次（整张表最上面那条线，无人与它共享）──
            if (i === 0) {
                applyTableBorderStyle(
                    cell.getBorder(Word.BorderLocation.top),
                    borders.headerTop ?? borders.outer ?? NIL_BORDER,
                    rowBg,
                    useRealNone
                );
            }

            // ── 下边框：每一行都设置，覆盖"该行与下一行之间"或"表格最底部"这条线 ──
            const bottomStyle = isLastRow
                ? (borders.tableBottom ?? borders.innerHorizontal ?? NIL_BORDER)
                : isHeader
                    ? (borders.headerBottom ?? borders.innerHorizontal ?? NIL_BORDER)
                    : (borders.innerHorizontal ?? NIL_BORDER);
            applyTableBorderStyle(cell.getBorder(Word.BorderLocation.bottom), bottomStyle, rowBg, useRealNone);

            // ── 底纹与字体：无条件赋值，空值即代表清除 ──
            // 关键修复：shadingColor 不能直接传 toWordColor(原始配置值)。
            // toWordColor 对空字符串/undefined 会返回 ''（空字符串），
            // 而 cell.shadingColor = '' 并不是一个可靠的"清空底色"指令，
            // 实测很可能被 Word 直接忽略——这正是"三线表背景色没清空"的真正原因，
            // 之前"无条件赋值"只是看起来无条件，赋的值本身是无效空值，等于没赋。
            // 改用 rowBg（本函数开头已经算好、保证非空的十六进制色值，
            // 没配置背景色时会是明确的 '#FFFFFF'），才能真正做到"清空=显式设为白色"。
            if (isHeader) {
                const h = cells?.header;
                cell.shadingColor = rowBg;
                cell.parentRow.font.bold = !!h?.bold;
                cell.parentRow.font.color = toWordColor(h?.fontColor) || '#000000';
            } else {
                let rowStyle;
                if (dataRows?.odd && dataRows?.even) {
                    rowStyle = i % 2 === 0 ? dataRows.odd : dataRows.even;
                } else {
                    rowStyle = dataRows?.default;
                }
                cell.shadingColor = rowBg;
                cell.parentRow.font.color = toWordColor(rowStyle?.fontColor) || '#000000';
            }
        }
    }
    await context.sync();
}

/**
 * 最后一层兜底：单元格级、表级 TableBorder API 都不支持竖向边框赋值时，
 * 直接读写表格的 OOXML（Word 文档原始 XML），绕开 JS API 属性赋值的限制。
 *
 * 关键点：不能只改 <w:tblBorders>（表级默认边框）。
 * 表格套用了内置样式时，Word 会给每个单元格生成显式的 <w:tcBorders>，
 * 渲染时单元格级边框优先级高于表级边框——哪怕表级设置 insertOoxml 执行"成功"，
 * 只要边缘单元格自己带 tcBorders，视觉上依然不会有任何变化，也不会报错。
 * 所以这里直接改每一行第一个 / 最后一个单元格自己的 <w:tcBorders>，
 * 这是唯一能保证最终生效的层级。
 *
 * 注意事项：
 *   - 依赖 range.getOoxml() / range.insertOoxml()，需要 WordApi 1.4+（getOoxml）
 *     和 1.1+（insertOoxml），理论上主流 Office 版本都具备。
 *   - insertOoxml 是"整体替换"，执行后旧的 table 对象引用会失效，
 *     所以必须放在这张表所有其它样式设置且 sync 完成之后再调用。
 *   - 用正则而非完整 XML DOM 解析来定位/修改节点，实现更简单，
 *     对标准 Word 表格结构（无嵌套表格）是可靠的；如果匹配不到 <w:tr>，
 *     函数直接返回 false，不会破坏原表格。
 */
function injectCellBorderSide(tcXml: string, borderTag: string): string {
    const side = /w:left/.test(borderTag) ? 'left' : 'right';
    if (/<w:tcBorders[^>]*>[\s\S]*?<\/w:tcBorders>/.test(tcXml)) {
        return tcXml.replace(/<w:tcBorders[^>]*>([\s\S]*?)<\/w:tcBorders>/, (_m, inner) => {
            const sideRegex = side === 'left' ? /<w:left[^/]*\/>/g : /<w:right[^/]*\/>/g;
            const cleaned = inner.replace(sideRegex, '');
            return `<w:tcBorders>${borderTag}${cleaned}</w:tcBorders>`;
        });
    } else if (/<w:tcPr[^>]*>/.test(tcXml)) {
        return tcXml.replace(/(<w:tcPr[^>]*>)/, `$1<w:tcBorders>${borderTag}</w:tcBorders>`);
    } else if (/<w:tc>/.test(tcXml)) {
        // 没有 tcPr：必须新建，且 tcPr 必须是 <w:tc> 的第一个子元素（OOXML schema 要求）
        return tcXml.replace(/(<w:tc>)/, `$1<w:tcPr><w:tcBorders>${borderTag}</w:tcBorders></w:tcPr>`);
    }
    return tcXml;
}

function injectRowOuterBorders(trXml: string, leftTag: string, rightTag: string): string {
    // 匹配该行内所有顶层 <w:tc>...</w:tc>（假设无嵌套表格，标准表格结构下成立）
    const tcRegex = /<w:tc>[\s\S]*?<\/w:tc>/g;
    const tcs = trXml.match(tcRegex);
    if (!tcs || tcs.length === 0) return trXml;

    if (tcs.length === 1) {
        // 只有一列：同一个单元格既是最左也是最右
        tcs[0] = injectCellBorderSide(injectCellBorderSide(tcs[0], leftTag), rightTag);
    } else {
        tcs[0] = injectCellBorderSide(tcs[0], leftTag);
        tcs[tcs.length - 1] = injectCellBorderSide(tcs[tcs.length - 1], rightTag);
    }

    let i = 0;
    return trXml.replace(tcRegex, () => tcs[i++]);
}

async function applyOuterVerticalBorderViaOoxml(
    context: Word.RequestContext,
    table: Word.Table,
    outerBorder: BorderStyle
): Promise<boolean> {
    try {
        const range = table.getRange();
        const ooxmlResult = range.getOoxml();
        await context.sync();

        let xml = ooxmlResult.value;

        // 注意：nil 在这里不能像单元格级 API 那样用"白线"去伪装清除——
        // OOXML 是原始 XML，直接写 w:val="none" 是完全合法的，不受 JS API 那条
        // "TableBorder.type 赋值被拒绝" 的限制（那个限制只存在于属性赋值层）。
        const isNil = outerBorder.type === 'nil';
        const valAttr = isNil ? 'none' : 'single';
        const sz = isNil ? 0 : toWordBorderSize(outerBorder.size) * 8; // 换算回 OOXML 的 1/8 磅单位
        const color = isNil ? 'auto' : toWordColor(outerBorder.color ?? '000000').replace('#', '');
        const leftTag = `<w:left w:val="${valAttr}" w:sz="${sz}" w:space="0" w:color="${color}"/>`;
        const rightTag = `<w:right w:val="${valAttr}" w:sz="${sz}" w:space="0" w:color="${color}"/>`;

        // 按行拆分（每行以 <w:tr 开头），只改每行第一个/最后一个单元格的 tcBorders，
        // 而不是表级 tblBorders——单元格级才是真正决定渲染结果的那一层。
        const rowRegex = /<w:tr[\s\S]*?<\/w:tr>/g;
        const rows = xml.match(rowRegex);
        if (!rows || rows.length === 0) {
            dsLog('OOXML 中未匹配到 <w:tr>，无法设置竖向外边框，跳过');
            return false;
        }

        let idx = 0;
        const newXml = xml.replace(rowRegex, () => injectRowOuterBorders(rows[idx++], leftTag, rightTag));

        range.insertOoxml(newXml, Word.InsertLocation.replace);
        await context.sync();
        return true;
    } catch (e) {
        console.warn('[doc-style] OOXML 兜底设置竖向外边框失败:', (e as any)?.debugInfo?.errorLocation ?? e);
        return false;
    }
}

async function refetchTable(context: Word.RequestContext, tables: Word.TableCollection, index: number): Promise<Word.Table> {
    // insertOoxml 是"整体替换"，执行后旧的 table 对象引用会失效，
    // 必须通过重新加载 tables 集合、按原索引取回同一张表的新引用。
    tables.load('items');
    await context.sync();
    const table = tables.items[index];
    table.load('rowCount');
    table.columns.load('items');
    await context.sync();
    return table;
}

export async function setTableStyle(options: { theme?: string; config?: BuiltinTableStyle }): Promise<void> {
    const config = options?.config;
    if (!config) return;
    dsLog('setTableStyle 入参 theme=', options?.theme, 'config=', JSON.stringify(config));

    await Word.run(async (context) => {
        const tables = context.document.body.tables;
        tables.load('items');
        await context.sync();

        const borders = config.borders || {};
        const cells = config.cells || {};
        const dataRows = cells.dataRows || {};

        for (let t = 0; t < tables.items.length; t++) {
            let step = 'load rowCount/columns';
            try {
                let table = tables.items[t];
                table.load('rowCount');
                table.columns.load('items');
                await context.sync();
                dsLog(`setTableStyle 表格#${t} 开始, rowCount=${table.rowCount} columnCount=${table.columns.items.length}`);

                let rowCount = table.rowCount;
                let colCount = table.columns.items.length;
                if (colCount === 0) {
                    console.warn(`[doc-style] setTableStyle 表格#${t} 无法获取列数（可能含合并单元格），已跳过`);
                    continue;
                }

                // ── 每次设置前先清除已有外边框，不再依赖"这次有没有配置 outer"来判断要不要清 ──
                // 之前的问题是：只有 outer 未配置时才"顺带"当作 nil 处理，一旦竖边框独立批次
                // 在单元格级 API 层面碰巧成功了，又会因为"outer 未定义就跳过赋值"而漏清。
                // 直接在最开始统一清一遍最简单可靠：不管这次主题要不要外边框，先清空，
                // 后面该画什么再画什么，不用在多处分别判断"清不清"。
                step = `清除表格#${t} 已有外边框`;
                const cleared = await applyOuterVerticalBorderViaOoxml(context, table, NIL_BORDER);
                if (cleared) {
                    // OOXML 替换后旧引用失效，重新获取这张表
                    table = await refetchTable(context, tables, t);
                    rowCount = table.rowCount;
                    colCount = table.columns.items.length;
                    dsLog(`setTableStyle 表格#${t} 已清除外边框，重新获取表格引用`);
                } else {
                    dsLog(`setTableStyle 表格#${t} 清除外边框未执行/失败（可能本来就没有外边框），继续使用原表格引用`);
                }

                // ── 关键修复：每条边框线只赋值一次 ──
                // Word 的表格模型里，相邻单元格共享同一条边框对象：
                //   第 i 行的 bottom 就是第 i+1 行的 top（同一条线）
                //   第 j 列的 right 就是第 j+1 列的 left（同一条线）
                // 如果两边都赋值，后处理的一方会覆盖先处理的一方——这就是"标题行下边框
                // 先设置成功、又被下一行覆盖掉"的直接原因。
                // 解决方式：横向边框只通过 bottom 来设置（top 只在第 0 行设一次，
                // 作为整张表最上面那条线，它不会被任何人共享/覆盖）。
                //
                // ── 关键修复2：横向边框优先尝试真 None，不支持再退化为"同色细线" ──
                // 之前无论如何都用白色细线冒充"无边框"，在带底色的主题下会显示成
                // 一道刺眼的白杠。现在优先尝试真正的 Word.BorderType.none：
                //   - 如果这个环境支持，效果最好，不受背景色影响；
                //   - 如果不支持（sync 时整批抛错），捕获后改用"与该行背景色同色的细线"
                //     重新整批提交一次，至少能在同色行内部做到视觉隐形。
                step = `设置表格#${t} 横边框+底纹+字体（优先尝试真 None）`;
                try {
                    await applyHorizontalBordersAndShading(context, table, rowCount, colCount, borders, cells, dataRows, true);
                    dsLog(`setTableStyle 表格#${t} 横向边框使用真 None 成功（不受背景色影响，效果最佳）`);
                } catch (e) {
                    console.warn(
                        `[doc-style] setTableStyle 表格#${t} 横向边框真 None 不被当前环境支持，改用"与行背景色同色的细线"兜底`,
                        (e as any)?.debugInfo?.errorLocation ?? e
                    );
                    step = `设置表格#${t} 横边框+底纹+字体（背景色同色兜底）`;
                    await applyHorizontalBordersAndShading(context, table, rowCount, colCount, borders, cells, dataRows, false);
                    dsLog(`setTableStyle 表格#${t} 横向边框改用同色细线兜底完成`);
                }
                //
                // ── 关键修复3：竖边框必须和横边框/底纹/字体分开两个批次提交 ──
                // 之前把竖边框和横边框、底纹、字体全部塞进同一个批次一次性 sync()，
                // 一旦竖边框里任意一条赋值被 Office 拒绝，整个批次全部失败回滚，
                // 横边框、底纹、字体这些本来完全没问题的设置也会被一起搭进去。
                // 实测也证明"先探测一个单元格→整表都按探测结果走"并不可靠：
                // 探测通过不代表批量对每个单元格做同样赋值时都不会报错。
                // 所以这里不再依赖前置探测决定是否处理竖边框，而是：
                //   批次1：横边框 + 底纹 + 字体（上面已完成）；
                //   批次2：竖边框单独尝试提交，失败就整体丢弃并转 OOXML 兜底，
                //          不影响批次1已经成功落地的结果。

                // ── 批次2：竖边框（左右）独立提交，绝不连累批次1 ──
                // 不再依赖单个单元格的前置探测——探测通过不代表整批一定不出错，
                // 直接对整表竖边框做一次批量赋值，成败都在这个独立批次里自行承担。
                //
                // 同样优先尝试真 None（不受背景色影响）；不支持时用该单元格所在行的
                // 实际背景色作为细线颜色兜底，而不是写死白色——原因和横边框一致：
                // 内部竖线（innerVertical 常见配置就是 nil）如果用白线，在有底色的
                // 数据行上会显示成一道白杠。
                const applyVerticalBatch = (useRealNone: boolean) => {
                    for (let i = 0; i < rowCount; i++) {
                        const isHeader = i === 0;
                        const rowBg = resolveRowBackgroundHex(i, isHeader, cells, dataRows);

                        for (let j = 0; j < colCount; j++) {
                            const cell = table.getCell(i, j);

                            // 左边框：只在第 0 列设置一次（整张表最左边那条线，无人与它共享）
                            // 未配置 outer 时也要显式设为 NIL_BORDER（清除），而不是跳过不管——
                            // 跳过等于"保留原样"，配合前面已做的整体清除，这里理论上是双保险，
                            // 但如果前面清除因为某种原因没跑（cleared=false），这里仍要兜住。
                            if (j === 0) {
                                applyTableBorderStyle(cell.getBorder(Word.BorderLocation.left), borders.outer ?? NIL_BORDER, rowBg, useRealNone);
                            }

                            // 右边框：每一列都设置，覆盖"该列与下一列之间"或"表格最右侧"这条线
                            if (j === colCount - 1) {
                                applyTableBorderStyle(cell.getBorder(Word.BorderLocation.right), borders.outer ?? NIL_BORDER, rowBg, useRealNone);
                            } else {
                                applyTableBorderStyle(cell.getBorder(Word.BorderLocation.right), borders.innerVertical ?? NIL_BORDER, rowBg, useRealNone);
                            }
                        }
                    }
                };

                let verticalSupported = true;
                try {
                    applyVerticalBatch(true);
                    step = `sync 表格#${t}（竖边框 独立批次，真 None）`;
                    await context.sync();
                    dsLog(`setTableStyle 表格#${t} 竖边框（单元格级，真 None）设置成功`);
                } catch (eNone) {
                    dsLog(
                        `setTableStyle 表格#${t} 竖边框真 None 不支持，改用"同色细线"重试一次`,
                        (eNone as any)?.debugInfo?.errorLocation ?? eNone
                    );
                    try {
                        applyVerticalBatch(false);
                        step = `sync 表格#${t}（竖边框 独立批次，同色细线兜底）`;
                        await context.sync();
                        dsLog(`setTableStyle 表格#${t} 竖边框（单元格级，同色细线）设置成功`);
                    } catch (eColor) {
                        verticalSupported = false;
                        console.warn(
                            `[doc-style] setTableStyle 表格#${t} 竖边框单元格级两种方式均失败，整批丢弃，改走外边框兜底（内部竖线本次将不显示）`,
                            (eColor as any)?.debugInfo?.errorLocation ?? eColor
                        );
                    }
                }

                // ── 竖向外边框兜底：单元格级不支持时，改用表级 API 再试一次 ──
                // 关键修正：不管这次主题有没有配置 outer 都要跑这段逻辑——
                // 没配置不等于"跳过不处理"，而是要按"清除"（nil）处理，
                // 否则如果这张表之前套用过带外边框的主题，残留的边框永远不会被清掉。
                if (!verticalSupported) {
                    const effectiveOuterBorder: BorderStyle = borders.outer ?? NIL_BORDER;

                    step = `表级竖边框兜底 表格#${t}`;
                    let tableLevelSucceeded = false;
                    try {
                        applyTableBorderStyle(table.getBorder(Word.BorderLocation.left), effectiveOuterBorder);
                        applyTableBorderStyle(table.getBorder(Word.BorderLocation.right), effectiveOuterBorder);
                        await context.sync();
                        tableLevelSucceeded = true;
                        dsLog(`setTableStyle 表格#${t} 竖向外边框改用表级 API 补充设置成功`);
                    } catch (e) {
                        console.warn(
                            `[doc-style] setTableStyle 表格#${t} 表级竖边框也不支持，改用 OOXML 兜底`,
                            (e as any)?.debugInfo?.errorLocation ?? e
                        );
                    }

                    // 单元格级、表级都不支持时，最后尝试直接读写 OOXML
                    if (!tableLevelSucceeded) {
                        step = `OOXML 兜底设置竖向外边框 表格#${t}`;
                        const ooxmlOk = await applyOuterVerticalBorderViaOoxml(context, table, effectiveOuterBorder);
                        if (ooxmlOk) {
                            dsLog(`setTableStyle 表格#${t} 竖向外边框改用 OOXML 兜底设置成功`);
                        } else {
                            console.warn(`[doc-style] setTableStyle 表格#${t} 三种方式均无法设置竖向外边框，当前 Office 环境暂不支持`);
                        }
                    }
                }
            } catch (e) {
                console.error(`[doc-style] setTableStyle 表格#${t} 处理失败 (step=${step}):`, e, (e as any)?.debugInfo);
            }
        }
    });
}

export async function setImageStyle(style: {
    alignment: "left" | "center" | "right"
    width?: number
    height?: number
    caption?: boolean
}): Promise<boolean> {
    try {
        await Word.run(async (context) => {
            const pictures = context.document.body.inlinePictures
            context.load(pictures)

            // A4页面宽度约595点，减去左右边距各72点，可用宽度约451点
            const availableWidth = 451
            pictures.load("items")
            await context.sync()

            const repaintParas: Word.Paragraph[] = []

            // 遍历所有图片并应用样式
            for (let i = 0; i < pictures.items.length; i++) {
                const picture = pictures.items[i]

                context.load(picture, ["width", "height"])
                await context.sync()

                // 应用对齐方式（作用于图片所在段落），独立 try/catch
                const para = picture.paragraph
                repaintParas.push(para)
                try {
                    const targetAlignment = getWordAlignment(style.alignment)
                    para.alignment = targetAlignment
                    await context.sync()
                    const actual = para.alignment
                    console.log(`[doc-style] setImageStyle 图片 #${i + 1} 对齐: 目标=${style.alignment} 实际=${actual}`)
                } catch (alignError) {
                    console.warn(`[doc-style] setImageStyle 图片 #${i + 1} 设置对齐失败:`, alignError)
                }

                // 处理宽度设置
                let targetWidth = style.width

                if (targetWidth && targetWidth > availableWidth) {
                    targetWidth = availableWidth
                } else if (!targetWidth && picture.width > availableWidth) {
                    targetWidth = availableWidth * 0.9;
                }

                if (targetWidth) {
                    // 保持宽高比
                    if (!style.height && picture.width > 0 && picture.height > 0) {
                        const aspectRatio = picture.height / picture.width
                        const newHeight = targetWidth * aspectRatio
                        picture.height = newHeight
                    }
                    picture.width = targetWidth
                }

                if (style.height) {
                    picture.height = style.height
                }
            }

            await context.sync()

            // 强制重绘
            await forceRepaint(context, repaintParas)
        })

        return true
    } catch (error) {
        console.error("[doc-style] Error applying image style:", error)
        return false
    }
}
