/// <reference types="wps-jsapi-declare" />

import { EquationNumberingOptions } from "chat-list/types/api/doc";

declare const wps: any;

/**
 * 格式化公式范围，添加编号
 * @param range WPS Range对象
 * @param options 编号选项
 */
const formatEquationRange = async (range: any, options: EquationNumberingOptions) => {
    const app = wps.WpsApplication();
    const doc = app.ActiveDocument;

    // 1. 获取公式的 OOXML
    const formula = range.WordOpenXML;

    // 2. 设置宽度 (A4 默认值)
    const pageWidth = 595.3;
    const leftMargin = 72;
    const rightMargin = 72;

    const totalWidth = pageWidth - leftMargin - rightMargin;
    const sideWidth = totalWidth * 0.15;
    const centerWidth = totalWidth - (sideWidth * 2);

    // 3. 创建表格
    const table = range.Tables.Add(range, 1, 3);

    // 设置表格边框为白色（隐藏）
    table.Borders.Item(1).Color = 0xFFFFFF; // wdBorderTop
    table.Borders.Item(2).Color = 0xFFFFFF; // wdBorderLeft
    table.Borders.Item(3).Color = 0xFFFFFF; // wdBorderBottom
    table.Borders.Item(4).Color = 0xFFFFFF; // wdBorderRight
    table.Borders.Item(5).Color = 0xFFFFFF; // wdBorderHorizontal
    table.Borders.Item(6).Color = 0xFFFFFF; // wdBorderVertical

    // 4. 设置列宽
    const leftCell = table.Cell(1, 1);
    leftCell.Width = sideWidth;

    const centerCell = table.Cell(1, 2);
    centerCell.Width = centerWidth;
    centerCell.Range.Paragraphs.Item(1).Alignment = 1; // wdAlignParagraphCenter

    const rightCell = table.Cell(1, 3);
    rightCell.Width = sideWidth;
    rightCell.Range.Paragraphs.Item(1).Alignment = 2; // wdAlignParagraphRight

    // 5. 将公式内容移动到中间单元格
    centerCell.Range.InsertXML(formula);

    // 6. 在右侧单元格插入编号
    const { numberFormat = '(1)', chapterMode = false } = options;
    const prefix = numberFormat.substring(0, 1) || '(';
    const suffix = numberFormat.substring(numberFormat.length - 1) || ')';
    const separator = '.';

    const rightPara = rightCell.Range.Paragraphs.Item(1);
    const rightRange = rightPara.Range;

    // 清空右侧单元格
    rightRange.Text = '';

    // 构建域代码
    let fieldCode = '';
    if (chapterMode) {
        // 章节模式: (章节号.序号)
        fieldCode = `${prefix}{ STYLEREF 1 \\n \\* Arabic }${separator}{ SEQ Equation \\s 1 }${suffix}`;
    } else {
        // 简单模式: (序号)
        fieldCode = `${prefix}{ SEQ Equation }${suffix}`;
    }

    // 插入域代码
    rightRange.Text = fieldCode;

    // 将文本转换为域
    const fieldRange = doc.Range(rightRange.Start, rightRange.End);
    doc.Fields.ToggleShowCodes();
    fieldRange.Select();
    doc.Fields.Update();
    doc.Fields.ToggleShowCodes();

    // 7. 删除原始公式范围
    range.Delete();
}

/**
 * 为选中的公式添加编号
 * @param options 编号选项
 */
export const addEquationNumbering = async (options: EquationNumberingOptions) => {
    try {
        const app = wps.WpsApplication();
        const doc = app.ActiveDocument;
        const selection = app.Selection;
        const range = selection.Range;

        // 检查选区的父容器类型
        // 如果选区在表格内，跳过
        if (range.Tables.Count > 0) {
            console.log('Selection is inside a table, skipping...');
            return;
        }

        // 检查选区的父段落是否在表格单元格内
        const parentPara = range.Paragraphs.Item(1);
        if (parentPara && parentPara.Range.Tables.Count > 0) {
            console.log('Selection is inside a table cell, skipping...');
            return;
        }

        console.log('Valid selection, proceeding with formatting');
        await formatEquationRange(range, options);
    } catch (error) {
        console.error('Add equation numbering failed:', error);
        throw error;
    }
}

/**
 * 批量为文档中的所有公式添加编号
 * @param options 编号选项
 */
export const batchAddEquationNumbering = async (options: EquationNumberingOptions) => {
    try {
        const app = wps.WpsApplication();
        const doc = app.ActiveDocument;
        const paragraphs = doc.Paragraphs;

        const targetRanges: any[] = [];

        // 遍历所有段落
        for (let i = 1; i <= paragraphs.Count; i++) {
            try {
                const para = paragraphs.Item(i);
                const paraRange = para.Range;

                // 检查段落是否在表格内
                if (paraRange.Tables.Count > 0) {
                    continue;
                }

                // 获取段落的 OOXML
                const xml = paraRange.WordOpenXML;

                // 检查是否包含公式
                const hasFormula = xml.indexOf('m:oMathPara') >= 0 || xml.indexOf('m:oMath') >= 0;

                console.log(`Paragraph ${i}: hasFormula=${hasFormula}`);

                if (hasFormula) {
                    targetRanges.push(paraRange);
                }
            } catch (err) {
                console.warn(`Error checking paragraph ${i}:`, err);
                continue;
            }
        }

        // 批量处理目标范围
        // 注意：需要从后往前处理，避免位置变化导致的问题
        for (let i = targetRanges.length - 1; i >= 0; i--) {
            try {
                await formatEquationRange(targetRanges[i], options);
            } catch (err) {
                console.warn('Error formatting equation range:', err);
                continue;
            }
        }

        console.log(`Batch processing completed. Processed ${targetRanges.length} equations.`);
    } catch (e) {
        console.error('Batch add equation numbering failed:', e);
        throw e;
    }
}