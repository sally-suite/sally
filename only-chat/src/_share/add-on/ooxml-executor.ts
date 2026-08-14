/**
 * 指令执行器（ONLYOFFICE）
 *
 * 接收 §N 锚点指令并通过 callCommand（Office JS 语法）直接操作文档：
 *   §N  -> 第 N 段（1 起）
 *   Tn  -> 第 n 个表格（1 起）
 *   §0  -> 文档开头
 *
 * 说明：由于 callCommand 回调只能返回标准类型，这里通过并行数组
 * [appliedFlags, reasons] 回传每个指令的执行结果，再在插件上下文汇总。
 */
import { IDocCommand, IDocCommandResult } from 'chat-list/types/api/doc';
import { setScope, getCurrentUserName } from './doc-utils';
import { markToHtmlWithLatex } from 'chat-list/utils/mark';
import { htmlToPlan } from './html-to-plan';

/** 解析锚点：§N / Tn / §0 */
function resolveAnchor(anchor?: string): { type: 'start' | 'paragraph' | 'table'; index: number } {
  if (!anchor || anchor === '§0') return { type: 'start', index: 0 };
  if (anchor.startsWith('T')) {
    const n = parseInt(anchor.substring(1), 10);
    if (isNaN(n) || n < 1) throw new Error(`Invalid table anchor: ${anchor}`);
    return { type: 'table', index: n - 1 };
  }
  const n = parseInt(anchor.replace('§', ''), 10);
  if (isNaN(n) || n < 1) throw new Error(`Invalid paragraph anchor: ${anchor}`);
  return { type: 'paragraph', index: n - 1 };
}

/** 需要进入 callCommand（文档内）执行的 action */
const IN_DOC_ACTIONS = [
  'replace_text',
  'insert_element',
  'delete',
  'replace_cell',
  'apply_style',
  'get_style',
  'focus',
  'add_comment',
  'insert_page_break',
  'set_page_layout',
  'insert_toc',
  'ensure_bookmark',
  'add_cross_ref',
];

/**
 * 批量执行指令。
 */
