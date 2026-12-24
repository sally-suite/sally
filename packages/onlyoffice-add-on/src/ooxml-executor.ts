/**
 * 指令执行器（ONLYOFFICE — 企业 Web 嵌入 / Automation API）
 *
 * 文档内操作经 doc-utils.runCommand → connector.callCommand（勿直接用 Asc.plugin）。
 * §N / @… / Tn 锚点语义与 only-chat 插件版一致。
 */
import { IDocCommand, IDocCommandResult } from 'chat-list/types/api/doc';
import { parseParagraphAnchor } from 'chat-list/utils/paragraph-anchor-id';
import { runCommand, setScope, getCurrentUserName } from './doc-utils';
import { markToHtmlWithLatex } from 'chat-list/utils/mark';
import { htmlToPlan, cellHtmlToRuns } from './html-to-plan';


/** 解析锚点：§N / @… / Tn / Tn-Rx / Tn-Rx-Cy / §0 / §c */
function resolveAnchor(anchor?: string): {
  type: 'start' | 'paragraph' | 'table' | 'row' | 'cell' | 'cursor';
  index: number;
  row?: number;
  col?: number;
  stableId?: string;
} {
  // 无锚点 或 '§c'：在光标当前位置插入。用 doc.InsertContent 直接在光标处插入，
  // 它会自动替换选区、并在段落中间正确切分段落（光标前文字 -> 插入内容 -> 光标后文字）。
  if (!anchor || anchor === '§c') return { type: 'cursor', index: 0 };
  if (anchor === '§0') return { type: 'start', index: 0 };
  // 单元格锚点：T1-R0-C2 → 第 1 个表格、第 0 行、第 2 列（行列均从 0 起）。
  // 必须在 startsWith('T') 之前判断，否则会被当作表格锚点丢掉行列信息。
  const cellMatch = anchor.match(/^T(\d+)-R(\d+)-C(\d+)$/);
  if (cellMatch) {
    return {
      type: 'cell',
      index: parseInt(cellMatch[1], 10) - 1,
      row: parseInt(cellMatch[2], 10),
      col: parseInt(cellMatch[3], 10)
    };
  }
  // 行锚点（无列）：T1-R0 → 第 1 个表格、第 0 行。必须在 startsWith('T') 之前判断，
  // 否则会被当作整表锚点丢掉行号。列语义由各 action 自行决定（如 add_comment 搜整行）。
  const rowMatch = anchor.match(/^T(\d+)-R(\d+)$/);
  if (rowMatch) {
    return {
      type: 'row',
      index: parseInt(rowMatch[1], 10) - 1,
      row: parseInt(rowMatch[2], 10)
    };
  }
  if (anchor.startsWith('T')) {
    const n = parseInt(anchor.substring(1), 10);
    if (isNaN(n) || n < 1) throw new Error(`Invalid table anchor: ${anchor}`);
    return { type: 'table', index: n - 1 };
  }

  const parsed = parseParagraphAnchor(anchor);
  if (parsed.kind === 'stable' || parsed.kind === 'both') {
    return { type: 'paragraph', index: -1, stableId: parsed.stableId };
  }
  if (parsed.kind === 'index') {
    return { type: 'paragraph', index: parsed.index - 1 };
  }
  if (parsed.kind === 'special' && parsed.special === 'invalid') {
    throw new Error(`Invalid paragraph anchor: ${anchor}`);
  }
  throw new Error(`Invalid paragraph anchor: ${anchor}`);
}

/**
 * 解析锚点，支持逗号分隔的多锚点（如 "§2,§3,§4" 或 "T1,§5"）。
 * 无逗号 / 空锚点时行为与 resolveAnchor 完全一致（返回单元素数组）。
 * 任一段非法都会抛错（由调用方按"锚点非法"处理整条命令）。
 */
