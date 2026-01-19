/// <reference types="office-js" />

import { EquationNumberingOptions } from "chat-list/types/api/doc";

const formatEquationRange = async (context: Word.RequestContext, range: Word.Range, options: EquationNumberingOptions) => {
    // 1. Insert Table
    const table = range.insertTable(
        1,
        3,
        Word.InsertLocation.after,
        [["", "", ""]]
    );

    table.getBorder(Word.BorderLocation.all).color = '#ffffff';

    // Get OOXML of the formula (requires sync)
    const formula = range.getOoxml();
    await context.sync();

    // 2. Setup widths (A4 defaults)
    const pageWidth = 595.3;
    const leftMargin = 72;
    const rightMargin = 72;

    const totalWidth = pageWidth - leftMargin - rightMargin;
    const sideWidth = totalWidth * 0.15;
    const centerWidth = totalWidth - (sideWidth * 2);

    const leftCell = table.getCell(0, 0);
    leftCell.columnWidth = sideWidth;

    const centerCell = table.getCell(0, 1);
    centerCell.columnWidth = centerWidth;
    centerCell.body.paragraphs.getFirst().alignment = Word.Alignment.centered;

    const rightCellInit = table.getCell(0, 2);
    rightCellInit.body.paragraphs.getFirst().alignment = Word.Alignment.right;
    rightCellInit.columnWidth = sideWidth;

    // 3. Move Content
    centerCell.body.insertOoxml(
        formula.value,
        Word.InsertLocation.replace
    );

    // 4. Insert Number into right cell
    const rightCell = table.getCell(0, 2);
    const p = rightCell.body.paragraphs.getFirst();

    const { numberFormat = '(1)', chapterMode = false, label = 'Equation' } = options;
    const placeholder = '1';
    let prefix = '(';
    let suffix = ')';

    if (numberFormat.includes(placeholder)) {
        const parts = numberFormat.split(placeholder);
        prefix = parts[0];
        suffix = parts.slice(1).join(placeholder);
    } else {
        prefix = numberFormat.substring(0, 1) || '(';
        suffix = numberFormat.substring(numberFormat.length - 1) || ')';
    }
    const separator = '.';

    p.insertText(prefix, Word.InsertLocation.end);

    if (chapterMode) {
        // STYLEREF 1 \s
        const r = p.getRange(Word.RangeLocation.end);
        r.insertField(Word.InsertLocation.after, Word.FieldType.styleRef, '1 \\n \\* Arabic');

        p.insertText(separator, Word.InsertLocation.end);

        // SEQ Equation \s 1
        p.getRange(Word.RangeLocation.end).insertField(Word.InsertLocation.after, Word.FieldType.seq, `${label} \\s 1`);
    } else {
        // Simple SEQ
        p.getRange(Word.RangeLocation.end).insertField(Word.InsertLocation.after, Word.FieldType.seq, label);
    }

    p.insertText(suffix, Word.InsertLocation.end);

    // 5. Delete original range
    range.delete();
    await context.sync();
}

export const addEquationNumbering = async (options: EquationNumberingOptions) => {
    await Word.run(async (context) => {
        const selection = context.document.getSelection();
        const range = selection.getRange('Whole');

        // 检查选区的父容器类型
        range.parentBody.load('type');
        await context.sync();

        // 如果父容器是表格单元格，说明选区在表格内
        if (range.parentBody.type === Word.BodyType.tableCell) {
            console.log('Selection is inside a table cell, skipping...');
            return;
        }

        // 检查选区本身是否包含表格
        range.load('tables');
        await context.sync();

        if (range.tables.items.length > 0) {
            console.log('Selection contains tables, skipping...');
            return;
        }

        console.log('Valid selection, proceeding with formatting');
        await formatEquationRange(context, range, options);
    });
}

export const batchAddEquationNumbering = async (options: EquationNumberingOptions) => {
    try {
        await Word.run(async (context) => {
            const paragraphs = context.document.body.paragraphs;
            paragraphs.load('items');
            await context.sync();

            // 一次性加载所有需要的属性
            paragraphs.items.forEach(p => {
                p.load('parentBody/type');
            });
            await context.sync();

            // 先过滤出非表格内的段落
            const validParagraphs: Array<{ paragraph: Word.Paragraph, index: number }> = [];

            for (let i = 0; i < paragraphs.items.length; i++) {
                const p = paragraphs.items[i];
                try {
                    // 只处理非表格内的段落
                    if (p.parentBody.type !== Word.BodyType.tableCell) {
                        validParagraphs.push({ paragraph: p, index: i });
                    }
                } catch (err) {
                    console.warn(`Error checking paragraph ${i}:`, err);
                }
            }

            // 只对有效段落获取 OOXML
            const ooxmlRequests = validParagraphs.map(item => item.paragraph.getOoxml());
            await context.sync();

            const targetRanges: Word.Range[] = [];

            for (let i = 0; i < validParagraphs.length; i++) {
                const { paragraph, index } = validParagraphs[i];
                const xml = ooxmlRequests[i].value;

                try {
                    const hasFormula = xml.indexOf('m:oMathPara') >= 0;

                    console.log(`Paragraph ${index}: hasFormula=${hasFormula}`);

                    if (hasFormula) {
                        targetRanges.push(paragraph.getRange('Whole'));
                    }
                } catch (err) {
                    console.warn(`Error processing paragraph ${index}:`, err);
                    continue;
                }
            }

            // 批量处理目标范围
            if (targetRanges.length > 0) {
                await context.sync();

                for (const range of targetRanges) {
                    try {
                        await formatEquationRange(context, range, options);
                    } catch (err) {
                        console.warn('Error formatting equation range:', err);
                        continue;
                    }
                }
            }
        });
    } catch (e) {
        console.error('Batch add equation numbering failed:', e);
        throw e;
    }
}