export const executeCommands = async (commands: IDocCommand[]): Promise<IDocCommandResult> => {
  // 拆分：文档内操作走 callCommand，其余（非文档对象操作）在插件上下文处理
  const inDocCommands: Array<{ cmd: IDocCommand; resolved: any; i: number }> = [];
  const outDocCommands: Array<{ cmd: IDocCommand; resolved: any; i: number }> = [];

  commands.forEach((cmd, i) => {
    try {
      const resolved = resolveAnchor(cmd.anchor);
      if (IN_DOC_ACTIONS.includes(cmd.action)) {
        inDocCommands.push({ cmd, resolved, i });
      } else {
        outDocCommands.push({ cmd, resolved, i });
      }
    } catch (e) {
      // 锚点非法
      outDocCommands.push({ cmd, resolved: null, i });
    }
  });

  const appliedSet = new Set<number>();
  const failedMap = new Map<number, string>();

  // 1. 文档内操作
  if (inDocCommands.length > 0) {
    // 富文本内容预转换：把 replace_text / insert_element 的 markdown 转成 HTML，
    // 再解析成可序列化的块计划，随 Asc.scope 传入 callCommand 内执行。
    // （必须在 callCommand 沙箱外做：DOMParser / mark 流水线在沙箱内不可用）
    for (const entry of inDocCommands) {
      const cmd = entry.cmd;
      if (cmd.action === 'replace_text' || cmd.action === 'insert_element') {
        try {
          const src = cmd.action === 'replace_text' ? cmd.new_text : cmd.text;
          const html = await markToHtmlWithLatex(src || '');
          console.log('[only-chat] markdown -> html:', html);
          const plan = htmlToPlan(html);
          console.log('[only-chat] html -> plan:', plan);
          (cmd as any).htmlBlocks = plan.blocks;
          (cmd as any).htmlPlanError = '';
        } catch (e: any) {
          console.warn('[only-chat] 富文本转 plan 失败，退回纯文本:', e);
          (cmd as any).htmlBlocks = [];
          (cmd as any).htmlPlanError = (e && (e.message || String(e))) || 'html plan error';
        }
      }
    }

    // 关键：ONLYOFFICE 的 callCommand 会把 Asc.scope 用 JSON.stringify 内联进生成的
    // 宏源码字符串，再经 _sanitizeCode(/\bimport\s+/) 裸词正则扫描。代码块正文里的字面
    // "import numpy as np" 会被误判成"静态 import"而抛 Security 异常。因此不能把含
    // import 的原始文本直接放进 scope，这里先把整个 plan 序列化并做 unicode 安全的
    // base64 编码，宏内再解码还原（base64 无空格无括号，正则不可能命中）。
    const planPayload = JSON.stringify(inDocCommands);
    const planB64 = btoa(unescape(encodeURIComponent(planPayload)));
    setScope({ planB64, userName: getCurrentUserName() });
    const [flags, reasons, styles, bookmarkMeta] = await new Promise<[number[], string[], any[], any[]]>((resolve, reject) => {
      try {
        (window as any).Asc.plugin.callCommand(
          () => {
            const doc = Api.GetDocument();
            const tables = doc.GetAllTables();

            // §N 只对表格外段落计数：通过 doc.GetElement(i) 遍历【顶层块】（与生成端
            // doc.ToJSON().content 的块结构一一对应，表格是单块、单元格段落不参与顶层计数），
            // 过滤出 GetClassType()==='paragraph' 即得到表格外段落的活对象，顺序与生成端一致。
            // 不用 GetAllParagraphs()——它是平铺的，与 ToJSON 的嵌套结构不对应，会导致错位。
            const paragraphs = (function collectNonTableParagraphs(): any[] {
              const out: any[] = [];
              let n = 0;
              try { n = doc.GetElementsCount(); } catch (e) { n = 0; }
              for (let i = 0; i < n; i++) {
                let el: any = null;
                try { el = doc.GetElement(i); } catch (e) { el = null; }
                if (!el) continue;
                try {
                  if (typeof el.GetClassType === 'function' && el.GetClassType() === 'paragraph') {
                    out.push(el);
                  }
                } catch (e) { /* 忽略无法判型的块 */ }
              }
              return out;
            })();

            const mapAlign = (a: string) =>
              a === 'center' ? 'center' : a === 'right' ? 'right' : a === 'both' ? 'both' : 'left';
            // 判定是否为合法 hex 色（#RRGGBB / RRGGBB），避免把 rgb()/transparent 等非法值
            // 传给 Api.HexColor()（它只接受 hex，遇非法值抛错被 try/catch 吞掉导致样式静默丢失）
            const isHexColor = (v: any) =>
              typeof v === 'string' && /^#?[0-9a-fA-F]{6}$/.test(v.trim());
            // hex(#RRGGBB / RRGGBB) -> [r,g,b]（0-255），供 SetTableBorder*(type,size,space,r,g,b) 使用
            const hexToRgb = (hex: any): number[] => {
              let h = String(hex || '000000').replace(/^#/, '');
              if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
              const n = parseInt(h, 16);
              if (isNaN(n)) return [0, 0, 0];
              return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
            };
            // 反查对齐：GetJc 返回 'left'|'right'|'both'|'center'，WordStyleConfig 使用 'start'|'center'|'end'|'both'
            const mapJcToAlign = (jc: string) =>
              jc === 'center' ? 'center' : jc === 'right' ? 'end' : jc === 'both' ? 'both' : 'start';
            // twips -> pt（1pt = 20 twips）
            const twipsToPt = (v: any) => (typeof v === 'number' && isFinite(v) ? v / 20 : v);
            // hps(半磅) -> pt
            const hpsToPt = (v: any) => (typeof v === 'number' && isFinite(v) ? v / 2 : v);
            // ApiColor -> 颜色字符串（优先 GetHex，兜底 String）
            const colorToHex = (c: any): string | undefined => {
              if (!c) return undefined;
              try {
                const hex = c.GetHex();
                if (hex) return String(hex);
              } catch (e) { /* 忽略 */ }
              try {
                return String(c);
              } catch (e) {
                return undefined;
              }
            };
            const styleNameForRole = (role: string) => {
              if (role === 'title') return 'Title';
              if (role === 'subtitle') return 'Subtitle';
              if (/^h\d$/.test(role)) return 'Heading ' + role[1];
              return 'Normal';
            };
            const getParagraph = (r: any) => {
              if (r && r.type === 'paragraph') {
                const p = paragraphs[r.index];
                if (!p) throw new Error(`段落锚点越界: §${r.index + 1}`);
                return p;
              }
              if (r && r.type === 'start') return paragraphs[0] || null;
              throw new Error('该指令需要 §N 段落锚点');
            };
            const getTable = (r: any) => {
              if (r && r.type === 'table') {
                const t = tables[r.index];
                if (!t) throw new Error(`表格锚点越界: T${r.index + 1}`);
                return t;
              }
              throw new Error('该指令需要 Tn 表格锚点');
            };
            const applyStyle = (p: any, role: string, props: any) => {
              if (role) {
                let style = null;
                try {
                  style = doc.GetStyle(styleNameForRole(role));
                } catch (e) {
                  style = null;
                }
                if (style) {
                  p.SetStyle(style);
                  // return;
                }
              }
              if (!props) return;
              if (props.fontSize != null) p.SetFontSize(props.fontSize * 2);
              if (props.bold != null) p.SetBold(props.bold);
              if (props.italic != null) p.SetItalic(props.italic);
              if (props.underline != null) p.SetUnderline(props.underline||false);
              if (props.color) p.SetColor(Api.HexColor(props.color));
              if (props.fontFamily) p.SetFontFamily(props.fontFamily);
              if (props.alignment) p.SetJc(mapAlign(props.alignment));
              if (props.spaceBefore != null) p.SetSpacingBefore(props.spaceBefore);
              if (props.spaceAfter != null) p.SetSpacingAfter(props.spaceAfter);
              if (props.lineSpacing != null) p.SetSpacingLine(props.lineSpacing * 240, "auto");
              if (props.firstLineIndent != null) p.SetIndFirstLine(props.firstLineIndent * 20);
            };
            const replaceCell = (t: any, col: number, text: string) => {
              const cell = t.GetCell(0, col);
              const content = cell.GetContent();
              content.RemoveAllElements();
              const p = Api.CreateParagraph();
              p.AddText(text || '');
              content.Push(p);
            };
            // 定位要在其中搜索文本的段落：表格单元格锚点（T1-R0）取其单元格内首个段落，其余取 §N 段落
            const getTargetParagraph = (cmd: any, r: any) => {
              if (r && r.type === 'table') {
                const t = tables[r.index];
                if (!t) throw new Error(`表格锚点越界: T${r.index + 1}`);
                const rowMatch = cmd.anchor.match(/^T\d+-R(\d+)/);
                const row = rowMatch ? parseInt(rowMatch[1], 10) : 0;
                const col = cmd.col != null ? cmd.col : 0;
                const cell = t.GetCell(row, col);
                const content = cell.GetContent();
                const cellPara = content.GetElement(0);
                if (!cellPara) throw new Error('表格单元格内无段落可搜索');
                return cellPara;
              }
              const p = getParagraph(r);
              if (!p) throw new Error('未找到目标段落');
              return p;
            };

            // ─────────────── 富文本（html plan）构建器：只用 Api，自包含 ───────────────
            // px -> EMU（与 doc-utils.pxToEmu 一致：1mm=36000EMU，96dpi）
            const pxEmu = (px: any) => {
              const n = Number(px);
              return isFinite(n) && n > 0 ? Math.round(n * (25.4 / 96) * 36000) : 0;
            };
            const toJc = (a: any) => {
              if (a === 'justify') return 'both';
              if (a === 'right') return 'right';
              if (a === 'center') return 'center';
              return 'left';
            };
            // 图片尺寸兜底：无宽高信息时使用图表常见的 600x400px（而非 100px，否则图会被缩成很小一块）。
            // pxEmu 内会对非法值返回 0，故这里只在没有宽高时才用兜底。
            const imgSize = (v: any, fallback: number) => {
              const n = Number(v);
              return isFinite(n) && n > 0 ? n : fallback;
            };
            // 创建居中的图片题注段落（小一号、灰色，用于图片下方显示 alt 文本）
            const createCaptionParagraph = (text: any) => {
              const cap = Api.CreateParagraph();
              try { cap.SetJc('center'); } catch (e) { /* 忽略 */ }
              try { cap.SetFontSize(18); } catch (e) { /* 忽略 */ } // 9pt
              try { cap.SetColor(Api.HexColor('808080')); } catch (e) { /* 忽略 */ }
              try { cap.AddText(String(text || '')); } catch (e) { /* 忽略 */ }
              return cap;
            };
            // 把一行 runs 写入段落
            const addRuns = (p: any, runs: any[]) => {
              // 注意：callCommand 回调会被序列化成字符串在沙箱执行，Babel 会为 for...of
              // 生成外部 helper（_createForOfIteratorHelper），沙箱里不存在。必须用索引循环。
              const runList = runs || [];
              for (let ri = 0; ri < runList.length; ri++) {
                const run = runList[ri];
                if (!run) continue;
                if (run.break) { try { p.AddLineBreak(); } catch (e) { /* 忽略 */ } continue; }
                if (run.math && run.math.latex) {
                  // 公式：插入唯一占位符，稍后在 flushMath 里用 Search+AddMathEquation 替换为真公式
                  const seq = (mathSeq++);
                  const ph = '\u2063MATH' + seq + '\u2063';
                  mathQueue.push({ placeholder: ph, latex: run.math.latex });
                  try { p.AddText(ph); } catch (e) { /* 忽略 */ }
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
                  // 用 run 级 AddHyperlink，只把"这个 run"包装成链接：
                  // 段落级 p.AddHyperlink 会把整段已有内容都变成链接（多 run 段落里会整段可点）。
                  // 顺序：CreateRun -> AddText(显示文本) -> AddElement -> run.AddHyperlink(url, screenTip)。
                  try {
                    const lr = Api.CreateRun();
                    lr.AddText(text);
                    p.AddElement(lr);
                    lr.AddHyperlink(run.link.url, run.link.url);
                  } catch (e) { try { p.AddText(text); } catch (e2) { /* 忽略 */ } }
                  continue;
                }
                // 逐 run 独立构建（先设属性再加文本，与 OnlyOffice 官方示例一致）。
                // 若用连续 p.AddText 再加格式，前一个 run 的有效文本属性会泄漏到后续文本，
                // 导致"从加粗处到末尾全加粗"。CreateRun + AddElement 保证每个 run 独立。
                const nr = Api.CreateRun();
                if (run.bold) { try { nr.SetBold(true); } catch (e) { /* 忽略 */ } }
                if (run.italic) { try { nr.SetItalic(true); } catch (e) { /* 忽略 */ } }
                if (run.underline) { try { nr.SetUnderline(true); } catch (e) { /* 忽略 */ } }
                if (run.strike) { try { nr.SetStrikeout(true); } catch (e) { /* 忽略 */ } }
                if (run.code) { try { nr.SetFontName('Courier New'); } catch (e) { /* 忽略 */ } }
                try { nr.AddText(text); } catch (e) { /* 忽略 */ }
                p.AddElement(nr);
              }
            };
            // 把一个 block 构建成文档元素（可能多段，如列表）。返回元素数组。
            const buildBlocks = (blocks: any[]): any[] => {
              const out: any[] = [];
              // for...of 会生成沙箱中不存在的 helper，改用索引循环
              const bl = blocks || [];
              for (let bi = 0; bi < bl.length; bi++) {
                const b = bl[bi];
                if (!b) continue;
                switch (b.type) {
                  case 'heading': {
                    const p = Api.CreateParagraph();
                    // 必须先 SetStyle 再 AddText：OnlyOffice 在创建 run 时会快照当时段落生效的字符属性，
                    // 若先加文本再设样式，已有 run 不会继承 Heading 样式的 rPr（加粗/字号/颜色）。
                    try {
                      const st = doc.GetStyle('Heading ' + (b.level || 1));
                      if (st) p.SetStyle(st);
                    } catch (e) {
                      try { p.SetBold(true); } catch (e2) { /* 忽略 */ }
                    }
                    addRuns(p, b.runs);
                    out.push(p);
                    break;
                  }
                  case 'paragraph': {
                    const p = Api.CreateParagraph();
                    if (b.align) { try { p.SetJc(toJc(b.align)); } catch (e) { /* 忽略 */ } }
                    addRuns(p, b.runs);
                    out.push(p);
                    break;
                  }
                  case 'math': {
                    const p = Api.CreateParagraph();
                    const seq = (mathSeq++);
                    const ph = '\u2063MATH' + seq + '\u2063';
                    mathQueue.push({ placeholder: ph, latex: b.latex || '' });
                    try { p.AddText(ph); } catch (e) { /* 忽略 */ }
                    out.push(p);
                    break;
                  }
                  case 'image': {
                    // 图片段落：居中对齐
                    const p = Api.CreateParagraph();
                    try { p.SetJc('center'); } catch (e) { /* 忽略 */ }
                    try {
                      p.AddDrawing(Api.CreateImage(b.src, pxEmu(imgSize(b.width, 600)), pxEmu(imgSize(b.height, 400))));
                    } catch (e) { /* 图片插入失败忽略 */ }
                    out.push(p);
                    // 题注：图片下方插入居中的 alt 文本段落（跳过 'none' 占位符与空文本）
                    if (b.caption && b.caption.trim() && b.caption !== 'none') {
                      try { out.push(createCaptionParagraph(b.caption)); } catch (e) { /* 忽略 */ }
                    }
                    break;
                  }
                  case 'list': {
                    // 原生 Word 列表：doc.CreateNumbering('numbered'|'bullet') 建编号，
                    // 每段 SetNumbering(numbering.GetLevel(level)) 挂到同一编号实例（自动递增序号）。
                    // 兜底：编号创建失败时退回手动加标记（'1. ' / '• '）。
                    const ordered = !!b.ordered;
                    let numbering: any = null;
                    try { numbering = doc.CreateNumbering(ordered ? 'numbered' : 'bullet'); } catch (e) { numbering = null; }
                    (b.items || []).forEach((it: any, idx: number) => {
                      const p = Api.CreateParagraph();
                      const lv = it.level || 0;
                      if (numbering) {
                        try {
                          p.SetNumbering(numbering.GetLevel(lv));
                          if (lv > 0) { try { p.SetLeftIndent(lv * 360); } catch (e) { /* 忽略 */ } }
                          try { p.SetContextualSpacing(true); } catch (e) { /* 忽略 */ }
                        } catch (e) {
                          const marker = ordered ? (idx + 1) + '. ' : '• ';
                          try { p.AddText(marker); } catch (e2) { /* 忽略 */ }
                          if (lv > 0) { try { p.SetLeftIndent(lv * 360); } catch (e2) { /* 忽略 */ } }
                        }
                      } else {
                        const marker = ordered ? (idx + 1) + '. ' : '• ';
                        try { p.AddText(marker); } catch (e) { /* 忽略 */ }
                        if (lv > 0) { try { p.SetLeftIndent(lv * 360); } catch (e) { /* 忽略 */ } }
                      }
                      addRuns(p, it.runs);
                      out.push(p);
                    });
                    break;
                  }
                  case 'table': {
                    try {
                      const header = b.header || [];
                      const rows = b.rows || [];
                      const total = header.length + rows.length;
                      const cols = Math.max((header[0] && header[0].length) || 0, (rows[0] && rows[0].length) || 0, 1);
                      const table = Api.CreateTable(total, cols);
                      try { table.SetWidth('percent', 100); } catch (e) { /* 忽略 */ }
                      // 每个单元格按 HTML 里的边框逐格设置（SetCellBorderTop/Bottom/Left/Right）。
                      // 三线表：表头格设上+下、末行格设下，数据行中间不加线 —— 精确实现"顶线+标题下线+底线"。
                      // 不能用 SetTableBorderInsideH（会画所有行之间）或表格样式 TablePr 统一设。
                      const all = header.concat(rows);
                      all.forEach((row: any, ri: number) => {
                        for (let ci = 0; ci < cols; ci++) {
                          const runs = row[ci] || [];
                          const st = (b.cellStyles && b.cellStyles[ri] && b.cellStyles[ri][ci]) || {};
                          try {
                            const cell = table.GetCell(ri, ci);
                            try { cell.SetVerticalAlign('center'); } catch (e) { /* 忽略 */ }
                            // 逐格应用边框：ApiTableCell.SetCellBorder*(type, size, space, r, g, b)
                            const applyCellBorder = (side: string, bd: any) => {
                              if (!bd) return;
                              const method = 'SetCellBorder' + side;
                              const apply = (type: string) => {
                                const size = typeof bd.size === 'number' && bd.size > 0 ? bd.size : 12;
                                const rgb = hexToRgb(bd.color || '000000');
                                (cell as any)[method](type, size, 0, rgb[0], rgb[1], rgb[2]);
                              };
                              try {
                                apply(bd.type || 'single');
                              } catch (e) {
                                // double 等类型在个别版本可能不被支持，降级为 single
                                try { apply('single'); } catch (e2) { /* 忽略 */ }
                              }
                            };
                            if (st.borders) {
                              applyCellBorder('Top', st.borders.top);
                              applyCellBorder('Bottom', st.borders.bottom);
                              applyCellBorder('Left', st.borders.left);
                              applyCellBorder('Right', st.borders.right);
                            }
                            // 单元格内边距（cell margin）：单位 1/20 磅，st.margin 单位为 pt，故 *20。
                            // 仅代码块 <td> 带 data-cell-margin（如 `4pt 6pt`）才会解析出 margin；
                            // 普通表格不带该属性，st.margin 为 undefined，不影响其布局。
                            if (st.margin) {
                              if (st.margin.top != null) { try { cell.SetCellMarginTop(st.margin.top * 20); } catch (e) { /* 忽略 */ } }
                              if (st.margin.bottom != null) { try { cell.SetCellMarginBottom(st.margin.bottom * 20); } catch (e) { /* 忽略 */ } }
                              if (st.margin.left != null) { try { cell.SetCellMarginLeft(st.margin.left * 20); } catch (e) { /* 忽略 */ } }
                              if (st.margin.right != null) { try { cell.SetCellMarginRight(st.margin.right * 20); } catch (e) { /* 忽略 */ } }
                            }
                            // 底纹必须放在内边距之后设置：SetCellMargin* 会重写单元格属性（tcPr），
                            // 若先设底纹再设边距，边距会把已设的背景色清掉（导致表头/行底色消失）。
                            // 用 doc-insert 验证过的 SetBackgroundColor；单元格复用自带的默认段落为透明底，
                            // 底色能正常透出，无需再给段落单独着色。
                            if (st.bg && isHexColor(st.bg)) { try { cell.SetBackgroundColor(Api.HexColor(st.bg)); } catch (e) { /* 忽略 */ } }
                            const para = cell.GetContent().GetElement(0);
                            // 单元格文字设为单倍行距（240 = 单倍行距，line-240 单位），段前段后为 0
                            try { para.SetSpacingLine(240, 'auto'); } catch (e) { /* 忽略 */ }
                            try { para.SetSpacingBefore(0); } catch (e) { /* 忽略 */ }
                            try { para.SetSpacingAfter(0); } catch (e) { /* 忽略 */ }
                            // 代码块是单段落 + 行内换行（break run）：addRuns 会把 break 渲染为 AddLineBreak，
                            // 单倍行距 + 段前段后 0 下与"每行一个段落"视觉一致；且复用默认段落，无顶部空段落问题。
                            addRuns(para, runs);
                            if (st.color && isHexColor(st.color)) { try { para.SetColor(Api.HexColor(st.color)); } catch (e) { /* 忽略 */ } }
                            if (st.align) { try { para.SetJc(toJc(st.align)); } catch (e) { /* 忽略 */ } }
                          } catch (e) { /* 单元格处理失败忽略 */ }
                        }
                      });
                      out.push(table);
                    } catch (e) {
                      // 表格创建失败：不再静默吞掉，打日志便于定位（Api.CreateTable 或单元格填充抛错）
                      console.warn('[buildBlocks/table] 表格创建失败:', (e && (e.message || e)) || e);
                    }
                    break;
                  }
                  default:
                    break;
                }
              }
              return out;
            };
            // 把单个段落类 block 原地写入一个已有段落（用于 replace_text 的段落重建）
            const applyBlockToParagraph = (p: any, b: any) => {
              p.RemoveAllElements();
              if (!b) { try { p.AddText(''); } catch (e) { /* 忽略 */ } return; }
              if (b.type === 'heading') {
                // 先 SetStyle 再 AddText（理由同上：run 需继承样式的 rPr）
                try {
                  const st = doc.GetStyle('Heading ' + (b.level || 1));
                  if (st) p.SetStyle(st);
                } catch (e) { try { p.SetBold(true); } catch (e2) { /* 忽略 */ } }
                addRuns(p, b.runs);
              } else if (b.type === 'math') {
                const seq = (mathSeq++);
                const ph = '\u2063MATH' + seq + '\u2063';
                mathQueue.push({ placeholder: ph, latex: b.latex || '' });
                try { p.AddText(ph); } catch (e) { /* 忽略 */ }
              } else if (b.type === 'image') {
                try { p.SetJc('center'); } catch (e) { /* 忽略 */ }
                try { p.AddDrawing(Api.CreateImage(b.src, pxEmu(imgSize(b.width, 600)), pxEmu(imgSize(b.height, 400)))); } catch (e) { /* 图片失败忽略 */ }
              } else {
                if (b.align) { try { p.SetJc(toJc(b.align)); } catch (e) { /* 忽略 */ } }
                addRuns(p, b.runs || []);
              }
            };
            // 把收集到的公式占位符替换为真公式（doc.AddMathEquation 在光标处插入）。
            // 必须在所有元素插入文档之后执行，占位符才能被 doc.Search 找到。
            const flushMath = () => {
              if (!mathQueue || mathQueue.length === 0) return;
              // for...of 会生成沙箱中不存在的 helper，改用索引循环
              for (let qi = 0; qi < mathQueue.length; qi++) {
                const item = mathQueue[qi];
                try {
                  let ranges = doc.Search(item.placeholder);
                  let range = ranges && ranges[0];
                  if (!range) continue;
                  try { range.Select(); } catch (e) { /* 忽略 */ }
                  try {
                    doc.AddMathEquation(item.latex, 'latex');
                  } catch (e) {
                    // AddMathEquation 失败：清理占位符，避免残留
                    try {
                      ranges = doc.Search(item.placeholder);
                      if (ranges && ranges[0]) ranges[0].Delete();
                    } catch (e2) { /* 忽略 */ }
                    continue;
                  }
                  // AddMathEquation 可能为“在选区插入”而非“替换选区”；
                  // 若占位符仍残留则删除（公式已在其旁）。
                  try {
                    const after = doc.Search(item.placeholder);
                    if (after && after[0]) after[0].Delete();
                  } catch (e) { /* 忽略 */ }
                } catch (e) { /* 单个公式失败不影响整体 */ }
              }
            };

            const executeInDoc = (cmd: any, r: any) => {
              switch (cmd.action) {
                case 'replace_text': {
                  const p = getParagraph(r);
                  const blocks = cmd.htmlBlocks;
                  if (!blocks || blocks.length === 0) {
                    // 兜底：无富文本计划时退回纯文本替换
                    p.RemoveAllElements();
                    p.AddText(cmd.new_text || '');
                    break;
                  }
                  const first = blocks[0];
                  const firstIsPara = first && ['paragraph', 'heading', 'math', 'image'].indexOf(first.type) !== -1;
                  if (firstIsPara) {
                    // 主路径：原地重建该段落（替换 p 的文本）
                    applyBlockToParagraph(p, first);
                    // 其余块：作为新元素按顺序插在 p 之后。
                    // 与 insert_element 的 after 分支一致：Select 定位光标 + InsertContent 整体插入，
                    // 保持顺序且表格也能定位。
                    // 不能再用 for 循环里反复 InsertParagraph(el, false)——每个块的 prev 都被重置为 p，
                    // 每次 InsertParagraph(el,false) 都紧贴 p 之后插入并挤压已插入的段落，导致块与块之间倒序。
                    const rest: any[] = [];
                    // 图片题注：首块是带 alt 题注的图片时，紧随图片下方插入居中题注段落
                    // （跳过 'none' 占位符与空文本）
                    if (first.type === 'image' && first.caption && first.caption.trim() && first.caption !== 'none') {
                      try { rest.push(createCaptionParagraph(first.caption)); } catch (e) { /* 忽略 */ }
                    }
                    for (let i = 1; i < blocks.length; i++) {
                      const els = buildBlocks([blocks[i]]);
                      if (els && els.length) {
                        for (let k = 0; k < els.length; k++) rest.push(els[k]);
                      }
                    }
                    if (rest.length) {
                      try { p.Select(); } catch (e) { /* 忽略 */ }
                      try { doc.InsertContent(rest); } catch (e) { console.warn('[replace_text] InsertContent 失败:', (e && e.message) || e); }
                    }
                  } else {
                    // 表格/列表等非段落首块：整体构建全部元素，Select 定位到 p 后整体插入
                    // （顺序一致、表格也能定位），再删除原 p 腾出位置。
                    const els = buildBlocks(blocks);
                    if (!els || els.length === 0) {
                      console.warn('[replace_text] buildBlocks 返回空元素，可能表格创建失败:', (blocks || []).map((b: any) => b && b.type));
                    }
                    if (els && els.length) {
                      try { p.Select(); } catch (e) { /* 忽略 */ }
                      try { doc.InsertContent(els); } catch (e) { console.warn('[replace_text] InsertContent(整体) 失败:', (e && e.message) || e); }
                    }
                    try { p.Delete(); } catch (e) { /* 忽略 */ }
                  }
                  break;
                }
                case 'add_comment': {
                  // 在目标段落内搜索指定文本，命中后给该 Range 添加批注（而非全局搜索）
                  const p = getTargetParagraph(cmd, r);
                  const ranges = p.Search(cmd.text || '', false);
                  const range = ranges && ranges[0];
                  if (!range) throw new Error(`未在目标段落中找到文本: ${cmd.text}`);
                  range.AddComment(cmd.comment || '', Asc.scope.userName);
                  break;
                }
                case 'insert_element': {
                  const target = getParagraph(r);
                  const blocks = cmd.htmlBlocks;
                  // console.log(blocks);
                  if (blocks && blocks.length > 0) {
                    // 富文本计划：构建为段落/表格元素插入
                    const els = buildBlocks(blocks);
                    if (!els || els.length === 0) {
                      console.warn('[insert_element] buildBlocks 返回空元素，可能表格创建失败:', (blocks || []).map((b: any) => b && b.type));
                    }
                    // 若指定了 role 样式（如 title / h1），应用到首个段落元素
                    // if (cmd.style && els[0] && els[0].GetClassType && els[0].GetClassType() === 'paragraph') {
                    //   try { applyStyle(els[0], cmd.style, null); } catch (e) { /* 忽略 */ }
                    // }
                    if (target) {
                      // 目标为段落：把元素按顺序插入到 target 前/后。
                      // - after：Select 定位光标 + InsertContent 整体插入，保持顺序且表格也能定位；
                      //   （反复 InsertParagraph(el,false) 到同一 target 会把已插段落往下挤，导致倒序）
                      // - before：InsertParagraph(el,true) 逐段插到 target 之前（顺序天然正确）；表格无 before 原生 API，尽力退化为光标处插入。
                      const before = cmd.position === 'before';
                      if (!before) {
                        try { target.Select(); } catch (e) { /* 忽略 */ }
                        try { doc.InsertContent(els); } catch (e) { console.warn('[insert_element] InsertContent 失败:', (e && e.message) || e); }
                      } else {
                        els.forEach((el) => {
                          const isPara = el.GetClassType && el.GetClassType() === 'paragraph';
                          if (isPara) {
                            try { target.InsertParagraph(el, true); } catch (e) { console.warn('[insert_element] InsertParagraph 失败:', (e && e.message) || e); }
                          } else {
                            try { doc.InsertContent([el]); } catch (e) { console.warn('[insert_element] InsertContent(表格) 失败:', (e && e.message) || e); }
                          }
                        });
                      }
                    } else {
                      try { doc.InsertContent(els); } catch (e) { console.warn('[insert_element] InsertContent(无target) 失败:', (e && e.message) || e); }
                    }
                    break;
                  }
                  const np = Api.CreateParagraph();
                  np.AddText(cmd.text || '');
                  applyStyle(np, cmd.style, null);
                  if (target) target.InsertParagraph(np, cmd.position === 'before');
                  else doc.InsertContent([np]);
                  break;
                }
                case 'delete': {
                  const p = getParagraph(r);
                  if (p) p.Delete();
                  break;
                }
                case 'replace_cell': {
                  replaceCell(getTable(r), cmd.col || 0, cmd.new_text);
                  break;
                }
                case 'apply_style': {
                  applyStyle(getParagraph(r), cmd.role, cmd.props);
                  break;
                }
                case 'get_style': {
                  // 读取段落“生效样式”：paragraph.GetStyle() -> ApiStyle（样式层），
                  // 叠加 paragraph.GetParaPr()/GetTextPr()（直接层）。
                  //
                  // 【为什么“有时候 style 上有值、有时候 p 上有值”】
                  // ONLYOFFICE 的格式化分两层独立存储：
                  //   1) 样式层  style.GetParaPr()/style.GetTextPr() —— 命名字样式的基线属性
                  //      （如 Heading 1 的字号/加粗/对齐都定义在这里）；
                  //   2) 直接层  p.GetParaPr()/p.GetTextPr()        —— 直接应用到该段落
                  //      （及其段落标记/默认 run）的覆盖属性。
                  // 单独读某一层都会“缺值”：样式里定义的属性在直接层的 getter 上返回 undefined，
                  // 反之直接在段落上设置的属性也不会写进样式对象。所以要拿到准确结果，必须两层都读，
                  // 并按【直接层优先、缺失字段回退到样式层】合并。
                  console.log('[get_style] start', { anchor: cmd.anchor, type: r && r.type, index: r && r.index });
                  cmd.style = undefined;
                  const p = getTargetParagraph(cmd, r);
                  if (!p) {
                    console.log('[get_style] paragraph not found');
                    break;
                  }
                  let style: any = null;
                  try {
                    style = p.GetStyle();
                  } catch (e) {
                    console.warn('[get_style] GetStyle threw', e);
                    style = null;
                  }
                  console.log('[get_style] style', style ? 'obtained' : 'null');
                  // 从某个 ApiParaPr / ApiTextPr 源上安全读取一组 getter，返回 { getter名: 值 } 的纯对象，
                  // 读不到（方法不存在 / 抛错 / 值为 undefined）就留 undefined。
                  // 注意：这里不能用 `typeof src[name]` —— babel 会把这种“计算成员表达式”的 typeof
                  // 转成外部 helper（_babel_runtime_helpers_typeof...），在 ONLYOFFICE callCommand
                  // 反序列化的文档上下文中不存在，会抛 ReferenceError。所以只用普通成员取值 src[m]。
                  const readPr = (src: any, getters: string[]) => {
                    const out: any = {};
                    if (!src) return out;
                    for (let i = 0; i < getters.length; i++) {
                      const m = getters[i];
                      try {
                        const fn = src[m];
                        if (fn == null) { out[m] = undefined; continue; }
                        out[m] = src[m]();
                      } catch (e: any) {
                        console.warn(`[get_style] pr.${m} threw`, (e && e.message) || e);
                        out[m] = undefined;
                      }
                    }
                    return out;
                  };
                  // 合并两层：直接层(over)优先，undefined/null 时回退到样式层(base)。
                  // 用 != null 判断，以便保留显式设置的 false / 0 等假值。
                  const pick = (over: any, base: any, key: string) => {
                    const v = over[key];
                    return v != null ? v : base[key];
                  };

                  const PARA_GETTERS = [
                    'GetJc', 'GetSpacingBefore', 'GetSpacingAfter', 'GetSpacingLineRule',
                    'GetSpacingLineValue', 'GetIndFirstLine', 'GetKeepNext', 'GetPageBreakBefore',
                    'GetContextualSpacing',
                  ];
                  const TEXT_GETTERS = [
                    'GetFontSize', 'GetFontFamily', 'GetBold', 'GetItalic', 'GetUnderline', 'GetColor',
                  ];

                  // 样式层（命名字样式的基线属性）
                  let styleParaPrSrc: any = null;
                  let styleTextPrSrc: any = null;
                  try { styleParaPrSrc = style && style.GetParaPr ? style.GetParaPr() : null; } catch (e) { styleParaPrSrc = null; }
                  try { styleTextPrSrc = style && style.GetTextPr ? style.GetTextPr() : null; } catch (e) { styleTextPrSrc = null; }
                  const stylePara = readPr(styleParaPrSrc, PARA_GETTERS);
                  const styleText = readPr(styleTextPrSrc, TEXT_GETTERS);
                  console.log('[get_style] style', stylePara, styleText);
                  // 直接层（应用到段落本身 / 段落标记的覆盖属性）
                  let directParaPrSrc: any = null;
                  let directTextPrSrc: any = null;
                  try { directParaPrSrc = p.GetParaPr(); } catch (e) { directParaPrSrc = null; }
                  try { directTextPrSrc = p.GetTextPr(); } catch (e) { directTextPrSrc = null; }
                  const directPara = readPr(directParaPrSrc, PARA_GETTERS);
                  const directText = readPr(directTextPrSrc, TEXT_GETTERS);
                  console.log('[get_style] para', directPara, directText);

                  console.log('[get_style] layers', {
                    stylePara: { jc: stylePara.GetJc, spacingBefore: stylePara.GetSpacingBefore, fontSize: styleText.GetFontSize, bold: styleText.GetBold },
                    directPara: { jc: directPara.GetJc, spacingBefore: directPara.GetSpacingBefore, fontSize: directText.GetFontSize, bold: directText.GetBold },
                  });

                  const cfg: any = { paragraph: {} as any };
                  if (style) {
                    try {
                      cfg.paragraph.styleName = style.GetName();
                    } catch (e) { console.warn('[get_style] GetName threw', e); }
                  }

                  // —— 段落级属性（对齐/间距/行距/缩进/分页）——
                  const jc = pick(directPara, stylePara, 'GetJc');
                  const spBefore = pick(directPara, stylePara, 'GetSpacingBefore');
                  const spAfter = pick(directPara, stylePara, 'GetSpacingAfter');
                  const lineRule = pick(directPara, stylePara, 'GetSpacingLineRule');
                  const lineVal = pick(directPara, stylePara, 'GetSpacingLineValue');
                  const indFirst = pick(directPara, stylePara, 'GetIndFirstLine');
                  const keepNext = pick(directPara, stylePara, 'GetKeepNext');
                  const pageBreak = pick(directPara, stylePara, 'GetPageBreakBefore');
                  const ctxSpacing = pick(directPara, stylePara, 'GetContextualSpacing');

                  cfg.paragraph.alignment = mapJcToAlign(jc);
                  cfg.paragraph.spaceBefore = twipsToPt(spBefore);
                  cfg.paragraph.spaceAfter = twipsToPt(spAfter);
                  if (lineRule === 'auto') {
                    // line240 单位：单倍行距 = 240
                    cfg.paragraph.lineSpacing = typeof lineVal === 'number' && lineVal ? lineVal / 240 : 1;
                  } else {
                    cfg.paragraph.lineSpacing = twipsToPt(lineVal);
                  }
                  cfg.paragraph.firstLineIndent = twipsToPt(indFirst);
                  cfg.paragraph.keepWithNext = keepNext;
                  cfg.paragraph.pageBreakBefore = pageBreak;
                  cfg.paragraph.contextualSpacing = ctxSpacing;
                  console.log('[get_style] paraPr merged', {
                    alignment: cfg.paragraph.alignment,
                    spaceBefore: cfg.paragraph.spaceBefore,
                    spaceAfter: cfg.paragraph.spaceAfter,
                    lineSpacing: cfg.paragraph.lineSpacing,
                    firstLineIndent: cfg.paragraph.firstLineIndent,
                  });
                  // —— 字体（字符）级属性（字号/字体/粗斜体/下划线/颜色）——
                  const fontSize = pick(directText, styleText, 'GetFontSize');
                  const fontFamily = pick(directText, styleText, 'GetFontFamily');
                  const bold = pick(directText, styleText, 'GetBold');
                  const italic = pick(directText, styleText, 'GetItalic');
                  const underline = pick(directText, styleText, 'GetUnderline');
                  const colorRaw = pick(directText, styleText, 'GetColor');

                  cfg.paragraph.fontSize = hpsToPt(fontSize);
                  cfg.paragraph.fontFamily = fontFamily;
                  cfg.paragraph.bold = bold;
                  cfg.paragraph.italic = italic;
                  cfg.paragraph.underline = underline;
                  if (colorRaw) cfg.paragraph.color = colorToHex(colorRaw);
                  console.log('[get_style] textPr merged', {
                    fontSize: cfg.paragraph.fontSize,
                    fontFamily: cfg.paragraph.fontFamily,
                    bold: cfg.paragraph.bold,
                    italic: cfg.paragraph.italic,
                    underline: cfg.paragraph.underline,
                    color: cfg.paragraph.color,
                  });
                  cmd.style = cfg;
                  console.log('[get_style] done', JSON.stringify(cfg));
                  break;
                }
                case 'ensure_bookmark': {
                  // 在目标段落上创建（或复用）书签，供后续 {REF:...} 交叉引用。
                  // 目标段落：§N 段落，或 Tn 表格单元格内首个段落（复用 getTargetParagraph）。
                  const p = getTargetParagraph(cmd, r);
                  if (!p) throw new Error('未找到目标段落');

                  // 书签名：优先调用方传入，否则生成默认名（唯一、跨引用可用）
                  let name = cmd.bookmarkName;
                  if (!name) {
                    const seq = r && r.type === 'paragraph' ? r.index + 1 : 0;
                    name = '_Ref' + (new Date().getTime() % 1000000000) + '_' + seq;
                  }

                  // 若同名书签已存在则直接复用（不重复创建）
                  let existingNames: string[] = [];
                  try { existingNames = doc.GetAllBookmarksNames() || []; } catch (e) { existingNames = []; }
                  const existed = existingNames.indexOf(name) !== -1;

                  if (!existed) {
                    // 给整段文本（不含段落标记）加书签：GetRange(start, end) 需段落内字符位置
                    const text = p.GetText() || '';
                    const range = p.GetRange(0, text.length);
                    const ok = range.AddBookmark(name);
                    if (!ok) throw new Error(`无法为段落添加书签（段落可能为空）: ${name}`);
                  }

                  // 记录解析后的名字与是否已存在，供插件侧回传（callCommand 内无法直接改回入参对象）
                  cmd.bookmarkName = name;
                  cmd.existed = existed;
                  break;
                }
                case 'add_cross_ref': {
                  // 在目标段落内的定位文本之后【插入】（不替换）一个指向已有书签的 REF 字段。
                  // 显示值由 Word 自动计算（原生 AddField 无法强制写入自定义 displayText）。
                  const p = getTargetParagraph(cmd, r);
                  if (!p) throw new Error('未找到目标段落');

                  const ranges = p.Search(cmd.text || '', false);
                  const range = ranges && ranges[0];
                  if (!range) throw new Error(`未在目标段落中找到文本: ${cmd.text}`);

                  // 定位文本的结束位置作为插入点（零宽 range，插入而非替换）
                  let pos = 0;
                  try { pos = range.GetEndPos(); } catch (e) { pos = 0; }
                  if (typeof pos !== 'number' || !isFinite(pos)) {
                    try { pos = range.GetStartPos(); } catch (e2) { pos = 0; }
                  }
                  const ins = p.GetRange(pos, pos);
                  const ok = ins.AddField(' REF ' + cmd.bookmarkName + ' \\h ');
                  if (!ok) throw new Error('无法插入交叉引用字段');

                  // 上标为尽力而为：对插入点范围尝试设置 vertAlign，失败不阻塞
                  if (cmd.superscript) {
                    try { ins.SetVertAlign('superscript'); } catch (e) { /* 忽略 */ }
                  }
                  break;
                }
                case 'focus': {
                  console.log('focus', r);
                  // 表格单元格锚点：T1-R0-C2 → anchor "T1-R0"（type=table, index=0），列号由 cmd.col 传入。
                  // ApiTableCell 没有 Select 方法，需选中单元格内第一个段落以把光标定位到该单元格。
                  if (r && r.type === 'table') {
                    try {
                      const t = tables[r.index];
                      if (!t) throw new Error(`表格锚点越界: T${r.index + 1}`);
                      const rowMatch = cmd.anchor.match(/^T\d+-R(\d+)$/);
                      const row = rowMatch ? parseInt(rowMatch[1], 10) : 0;
                      const col = cmd.col != null ? cmd.col : 0;
                      const cell = t.GetCell(row, col);
                      const content = cell.GetContent();
                      const cellPara = content.GetElement(0);
                      if (cellPara && typeof cellPara.Select === 'function') {
                        cellPara.Select();
                      }
                    } catch (e) {
                      // 聚焦失败不阻塞
                      console.error('聚焦表格单元格失败', e);
                    }
                    break;
                  }
                  const p = getParagraph(r);

                  if (p) {
                    try {
                      p.Select();
                    } catch (e) {
                      // 聚焦失败不阻塞
                    }
                  }
                  break;
                }
                case 'insert_page_break': {
                  const p = getParagraph(r);
                  if (p) {
                    if (cmd.position === 'before') p.SetPageBreakBefore(true);
                    else p.AddPageBreak();
                  }
                  break;
                }
                case 'set_page_layout': {
                  // doc.SetOrientation(cmd.orientation === 'landscape' ? 'landscape' : 'portrait');
                  // doc.SetPageMargins(
                  //   (cmd.margin_left || 0) * 20,
                  //   (cmd.margin_top || 0) * 20,
                  //   (cmd.margin_right || 0) * 20,
                  //   (cmd.margin_bottom || 0) * 20
                  // );
                  break;
                }
                case 'insert_toc': {
                  let tocPr = {
                    "ShowPageNums": true,
                    "RightAlgn": true,
                    "LeaderType": "dot",
                    "FormatAsLinks": true,
                    "BuildFrom": {
                      "OutlineLvls": cmd.max_level || 3
                    },
                    "TocStyle": "standard"
                  };
                  doc.AddTableOfContents(tocPr);
                  break;
                }
                default:
                  throw new Error(`不支持的指令: ${cmd.action}`);
              }
            };

            const flags: number[] = [];
            const reasons: string[] = [];
            // 公式占位符收集：元素插入文档后由 flushMath 用 Search+AddMathEquation 替换
            const mathQueue: { placeholder: string; latex: string }[] = [];
            let mathSeq = 0;
            // get_style 的读取结果无法通过修改 cmd 对象回传（callCommand 在隔离的文档上下文中执行，
            // 对入参对象的改动不会同步回插件上下文），只能随 callCommand 的返回值一并带回。
            const styles: any[] = [];
            // ensure_bookmark 解析后的书签名与是否已存在，同样通过返回值回传（原因同上）。
            const bookmarkMeta: any[] = [];
            // ─────────────── base64 + UTF-8 解码器（宏沙箱内自包含，不依赖 atob） ───────────────
            // 插件侧已把 plan 序列化为 unicode 安全的 base64（btoa(unescape(encodeURIComponent(...)))），
            // 宏内反向还原：先 base64 解码成 UTF-8 字节，再按码点拼接成字符串，最后 JSON.parse。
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
            const planList: any[] = JSON.parse(_b64Dec(Asc.scope.planB64));
            planList.forEach((item: any) => {
              try {
                executeInDoc(item.cmd, item.resolved);
                flags.push(1);
                reasons.push('');
              } catch (e: any) {
                flags.push(0);
                reasons.push((e && e.message) || String(e));
              }
              styles.push(item.cmd.action === 'get_style' ? item.cmd.style : undefined);
              bookmarkMeta.push(
                item.cmd.action === 'ensure_bookmark'
                  ? { name: item.cmd.bookmarkName, existed: !!item.cmd.existed }
                  : undefined
              );
            });
            // 所有元素已插入文档，把公式占位符替换为真公式
            flushMath();
            return JSON.stringify([flags, reasons, styles, bookmarkMeta]);
          },
          false,
          true,
          (v: any) => {
            const parsed = JSON.parse(v) || [[], [], [], []];
            resolve([parsed[0] || [], parsed[1] || [], parsed[2] || [], parsed[3] || []]);
          }
        );
      } catch (e) {
        reject(e);
      }
    });
    flags.forEach((f, idx) => {
      const originalIndex = inDocCommands[idx]?.i;
      if (originalIndex == null) return;
      if (f === 1) appliedSet.add(originalIndex);
      else failedMap.set(originalIndex, reasons[idx] || '指令执行失败');
    });
    // get_style 结果通过 callCommand 的返回值（styles 数组）回传，这里把读取到的样式写回对应的 cmd，
    // 使下游（result.applied 中的 get_style 指令）能拿到 style 数据。
    inDocCommands.forEach(({ cmd, i }, idx) => {
      if (cmd.action === 'get_style') {
        const style = styles && styles[idx];
        (cmd as any).style = style;
        console.log('[get_style] propagated back', { i, style });
      }
      if (cmd.action === 'ensure_bookmark') {
        const meta = bookmarkMeta && bookmarkMeta[idx];
        if (meta) {
          (cmd as any).bookmarkName = meta.name;
          (cmd as any).existed = !!meta.existed;
          console.log('[ensure_bookmark] propagated back', { i, name: meta.name, existed: meta.existed });
        }
      }
    });
  }

  // 2. 插件上下文操作
  for (const item of outDocCommands) {
    try {
      await executeOutDoc(item.cmd, item.resolved);
      appliedSet.add(item.i);
    } catch (e: any) {
      failedMap.set(item.i, (e && e.message) || '指令执行失败');
    }
  }

  // 3. 汇总
  const applied: IDocCommand[] = [];
  const failed: Array<{ command: IDocCommand; reason: string }> = [];
  commands.forEach((cmd, i) => {
    if (appliedSet.has(i)) applied.push(cmd);
    else failed.push({ command: cmd, reason: failedMap.get(i) || 'unknown' });
  });

  return {
    success: failed.length === 0,
    message: failed.length ? `${failed.length} 条指令执行失败` : '',
    applied,
    failed,
  };
};

/**
 * 在插件上下文执行的指令（不依赖 callCommand）。
 * add_comment、get_style、ensure_bookmark 均已改为文档内（callCommand）执行：
 *   - add_comment：段落 Search + Range.AddComment；
 *   - get_style：paragraph.GetStyle() -> ApiStyle.GetParaPr() -> ApiParaPr 读取样式；
 *   - ensure_bookmark：ApiRange.AddBookmark 在目标段落上创建/复用书签。
 * 因此本函数正常情况下不会收到上述 action，仅剩兜底报错。
 */
async function executeOutDoc(cmd: IDocCommand, _resolved: any): Promise<void> {
  throw new Error(`不支持的指令: ${(cmd as any).action}`);
}

