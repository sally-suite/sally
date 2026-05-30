/**
 * 锚点对齐测试脚本
 * 用法：把锚点文本粘贴到 anchoredText 变量，在 Word Task Pane 里运行
 *
 * 测试逻辑：
 *   - 解析锚点文本里所有 §N（段落）和 §N|tM（表格）
 *   - §N 对应 body.paragraphs.items[N-1]，比较文本内容
 *   - §N|tM 对应 body.tables.items[M]，比较行列数
 */



// ─────────────────────────────────────────────────────────────
// 解析锚点文本
// ─────────────────────────────────────────────────────────────
function parseAnchoredText(text) {
    const results = { paragraphs: [], tables: [] };
 
    for (const line of text.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('[§')) continue;
 
        const headerEnd = trimmed.indexOf(']');
        if (headerEnd === -1) continue;
 
        const header = trimmed.slice(1, headerEnd);
        const content = trimmed.slice(headerEnd + 1).trim();
 
        // 表格行（缩进的，跳过）
        if (line.match(/^\s+\[§/)) continue;
 
        // 表格：§N|tM|TB:RxC
        const tableMatch = header.match(/^§(\d+)\|t(\d+)\|TB:(\d+)x(\d+)$/);
        if (tableMatch) {
            results.tables.push({
                paragraphIndex: parseInt(tableMatch[1], 10),
                tableIndex:     parseInt(tableMatch[2], 10),
                rows:           parseInt(tableMatch[3], 10),
                cols:           parseInt(tableMatch[4], 10),
            });
            continue;
        }
 
        // 段落：§N|...
        const paraMatch = header.match(/^§(\d+)\|/);
        if (paraMatch) {
            const cleanContent = content
                .replace(/\*\*(.+?)\*\*/g, '$1')
                .replace(/_(.+?)_/g, '$1')
                .replace(/<[^>]+>/g, '')
                .replace(/\{[^}]+\}/g, '')
                .trim();
 
            results.paragraphs.push({
                paragraphIndex: parseInt(paraMatch[1], 10),
                expectedText: cleanContent,
            });
        }
    }
 
    return results;
}
 
