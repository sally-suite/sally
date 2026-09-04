/**
 * 流式插入辅助（ONLYOFFICE，直接使用 ONLYOFFICE 接口，不依赖 PasteHtml / 锚点）
 *
 * 生成内容的插入统一走：markdown → html → plan → callCommand。
 * 在 callCommand 里：
 *   1. 获取当前光标所在段落（Api.GetDocument().GetCurrentParagraph()）
 *   2. 按 plan 用 Api 重建内容块
 *   3. 在该段落之后插入（doc.AddElement 相对定位）
 *   4. 把光标移动到新插入内容的末尾段落，供下一轮流式插入继续在它之后追加
 *
 * 说明：callCommand 运行在编辑器隔离上下文，无法引用模块级函数，
 * 因此块构建逻辑（addRuns / buildBlocks / flushMath ...）全部内联在命令函数内。
 */
import { setScope } from './doc-utils';
import { markToHtmlWithLatex } from 'chat-list/utils/mark';
import { htmlToPlan } from './html-to-plan';

/**
 * 把一段 markdown 插入到当前光标所在段落之后，并把光标移到新内容的末尾段落。
 *
 * @param markdown 一段 markdown（通常是 StreamingMarkdownProcessor 产出的完整段落）
 */
export const insertMarkdownAfterCursor = async (
  markdown: string,
  anchor: number | null = null
): Promise<number | null> => {
  if (!markdown || !markdown.trim()) return null;

  // ── 沙箱外：markdown → html → plan（可序列化）─────────────────
  let html = markdown;
  try {
    html = await markToHtmlWithLatex(markdown, { proxyImages: true });
  } catch (e) {
    console.warn('[plan-insert] markdown -> html 失败，按纯文本兜底:', e);
  }
  let blocks: any[] = [];
  try {
    blocks = htmlToPlan(html).blocks || [];
  } catch (e) {
    console.warn('[plan-insert] html -> plan 失败:', e);
    return null;
  }
  if (!blocks || blocks.length === 0) return null;

  // callCommand 会把 Asc.scope 用 JSON.stringify 内联进宏源码字符串，再经裸词正则扫描；
  // 代码块里的字面 "import xxx" 会被误判为静态 import 而抛 Security 异常。因此把 plan
  // 序列化后做 unicode 安全的 base64 编码再传入（base64 无空格无括号，正则不可能命中）。
  const planB64 = btoa(unescape(encodeURIComponent(JSON.stringify(blocks))));
  setScope({ planB64, anchor: anchor ?? null });

  return await new Promise<number | null>((resolve) => {
    (window as any).Asc.plugin.callCommand(
      () => {
        const doc = Api.GetDocument();
        // ─────────────── 基础工具 ───────────────
        // px -> EMU（与 doc-utils.pxToEmu 一致：1mm=36000EMU，96dpi）
        const pxEmu = (px: any) => {
          const n = Number(px);
          return isFinite(n) && n > 0 ? Math.round(n * (25.4 / 96) * 36000) : 0;
        };
        const toJc = (a: any) => (a === 'justify' ? 'both' : a === 'right' ? 'right' : a === 'center' ? 'center' : 'left');
        // 图片尺寸兜底：无宽高信息时用常见 600x400px
        const imgSize = (v: any, fallback: number) => {
          const n = Number(v);
          return isFinite(n) && n > 0 ? n : fallback;
        };
        const isHexColor = (v: any) => typeof v === 'string' && /^#?[0-9a-fA-F]{6}$/.test(v.trim());
        const hexToRgb = (hex: any): number[] => {
          let h = String(hex || '000000').replace(/^#/, '');
          if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
          const n = parseInt(h, 16);
          if (isNaN(n)) return [0, 0, 0];
          return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
        };
        const createCaptionParagraph = (text: any) => {
          const cap = Api.CreateParagraph();
          cap.SetJc('center');
          cap.SetFontSize(18); // 9pt
          cap.SetColor(Api.HexColor('808080'));
          cap.AddText(String(text || ''));
          return cap;
        };

        // ─────────────── 公式占位符队列 ───────────────
        const mathQueue: { placeholder: string; latex: string }[] = [];
        let mathSeq = 0;

        // 把一行 runs 写入段落（用索引循环，避免 for...of 生成沙箱不存在的 helper）
        const addRuns = (p: any, runs: any[]) => {
          const runList = runs || [];
          for (let ri = 0; ri < runList.length; ri++) {
            const run = runList[ri];
            if (!run) continue;
            if (run.break) { p.AddLineBreak(); continue; }
            if (run.math && run.math.latex) {
              const seq = (mathSeq++);
              const ph = '\u2063MATH' + seq + '\u2063';
              mathQueue.push({ placeholder: ph, latex: run.math.latex });
              p.AddText(ph);
              continue;
            }
            if (run.image && run.image.src) {
              try {
                p.AddDrawing(Api.CreateImage(run.image.src, pxEmu(imgSize(run.image.width, 600)), pxEmu(imgSize(run.image.height, 400))));
              } catch (e) { /* 图片插入失败忽略 */ }
              continue;
            }
            const text = run.text || '';
            if (!text) continue;
            if (run.link && run.link.url) {
              try {
                const lr = Api.CreateRun();
                lr.AddText(text);
                p.AddElement(lr);
                lr.AddHyperlink(run.link.url, run.link.url);
              } catch (e) { p.AddText(text); }
              continue;
            }
            const nr = Api.CreateRun();
            if (run.bold) nr.SetBold(true);
            if (run.italic) nr.SetItalic(true);
            if (run.underline) nr.SetUnderline(true);
            if (run.strike) nr.SetStrikeout(true);
            if (run.code) nr.SetFontFamily('Courier New');
            nr.AddText(text);
            p.AddElement(nr);
          }
        };

        // 把一个 block 构建成文档元素（可能多段，如列表）。返回元素数组。
        const buildBlocks = (blocks: any[]): any[] => {
          const out: any[] = [];
          const bl = blocks || [];
          for (let bi = 0; bi < bl.length; bi++) {
            const b = bl[bi];
            if (!b) continue;
            switch (b.type) {
              case 'heading': {
                const p = Api.CreateParagraph();
                try {
                  const st = doc.GetStyle('Heading ' + (b.level || 1));
                  if (st) p.SetStyle(st);
                } catch (e) { p.SetBold(true); }
                addRuns(p, b.runs);
                out.push(p);
                break;
              }
              case 'paragraph': {
                const p = Api.CreateParagraph();
                if (b.align) p.SetJc(toJc(b.align));
                addRuns(p, b.runs);
                out.push(p);
                break;
              }
              case 'math': {
                const p = Api.CreateParagraph();
                const seq = (mathSeq++);
                const ph = '\u2063MATH' + seq + '\u2063';
                mathQueue.push({ placeholder: ph, latex: b.latex || '' });
                p.AddText(ph);
                out.push(p);
                break;
              }
              case 'image': {
                const p = Api.CreateParagraph();
                p.SetJc('center');
                p.AddDrawing(Api.CreateImage(b.src, pxEmu(imgSize(b.width, 600)), pxEmu(imgSize(b.height, 400))));
                out.push(p);
                if (b.caption && b.caption.trim() && b.caption !== 'none') {
                  out.push(createCaptionParagraph(b.caption));
                }
                break;
              }
              case 'list': {
                const ordered = !!b.ordered;
                let numbering: any = null;
                try { numbering = doc.CreateNumbering(ordered ? 'numbered' : 'bullet'); } catch (e) { numbering = null; }
                (b.items || []).forEach((it: any, idx: number) => {
                  const p = Api.CreateParagraph();
                  const lv = it.level || 0;
                  if (numbering) {
                    try {
                      // 缩进由编号层级自带（每层默认递增 720 twips），不要再设直接层
                      // SetIndLeft 覆盖——直接层会压掉编号层缩进，导致二级项反而比一级靠左。
                      p.SetNumbering(numbering.GetLevel(lv));
                      p.SetContextualSpacing(true);
                    } catch (e) {
                      const marker = ordered ? (idx + 1) + '. ' : '• ';
                      p.AddText(marker);
                      // 兜底（无编号）：手动递进缩进，保证层级从左到右递增
                      if (lv > 0) p.SetIndLeft((lv + 1) * 360);
                    }
                  } else {
                    const marker = ordered ? (idx + 1) + '. ' : '• ';
                    p.AddText(marker);
                    // 兜底（无编号）：手动递进缩进，保证层级从左到右递增
                    if (lv > 0) p.SetIndLeft((lv + 1) * 360);
                  }
                  addRuns(p, it.runs);
                  out.push(p);
                });
                break;
              }
              case 'table': {
                const header = b.header || [];
                const rows = b.rows || [];
                const total = header.length + rows.length;
                const cols = Math.max((header[0] && header[0].length) || 0, (rows[0] && rows[0].length) || 0, 1);
                const table = Api.CreateTable(total, cols);
                table.SetWidth('percent', 100);
                const all = header.concat(rows);
                all.forEach((row: any, ri: number) => {
                  for (let ci = 0; ci < cols; ci++) {
                    const runs = row[ci] || [];
                    const st = (b.cellStyles && b.cellStyles[ri] && b.cellStyles[ri][ci]) || {};
                    const cell = table.GetCell(ri, ci);
                    cell.SetVerticalAlign('center');
                    const applyCellBorder = (side: string, bd: any) => {
                      if (!bd) return;
                      const method = 'SetCellBorder' + side;
                      const apply = (type: string) => {
                        const size = typeof bd.size === 'number' && bd.size > 0 ? bd.size : 12;
                        const rgb = hexToRgb(bd.color || '000000');
                        (cell as any)[method](type, size, 0, rgb[0], rgb[1], rgb[2]);
                      };
                      try { apply(bd.type || 'single'); } catch (e) { apply('single'); }
                    };
                    if (st.borders) {
                      applyCellBorder('Top', st.borders.top);
                      applyCellBorder('Bottom', st.borders.bottom);
                      applyCellBorder('Left', st.borders.left);
                      applyCellBorder('Right', st.borders.right);
                    }
                    if (st.margin) {
                      if (st.margin.top != null) cell.SetCellMarginTop(st.margin.top * 20);
                      if (st.margin.bottom != null) cell.SetCellMarginBottom(st.margin.bottom * 20);
                      if (st.margin.left != null) cell.SetCellMarginLeft(st.margin.left * 20);
                      if (st.margin.right != null) cell.SetCellMarginRight(st.margin.right * 20);
                    }
                    if (st.bg && isHexColor(st.bg)) cell.SetBackgroundColor(Api.HexColor(st.bg));
                    const para = cell.GetContent().GetElement(0);
                    para.SetSpacingLine(240, 'auto');
                    para.SetSpacingBefore(0);
                    para.SetSpacingAfter(0);
                    addRuns(para, runs);
                    if (st.color && isHexColor(st.color)) para.SetColor(Api.HexColor(st.color));
                    if (st.align) para.SetJc(toJc(st.align));
                  }
                });
                out.push(table);
                break;
              }
              default:
                break;
            }
          }
          return out;
        };

        // 记录本轮首块插入的起始顶层索引（供锚点计算；-1 表示回退到 InsertContent，位置未知）
        let lastInsertStart = -1;

        // 把元素插入到当前光标所在段落之后，返回插入的元素数组
        const insertAfterCurrent = (els: any[]): any[] => {
          if (!els || els.length === 0) return [];
          const cur = doc.GetCurrentParagraph();
          if (!cur) {
            doc.InsertContent(els);
            return els;
          }
          let ti = -1;
          try {
            const p = cur.GetPosInParent();
            if (typeof p === 'number' && isFinite(p) && p >= 0) ti = p;
          } catch (e) { ti = -1; }
          if (ti < 0) {
            try {
              const n = doc.GetElementsCount();
              for (let i = 0; i < n; i++) {
                try { if (doc.GetElement(i) === cur) { ti = i; break; } } catch (e) { /* 忽略 */ }
              }
            } catch (e) { /* 忽略 */ }
          }
          if (ti < 0) {
            doc.InsertContent(els);
            return els;
          }
          const start = ti + 1;
          lastInsertStart = start;
          for (let j = 0; j < els.length; j++) doc.AddElement(start + j, els[j]);
          return els;
        };

        // 把光标/焦点定位到新插入内容的末尾（表格取右下角单元格的最后一段），
        // 仅用于用户体验，不参与下一轮插入定位（下一轮用显式锚点，天然兼容表格）。
        const positionCursorToEnd = (els: any[]): void => {
          if (!els || els.length === 0) return;
          const last = els[els.length - 1];
          if (!last) return;
          // 表格：定位到右下角单元格的最后一段
          if (last.GetRowsCount && last.GetColumnsCount) {
            try {
              const r = last.GetRowsCount() - 1;
              const c = last.GetColumnsCount() - 1;
              const cell = last.GetCell(r, c);
              const content = cell.GetContent();
              const n = content.GetElementsCount();
              const lp = content.GetElement(n - 1);
              if (lp && typeof lp.Select === 'function') { lp.Select(); return; }
            } catch (e) { /* 忽略 */ }
            return;
          }
          // 段落：直接选中
          try { if (typeof last.Select === 'function') last.Select(); } catch (e) { /* 忽略 */ }
        };

        // 把公式占位符替换为真公式（必须在所有元素插入文档后执行）
        const flushMath = () => {
          if (!mathQueue || mathQueue.length === 0) return;
          for (let qi = mathQueue.length - 1; qi >= 0; qi--) {
            const item = mathQueue[qi];
            try {
              const ranges = doc.Search(item.placeholder);
              const range = ranges && ranges[0];
              if (!range) continue;
              try { range.Select(); } catch (e) { /* 忽略 */ }
              try { range.Delete(); } catch (e) { /* 忽略 */ }
              try { doc.AddMathEquation(item.latex, 'latex'); } catch (e) { /* 忽略 */ }
            } catch (e) { /* 忽略 */ }
          }
        };

        // ─────────────── base64 + UTF-8 解码器（宏沙箱内自包含） ───────────────
        const _b64Dec = (function () {
          const _K = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
          const _lut: any = {};
          for (let i = 0; i < 64; i++) _lut[_K[i]] = i;
          return function (b64: string): string {
            b64 = b64.replace(/[^A-Za-z0-9+/=]/g, '');
            const bytes: number[] = [];
            for (let i = 0; i < b64.length; i += 4) {
              const c1 = _lut[b64[i]];
              const c2 = _lut[b64[i + 1]];
              const c3 = b64[i + 2] === '=' ? undefined : _lut[b64[i + 2]];
              const c4 = b64[i + 3] === '=' ? undefined : _lut[b64[i + 3]];
              if (c1 === undefined || c2 === undefined) break;
              bytes.push((c1 << 2) | (c2 >> 4));
              if (c3 !== undefined) bytes.push(((c2 & 15) << 4) | (c3 >> 2));
              if (c4 !== undefined) bytes.push(((c3 & 3) << 6) | c4);
            }
            let out = '';
            let i = 0;
            while (i < bytes.length) {
              const b0 = bytes[i];
              let cp: number, n: number;
              if (b0 < 0x80) { cp = b0; n = 1; }
              else if (b0 < 0xE0) { cp = b0 & 0x1F; n = 2; }
              else if (b0 < 0xF0) { cp = b0 & 0x0F; n = 3; }
              else { cp = b0 & 0x07; n = 4; }
              for (let j = 1; j < n; j++) cp = (cp << 6) | (bytes[i + j] & 0x3F);
              out += String.fromCodePoint(cp);
              i += n;
            }
            return out;
          };
        })();

        // ─────────────── 执行 ───────────────
        const blocks: any[] = JSON.parse(_b64Dec(Asc.scope.planB64));
        const els = buildBlocks(blocks);
        const anchored = typeof Asc.scope.anchor === 'number' && Asc.scope.anchor >= 0;
        let start = -1;
        if (anchored) {
          // 后续流式块：锚定在上轮插入末尾直接追加，不依赖光标，天然兼容表格
          start = Asc.scope.anchor;
          for (let j = 0; j < els.length; j++) doc.AddElement(start + j, els[j]);
        } else {
          // 首块：以光标所在段落为锚点，插到其后
          insertAfterCurrent(els);
          if (lastInsertStart >= 0) start = lastInsertStart;
        }
        flushMath();
        // 光标/焦点定位到新插入内容末尾（纯 UX，不影响下一轮锚点）
        positionCursorToEnd(els);
        // 计算下一轮插入的起始位置（本块末尾之后）：优先按“最后插入元素”的实际顶层索引求，
        // 避免 flushMath 等内联替换引起的索引漂移；找不到时回退为 start + els.length。
        let endAnchor: number | null = null;
        if (start >= 0) {
          let end = start + els.length;
          if (els.length > 0) {
            try {
              const lastEl = els[els.length - 1];
              const n = doc.GetElementsCount();
              for (let i = start; i < n; i++) {
                try { if (doc.GetElement(i) === lastEl) { end = i + 1; break; } } catch (e) { break; }
              }
            } catch (e) { /* 保持 start + els.length */ }
          }
          endAnchor = end;
        }
        return endAnchor;
      },
      false,
      true,
      (returnValue: any) => resolve(returnValue == null ? null : Number(returnValue))
    );
  });
};

