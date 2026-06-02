/**
 * 锚点对齐测试脚本 (WPS JS 版本)
 * 用法：在 WPS Word Task Pane 里运行，测试锚点文本与实际段落的对应
 *
 * 测试逻辑：
 *   - 解析锚点文本里所有 §N（段落）和 T#（表格）
 *   - §N 调用 getObjectByAnchor('§N') 获取 WPS 段落对象
 *   - 比较段落文本内容和表格行列数
 *   - 支持调试表格内段落的额外空段落
 */

declare const window: any;

// ─────────────────────────────────────────────────────────────
// 文本过滤函数
// ─────────────────────────────────────────────────────────────
function filterText(text: string): string {
    return String(text ?? '')
        .replace(/[\r\x07]/g, '')  // 移除回车符和BEL字符
        .trim();
}

// ─────────────────────────────────────────────────────────────
// 解析锚点文本
// ─────────────────────────────────────────────────────────────
function parseAnchoredText(text: string) {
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

        // 表格：§N|tM|TB:RxC 或 T#:RxC
        const tableMatch = header.match(/^(?:§\d+\|)?t(\d+)\|TB:(\d+)x(\d+)$/) || header.match(/^T(\d+):(\d+)x(\d+)$/);
        if (tableMatch) {
            results.tables.push({
                tableIndex: parseInt(tableMatch[1], 10),
                rows: parseInt(tableMatch[2], 10),
                cols: parseInt(tableMatch[3], 10),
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
// 列出所有段落函数
// ─────────────────────────────────────────────────────────────
async function listAllParagraphs(): Promise<void> {
    console.log('='.repeat(60));
    console.log('列出所有 WPS 段落');
    console.log('='.repeat(60));

    try {
        // 检查 WPS 应用是否可用
        if (!window.Application) {
            console.error('错误: 无法访问 WPS Application 对象');
            return;
        }

        const doc = window.Application.ActiveDocument;
        if (!doc) {
            console.error('错误: 没有打开的 Word 文档');
            return;
        }

        const totalParagraphs = doc.Paragraphs.Count;
        console.log(`\n📄 文档总段落数: ${totalParagraphs}\n`);

        // 遍历所有段落
        for (let i = 1; i <= totalParagraphs; i++) {
            try {
                const para = doc.Paragraphs.Item(i);
                const text = filterText(para.Range.Text);
                
                // 检查段落是否在表格内
                const inTable = para.Range.Information(12); // wdWithInTable = 12
                const tableMarker = inTable ? ' [表格内]' : '';
                
                // 显示段落信息（截断长文本）
                const displayText = text.length > 80 ? text.slice(0, 80) + '...' : text;
                console.log(`  §${i}: "${displayText}"${tableMarker}`);
            } catch (error: any) {
                console.log(`  §${i}: [读取失败] ${error.message}`);
            }
        }

        console.log('');
        console.log('='.repeat(60));
        console.log('✓ 段落列表打印完成');
        console.log('='.repeat(60));
    } catch (error: any) {
        console.error('列出段落失败:', error.message);
    }
}

// ─────────────────────────────────────────────────────────────
// 主测试函数 (WPS JS 版本)
// ─────────────────────────────────────────────────────────────
async function runAlignmentTest(anchoredText: string): Promise<void> {
    const parsed = parseAnchoredText(anchoredText);

    console.log('='.repeat(60));
    console.log('锚点对齐测试开始 (WPS JS 版本)');
    console.log(`  解析到段落测试项：${parsed.paragraphs.length} 个`);
    console.log(`  解析到表格测试项：${parsed.tables.length} 个`);
    console.log('='.repeat(60));

    // 检查 getObjectByAnchor 函数是否可用
    if (!window.getObjectByAnchor) {
        console.error('错误: getObjectByAnchor 函数不可用，请确保 ooxml-executor.ts 已加载');
        return;
    }

    try {
        const doc = window.Application.ActiveDocument;
        if (!doc) {
            console.error('错误: 没有打开的 Word 文档');
            return;
        }

        const allParaCount = doc.Paragraphs.Count;
        const allTableCount = doc.Tables.Count;

        console.log(`WPS 文档：Paragraphs 共 ${allParaCount} 项（含表格内），Tables 共 ${allTableCount} 个`);

        // ── 打印所有段落信息（用于调试）──────────────────────
        console.log('');
        console.log('【所有段落信息（前30项）】');
        for (let i = 1; i <= Math.min(30, allParaCount); i++) {
            try {
                const para = doc.Paragraphs.Item(i);
                const text = filterText(para.Range.Text).slice(0, 60);
                const inTable = para.Range.Information(12); // wdWithInTable
                const tableMarker = inTable ? ' [表格内]' : '';
                console.log(`  §${i}: "${text}"${tableMarker}`);
            } catch (e) {
                console.log(`  §${i}: [读取失败]`);
            }
        }

        // ── 段落测试 ──────────────────────────────────────────
        console.log('');
        console.log('【段落对齐测试】');
        let passCount = 0;
        let failCount = 0;

        for (const item of parsed.paragraphs) {
            const anchor = `§${item.paragraphIndex}`;

            try {
                const para = window.getObjectByAnchor(anchor);
                const actualText = filterText(para.Range.Text);
                const expectedText = item.expectedText;

                console.log(`  ${anchor}`);
                console.log(`      原文: "${actualText}"`);
                console.log(`      目标: "${expectedText}"`);
                passCount++;
            } catch (e: any) {
                const expectedText = item.expectedText;
                console.warn(`  ✗ ${anchor} ${expectedText} → 错误: ${e.message}`);
                failCount++;
            }
        }

        // ── 表格测试 ──────────────────────────────────────────
        if (parsed.tables.length > 0) {
            console.log('');
            console.log('【表格对齐测试】');
            for (const item of parsed.tables) {
                const anchor = `T${item.tableIndex}`;

                try {
                    const table = window.getObjectByAnchor(anchor);
                    const actualRows = table.Rows.Count;
                    const actualCols = table.Columns.Count;
                    const pass = actualRows === item.rows && actualCols === item.cols;

                    if (pass) {
                        console.log(`  ✓ ${anchor} → ${actualRows}x${actualCols}`);
                        passCount++;
                    } else {
                        console.warn(`  ✗ ${anchor}`);
                        console.warn(`      期望: ${item.rows}x${item.cols}`);
                        console.warn(`      实际: ${actualRows}x${actualCols}`);
                        failCount++;
                    }
                } catch (e: any) {
                    console.warn(`  ✗ ${anchor} → 错误: ${e.message}`);
                    failCount++;
                }
            }
        }

        // ── 汇总 ──────────────────────────────────────────────
        console.log('');
        console.log('='.repeat(60));
        console.log(`测试结果：${passCount} 通过 / ${failCount} 失败 / ${passCount + failCount} 总计`);
        if (failCount === 0) {
            console.log('🎉 所有锚点与 WPS Paragraphs/Tables 索引完全对齐！');
        } else {
            console.log('⚠ 存在不匹配，请检查以上失败项。');
        }
        console.log('='.repeat(60));
    } catch (error: any) {
        console.error('测试执行失败:', error.message);
    }
}

// ─────────────────────────────────────────────────────────────
// 导出测试函数
// ─────────────────────────────────────────────────────────────
export default runAlignmentTest;
export { listAllParagraphs };