// ─────────────────────────────────────────────────────────────
// 主测试函数
// ─────────────────────────────────────────────────────────────
async function runAlignmentTest(anchoredText) {
    const parsed = parseAnchoredText(anchoredText);
 
    console.log('='.repeat(60));
    console.log('锚点对齐测试开始');
    console.log(`  解析到段落测试项：${parsed.paragraphs.length} 个`);
    console.log(`  解析到表格测试项：${parsed.tables.length} 个`);
    console.log('='.repeat(60));
 
    await Word.run(async (context) => {
        const body = context.document.body;
        const paragraphs = body.paragraphs;
        const tables = body.tables;
 
        paragraphs.load('text');
        tables.load('rowCount,columnCount');
        await context.sync();
 
        // 加载每个表格内的段落（用于打印和计算 innerPCount）
        const tableBodies = tables.items.map(t => {
            const b = t.load('rowCount,columnCount');
            return b;
        });
 
        // 加载每个表格所有单元格的段落文本
        const tableParagraphTexts = []; // tableParagraphTexts[tIdx] = string[]
        for (let tIdx = 0; tIdx < tables.items.length; tIdx++) {
            const tbl = tables.items[tIdx];
            tbl.rows.load('rowCount');
            const rows = tbl.rows;
            rows.load('items');
            await context.sync();
 
            const allCellParaTexts = [];
            for (let r = 0; r < rows.items.length; r++) {
                const row = rows.items[r];
                row.cells.load('items');
                await context.sync();
                for (let c = 0; c < row.cells.items.length; c++) {
                    const cell = row.cells.items[c];
                    const cellBody = cell.body;
                    const cellParas = cellBody.paragraphs;
                    cellParas.load('text');
                    await context.sync();
                    for (const p of cellParas.items) {
                        allCellParaTexts.push(p.text.trim());
                    }
                }
            }
            tableParagraphTexts.push(allCellParaTexts);
        }
 
        const totalParas  = paragraphs.items.length;
        const totalTables = tables.items.length;
 
        console.log(`Word 文档：paragraphs.items 共 ${totalParas} 项（含表格内），tables.items 共 ${totalTables} 个`);
 
        // ── 打印表格内段落，帮助排查偏移 ──────────────────────
        if (totalTables > 0) {
            console.log('');
            console.log('【表格内段落明细（用于核查 innerPCount）】');
            for (let tIdx = 0; tIdx < totalTables; tIdx++) {
                const texts = tableParagraphTexts[tIdx];
                console.log(`  tables.items[${tIdx}]：内含 ${texts.length} 个段落`);
                for (let pi = 0; pi < texts.length; pi++) {
                    console.log(`    [${pi}] "${texts[pi].slice(0, 60)}"`);
                }
            }
        }
 
        // ── 段落测试 ──────────────────────────────────────────
        console.log('');
        console.log('【段落测试】');
        let passCount = 0;
        let failCount = 0;
 
        for (const item of parsed.paragraphs) {
            const jsIndex = item.paragraphIndex - 1; // §N → items[N-1]
 
            if (jsIndex < 0 || jsIndex >= totalParas) {
                console.warn(`  ✗ §${item.paragraphIndex} → items[${jsIndex}] 越界（共 ${totalParas} 项）`);
                failCount++;
                continue;
            }
 
            const actualText  = paragraphs.items[jsIndex].text.trim();
            const expectedText = item.expectedText;
 
            const normalActual   = actualText.replace(/\s+/g, '');
            const normalExpected = expectedText.replace(/\s+/g, '');
            const pass = normalActual === normalExpected
                || normalActual.includes(normalExpected)
                || normalExpected.includes(normalActual);
 
            if (pass) {
                console.log(`  ✓ §${item.paragraphIndex} → items[${jsIndex}] "${actualText.slice(0, 50)}"`);
                passCount++;
            } else {
                console.warn(`  ✗ §${item.paragraphIndex} → items[${jsIndex}]`);
                console.warn(`      期望: "${expectedText.slice(0, 80)}"`);
                console.warn(`      实际: "${actualText.slice(0, 80)}"`);
 
                // 附近 ±3 项帮助定位偏移量
                console.warn(`      附近 items（±3）:`);
                for (let d = -3; d <= 3; d++) {
                    const idx = jsIndex + d;
                    if (idx < 0 || idx >= totalParas) continue;
                    const t = paragraphs.items[idx].text.trim().slice(0, 50);
                    const marker = d === 0 ? ' ←' : '';
                    console.warn(`        items[${idx}] "${t}"${marker}`);
                }
                failCount++;
            }
        }
 
        // ── 表格测试 ──────────────────────────────────────────
        if (parsed.tables.length > 0) {
            console.log('');
            console.log('【表格测试】');
            for (const item of parsed.tables) {
                const tIdx = item.tableIndex;
 
                if (tIdx < 0 || tIdx >= totalTables) {
                    console.warn(`  ✗ t${tIdx} 越界（共 ${totalTables} 个表格）`);
                    failCount++;
                    continue;
                }
 
                const actualRows = tables.items[tIdx].rowCount;
                const actualCols = tables.items[tIdx].columnCount;
                const pass = actualRows === item.rows && actualCols === item.cols;
 
                if (pass) {
                    console.log(`  ✓ §${item.paragraphIndex}|t${tIdx} → tables.items[${tIdx}] ${actualRows}x${actualCols}`);
                    passCount++;
                } else {
                    console.warn(`  ✗ §${item.paragraphIndex}|t${tIdx} → tables.items[${tIdx}]`);
                    console.warn(`      期望: ${item.rows}x${item.cols}`);
                    console.warn(`      实际: ${actualRows}x${actualCols}`);
                    failCount++;
                }
            }
        }
 
        // ── 汇总 ──────────────────────────────────────────────
        console.log('');
        console.log('='.repeat(60));
        console.log(`测试结果：${passCount} 通过 / ${failCount} 失败 / ${passCount + failCount} 总计`);
        if (failCount === 0) {
            console.log('🎉 所有锚点与 paragraphs/tables 索引完全对齐！');
        } else {
            console.log('⚠ 存在偏移，请检查以上失败项和表格内段落明细。');
        }
        console.log('='.repeat(60));
    });
}

// ─────────────────────────────────────────────────────────────
// 运行
// ─────────────────────────────────────────────────────────────
// runAlignmentTest().catch(console.error);
export default runAlignmentTest;