function resolveAnchors(anchor?: string): Array<{ type: 'start' | 'paragraph' | 'table' | 'row' | 'cell' | 'cursor'; index: number; row?: number; col?: number }> {
  if (!anchor) return [resolveAnchor(anchor)];
  const parts = String(anchor)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return [resolveAnchor(anchor)];
  return parts.map((p) => resolveAnchor(p));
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
  const inDocCommands: Array<{ cmd: IDocCommand; resolvedList: any[]; i: number }> = [];
  const outDocCommands: Array<{ cmd: IDocCommand; resolvedList: any[] | null; i: number }> = [];

  commands.forEach((cmd, i) => {
    try {
      const resolvedList = resolveAnchors(cmd.anchor);
      if (IN_DOC_ACTIONS.includes(cmd.action)) {
        inDocCommands.push({ cmd, resolvedList, i });
      } else {
        outDocCommands.push({ cmd, resolvedList, i });
      }
    } catch (e) {
      // 锚点非法
      outDocCommands.push({ cmd, resolvedList: null, i });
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
          // proxyImages: 在 markdown->html 阶段就把远程图片转成 base64 并补全宽高
          // （必须在 htmlToPlan 生成 plan 进入 callCommand 之前完成，否则沙箱内
          // Api.CreateImage 拿不到远程图片资源）。
          const html = await markToHtmlWithLatex(src || '', { proxyImages: true });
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
      } else if (cmd.action === 'replace_cell') {
        try {
          const runs = cellHtmlToRuns(cmd.new_text || '');
          (cmd as any).htmlBlocks = [{ type: 'paragraph', runs }];
          (cmd as any).htmlPlanError = '';
        } catch (e: any) {
          console.warn('[only-chat] replace_cell 富文本转 runs 失败，退回纯文本:', e);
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
    const raw = await runCommand(() => {
            const doc = Api.GetDocument();
            const tables = doc.GetAllTables();

            // §N 只与正文【顶层段落】一一对应（GetElementsCount()/GetElement() 直接返回的段落），
            // 与生成端 convertBlocksToAnchoredText 的新编号（表格内段落不占 §N）及代码解释器按锚点
            // 取段所用 API 一致。注意：doc.GetAllParagraphs() 会把页眉/页脚段落也返回并排在最前，
            // 故改用 GetElementsCount()/GetElement() 遍历文档正文顶层块；表格作为 Tn 整体，
            // 其单元格内段落不参与 §N 计数，直接跳过。
            const classifyBlock = (el: any): string => {
              try {
                const t = el && el.GetClassType && el.GetClassType();
                if (t) return String(t).toLowerCase();
              } catch (e) { /* 忽略 */ }
              // 兜底：GetClassType 在个别版本可能缺失，改按能力判断
              if (el && el.GetRowsCount && el.GetColumnsCount && el.GetCell) return 'table';
              if (el && el.AddText && el.GetText) return 'paragraph';
              return '';
            };
            const paragraphs = (function collectAllParagraphs(): any[] {
              const out: any[] = [];
              try {
                const n = doc.GetElementsCount();
                for (let ei = 0; ei < n; ei++) {
                  const el = doc.GetElement(ei);
                  if (!el) continue;
                  if (classifyBlock(el) === 'paragraph') out.push(el);
                  // 表格/其它顶层块（文本框/图形/SDT 等）不参与 §N 计数，直接跳过
                }
              } catch (e) {
                // 遍历失败时回退到 GetAllParagraphs（旧行为，尽力兜底）
                try { return doc.GetAllParagraphs() || []; } catch (e2) { return []; }
              }
              return out;
            })();
            const paraIdToParagraph: Record<string, any> = {};
            for (let pi = 0; pi < paragraphs.length; pi++) {
              const p = paragraphs[pi];
              try {
                const pid = String(p.GetParaId()).trim().toLowerCase();
                if (pid && pid !== '0') paraIdToParagraph[pid] = p;
              } catch (e) { /* ignore */ }
              try {
                const iid = String(p.GetInternalId()).trim().toLowerCase();
                if (iid) paraIdToParagraph[iid] = p;
              } catch (e) { /* ignore */ }
            }
            console.log('[only-chat] paragraphs:', paragraphs);
            const paragraphCount = doc.GetElementsCount();
            console.log('[only-chat] paragraphCount:', paragraphCount);
            const ele = doc.GetElement(0);
            console.log('[only-chat] element:', ele);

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
              // cmd.style 来自锚点标签（如 'H1'/'Title'/'Subtitle'，大写），先转小写再判断，
              // 避免大小写不匹配导致标题被错误映射成 Normal。
              const r = String(role || '').toLowerCase();
              if (r === 'title') return 'Title';
              if (r === 'subtitle') return 'Subtitle';
              if (/^h[1-9]$/.test(r)) return 'Heading ' + r[1];
              return 'Normal';
            };
            const getParagraph = (r: any) => {
              if (r && r.type === 'paragraph') {
                if (r.stableId) {
                  const key = String(r.stableId).trim().toLowerCase();
                  const p = paraIdToParagraph[key];
                  if (!p) throw new Error(`段落 id 未找到: @${r.stableId}`);
                  return p;
                }
                const p = paragraphs[r.index];
                if (!p) throw new Error(`段落锚点越界: §${r.index + 1}`);
                return p;
              }
              if (r && r.type === 'start') return paragraphs[0] || null;
              // 光标锚点：返回光标所在段落（供 replace_text / apply_style 等指令在光标处定位；取不到时回退 null）
              if (r && r.type === 'cursor') {
                try { return doc.GetCurrentParagraph(); } catch (e) { return null; }
              }
              throw new Error('该指令需要 §N 段落锚点');
            };
            const getTable = (r: any) => {
              // 表格锚点（Tn）/ 行锚点（Tn-Rx）均定位到所属表格
              if (r && (r.type === 'table' || r.type === 'row')) {
                const t = tables[r.index];
                if (!t) throw new Error(`表格锚点越界: T${r.index + 1}`);
                return t;
              }
              // 单元格锚点（T1-R0-C2）也能定位到所属表格
              if (r && r.type === 'cell') {
                const t = tables[r.index];
                if (!t) throw new Error(`表格锚点越界: T${r.index + 1}`);
                return t;
              }
              throw new Error('该指令需要 Tn 表格锚点');
            };
            // 相对任意顶层块（段落/表格）在文档中的位置插入元素（用于 insert_element 的 §N/Tn 锚点）：
            // 不依赖光标定位（Select 会替换选中内容、MoveCursorToEnd 为付费版 API），改用
            // doc.AddElement(顶层块索引, el) 精确插入。
            //   - 定位：优先 GetPosInParent()（段落/表格都有此方法，顶层即返回顶层块索引）；
            //     失效时用与段落锚点同一套 doc.GetElement(i) 顶层块列表引用比对兜底，
            //     保证与 §N/Tn 计数坐标系一致。
            //   - 顺序：before 从 ti 起、after 从 ti+1 起索引递增逐个插入，天然保持 blocks 顺序。
            //   - 末尾追加：锚点块是最后一块时 ti+1 === elementsCount，AddElement 直接追加到文档末尾。
            const insertRelativeToBlock = (anchor: any, els2: any[], position: string) => {
              let ti = -1;
              try {
                const p = anchor.GetPosInParent();
                if (typeof p === 'number' && isFinite(p) && p >= 0) ti = p;
              } catch (e) { ti = -1; }
              if (ti < 0) {
                try {
                  const n = doc.GetElementsCount();
                  for (let i = 0; i < n; i++) {
                    try { if (doc.GetElement(i) === anchor) { ti = i; break; } } catch (e) { /* 忽略 */ }
                  }
                } catch (e) { /* 忽略 */ }
              }
              if (ti < 0) throw new Error('无法定位目标在文档中的位置');
              const start = position === 'before' ? ti : ti + 1;
              for (let j = 0; j < els2.length; j++) {
                doc.AddElement(start + j, els2[j]);
              }
            };
            // §0（文档开头）锚点专用插入：直接插到文档最前（块索引 0），并保持顺序。
            // 不能拿“第一个段落”当锚点再 before/after 插入——空白文档的首段通常是唯一
            // 空段落，默认 after 会插到它后面，导致首段变成空段落、插入内容排在后面。
            const insertAtStart = (els2: any[]) => {
              for (let j = 0; j < els2.length; j++) {
                doc.AddElement(j, els2[j]);
              }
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
              if (!props) { console.log('[applyStyle] props 为空，跳过'); return; }
              // 逐项设置并单独 try/catch + 日志：任何一项失败都不会中断，但能暴露是哪一项、
              // 用了什么值（尤其 Api.HexColor / SetFontSize 等易抛错处）。
              const setProp = (label: string, fn: () => void) => {
                try { fn(); }
                catch (e: any) { console.warn('[applyStyle] ' + label + ' 设置失败:', (e && e.message) || String(e)); }
              };
              console.log('[applyStyle] 应用 props =', JSON.stringify(props));
              if (props.fontSize != null) setProp('fontSize=' + props.fontSize, () => p.SetFontSize(props.fontSize * 2));
              if (props.bold != null) setProp('bold=' + props.bold, () => p.SetBold(props.bold));
              if (props.italic != null) setProp('italic=' + props.italic, () => p.SetItalic(props.italic));
              if (props.underline != null) setProp('underline=' + props.underline, () => p.SetUnderline(props.underline || false));
              if (props.color) setProp('color=' + props.color, () => p.SetColor(Api.HexColor(props.color)));
              if (props.fontFamily) setProp('fontFamily=' + props.fontFamily, () => p.SetFontFamily(props.fontFamily));
              if (props.alignment) setProp('alignment=' + props.alignment, () => p.SetJc(mapAlign(props.alignment)));
              if (props.spaceBefore != null) setProp('spaceBefore=' + props.spaceBefore, () => p.SetSpacingBefore(props.spaceBefore * 20));
              if (props.spaceAfter != null) setProp('spaceAfter=' + props.spaceAfter, () => p.SetSpacingAfter(props.spaceAfter * 20));
              if (props.lineSpacing != null) setProp('lineSpacing=' + props.lineSpacing, () => p.SetSpacingLine(props.lineSpacing * 240, "auto"));
              if (props.firstLineIndent != null) setProp('firstLineIndent=' + props.firstLineIndent, () => p.SetIndFirstLine(props.firstLineIndent * 20));
            };
            // ── 有效样式读取（样式层 + 直接层合并，供 get_style 与 'P' 继承复用）──
            // 关键：仅靠 p.GetStyle() / doc.GetStyle() 返回的 ApiStyle 可能不含实际格式信息，
            // 必须把 style.GetParaPr()/GetTextPr()（样式层基线）与 p.GetParaPr()/GetTextPr()（直接层覆盖）
            // 合并，直接层优先、缺失回退到样式层，才能拿到准确的具体属性值。
            const PARA_GETTERS = [
              'GetJc', 'GetSpacingBefore', 'GetSpacingAfter', 'GetSpacingLineRule',
              'GetSpacingLineValue', 'GetIndFirstLine', 'GetKeepNext', 'GetPageBreakBefore',
              'GetContextualSpacing',
            ];
            const TEXT_GETTERS = [
              'GetFontSize', 'GetFontFamily', 'GetBold', 'GetItalic', 'GetUnderline', 'GetColor',
            ];
            // 从某个 ApiParaPr / ApiTextPr 源上安全读取一组 getter（只用普通成员取值，避免 babel typeof helper）
            const readPr = (src: any, getters: string[]) => {
              const out: any = {};
              if (!src) return out;
              for (let i = 0; i < getters.length; i++) {
                const m = getters[i];
                try {
                  const fn = src[m];
                  if (fn == null) { out[m] = undefined; continue; }
                  out[m] = src[m]();
                } catch (e) { out[m] = undefined; }
              }
              return out;
            };
            // 合并两层：直接层(over)优先，undefined/null 时回退到样式层(base)
            const pick = (over: any, base: any, key: string) => {
              const v = over[key];
              return v != null ? v : base[key];
            };
            // 读取段落的有效样式，返回 { paragraph: {...具体值} }（与 get_style 输出同构）
            const readEffectiveParagraphStyle = (p: any) => {
              const cfg: any = { paragraph: {} as any };
              let style: any = null;
              try { style = p.GetStyle(); } catch (e) { style = null; }
              if (style) {
                try { cfg.paragraph.styleName = style.GetName(); } catch (e) { /* 忽略 */ }
              }
              let styleParaPrSrc: any = null;
              let styleTextPrSrc: any = null;
              try { styleParaPrSrc = style && style.GetParaPr ? style.GetParaPr() : null; } catch (e) { styleParaPrSrc = null; }
              try { styleTextPrSrc = style && style.GetTextPr ? style.GetTextPr() : null; } catch (e) { styleTextPrSrc = null; }
              const stylePara = readPr(styleParaPrSrc, PARA_GETTERS);
              const styleText = readPr(styleTextPrSrc, TEXT_GETTERS);
              let directParaPrSrc: any = null;
              let directTextPrSrc: any = null;
              try { directParaPrSrc = p.GetParaPr(); } catch (e) { directParaPrSrc = null; }
              try { directTextPrSrc = p.GetTextPr(); } catch (e) { directTextPrSrc = null; }
              const directPara = readPr(directParaPrSrc, PARA_GETTERS);
              const directText = readPr(directTextPrSrc, TEXT_GETTERS);

              // 段落级属性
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
                cfg.paragraph.lineSpacing = typeof lineVal === 'number' && lineVal ? lineVal / 240 : 1;
              } else {
                cfg.paragraph.lineSpacing = twipsToPt(lineVal);
              }
              cfg.paragraph.firstLineIndent = twipsToPt(indFirst);
              cfg.paragraph.keepWithNext = keepNext;
              cfg.paragraph.pageBreakBefore = pageBreak;
              cfg.paragraph.contextualSpacing = ctxSpacing;

              // 字符级属性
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
              console.log('[only-chat] readEffectiveParagraphStyle:', cfg.paragraph);
              return cfg;
            };
            // 把角色标记应用到新段落（必须在 AddText/写 run 之前调用，run 才能继承样式 rPr）：
            //   - H几 / Title / Subtitle：套用命名字样式（保证进导航/目录）；
            //   - P / 其它：继承“最近段落”的有效样式——尽力链接命名字样式，再读取合并后的
            //     具体属性逐项写回（不依赖 ApiStyle 对象是否含信息，视觉上可与最近段落一致）。
            const applyRoleStyle = (p: any, role: string, referencePara: any): any => {
              // 返回需要“在 run 创建之后补一次”的直接字符属性（仅 P/继承分支返回，其余返回 null）。
              if (!role) { console.log('[applyRoleStyle] role 为空，跳过'); return null; }
              try {
                // 先转小写再判断，兼容锚点标签的大写写法（H1/Title/Subtitle）
                const r = String(role || '').toLowerCase();
                console.log('[applyRoleStyle] role =', role, '| r =', r, '| 有 referencePara =', !!referencePara);
                if (/^h[1-9]$/.test(r) || r === 'title' || r === 'subtitle') {
                  const name = styleNameForRole(role);
                  const st = doc.GetStyle(name);
                  console.log('[applyRoleStyle] 命名字样式 name =', name, '| 找到 =', !!st);
                  if (st) p.SetStyle(st);
                  return null;
                }
                if (referencePara) {
                  try {
                    const s = referencePara.GetStyle();
                    if (s) p.SetStyle(s);
                    console.log('[applyRoleStyle] 继承参考段落样式 =', s ? '有' : '无');
                  } catch (e: any) { console.warn('[applyRoleStyle] 继承参考段落样式失败:', (e && e.message) || String(e)); }
                  const cfg = readEffectiveParagraphStyle(referencePara);
                  console.log('[applyRoleStyle] 参考段落有效样式 cfg.paragraph =', JSON.stringify(cfg.paragraph));
                  applyStyle(p, null, cfg.paragraph);
                  return cfg.paragraph;
                } else {
                  console.log('[applyRoleStyle] role =', role, '且无 referencePara，未应用任何样式');
                  return null;
                }
              } catch (e: any) { console.warn('[applyRoleStyle] 应用样式异常:', (e && e.message) || String(e)); return null; }
            };
            const replaceCell = (t: any, row: number, col: number, text: string, paraBlock?: any) => {
              const cell = t.GetCell(row, col);
              const content = cell.GetContent();
              // 复用单元格第一个段落（而非 RemoveAllElements + Push）：RemoveAllElements 后
              // 单元格仍会残留一个空段落，Push 又在其后追加新段，导致前面多出空段。
              // 复用后清空文本、删除其余段落，只保留这一个段落写入目标文本。
              let p: any = null;
              try { p = content.GetElement(0); } catch (e) { p = null; }
              if (p) {
                p.RemoveAllElements();
                // 从后往前删除第 1 个之后的段落，避免遗留多余空段
                let cnt = 0;
                try { cnt = content.GetElementsCount(); } catch (e) { cnt = 0; }
                for (let k = cnt - 1; k >= 1; k--) {
                  content.RemoveElement(k);
                }
              } else {
                p = Api.CreateParagraph();
                content.Push(p);
              }
              const useBlock = paraBlock && paraBlock.type === 'paragraph' && paraBlock.runs && paraBlock.runs.length >= 0;
              if (useBlock) {
                // 富文本 runs（含 del/ins → revQueue 修订）写入单元格
                applyBlockToParagraph(p, paraBlock);
              } else {
                p.AddText(text || '');
              }
              // 显式重置段落格式：段前段后 0、单倍行距，避免继承/残留默认间距
              p.SetSpacingBefore(0);
              p.SetSpacingAfter(0);
              p.SetSpacingLine(240, 'auto');
            };
            // 取单元格内全部段落（apply_style 需覆盖多段单元格）
            const getCellParagraphs = (t: any, row: number, col: number): any[] => {
              const cell = t.GetCell(row, col);
              if (!cell) throw new Error(`单元格越界: R${row}-C${col}`);
              const content = cell.GetContent();
              const out: any[] = [];
              let cnt = 0;
              try { cnt = content.GetElementsCount(); } catch (e) { cnt = 0; }
              for (let k = 0; k < cnt; k++) {
                const p = content.GetElement(k);
                if (p && p.AddText && p.GetText) out.push(p);
              }
              if (out.length === 0) throw new Error('表格单元格内无段落');
              return out;
            };

            // 定位要在其中搜索文本的段落：表格单元格锚点（T1-R0 / T1-R0-C2）取其单元格内首个段落，其余取 §N 段落
            const getTargetParagraph = (cmd: any, r: any) => {
              if (r && r.type === 'cell') {
                const t = tables[r.index];
                if (!t) throw new Error(`表格锚点越界: T${r.index + 1}`);
                return getCellParagraphs(t, r.row, r.col)[0];
              }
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
              cap.SetJc('center');
              cap.SetFontSize(18); // 9pt
              cap.SetColor(Api.HexColor('808080'));
              cap.AddText(String(text || ''));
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
                if (run.break) { p.AddLineBreak(); continue; }
                if (run.math && run.math.latex) {
                  // 公式：插入唯一占位符，稍后在 flushMath 里用 Search+AddMathEquation 替换为真公式。
                  // 必须用 \u2063（隐形分隔符）把占位符隔离成独立 run：否则它会与相邻文字 run 合并，
                  // 之后 range.Delete/AddMathEquation 会误删整段相邻文字。\u2063 隔离 + 先 Delete 再插公式
                  // 是 del/ins 已验证可靠的组合。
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
                // 修订（del/ins）：文档先以「占位符(+删除文本)」进入，插入后再由 flushRevisions
                // 通过 Search + 位置区间转成真实 Word 修订（del=修订删除 / ins=修订插入）。
                // 注意：占位符需用不会被 cleanTextNode 折叠的不可见分隔符包裹。
                if (run.del) {
                  const seq = (revSeq++);
                  const ph = '\u2063DEL' + seq + '\u2063';
                  revQueue.push({ type: 'del', placeholder: ph, text: text });
                  const dr = Api.CreateRun();
                  if (run.bold) dr.SetBold(true);
                  if (run.italic) dr.SetItalic(true);
                  if (run.underline) dr.SetUnderline(true);
                  // 注意：不给 del run 手动加删除线（strike）—— 删除线由“修订删除”本身渲染；
                  // 若手动加，用户“拒绝删除”后文本仍会残留删除线。
                  if (run.code) dr.SetFontFamily('Courier New');
                  dr.AddText(ph + text);
                  p.AddElement(dr);
                  continue;
                }
                if (run.ins) {
                  // 仅插入占位符，真实文本由 flushRevisions 以「修订插入」方式写入占位符位置
                  const seq = (revSeq++);
                  const ph = '\u2063INS' + seq + '\u2063';
                  revQueue.push({ type: 'ins', placeholder: ph, text: text });
                  const ir = Api.CreateRun();
                  ir.AddText(ph);
                  p.AddElement(ir);
                  continue;
                }
                if (run.link && run.link.url) {
                  // 用 run 级 AddHyperlink，只把"这个 run"包装成链接：
                  // 段落级 p.AddHyperlink 会把整段已有内容都变成链接（多 run 段落里会整段可点）。
                  // 顺序：CreateRun -> AddText(显示文本) -> AddElement -> run.AddHyperlink(url, screenTip)。
                  try {
                    const lr = Api.CreateRun();
                    lr.AddText(text);
                    p.AddElement(lr);
                    lr.AddHyperlink(run.link.url, run.link.url);
                  } catch (e) {
                    p.AddText(text);
                  }
                  continue;
                }
                // 逐 run 独立构建（先设属性再加文本，与 OnlyOffice 官方示例一致）。
                // 若用连续 p.AddText 再加格式，前一个 run 的有效文本属性会泄漏到后续文本，
                // 导致"从加粗处到末尾全加粗"。CreateRun + AddElement 保证每个 run 独立。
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
            // 决定单个 block 实际套用的角色（HTML 标签语义：h1/h2/p …）。
            // 关键：cmd.style 只是整体提示，绝不能用它覆盖 Markdown 里每个块自身的结构。
            //   - 标题块 h1..h6  -> 始终用自身 level（hN），内容结构优先；
            //   - 段落块：
            //       * 整段内容只有一个纯段落、且调用方显式给了标题角色（H几/Title/Subtitle）
            //         时，才采用 cmd.style —— 支持“把一段纯文本变成标题”的经典场景；
            //       * 其余（多块富文本里的正文段落）一律用 'p'（继承最近段落样式 / Normal），
            //         避免被 cmd.style='H1' 之类的整体提示误设成标题。
            const resolveBlockRole = (b: any, role: any, blocks: any[]) => {
              if (b.type === 'heading') return 'h' + (b.level || 1);
              if (b.type !== 'paragraph') return undefined; // math/image/list/table 不走角色样式
              const r = String(role || '').toLowerCase();
              const solo = blocks.length === 1 && blocks[0].type === 'paragraph';
              if (solo && (/^h[1-9]$/.test(r) || r === 'title' || r === 'subtitle')) return role; // 原样 H1/H2…
              if (solo && (r === 'p' || r === 'normal')) return 'p';
              return 'p';
            };
            const buildBlocks = (blocks: any[], role?: string, referencePara?: any): any[] => {
              const out: any[] = [];
              // for...of 会生成沙箱中不存在的 helper，改用索引循环
              const bl = blocks || [];
              for (let bi = 0; bi < bl.length; bi++) {
                const b = bl[bi];
                if (!b) continue;
                const blockRole = resolveBlockRole(b, role, bl); // 逐块解析角色（HTML 标签语义）
                switch (b.type) {
                  case 'heading': {
                    const p = Api.CreateParagraph();
                    let inheritedProps = null;
                    if (blockRole) {
                      // 标题块始终用自身 level（hN），内容结构优先，不再被 cmd.style 整体覆盖
                      console.log('[buildBlocks.heading] 应用角色 =', blockRole);
                      inheritedProps = applyRoleStyle(p, blockRole, referencePara);
                    } else {
                      // 必须先 SetStyle 再 AddText：OnlyOffice 在创建 run 时会快照当时段落生效的字符属性，
                      // 若先加文本再设样式，已有 run 不会继承 Heading 样式的 rPr（加粗/字号/颜色）。
                      try {
                        const st = doc.GetStyle('Heading ' + (b.level || 1));
                        console.log('[buildBlocks.heading] 应用块级 Heading ' + (b.level || 1) + ' 样式，找到 =', !!st);
                        if (st) p.SetStyle(st);
                      } catch (e) {
                        p.SetBold(true);
                      }
                    }
                    addRuns(p, b.runs);
                    // P/继承分支返回的直接字符属性：run 创建后补一次（段落级 setter 只对已有 run 生效）
                    if (inheritedProps) applyStyle(p, null, inheritedProps);
                    out.push(p);
                    break;
                  }
                  case 'paragraph': {
                    const p = Api.CreateParagraph();
                    // 段落块先设样式再写文本（run 才能继承 rPr）。
                    // 多块富文本里的正文段落 blockRole='p'（继承最近段落 / Normal）；
                    // 仅“单段纯文本 + 显式标题角色”才会拿到 H1 等，让 cmd.style 生效。
                    let inheritedProps = null;
                    if (blockRole) {
                      console.log('[buildBlocks.paragraph] 应用角色 =', blockRole);
                      inheritedProps = applyRoleStyle(p, blockRole, referencePara);
                    }
                    if (b.align) p.SetJc(toJc(b.align));
                    addRuns(p, b.runs);
                    // P/继承分支返回的直接字符属性：run 创建后补一次（段落级 setter 只对已有 run 生效）
                    if (inheritedProps) applyStyle(p, null, inheritedProps);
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
                    // 图片段落：居中对齐
                    const p = Api.CreateParagraph();
                    p.SetJc('center');
                    p.AddDrawing(Api.CreateImage(b.src, pxEmu(imgSize(b.width, 600)), pxEmu(imgSize(b.height, 400))));
                    out.push(p);
                    // 题注：图片下方插入居中的 alt 文本段落（跳过 'none' 占位符与空文本）
                    if (b.caption && b.caption.trim() && b.caption !== 'none') {
                      out.push(createCaptionParagraph(b.caption));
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
                    // 每个单元格按 HTML 里的边框逐格设置（SetCellBorderTop/Bottom/Left/Right）。
                    // 三线表：表头格设上+下、末行格设下，数据行中间不加线 —— 精确实现"顶线+标题下线+底线"。
                    // 不能用 SetTableBorderInsideH（会画所有行之间）或表格样式 TablePr 统一设。
                    const all = header.concat(rows);
                    all.forEach((row: any, ri: number) => {
                      for (let ci = 0; ci < cols; ci++) {
                        const runs = row[ci] || [];
                        const st = (b.cellStyles && b.cellStyles[ri] && b.cellStyles[ri][ci]) || {};
                        const cell = table.GetCell(ri, ci);
                        cell.SetVerticalAlign('center');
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
                            apply('single');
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
                          if (st.margin.top != null) cell.SetCellMarginTop(st.margin.top * 20);
                          if (st.margin.bottom != null) cell.SetCellMarginBottom(st.margin.bottom * 20);
                          if (st.margin.left != null) cell.SetCellMarginLeft(st.margin.left * 20);
                          if (st.margin.right != null) cell.SetCellMarginRight(st.margin.right * 20);
                        }
                        // 底纹必须放在内边距之后设置：SetCellMargin* 会重写单元格属性（tcPr），
                        // 若先设底纹再设边距，边距会把已设的背景色清掉（导致表头/行底色消失）。
                        // 用 doc-insert 验证过的 SetBackgroundColor；单元格复用自带的默认段落为透明底，
                        // 底色能正常透出，无需再给段落单独着色。
                        if (st.bg && isHexColor(st.bg)) cell.SetBackgroundColor(Api.HexColor(st.bg));
                        const para = cell.GetContent().GetElement(0);
                        // 单元格文字设为单倍行距（240 = 单倍行距，line-240 单位），段前段后为 0
                        para.SetSpacingLine(240, 'auto');
                        para.SetSpacingBefore(0);
                        para.SetSpacingAfter(0);
                        // 代码块是单段落 + 行内换行（break run）：addRuns 会把 break 渲染为 AddLineBreak，
                        // 单倍行距 + 段前段后 0 下与"每行一个段落"视觉一致；且复用默认段落，无顶部空段落问题。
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
            // 把单个段落类 block 原地写入一个已有段落（用于 replace_text 的段落重建）。
            // 注意：RemoveAllElements 只清普通 run，段落里上一轮遗留的修订标记（w:del/w:ins）
            // 不会一并清掉。因此不能依赖“先 accept 掉段落既有修订”来保证幂等——公开 API 里
            // 只有文档级 doc.AcceptAllRevisionChanges()（会波及全文档，危险），ApiParagraph /
            // ApiRange 都没有段落级接受修订的方法。本函数不在此处动修订，改为在 flushRevisions
            // 里用「占位符+真实文本」整体精确搜索来删除，确保不命中残留的旧修订文本。
            const applyBlockToParagraph = (p: any, b: any) => {
              p.RemoveAllElements();
              if (!b) { p.AddText(''); return; }
              if (b.type === 'heading') {
                // 先 SetStyle 再 AddText（理由同上：run 需继承样式的 rPr）
                try {
                  const st = doc.GetStyle('Heading ' + (b.level || 1));
                  if (st) p.SetStyle(st);
                } catch (e) { p.SetBold(true); }
                addRuns(p, b.runs);
              } else if (b.type === 'math') {
                const seq = (mathSeq++);
                const ph = '\u2063MATH' + seq + '\u2063';
                mathQueue.push({ placeholder: ph, latex: b.latex || '' });
                p.AddText(ph);
              } else if (b.type === 'image') {
                p.SetJc('center');
                p.AddDrawing(Api.CreateImage(b.src, pxEmu(imgSize(b.width, 600)), pxEmu(imgSize(b.height, 400))));
              } else {
                if (b.align) p.SetJc(toJc(b.align));
                addRuns(p, b.runs || []);
              }
            };
            // 把收集到的公式占位符替换为真公式（doc.AddMathEquation 在光标处插入）。
            // 必须在所有元素插入文档之后执行，占位符才能被 doc.Search 找到。
            const flushMath = () => {
              if (!mathQueue || mathQueue.length === 0) return;
              // 倒序处理：每插入一个公式都会改动文档（占位符删除+公式插入），会使后面尚未处理的
              // 占位符位置偏移，导致 Search 返回范围不准而删错/漏删。从最后一个公式往前处理时，
              // 未处理的占位符都在更前面的位置、不会因后面的插入而偏移，Search 结果保持稳定。
              for (let qi = mathQueue.length - 1; qi >= 0; qi--) {
                const item = mathQueue[qi];
                try {
                  const ranges = doc.Search(item.placeholder);
                  const range = ranges && ranges[0];
                  if (!range) continue;
                  // 关键：AddMathEquation 内部 RemoveBeforePaste 会删除选中内容，且占位符若与相邻
                  // 文字 run 合并会被误删整段。占位符已用 \u2063 隔离成独立 run，这里先 Select+Delete
                  // 精确删除占位符，再在光标处插入公式，避免公式触碰占位符而残留。
                  try { range.Select(); } catch (e) { /* 忽略 */ }
                  try { range.Delete(); } catch (e) { /* 忽略 */ }
                  try {
                    doc.AddMathEquation(item.latex, 'latex');
                  } catch (e) {
                    console.log('[flushMath] AddMathEquation 失败，已删除占位符，latex =', item.latex, e);
                  }
                  // 兜底：若占位符仍有残留，再清一次，避免泄漏。
                  try {
                    const leftover = doc.Search(item.placeholder);
                    if (leftover && leftover[0]) leftover[0].Delete();
                  } catch (e) { /* 忽略 */ }
                } catch (e) { /* 单个公式失败不影响整体 */ }
              }
            };

            const flushRevisions = () => {
              if (!revQueue || revQueue.length === 0) {
                console.log('[flushRevisions] revQueue 为空，跳过');
                return;
              }
              console.log('[flushRevisions] revQueue 数量 =', revQueue.length, JSON.stringify(revQueue));
              const setTrack = (on: boolean) => {
                try { doc.SetTrackRevisions(!!on); } catch (e) { /* 忽略 */ }
              };
              // 方案B：优先 SetTrackRevisions(true)——不改 userInfo，修订归属当前登录用户、用他自己的颜色。
              // 判断依据：Asc.scope.userName 来自 Asc.plugin.info.userName（当前编辑者）。
              // 拿不到当前用户时，退回 SetAssistantTrackRevisions（官方 AI 修订 API，可自动建 userInfo）。
              const userName = (((window as any).Asc && (window as any).Asc.scope && (window as any).Asc.scope.userName) || '').trim() || 'User';
              let assistantUsed = false;
              let trackNow = false;
              if (userName !== 'User') {
                try { setTrack(true); trackNow = doc.IsTrackRevisions(); } catch (e) { trackNow = false; }
              }
              if (!trackNow) {
                try { doc.SetAssistantTrackRevisions(true, userName); assistantUsed = true; trackNow = doc.IsTrackRevisions(); } catch (e) { /* 忽略 */ }
              }
              console.log('[flushRevisions] 开启后 IsTrackRevisions =', trackNow, '| assistantUsed =', assistantUsed, '| author =', userName);

              // 阶段一：track 保持开启，执行真正要记录为修订的操作（del 文本删除 / ins 文本插入）。
              for (let qi = 0; qi < revQueue.length; qi++) {
                const item = revQueue[qi];
                try {
                  if (item.type === 'del') {
                    // 用占位符（唯一）在文档中定位到目标段落
                    const ranges = doc.Search(item.placeholder);
                    console.log('[flushRevisions] del 占位符搜索 =', JSON.stringify(item.placeholder), '命中数 =', ranges ? ranges.length : 0);
                    const range = ranges && ranges[0];
                    if (!range) { console.log('[flushRevisions] del 未命中占位符，跳过'); continue; }
                    let para = null;
                    try { para = range.GetParagraph(0); } catch (e) { para = null; }
                    // 关键：用【段落自身的 Search】搜索「占位符 + 真实删除文本」的整体，精确命中
                    // 本轮紧邻占位符的那段文本。旧实现只搜 item.text（整段搜真实文本），会命中段落
                    // 里其它同名文本（包括上一轮残留的已删除文本），在 track 开启下对“已删除范围”
                    // 再 Delete 会错乱修订坐标并向上蔓延到相邻段落（表现为第 2 次删 §2、第 3 次删 §1）。
                    // 占位符与文本是同一次 AddText(ph + text) 写入同一 run，整体字符串在段内可精确命中。
                    let delRanges = null;
                    try { delRanges = para ? para.Search(item.placeholder + (item.text || ''), false) : null; } catch (e) { delRanges = null; }
                    console.log('[flushRevisions] del 段内整体搜索 =', JSON.stringify(item.placeholder + (item.text || '')), '命中数 =', delRanges ? delRanges.length : -1);
                    const delRange = delRanges && delRanges[0];
                    if (delRange) {
                      try { delRange.Delete(); console.log('[flushRevisions] del Delete 完成'); } catch (e) { console.log('[flushRevisions] del Delete 失败', e); }
                    } else {
                      // 兜底：整体搜索未命中（占位符与文本可能被拆分/合并），退回只搜真实文本。
                      try { delRanges = para ? para.Search(item.text || '', false) : null; } catch (e) { delRanges = null; }
                      const dRange = delRanges && delRanges[0];
                      if (dRange) {
                        try { dRange.Delete(); console.log('[flushRevisions] del 兜底 Delete 完成'); } catch (e) { console.log('[flushRevisions] del 兜底 Delete 失败', e); }
                      }
                    }
                  } else {
                    // 插入修订：用 range.AddText 把真实文本写入占位符位置（AddText 记录为修订插入）。
                    const ranges = doc.Search(item.placeholder);
                    console.log('[flushRevisions] ins 占位符搜索 =', JSON.stringify(item.placeholder), '命中数 =', ranges ? ranges.length : 0);
                    const range = ranges && ranges[0];
                    if (!range) { console.log('[flushRevisions] ins 未命中占位符，跳过'); continue; }
                    if (item.text) {
                      try { range.AddText(item.text); console.log('[flushRevisions] ins AddText 完成，text =', item.text); } catch (e) { console.log('[flushRevisions] ins AddText 失败', e); }
                    }
                  }
                } catch (e) { console.log('[flushRevisions] 阶段一单条处理异常', e); }
              }

              // 阶段二：关修订，删除所有占位符（不留痕迹，不产生多余修订）。
              try {
                if (assistantUsed) doc.SetAssistantTrackRevisions(false, userName);
                else setTrack(false);
              } catch (e) { setTrack(false); }
              for (let qi = 0; qi < revQueue.length; qi++) {
                const item = revQueue[qi];
                try {
                  const ph = doc.Search(item.placeholder);
                  if (ph && ph[0]) ph[0].Delete();
                } catch (e) { /* 忽略 */ }
              }
            };

            const executeInDoc = (cmd: any, r: any) => {
              console.log('[executeInDoc] 执行命令:', JSON.stringify(cmd), '锚点:', JSON.stringify(r));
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
                    // 与 insert_element 的 after 分支一致：统一用 AddElement 相对 p 之后插入，
                    // 保持顺序且表格也能定位。不能用 Select 定位 + InsertContent（Select 会全选首段、
                    // InsertContent 作用于选中内容，破坏首块公式/修订占位符的 run 隔离，见下方注释）。
                    // 也不能再用 for 循环里反复 InsertParagraph(el, false)——每个块的 prev 都被重置为 p，
                    // 每次 InsertParagraph(el,false) 都紧贴 p 之后插入并挤压已插入的段落，导致块与块之间倒序。
                    const rest: any[] = [];
                    // 图片题注：首块是带 alt 题注的图片时，紧随图片下方插入居中题注段落
                    // （跳过 'none' 占位符与空文本）
                    if (first.type === 'image' && first.caption && first.caption.trim() && first.caption !== 'none') {
                      rest.push(createCaptionParagraph(first.caption));
                    }
                    for (let i = 1; i < blocks.length; i++) {
                      const els = buildBlocks([blocks[i]]);
                      if (els && els.length) {
                        for (let k = 0; k < els.length; k++) rest.push(els[k]);
                      }
                    }
                    if (rest.length) {
                      // 不能用 p.Select()+InsertContent：Select 会全选首段，InsertContent 作用于选中内容，
                      // 会破坏首块公式占位符 \u2063MATH0\u2063 的 run 隔离，导致 flushMath 的 Search 匹配不到、
                      // 首个公式无法替换（表现为遗留字面 "MATH0⁣..."）。改用 AddElement 相对 p 之后插入，
                      // 不触碰 p 的 run；与 insert_element 的 after 分支同一套可靠定位，顺序正确、表格也能定位。
                      insertRelativeToBlock(p, rest, 'after');
                    }
                  } else {
                    // 表格/列表等非段落首块：整体构建全部元素，Select 定位到 p 后整体插入
                    // （顺序一致、表格也能定位），再删除原 p 腾出位置。
                    const els = buildBlocks(blocks);
                    if (!els || els.length === 0) {
                      console.warn('[replace_text] buildBlocks 返回空元素，可能表格创建失败:', (blocks || []).map((b: any) => b && b.type));
                    }
                    if (els && els.length) {
                      p.Select();
                      doc.InsertContent(els);
                    }
                    p.Delete();
                  }
                  break;
                }
                case 'add_comment': {
                  // 在目标范围内搜索指定文本，命中后给该 Range 添加批注（而非全局搜索）。
                  // 支持三类锚点：
                  //   §N 段落：在该段落内搜索；
                  //   Tn-Rx-Cy 单元格：在该单元格内全部段落搜索（文本可能在第 2 段及以后）；
                  //   Tn-Rx 行：在该行所有单元格的全部段落内搜索（兼容文档地图的 Tn-Rx 锚点格式）。
                  let paraList: any[] = [];
                  if (r && r.type === 'cell') {
                    const t = tables[r.index];
                    if (!t) throw new Error(`表格锚点越界: T${r.index + 1}`);
                    paraList = getCellParagraphs(t, r.row, r.col);
                  } else if (r && r.type === 'row') {
                    const t = tables[r.index];
                    if (!t) throw new Error(`表格锚点越界: T${r.index + 1}`);
                    let colCount = 0;
                    try { colCount = t.GetColumnsCount(); } catch (e) { colCount = 0; }
                    for (let ci = 0; ci < colCount; ci++) {
                      try { paraList = paraList.concat(getCellParagraphs(t, r.row, ci)); } catch (e) { /* 单个单元格失败跳过 */ }
                    }
                  } else {
                    const p = getTargetParagraph(cmd, r);
                    if (!p) throw new Error('未找到目标段落');
                    paraList = [p];
                  }
                  let commented = false;
                  for (let pi = 0; pi < paraList.length; pi++) {
                    let ranges: any = null;
                    try { ranges = paraList[pi].Search(cmd.text || '', false); } catch (e) { ranges = null; }
                    if (ranges && ranges[0]) {
                      ranges[0].AddComment(cmd.comment || '', Asc.scope.userName);
                      commented = true;
                      break;
                    }
                  }
                  if (!commented) throw new Error(`未在目标中找到文本: ${cmd.text}`);
                  break;
                }
                case 'insert_element': {
                  console.log('[insert_element] cmd =', JSON.stringify(cmd), 'r =', JSON.stringify(r));
                  const blocks = cmd.htmlBlocks;
                  console.log('[insert_element] blocks =', JSON.stringify(blocks));
                  // 光标锚点（无锚点 / §c）：在光标当前位置插入。
                  // 用 doc.InsertContent 直接在光标处插入 —— 这是"在光标位置插入"的对口 API：
                  //   - 光标在段落中间：在光标处切分段落，插入内容落在光标之后（光标前文字 -> 插入内容 -> 光标后文字）
                  //   - 光标在空段落：正常插入
                  //   - 有选区：默认替换选区（即 insertText 的 Replace 语义），无需再手动 RemoveSelectedContent
                  if (r && r.type === 'cursor') {
                    let els: any[];
                    if (blocks && blocks.length > 0) {
                      // 富文本计划：cmd.style 传入 buildBlocks，段落块 P 时继承光标所在段落的样式
                      const target = doc.GetCurrentParagraph();
                      els = buildBlocks(blocks, cmd.style, target);
                      if (!els || els.length === 0) {
                        console.warn('[insert_element.cursor] buildBlocks 返回空元素，可能表格创建失败:', (blocks || []).map((b: any) => b && b.type));
                        break;
                      }
                    } else {
                      // 纯文本兜底：先设样式再写文本（run 才能继承 rPr）
                      const np = Api.CreateParagraph();
                      const npProps = applyRoleStyle(np, cmd.style, doc.GetCurrentParagraph());
                      np.AddText(cmd.text || '');
                      if (npProps) applyStyle(np, null, npProps);
                      els = [np];
                    }
                    try {
                      doc.InsertContent(els);
                    } catch (e: any) {
                      throw new Error('光标处插入失败: ' + ((e && e.message) || String(e)));
                    }
                    // 把光标移动到新插入内容的末尾段落（供后续继续在它之后追加；InsertContent 已把 els 插入文档）
                    if (els && els.length) {
                      const last = els[els.length - 1];
                      try { if (last && typeof last.Select === 'function') last.Select(); } catch (e) { /* 忽略 */ }
                    }
                    break;
                  }
                  // 表格锚点：把元素插入到表格前/后（getParagraph 只支持段落锚点，表格需走 AddElement 相对插入）
                  if (r && (r.type === 'table' || r.type === 'row')) {
                    const t = tables[r.index];
                    if (!t) throw new Error(`表格锚点越界: T${r.index + 1}`);
                    let els: any[];
                    if (blocks && blocks.length > 0) {
                      // 表格场景无“最近段落”，P 退化为 Normal（cmd.style 传给 buildBlocks 生效）
                      els = buildBlocks(blocks, cmd.style, null);
                      if (!els || els.length === 0) {
                        console.warn('[insert_element] buildBlocks 返回空元素，可能表格创建失败:', (blocks || []).map((b: any) => b && b.type));
                      }
                    } else {
                      const np = Api.CreateParagraph();
                      // 先设样式再写文本（run 才能继承 rPr）
                      const npProps = applyRoleStyle(np, cmd.style, null);
                      np.AddText(cmd.text || '');
                      if (npProps) applyStyle(np, null, npProps);
                      els = [np];
                    }
                    if (els && els.length) {
                      insertRelativeToBlock(t, els, cmd.position === 'before' ? 'before' : 'after');
                    }
                    break;
                  }
                  const target = getParagraph(r);
                  // console.log(blocks);
                  if (blocks && blocks.length > 0) {
                    // 富文本计划：构建为段落/表格元素插入；cmd.style 传入 buildBlocks，
                    // 在每个段落/标题块写文本前应用（H几→标题样式 / P→继承 target 样式）。
                    const els = buildBlocks(blocks, cmd.style, target);
                    if (!els || els.length === 0) {
                      console.warn('[insert_element] buildBlocks 返回空元素，可能表格创建失败:', (blocks || []).map((b: any) => b && b.type));
                    }
                    if (r && r.type === 'start') {
                      // §0=文档开头：直接插到文档最前，避免把插入内容排到首个（可能为空）段落之后
                      insertAtStart(els);
                    } else if (target) {
                      // 目标为段落：统一用 insertRelativeToBlock 按块索引相对插入 target 前/后。
                      // 不再依赖光标定位：target.Select() 会【全选整段】导致 InsertContent 替换内容，
                      // MoveCursorToEnd() 为付费版 API；段落与表格统一由 doc.AddElement 插入，
                      // 索引递增保证顺序正确、不倒序。
                      insertRelativeToBlock(target, els, cmd.position === 'before' ? 'before' : 'after');
                    } else {
                      doc.InsertContent(els);
                    }
                    break;
                  }
                  const np = Api.CreateParagraph();
                  // 先设样式再写文本（run 才能继承 rPr）：H几→标题样式 / P→继承 target 样式
                  const npProps = applyRoleStyle(np, cmd.style, target);
                  np.AddText(cmd.text || '');
                  // P/继承分支返回的直接字符属性：文本已写入，补一次让段落级 setter 作用于已有 run
                  if (npProps) applyStyle(np, null, npProps);
                  // 纯文本兜底：与富文本路径一致，统一用 insertRelativeToBlock 相对 target 插入
                  if (r && r.type === 'start') {
                    insertAtStart([np]);
                  } else if (target) {
                    insertRelativeToBlock(target, [np], cmd.position === 'before' ? 'before' : 'after');
                  } else {
                    doc.InsertContent([np]);
                  }
                  break;
                }
                case 'delete': {
                  const p = getParagraph(r);
                  if (p) p.Delete();
                  break;
                }
                case 'replace_cell': {
                  // 旧写法：锚点 T1-R0（+ cmd.col），从锚点提取行号，无 -Rx 时默认第 0 行；
                  // 新写法：T1-R0-C2，行列直接来自解析结果（resolveAnchor 已校验数字）。
                  // Tn-Rx 行锚点（r.type==='row'）沿用旧语义：行取 r.row，列取 cmd.col（默认 0）。
                  const t = getTable(r);
                  let row: number, col: number;
                  if (r && r.type === 'cell') {
                    row = r.row; col = r.col;
                  } else if (r && r.type === 'row') {
                    row = r.row; col = cmd.col || 0;
                  } else {
                    const rowMatch = cmd.anchor.match(/^T\d+-R(\d+)/);
                    row = rowMatch ? parseInt(rowMatch[1], 10) : 0;
                    col = cmd.col || 0;
                  }
                  replaceCell(t, row, col, cmd.new_text, cmd.htmlBlocks && cmd.htmlBlocks[0]);
                  break;
                }
                case 'apply_style': {
                  // 单元格锚点（T1-R0-C2）：对该单元格内所有段落应用样式；
                  // 其余（§N / §0 / §c）沿用段落锚点定位。
                  if (r && r.type === 'cell') {
                    const t = tables[r.index];
                    if (!t) throw new Error(`表格锚点越界: T${r.index + 1}`);
                    const cellParas = getCellParagraphs(t, r.row, r.col);
                    for (let pi = 0; pi < cellParas.length; pi++) {
                      applyStyle(cellParas[pi], cmd.role, cmd.props);
                    }
                  } else {
                    applyStyle(getParagraph(r), cmd.role, cmd.props);
                  }
                  break;
                }
                case 'get_style': {
                  // 读取段落“生效样式”：复用 readEffectiveParagraphStyle（样式层 + 直接层合并）。
                  // 关键：ONLYOFFICE 格式化分两层独立存储——命名字样式的基线属性在
                  // style.GetParaPr()/style.GetTextPr()，段落/run 上的覆盖在 p.GetParaPr()/p.GetTextPr()。
                  // 单独读任一层都会“缺值”，必须两层都读并按【直接层优先、缺失回退到样式层】合并。
                  console.log('[get_style] start', { anchor: cmd.anchor, type: r && r.type, index: r && r.index });
                  cmd.style = undefined;
                  const p = getTargetParagraph(cmd, r);
                  if (!p) {
                    console.log('[get_style] paragraph not found');
                    break;
                  }
                  const cfg = readEffectiveParagraphStyle(p);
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
                  // 表格单元格锚点：旧写法 T1-R0 + cmd.col，或新写法 T1-R0-C2（resolveAnchor 已解析出行列）。
                  // ApiTableCell 没有 Select 方法，需选中单元格内第一个段落以把光标定位到该单元格。
                  if (r && (r.type === 'table' || r.type === 'row' || r.type === 'cell')) {
                    try {
                      const t = tables[r.index];
                      if (!t) throw new Error(`表格锚点越界: T${r.index + 1}`);
                      let row: number, col: number;
                      if (r.type === 'cell') {
                        row = r.row; col = r.col;
                      } else if (r.type === 'row') {
                        row = r.row; col = cmd.col != null ? cmd.col : 0;
                      } else {
                        const rowMatch = cmd.anchor.match(/^T\d+-R(\d+)$/);
                        row = rowMatch ? parseInt(rowMatch[1], 10) : 0;
                        col = cmd.col != null ? cmd.col : 0;
                      }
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
            // 修订（del/ins）占位符收集：元素插入文档后由 flushRevisions 转成真实修订
            const revQueue: { type: 'del' | 'ins'; placeholder: string; text: string }[] = [];
            let revSeq = 0;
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
              const anchors = (item.resolvedList || []).filter(Boolean);
              if (anchors.length === 0) {
                flags.push(0);
                reasons.push('锚点非法');
              } else {
                let ok = true;
                let errMsg = '';
                for (let ai = 0; ai < anchors.length; ai++) {
                  try {
                    executeInDoc(item.cmd, anchors[ai]);
                  } catch (e: any) {
                    ok = false;
                    errMsg = (e && e.message) || String(e);
                    break;
                  }
                }
                flags.push(ok ? 1 : 0);
                reasons.push(ok ? '' : errMsg);
              }
              styles.push(item.cmd.action === 'get_style' ? item.cmd.style : undefined);
              bookmarkMeta.push(
                item.cmd.action === 'ensure_bookmark'
                  ? { name: item.cmd.bookmarkName, existed: !!item.cmd.existed }
                  : undefined
              );
            });
            // 末尾游标锚点：仅公式场景需要（flushMath 里 doc.AddMathEquation 会把焦点停在首个公式处）。
            // 纯 del/ins 修订场景【不再】建锚点——旧实现用 doc.InsertContent 在“当前光标”处插入锚点
            // 段落，当用户鼠标位于其它段落时锚点会被插到光标所在段落，随后
            // doc.Search(cursorAnchor).GetParagraph(0).Delete() 会误删光标所在段落的内容
            // （表现为重复 replace_text 后删除相邻段落的字符、且逐段上移）。del/ins 时 cursor 保持
            // 在用户位置，不触碰任何其它段落。
            const cursorAnchor = '\u2063CURSOREND\u2063';
            const needCursorAnchor = mathQueue.length > 0;
            if (needCursorAnchor) {
              try {
                // 用 doc.AddParagraph()（追加到文档末尾）而非 doc.InsertContent（插入到当前光标处）：
                // 保证锚点插入位置与光标无关，删除锚点时绝不会波及用户光标所在的段落。
                const mp = doc.AddParagraph();
                try { mp.AddText(cursorAnchor); } catch (e) { /* 忽略 */ }
              } catch (e) { /* 忽略 */ }
            }
            // 所有元素已插入文档，把公式占位符替换为真公式
            flushRevisions();
            flushMath();
            // 删除游标锚点段落，焦点停在插入内容末尾
            if (needCursorAnchor) {
              try {
                const mr = doc.Search(cursorAnchor);
                if (mr && mr[0]) {
                  const mp = mr[0].GetParagraph(0);
                  if (mp) {
                    try { mp.Select(); } catch (e) { /* 忽略 */ }
                    try { mp.Delete(); } catch (e) { /* 忽略 */ }
                  }
                }
              } catch (e) { /* 忽略 */ }
            }
          return JSON.stringify([flags, reasons, styles, bookmarkMeta]);
    }, false, true);
    const parsed = JSON.parse(raw) || [[], [], [], []];
    const flags: number[] = parsed[0] || [];
    const reasons: string[] = parsed[1] || [];
    const styles: any[] = parsed[2] || [];
    const bookmarkMeta: any[] = parsed[3] || [];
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
      if (!item.resolvedList || item.resolvedList.length === 0) throw new Error('锚点非法');
      for (let ai = 0; ai < item.resolvedList.length; ai++) {
        await executeOutDoc(item.cmd, item.resolvedList[ai]);
      }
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

  // 4. 清洗返回结果：cmd.htmlBlocks 里的图片 src 是 base64 data URI（proxyImages
  //    阶段转换的，文档插入需要），但这些 cmd 会作为工具结果回传给 LLM。一条图片
  //    指令的 base64 可达数 MB，会把模型上下文直接打爆（400 max context length）。
  //    这里只清洗【返回副本】，执行用的原对象不受影响（执行已完成）。
  const sanitizeHtmlBlocks = (blocks: any[]) => {
    if (!Array.isArray(blocks)) return blocks;
    return blocks.map((b: any) => {
      if (!b || typeof b !== 'object') return b;
      const clone: any = { ...b };
      if (typeof clone.src === 'string' && /^data:image\/[a-zA-Z+]+;base64,/i.test(clone.src)) {
        clone.src = `[image ${clone.width || '?'}x${clone.height || '?'} (base64 omitted)]`;
      }
      if (Array.isArray(clone.runs)) {
        clone.runs = clone.runs.map((r: any) => {
          if (r && r.image && typeof r.image.src === 'string' && /^data:image\/[a-zA-Z+]+;base64,/i.test(r.image.src)) {
            return {
              ...r,
              image: {
                ...r.image,
                src: `[image ${r.image.width || '?'}x${r.image.height || '?'} (base64 omitted)]`,
              },
            };
          }
          return r;
        });
      }
      if (Array.isArray(clone.items)) {
        clone.items = clone.items.map((it: any) =>
          it && Array.isArray(it.runs) ? { ...it, runs: sanitizeHtmlBlocks([{ runs: it.runs }])[0].runs } : it
        );
      }
      return clone;
    });
  };
  const sanitizeCommands = (list: IDocCommand[]) =>
    (list || []).map((cmd: any) => {
      if (cmd && Array.isArray(cmd.htmlBlocks)) {
        return { ...cmd, htmlBlocks: sanitizeHtmlBlocks(cmd.htmlBlocks) };
      }
      return cmd;
    });

  return {
    success: failed.length === 0,
    message: failed.length ? `${failed.length} 条指令执行失败` : '',
    applied: sanitizeCommands(applied),
    failed: failed.map((f) => ({ ...f, command: sanitizeCommands([f.command])[0] })),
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
