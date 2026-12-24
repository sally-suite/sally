/// <reference types="wps-jsapi-declare" />


declare const wps: any;

/**
 * 格式化公式范围，添加编号
 * @param range WPS Range对象
 * @param options 编号选项
 */
const formatEquationRange = async (range: any, options: any) => {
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
    const { numberFormat = '(1)', chapterMode = false, label = 'Equation' } = options;
    const placeholder = '1';
    let prefix = '(';
    let suffix = ')';

    if (numberFormat.indexOf(placeholder) >= 0) {
        const parts = numberFormat.split(placeholder);
        prefix = parts[0];
        suffix = parts.slice(1).join(placeholder);
    } else {
        prefix = numberFormat.substring(0, 1) || '(';
        suffix = numberFormat.substring(numberFormat.length - 1) || ')';
    }
    const separator = '.';

    const rightPara = rightCell.Range.Paragraphs.Item(1);
    const rightRange = rightPara.Range;

    // 清空右侧单元格
    rightRange.Text = '';

    // 插入前缀/域：使用 Fields.Add 创建真实的 Word 域，而不是直接写入域代码文本
    // 插入位置从右侧单元格的开头开始
    let insertPos = rightRange.Start;

    // 插入前缀文字
    const preRange = doc.Range(insertPos, insertPos);
    preRange.InsertAfter(prefix);
    insertPos = preRange.End;

    const sufRange = doc.Range(insertPos, insertPos);
    sufRange.InsertAfter(suffix);

    if (chapterMode) {
        // 使用每个域独立占位符：STYLEREF、分隔符占位、SEQ
        const timestamp = Date.now();
        const pSty = `###STY_${timestamp}###`;
        const pSep = `###SEP_${timestamp}###`;
        const pSeq = `###SEQ_${timestamp}###`;

        // 在当前位置依次插入占位符（STY + SEP + SEQ）
        const placeholderRange = doc.Range(insertPos, insertPos);
        placeholderRange.InsertAfter(pSty + pSep + pSeq);

        const sel = app.Selection;
        let findRange: any = doc.Range(0, doc.Content.End);

        // 找到并替换 STYLEREF 占位符
        if (findRange.Find.Execute(pSty)) {
            findRange.Select();
            sel.Range.Delete();
            const styField = doc.Fields.Add(sel.Range, 0, 'STYLEREF 1 \\n \\* Arabic', false);
            // 确保域已插入并更新字段缓存
            doc.Fields.Update();
        }

        // 找到并替换分隔符占位符
        findRange = doc.Range(0, doc.Content.End);
        if (findRange.Find.Execute(pSep)) {
            findRange.Select();
            sel.Range.Delete();
            // 插入分隔符文本
            sel.Range.InsertAfter(separator);
        }

        // 找到并替换 SEQ 占位符
        findRange = doc.Range(0, doc.Content.End);
        if (findRange.Find.Execute(pSeq)) {
            findRange.Select();
            sel.Range.Delete();
            const seqField = doc.Fields.Add(sel.Range, 0, `SEQ ${label} \\s 1`, false);
            insertPos = seqField.Range.End;
        }
    } else {

        // 简单模式直接插入 SEQ 域
        const seqField = doc.Fields.Add(doc.Range(insertPos, insertPos), 0, `SEQ ${label}`, false);
        insertPos = seqField.Range.End;
    }

    // 插入后缀文字


    // 更新所有域以显示正确的序号
    doc.Fields.Update();

    // 7. 删除原始公式范围
    range.Delete();
}

/**
 * 为选中的公式添加编号
 * @param options 编号选项
 */
export const addEquationNumbering = async (options: any) => {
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

/*** 批量为文档中的所有公式添加编号
 * @param options 编号选项
 */
export const batchAddEquationNumbering = async (options: any) => {
    try {
        const app = wps.WpsApplication();
        const doc = app.ActiveDocument;

        // ===== 第一步：预先在相邻公式之间插入空段落 =====
        //console.log('Step 1: Inserting separator paragraphs...');

        const paragraphs1 = doc.Paragraphs;
        const targetIndices: number[] = [];

        // 先收集所有公式段落的索引
        for (let i = 1; i <= paragraphs1.Count; i++) {
            try {
                const para = paragraphs1.Item(i);
                const paraRange = para.Range;

                if (paraRange.Tables.Count > 0) {
                    continue;
                }

                const xml = paraRange.WordOpenXML;
                const hasFormula = xml.indexOf('m:oMathPara') >= 0;

                if (hasFormula) {
                    targetIndices.push(i);
                }
            } catch (err) {
                console.warn(`Error checking paragraph ${i}:`, err);
                continue;
            }
        }

        // 在相邻公式之间插入空段落（从后往前插入，避免索引变化）
        for (let i = targetIndices.length - 1; i > 0; i--) {
            try {
                const currentIndex = targetIndices[i];
                const prevIndex = targetIndices[i - 1];

                // 检查是否相邻（中间没有其他段落）
                if (currentIndex - prevIndex === 1) {
                    const para = doc.Paragraphs.Item(prevIndex);
                    para.Range.InsertParagraphAfter();
                    console.log(`Inserted separator between paragraph ${prevIndex} and ${currentIndex}`);
                }
            } catch (err) {
                console.warn('Error inserting separator paragraph:', err);
            }
        }

        // ===== 关键：强制刷新文档 =====
        try {
            doc.Fields.Update(); // 更新域
            doc.Repaginate(); // 重新分页
            app.ScreenRefresh(); // 刷新屏幕
            await new Promise(resolve => setTimeout(resolve, 100)); // 等待刷新完成
        } catch (err) {
            console.warn('Document refresh failed:', err);
        }

        // ===== 第二步：重新扫描并处理公式 =====
        //console.log('Step 2: Formatting equations...');

        const paragraphs2 = doc.Paragraphs; // 重新获取段落集合
        const targetRanges: any[] = [];

        // 重新遍历所有段落
        for (let i = 1; i <= paragraphs2.Count; i++) {
            try {
                const para = paragraphs2.Item(i);
                const paraRange = para.Range;

                if (paraRange.Tables.Count > 0) {
                    continue;
                }

                const xml = paraRange.WordOpenXML;
                const hasFormula = xml.indexOf('m:oMathPara') >= 0 || xml.indexOf('m:oMath') >= 0;

                if (hasFormula) {
                    targetRanges.push(paraRange);
                }
            } catch (err) {
                console.warn(`Error checking paragraph ${i}:`, err);
                continue;
            }
        }

        // 批量处理目标范围（从后往前）
        for (let i = targetRanges.length - 1; i >= 0; i--) {
            try {
                await formatEquationRange(targetRanges[i], options);
                // 每处理一个公式后也可以短暂延迟
                await new Promise(resolve => setTimeout(resolve, 50));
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