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