/**
 * ONLYOFFICE 锚点对齐测试脚本
 *
 * 用法：在 ONLYOFFICE 插件（Task Pane）里运行本脚本。
 * 它会通过 @api 调用之前的接口：
 *   - doc.getDocumentContent()   —— 获取 LLM 友好的锚点文本（§N / Tn）
 * 然后在一个 callCommand 里读取 ONLYOFFICE 文档对象（Api.GetDocument）作为“真值”，
 * 逐个校验锚点文本里的段落/表格与文档索引是否一一对齐。
 *
 * 对齐规则（与 paragraph-anchors.ts / ooxml-executor.ts 保持一致）：
 *   - §N 只对【表格外段落】计数（表格内段落跳过），即 §N → nonTableParagraphs[N-1]
 *   - Tn 单独对表格计数，即 Tn → GetAllTables()[n-1]
 *
 * 说明：callCommand 在编辑器隔离上下文执行，无法引用模块级函数，
 * 因此“文档快照”的收集逻辑需全部内联在 callCommand 回调内。
 */
import doc from '@api/doc';

/** 解析锚点文本（针对 ONLYOFFICE 的锚点格式） */
export function parseAnchoredText(text: string): {
  paragraphs: Array<{ paragraphIndex: number; expectedText: string }>;
  tables: Array<{ paragraphIndex: number; tableIndex: number; rows: number; cols: number }>;
} {
  const results: {
    paragraphs: Array<{ paragraphIndex: number; expectedText: string }>;
    tables: Array<{ paragraphIndex: number; tableIndex: number; rows: number; cols: number }>;
  } = { paragraphs: [], tables: [] };

  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('[')) continue;

    const headerEnd = trimmed.indexOf(']');
    if (headerEnd === -1) continue;

    const header = trimmed.slice(1, headerEnd);
    const content = trimmed.slice(headerEnd + 1).trim();

    // 表格行（缩进的 [Tn-R...|H] ... ），跳过
    if (/^\s+\[/.test(line)) continue;

    // 表格头： [Tn:RxC]  （Tn 从 1 开始）
    const tableMatch = header.match(/^T(\d+):(\d+)x(\d+)$/);
    if (tableMatch) {
      results.tables.push({
        paragraphIndex: 0,
        tableIndex: parseInt(tableMatch[1], 10) - 1,
        rows: parseInt(tableMatch[2], 10),
        cols: parseInt(tableMatch[3], 10),
      });
      continue;
    }

    // 段落： [§N|TAG] ...  （N 从 1 开始）
    const paraMatch = header.match(/^§(\d+)\|/);
    if (paraMatch) {
      const cleanContent = content
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/_(.+?)_/g, '$1')
        .replace(/<[^>]+>/g, '')
        .replace(/[\\]?[({]([^(){}]*)[)}]/g, '')
        .replace(/\\\\[()\[\]]/g, '')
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

/**
 * 在编辑器上下文读取文档快照（真值）。
 * §N → nonTableParagraphs[N-1]；Tn → tables[n-1]。
 * 通过对象引用识别表格内段落，与 getDocumentContent / ooxml-executor 一致。
 */
function getDocumentSnapshot(): Promise<{
  totalAllParagraphs: number;
  nonTableParagraphs: string[];
  allParagraphs: string[];
  tables: Array<{ rows: number; cols: number; cellParagraphs: string[] }>;
}> {
  return new Promise((resolve, reject) => {
    try {
      (window as any).Asc.plugin.callCommand(
        () => {
          const docObj = Api.GetDocument();
          // §N 只统计正文【顶层段落】（GetElementsCount()/GetElement() 直接返回的段落）；表格内段落
          // 不参与，故遇表格直接跳过。避开 GetAllParagraphs 会把页眉/页脚段落排到最前的
          // 问题（与 ooxml-executor 一致）。
          const all = (function collectDocParagraphs(d: any): any[] {
            const out: any[] = [];
            try {
              const n = d.GetElementsCount();
              for (let ei = 0; ei < n; ei++) {
                const el = d.GetElement(ei);
                if (!el) continue;
                let kind = '';
                try { kind = String((el.GetClassType && el.GetClassType()) || '').toLowerCase(); } catch (e) { kind = ''; }
                if (!kind) {
                  if (el.GetRowsCount && el.GetColumnsCount && el.GetCell) kind = 'table';
                  else if (el.AddText && el.GetText) kind = 'paragraph';
                }
                if (kind === 'paragraph') out.push(el);
              }
            } catch (e) {
              try { return d.GetAllParagraphs() || []; } catch (e2) { return []; }
            }
            return out;
          })(docObj);
          const tables = docObj.GetAllTables() || [];

          const getText = function (p: any): string {
            let t = '';
            try { t = p.GetText() || ''; } catch (e) { t = ''; }
            return t.trim();
          };

          // §N 只数顶层段落：all 即顶层段落数组（不含表格内段落），因此全部都是非表格段落。
          const nonTableParagraphs: string[] = [];
          const allParagraphs: string[] = [];
          for (let i = 0; i < all.length; i++) {
            allParagraphs.push(getText(all[i]));
            nonTableParagraphs.push(getText(all[i]));
          }

          const snapTables = tables.map(function (t: any) {
            let cells: any[] = [];
            try { cells = t.GetAllCells() || []; } catch (e) { cells = []; }

            const rowsByIndex: Record<number, any[]> = {};
            const seen: Record<number, boolean> = {};
            for (let ck = 0; ck < cells.length; ck++) {
              const cell = cells[ck];
              let ri = 0;
              try { ri = cell.GetRowIndex() || 0; } catch (e) { ri = 0; }
              if (!rowsByIndex[ri]) rowsByIndex[ri] = [];
              rowsByIndex[ri].push(cell);
              seen[ri] = true;
            }
            let cols = 0;
            for (const k in rowsByIndex) {
              if (rowsByIndex[k].length > cols) cols = rowsByIndex[k].length;
            }

            const cellParagraphs: string[] = [];
            for (let cl = 0; cl < cells.length; cl++) {
              const cell = cells[cl];
              let ps: any[] = [];
              try {
                const content = cell.GetContent();
                // 用 GetElementsCount()/GetElement() 遍历单元格内容段落，避开 GetAllParagraphs
                // 受页眉/页脚影响的边界问题（与 ooxml-executor 一致）。
                ps = (function collectContentParagraphs(c: any): any[] {
                  const o: any[] = [];
                  if (!c) return o;
                  try {
                    const cn = c.GetElementsCount ? c.GetElementsCount() : 0;
                    for (let pi = 0; pi < cn; pi++) {
                      const el = c.GetElement(pi);
                      if (!el) continue;
                      let kind = '';
                      try { kind = String((el.GetClassType && el.GetClassType()) || '').toLowerCase(); } catch (e) { kind = ''; }
                      if (!kind && el.AddText && el.GetText) kind = 'paragraph';
                      if (kind === 'paragraph') o.push(el);
                    }
                  } catch (e) { /* 忽略 */ }
                  return o;
                })(content);
              } catch (e) { ps = []; }
              for (let pm = 0; pm < ps.length; pm++) cellParagraphs.push(getText(ps[pm]));
            }

            return {
              rows: Object.keys(seen).length,
              cols,
              cellParagraphs,
            };
          });

          return {
            totalAllParagraphs: all.length,
            nonTableParagraphs,
            allParagraphs,
            tables: snapTables,
          };
        },
        false,
        true,
        (returnValue: any) => {
          try {
            resolve(typeof returnValue === 'string' ? JSON.parse(returnValue) : returnValue);
          } catch (e) {
            reject(e);
          }
        }
      );
    } catch (e) {
      reject(e);
    }
  });
}


/**
 * 主测试函数（不传参时通过 @api 的 doc.getDocumentContent() 取锚点文本）。
 */
export default async function runAlignmentTest(anchoredText?: string): Promise<void> {
  const text = anchoredText != null ? anchoredText : await doc.getDocumentContent();
  if (!text) {
    console.error('未能获取文档锚点文本（doc.getDocumentContent() 返回空）。');
    return;
  }

  const parsed = parseAnchoredText(text);

  console.log('='.repeat(60));
  console.log('ONLYOFFICE 锚点对齐测试开始');
  console.log(`  解析到段落测试项：${parsed.paragraphs.length} 个`);
  console.log(`  解析到表格测试项：${parsed.tables.length} 个`);
  console.log('='.repeat(60));

  const snap = await getDocumentSnapshot();
  const totalParas = snap.totalAllParagraphs; // 含表格内的段落总数
  const totalNonTable = snap.nonTableParagraphs.length; // 参与 §N 计数的段落
  const totalTables = snap.tables.length;

  console.log(`ONLYOFFICE 文档：GetAllParagraphs 共 ${totalParas} 项（含表格内），非表格段落 ${totalNonTable} 项，GetAllTables 共 ${totalTables} 个`);

  // ── 打印表格内段落明细，帮助排查偏移 ──────────────────────
  if (totalTables > 0) {
    console.log('');
    console.log('【表格内段落明细（用于核查 §N 跳过）】');
    for (let tIdx = 0; tIdx < totalTables; tIdx++) {
      const texts = snap.tables[tIdx].cellParagraphs;
      console.log(`  tables[${tIdx}]：${snap.tables[tIdx].rows}x${snap.tables[tIdx].cols}，内含 ${texts.length} 个段落`);
      for (let pi = 0; pi < texts.length; pi++) {
        console.log(`    [${pi}] "${texts[pi].slice(0, 60)}"`);
      }
    }
  }

  let passCount = 0;
  let failCount = 0;

  // ── 段落测试：§N → nonTableParagraphs[N-1] ───────────────
  console.log('');
  console.log('【段落测试（§N → nonTableParagraphs[N-1]，表格内段落跳过）】');
  for (const item of parsed.paragraphs) {
    const jsIndex = item.paragraphIndex - 1; // §N → items[N-1]

    if (jsIndex < 0 || jsIndex >= totalNonTable) {
      console.warn(`  ✗ §${item.paragraphIndex} → nonTable[${jsIndex}] 越界（非表格段落共 ${totalNonTable} 项）`);
      failCount++;
      continue;
    }

    const actualText = snap.nonTableParagraphs[jsIndex];
    const expectedText = item.expectedText;

    const normalActual = actualText.replace(/\s+/g, '');
    const normalExpected = expectedText.replace(/\s+/g, '');
    const pass = normalActual === normalExpected
      || (normalActual && normalExpected && (normalActual.includes(normalExpected) || normalExpected.includes(normalActual)));

    if (pass) {
      console.log(`  ✓ §${item.paragraphIndex} → nonTable[${jsIndex}] "${actualText.slice(0, 50)}"`);
      passCount++;
    } else {
      console.warn(`  ✗ §${item.paragraphIndex} → nonTable[${jsIndex}]`);
      console.warn(`      期望: "${expectedText.slice(0, 80)}"`);
      console.warn(`      实际: "${actualText.slice(0, 80)}"`);

      // 附近 ±3 项帮助定位偏移量
      console.warn(`      附近 nonTableParagraphs（±3）:`);
      for (let d = -3; d <= 3; d++) {
        const idx = jsIndex + d;
        if (idx < 0 || idx >= totalNonTable) continue;
        const t = snap.nonTableParagraphs[idx].slice(0, 50);
        const marker = d === 0 ? ' ←' : '';
        console.warn(`        nonTable[${idx}] "${t}"${marker}`);
      }
      failCount++;
    }
  }

  // ── 表格测试：Tn → tables[n-1] ───────────────────────────
  if (parsed.tables.length > 0) {
    console.log('');
    console.log('【表格测试（Tn → GetAllTables()[n-1]）】');
    for (const item of parsed.tables) {
      const tIdx = item.tableIndex;

      if (tIdx < 0 || tIdx >= totalTables) {
        console.warn(`  ✗ T${tIdx + 1} 越界（共 ${totalTables} 个表格）`);
        failCount++;
        continue;
      }

      const actualRows = snap.tables[tIdx].rows;
      const actualCols = snap.tables[tIdx].cols;
      const pass = actualRows === item.rows && actualCols === item.cols;

      if (pass) {
        console.log(`  ✓ T${tIdx + 1} → tables[${tIdx}] ${actualRows}x${actualCols}`);
        passCount++;
      } else {
        console.warn(`  ✗ T${tIdx + 1} → tables[${tIdx}]`);
        console.warn(`      期望: ${item.rows}x${item.cols}`);
        console.warn(`      实际: ${actualRows}x${actualCols}`);
        failCount++;
      }
    }
  }

  // ── 汇总 ──────────────────────────────────────────────────
  console.log('');
  console.log('='.repeat(60));
  console.log(`测试结果：${passCount} 通过 / ${failCount} 失败 / ${passCount + failCount} 总计`);
  if (failCount === 0) {
    console.log('🎉 所有锚点与 paragraphs/tables 索引完全对齐！');
  } else {
    console.log('⚠ 存在偏移，请检查以上失败项和表格内段落明细。');
  }
  console.log('='.repeat(60));
}

