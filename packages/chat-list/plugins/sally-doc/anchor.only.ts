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
          let content: any[] = [];
          try {
            const json = docObj.ToJSON(true, true, true, true, true, true);
            let parsed: any;
            try { parsed = JSON.parse(json); } catch (e) { parsed = json; }
            content = (parsed && Array.isArray(parsed.content)) ? parsed.content : [];
          } catch (e) {
            content = [];
          }

          // 与 doc-read.getDocumentContent 保持同一口径：按 doc.ToJSON() 的文档顺序，
          // 顶层 content 里 type='paragraph' 即参与 §N 计数的段落（空段落也计数但文本为空）；
          // 表格内段落嵌套在 table 内，不参与 §N 计数。
          const getText = function (para: any): string {
            let t = '';
            try {
              const runs = (para && Array.isArray(para.content)) ? para.content : [];
              for (let i = 0; i < runs.length; i++) {
                const r = runs[i];
                if (r && r.type === 'run' && Array.isArray(r.content)) {
                  for (let j = 0; j < r.content.length; j++) {
                    const c = r.content[j];
                    if (Object.prototype.toString.call(c) === '[object String]') t += c;
                  }
                }
              }
            } catch (e) { t = ''; }
            return t.trim();
          };

          const nonTableParagraphs: string[] = [];
          const allParagraphs: string[] = [];
          const snapTables: Array<{ rows: number; cols: number; cellParagraphs: string[] }> = [];

          for (let i = 0; i < content.length; i++) {
            const it = content[i];
            if (!it) continue;
            if (it.type === 'paragraph') {
              const t = getText(it);
              allParagraphs.push(t);
              nonTableParagraphs.push(t);
            } else if (it.type === 'table') {
              const rowsArr = (it.content && Array.isArray(it.content)) ? it.content : [];
              let rows = 0, cols = 0;
              const cellParagraphs: string[] = [];
              for (let r = 0; r < rowsArr.length; r++) {
                const row = rowsArr[r];
                if (!row || row.type !== 'tblRow') continue;
                rows++;
                const cells = (row.content && Array.isArray(row.content)) ? row.content : [];
                if (cells.length > cols) cols = cells.length;
                for (let c = 0; c < cells.length; c++) {
                  const cell = cells[c];
                  if (!cell || cell.type !== 'tblCell') continue;
                  const docContent = cell.content;
                  const paras = (docContent && Array.isArray(docContent.content)) ? docContent.content : [];
                  for (let p = 0; p < paras.length; p++) {
                    const t = getText(paras[p]);
                    if (t) cellParagraphs.push(t);
                  }
                }
              }
              snapTables.push({ rows, cols, cellParagraphs });
            }
          }

          // callCommand 只能返回字符串，不能返回对象
          return JSON.stringify({
            totalAllParagraphs: allParagraphs.length,
            nonTableParagraphs,
            allParagraphs,
            tables: snapTables,
          });
        },
        false,
        true,
        (returnValue: any) => {
          try {
            // ONLYOFFICE 可能对返回字符串再次转义，逐层 JSON.parse 直到还原
            let val: any = returnValue;
            let guard = 0;
            while (typeof val === 'string' && guard++ < 5) {
              try { val = JSON.parse(val); } catch (e) { break; }
            }
            resolve(val);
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
 * 复刻 ooxml-executor 的执行端解析路径（真值）。
 *
 * 生成端 doc-read 用 doc.ToJSON().content 编号 §N；执行端用 doc.GetElement(i)
 * 遍历【顶层块】取活对象（表格是单块、单元格段落不参与顶层计数）。
 * 二者遍历同一套顶层文档块，顺序天然一致。本快照在 callCommand 内用同一规则
 * 收集表格外段落文本，用于校验执行端实际解析到的段落与生成端 §N 一一对应。
 */
function getExecutorSnapshot(): Promise<{
  allParagraphsText: string[];
  nonTableParagraphsText: string[];
}> {
  return new Promise((resolve, reject) => {
    try {
      (window as any).Asc.plugin.callCommand(
        () => {
          const docObj = Api.GetDocument();

          // 与 ooxml-executor 一致：遍历 doc.GetElement(i)【顶层块】取活对象。
          // 表格是单块、单元格段落不参与顶层计数，过滤 GetClassType()==='paragraph'
          // 即得到“表格外段落”，顺序与生成端 ToJSON.content 一致。
          const getLiveText = function (p: any): string {
            try {
              return (p && typeof p.GetText === 'function' ? (p.GetText() || '') : '').trim();
            } catch (e) { return ''; }
          };

          const nonTableParagraphsText: string[] = [];
          let n = 0;
          try { n = docObj.GetElementsCount(); } catch (e) { n = 0; }
          for (let i = 0; i < n; i++) {
            let el: any = null;
            try { el = docObj.GetElement(i); } catch (e) { el = null; }
            if (!el) continue;
            let isPara = false;
            try {
              isPara = typeof el.GetClassType === 'function' && el.GetClassType() === 'paragraph';
            } catch (e) { isPara = false; }
            if (isPara) nonTableParagraphsText.push(getLiveText(el));
          }

          // callCommand 只能返回字符串，不能返回对象
          return JSON.stringify({ allParagraphsText: nonTableParagraphsText, nonTableParagraphsText });
        },
        false,
        true,
        (returnValue: any) => {
          try {
            let val: any = returnValue;
            let guard = 0;
            while (typeof val === 'string' && guard++ < 5) {
              try { val = JSON.parse(val); } catch (e) { break; }
            }
            resolve(val);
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

  // ── 执行端解析路径校验 ────────────────────────────────────
  // 生成端(doc-read)用 ToJSON 编号 §N，执行端(ooxml-executor)用 doc.GetElement(i)
  // 遍历顶层块取活对象。二者必须解析到同一段非表格段落。
  // 否则可能出现“锚点文本正确、但 focus 等操作落到表格里”的假对齐。
  console.log('');
  console.log('【执行端解析路径校验（doc.GetElement 顶层块重建 vs 生成端 ToJSON）】');
  const execSnap = await getExecutorSnapshot();
  const execNonTable = execSnap.nonTableParagraphsText || [];
  if (execNonTable.length !== totalNonTable) {
    console.warn(`  ✗ 执行端非表格段落数(${execNonTable.length}) ≠ 生成端(${totalNonTable})`);
    failCount++;
  } else {
    let pathOk = true;
    for (let i = 0; i < totalNonTable; i++) {
      const genText = (snap.nonTableParagraphs[i] || '').replace(/\s+/g, '');
      const execText = (execNonTable[i] || '').replace(/\s+/g, '');
      if (genText !== execText) {
        pathOk = false;
        console.warn(`  ✗ §${i + 1}：生成端="${snap.nonTableParagraphs[i]}" 执行端="${execNonTable[i]}"`);
      }
    }
    if (pathOk) {
      console.log(`  ✓ 执行端 ${execNonTable.length} 个段落与生成端 §N 完全一一对应（focus/替换等操作会落到正确段落）`);
      passCount++;
    } else {
      failCount++;
    }
  }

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

