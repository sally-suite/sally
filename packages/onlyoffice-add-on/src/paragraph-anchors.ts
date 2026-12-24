/**
 * 段落锚点转换（基于正文顶层块 GetElementsCount/GetElement 与 GetAllTables 的同一来源）
 *
 * 背景：之前用 document.toJSON().content 来给 §N 编号，而执行端用
 * GetElementsCount()/GetElement()（顶层段落、不含表格内段落、不含页眉/页脚）来取段落对象，
 * 二者不对齐，导致锚点↔段落映射错位。
 *
 * 本模块统一约定：
 *   - §N 只对【顶层段落】计数（表格内段落不占用编号，与执行端 GetElementsCount()/GetElement()
 *     的顶层段落索引一一对应）；
 *   - Tn 单独对表格计数（n 从 1 开始，对应 GetAllTables()[n-1]）；
 *   - 通过 GetDocument 收集到的 blocks 是文档顺序，纯函数据此渲染锚点文本。
 *   - §N 与正文顶层段落数组（GetElementsCount()/GetElement() 遍历，不含表格内段落、不含页眉/页脚）
 *     的索引一一对应，供执行端/代码解释器按锚点取段。
 *
 * 本文件只包含【纯函数】渲染逻辑（不依赖编辑器上下文），
 * 便于单测与复用。编辑器上下文的数据收集见 doc-read.ts / ooxml-executor.ts。
 */

/** 图片占位标记（与 ooxml-converter 的 imageMode='skip' 行为一致） */
const IMG_MARK = '[IMG:placeholder]';

/** 数字转字母序列（1->a, 26->z, 27->aa），upperCase 时大写 */
function numberToLetters(num: number, upperCase: boolean): string {
  let result = '';
  let n = num;
  while (n > 0) {
    n--;
    result = String.fromCharCode((upperCase ? 65 : 97) + (n % 26)) + result;
    n = Math.floor(n / 26);
  }
  return result;
}

/** 数字转罗马数字（支持 1-3999） */
function numberToRoman(num: number): string {
  const values = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1];
  const symbols = ['M', 'CM', 'D', 'CD', 'C', 'XC', 'L', 'XL', 'X', 'IX', 'V', 'IV', 'I'];
  let result = '';
  let n = num;
  for (let i = 0; i < values.length; i++) {
    while (n >= values[i]) {
      result += symbols[i];
      n -= values[i];
    }
  }
  return result;
}

/** 按 numFmt 格式化列表序号 */
function formatListNumber(num: number, numFmt: string): string {
  switch (numFmt) {
    case 'decimal': return String(num);
    case 'lowerLetter': return numberToLetters(num, false);
    case 'upperLetter': return numberToLetters(num, true);
    case 'lowerRoman': return numberToRoman(num).toLowerCase();
    case 'upperRoman': return numberToRoman(num);
    default: return String(num);
  }
}

/**
 * 解析段落 numPr 对应的列表格式。
 * 通过 numbering.num[numId].abstractNumId → numbering.abstractNum[id].lvl[ilvl].numFmt
 * 判断是编号列表(LN)还是项目符号(LB)。非列表段落返回 null。
 */
function resolveList(
  numPr: any,
  numbering: any
): { tag: 'LB' | 'LN'; numFmt: string } | null {
  if (!numPr || numPr.numId == null) return null;
  const numId = String(numPr.numId);
  const ilvl = numPr.ilvl != null ? String(numPr.ilvl) : '0';
  const numInst = numbering && numbering.num ? numbering.num[numId] : null;
  const absId = numInst && numInst.abstractNumId != null ? String(numInst.abstractNumId) : numId;
  const abs = numbering && numbering.abstractNum ? numbering.abstractNum[absId] : null;
  const lvls = abs && Array.isArray(abs.lvl) ? abs.lvl : [];
  const lvl = lvls.find((l: any) => String(l.ilvl) === ilvl) || lvls[0];
  const numFmt = (lvl && lvl.numFmt && lvl.numFmt.val) || 'decimal';
  const tag = numFmt === 'bullet' || numFmt === 'none' || numFmt === '' ? 'LB' : 'LN';
  return { tag, numFmt };
}

/**
 * 根据段落样式（pStyle → styles[id].name / outlineLvl）解析锚点标签。
 * 标题优先，其次列表，默认正文 P。
 */
function resolveStyleTag(
  styleId: string | undefined,
  styles: any,
  list: { tag: 'LB' | 'LN' } | null
): string {
  const style = styleId ? styles[styleId] : undefined;
  const name = (style && style.name) || '';
  const h = name.match(/^heading\s*([1-9])$/i) || name.match(/^标题\s*([1-9])$/);
  if (h) return 'H' + h[1];
  if (/^title$/i.test(name) || name === '标题') return 'Title';
  if (/^subtitle$/i.test(name) || name === '副标题') return 'Subtitle';
  const lvl = style && style.pPr && typeof style.pPr.outlineLvl === 'number'
    ? style.pPr.outlineLvl
    : -1;
  if (lvl >= 0 && lvl <= 8) return 'H' + (lvl + 1);
  if (list) return list.tag;
  return 'P';
}

/**
 * 图片渲染上下文：includeImages=true 提取图片后，token → 项目文件夹路径 的映射，
 * 以及 imageN 全局编号计数。
 */
export interface ImageRenderCtx {
    pathMap: Map<string, string>;
    counter: { n: number };
}

/**
 * 解析 paraDrawing 的图片引用：
 * - 有 graphic.blipFill.rasterImageId 时，优先在 ctx.pathMap 里查 token
 *   （doc-read 在 callCommand 里把 base64 替换成的 __ONLY_IMG_TOKEN_n__ 短 token），
 *   命中则输出 `![imageN](路径)`；
 * - 未提取（ctx 为空）或查不到路径时，回退 IMG_MARK 占位标记
 *   （与 ooxml-converter 的 imageMode='skip' 行为一致，不携带图片数据）。
 */
function resolveImageMark(paraDrawing: any, ctx: ImageRenderCtx | null): string {
    const rasterImageId = paraDrawing
        && paraDrawing.graphic
        && paraDrawing.graphic.blipFill
        && paraDrawing.graphic.blipFill.rasterImageId;
    if (!rasterImageId) return '';
    const path = ctx && ctx.pathMap.get(String(rasterImageId));
    if (path) {
        ctx.counter.n += 1;
        return `![image${ctx.counter.n}](${path})`;
    }
    return IMG_MARK;
}

/* ── 数学表达式渲染（mathRun / fraction / nary / supScript / ... ） ── */

/** 码点 → 字符：兼容补充平面（如数学斜体字母 U+1D7xx 等），
 *  避免 String.fromCharCode 截断成私有区乱码。 */
function toChar(code: number): string {
  if (code <= 0xffff) return String.fromCharCode(code);
  if (String.fromCodePoint) {
    return String.fromCodePoint(code);
  }
  // 兜底：手写 UTF-16 代理对
  const offset = code - 0x10000;
  return String.fromCharCode(0xd800 + (offset >> 10), 0xdc00 + (offset & 0x3ff));
}

function renderMathElement(n: any): string {
  if (!n || typeof n !== 'object') return '';
  switch (n.type) {
    case 'mathTxt':
      // 11034 (⬚) 是 Word 对空白内容的占位符，这里抑制输出，避免公式里出现 ⬚ 乱码。
      return typeof n.value === 'number' && n.value !== 11034 ? toChar(n.value) : '';
    case 'mathRun': {
      let out = '';
      for (const child of n.content || []) {
        if (child && typeof child === 'object') out += renderMathElement(child);
        else if (typeof child === 'string') out += child;
      }
      return out;
    }
    case 'fraction': {
      const num = renderMathContent(n.num && n.num.content);
      const den = renderMathContent(n.den && n.den.content);
      return `\\frac{${num}}{${den}}`;
    }
    case 'nary': {
      const chr = n.naryPr && n.naryPr.chr ? toChar(n.naryPr.chr) : 'Σ';
      const sub = renderMathContent(n.sub).trim();
      const sup = renderMathContent(n.sup).trim();
      const e = renderMathContent(n.e).trim();
      return `${chr}${sub ? `_{${sub}}` : ''}${sup ? `^{${sup}}` : ''} ${e}`.trim();
    }
    case 'supScript':
    case 'superScript':
    case 'subScript': {
      const e = renderMathContent(n.e).trim();
      // ONLYOFFICE 模型里脚本字段/类型名不统一（superScript 用 sup，supScript/subScript 用 sub），
      // 一律以字段为准：有 sup 视为上标 ^…，否则取 sub 视为下标 _…。
      if (n.sup && n.sup.content) {
        const s = renderMathContent(n.sup.content).trim();
        return `${e}^{${s}}`;
      }
      const s = renderMathContent(n.sub && n.sub.content).trim();
      return s ? `${e}_{${s}}` : e;
    }
    case 'subSupScript': {
      // 上下标合体（如 C_n^k）。与 supScript 不同，subSupScript 的 sup/sub 直接是节点数组。
      const e = renderMathContent(n.e).trim();
      const sub = renderMathContent(n.sub).trim();
      const sup = renderMathContent(n.sup).trim();
      let out = e;
      if (sub) out += `_{${sub}}`;
      if (sup) out += `^{${sup}}`;
      return out;
    }
    case 'limUpp':
    case 'limLow': {
      // ONLYOFFICE 用 limUpp/limLow 表示“上/下限”结构：base(e) + 上下限(limit)。
      // 常见用法：均值的上横线（limit=‾）、收敛箭头（limit 为空占位符）、运算符上下限。
      const base = renderMathContent(n.e).trim();
      const limit = renderMathContent(n.limit).trim();
      if (!limit) return base;
      if (limit === '‾') return `\\overline{${base}}`;
      if (limit === '‗' || limit === '_' || limit === '‿') return `\\underline{${base}}`;
      return n.type === 'limUpp'
        ? `\\overset{${limit}}{${base}}`
        : `\\underset{${limit}}{${base}}`;
    }
    case 'mathFunc': {
      const name = renderMathContent(n.fName).trim();
      const arg = renderMathContent(n.e).trim();
      return `${name}(${arg})`;
    }
    case 'radical':
    case 'radSquare': {
      const e = renderMathContent(n.e).trim();
      // degHide 表示平方根（无开方次数），此时忽略隐藏的 deg 占位符。
      const degHide = !!(n.radPr && n.radPr.degHide);
      const deg = !degHide && n.deg ? renderMathContent(n.deg.content).trim() : '';
      return deg ? `\\sqrt[${deg}]{${e}}` : `\\sqrt{${e}}`;
    }
    case 'matrix': {
      // ONLYOFFICE 的 matrix：mr = 行数组，每行 = 单元格数组，每格 = 节点数组。
      // 列间用 & 分隔，行间用 \\ 分隔；外层括号由 delimiter 负责。
      const rows = Array.isArray(n.mr) ? n.mr : [];
      const parts = rows.map((row: any) => {
        const cells = Array.isArray(row) ? row : [];
        return cells.map((cell: any) => renderMathContent(cell)).join(' & ');
      });
      return `\\begin{matrix}${parts.join(' \\\\ ')}\\end{matrix}`;
    }
    case 'delimiter': {
      const e = renderMathContent(n.e).trim();
      // ONLYOFFICE 把 begChr/endChr 放在 dPr 里（个别场景也可能直接挂在节点上），二者都兼容。
      const pr = n.dPr || {};
      const begChr = pr.begChr != null ? pr.begChr : n.begChr;
      const endChr = pr.endChr != null ? pr.endChr : n.endChr;
      // begChr/endChr 为 -1 / 0 / 空 表示该侧无定界符，LaTeX 用 \left. / \right. 表示空定界符。
      const delimChar = (c: any): string => {
        if (c === -1 || c === 0 || c == null) return '';
        return typeof c === 'number' ? toChar(c) : String(c);
      };
      const beg = delimChar(begChr);
      const end = delimChar(endChr);
      // 定界符渲染为 \left…\right（自动伸缩），花括号需转义。
      const open = beg ? (beg === '{' ? '\\left\\{' : `\\left${beg}`) : '\\left.';
      const close = end ? (end === '}' ? '\\right\\}' : `\\right${end}`) : '\\right.';
      return `${open}${e}${close}`;
    }
    default:
      return renderMathContent(n.content);
  }
}

function renderMathContent(nodes: any[]): string {
  let out = '';
  for (const n of nodes || []) {
    if (Array.isArray(n)) {
      // 嵌套数组（如 delimiter.e 的 [[...]]）展平后递归渲染
      out += renderMathContent(n);
    } else if (n && typeof n === 'object') {
      out += renderMathElement(n);
    }
  }
  return out;
}



/* ── run / 段落内容渲染 ── */

/** 渲染单个 run（文本 + 行内格式标记 + 图片标记） */
function renderRun(run: any, ctx: ImageRenderCtx | null = null): { text: string; imageSrc: string; images: string[] } {
  let text = '';
  let imageSrc = '';
  const images: string[] = [];
  for (const child of run.content || []) {
    if (typeof child === 'string') {
      text += child;
    } else if (child && typeof child === 'object') {
      if (child.type === 'paraDrawing') {
        const mark = resolveImageMark(child, ctx);
        if (mark) {
          if (!imageSrc) imageSrc = mark;
          images.push(mark);
        }
      } else if (child.type === 'paraMath') {
        text += `\\(${renderMathContent(child.content)}\\)`;
      }
    }
  }
  const rPr = run.rPr;
  if (text && rPr) {
    if (rPr.b) text = ` **${text}** `;
    if (rPr.i) text = ` _${text}_ `;
    const u = rPr.u;
    if (u && u !== false && u !== 'none') text = `<u>${text}</u>`;
  }
  return { text, imageSrc, images };
}

/** 解析字段指令里的类型与书签名（REF <bookmark> \h 等） */
function parseFieldInstr(instr: string): { type: string; bookmark: string } | null {
  if (!instr) return null;
  const m = instr.trim().match(/^(REF|PAGEREF)\s+(\S+)/i);
  if (!m) return null;
  return { type: m[1].toUpperCase(), bookmark: m[2] };
}

/** 提取 run 的纯文本（含行内公式，不加粗体/斜体标记），用于字段显示文本 */
function extractPlainText(run: any): string {
  let s = '';
  for (const c of run.content || []) {
    if (typeof c === 'string') {
      s += c;
    } else if (c && typeof c === 'object' && c.type === 'paraMath') {
      s += `\\(${renderMathContent(c.content)}\\)`;
    }
  }
  return s;
}

/** 渲染段落 content（run / paraMath / bookmarkStart / 跨 run 字段 REF 等） */
function renderContent(blocks: any[], ctx: ImageRenderCtx | null = null): { text: string; hasImage: boolean; imageSrc: string; images: string[] } {
  let text = '';
  let hasImage = false;
  let imageSrc = '';
  const images: string[] = [];
  // 三段式字段状态（REF/PAGEREF 等跨多个 run：begin -> instr -> separate -> 显示文本 -> end）
  let fieldActive = false;
  let fieldInstr = '';
  let fieldDisplay = '';
  let fieldSeparated = false;

  for (const b of blocks || []) {
    if (!b || typeof b !== 'object') continue;
    if (b.type === 'run') {
      const hasFldChar = (b.content || []).some((c: any) => c && typeof c === 'object' && c.type === 'fldChar');
      if (hasFldChar) {
        // 字段控制 run：处理 begin/separate/end 与 instrText
        for (const child of b.content || []) {
          if (typeof child === 'string') {
            if (fieldActive && fieldSeparated) fieldDisplay += child;
            else if (!fieldActive) text += child; // 极少数 begin 前的文本
          } else if (child && typeof child === 'object') {
            if (child.type === 'fldChar') {
              const ft = child.fldCharType;
              if (ft === 'begin') {
                fieldActive = true; fieldInstr = ''; fieldDisplay = ''; fieldSeparated = false;
              } else if (ft === 'separate') {
                fieldSeparated = true; fieldDisplay = '';
              } else if (ft === 'end') {
                const parsed = fieldInstr ? parseFieldInstr(fieldInstr) : null;
                if (parsed) {
                  // REF/PAGEREF 统一输出 {TYPE:bookmark:"display"}
                  text += `{${parsed.type}:${parsed.bookmark}:"${fieldDisplay}"}`;
                } else {
                  // 非引用类字段：回退输出显示文本，保持原有行为
                  text += fieldDisplay;
                }
                fieldActive = false; fieldInstr = ''; fieldDisplay = ''; fieldSeparated = false;
              }
            } else if (child.type === 'instrText') {
              if (child.instr) fieldInstr += child.instr;
            } else if (child.type === 'paraDrawing') {
              const mark = resolveImageMark(child, ctx);
              if (mark) {
                hasImage = true;
                if (!imageSrc) imageSrc = mark;
                images.push(mark);
              }
            } else if (child.type === 'paraMath') {
              const m = `\\(${renderMathContent(child.content)}\\)`;
              if (fieldActive) fieldDisplay += m; else text += m;
            }
          }
        }
        continue;
      }
      // 普通 run
      if (fieldActive && fieldSeparated) {
        fieldDisplay += extractPlainText(b);
      } else {
        const r = renderRun(b, ctx);
        text += r.text;
        if (r.imageSrc) { hasImage = true; if (!imageSrc) imageSrc = r.imageSrc; }
        for (const m of r.images) images.push(m);
      }
    } else if (b.type === 'paraMath') {
      text += `\\(${renderMathContent(b.content)}\\)`;
    } else if (b.type === 'bookmarkStart' && b.name) {
      // 在 bookmarkStart 位置输出锚点标记（格式 {MARK:name:id}）；
      // bookmarkEnd 不输出，避免重复标记。
      const id = b.id != null ? b.id : '';
      text += `{MARK:${b.name}${id !== '' ? ':' + id : ''}}`;
    }
  }
  return { text, hasImage, imageSrc, images };
}

/** 提取表格单元格文本（多个段落用空格连接） */
function extractCellText(cell: any, ctx: ImageRenderCtx | null = null): string {
  const docContent = cell && cell.content;
  const paras = docContent && Array.isArray(docContent.content) ? docContent.content : [];
  const parts: string[] = [];
  for (const p of paras) {
    if (!p || typeof p !== 'object' || p.type !== 'paragraph') continue;
    const { text, images } = renderContent(p.content || [], ctx);
    const marks = images.filter((m) => m && m !== IMG_MARK);
    const t = (text.trim() + (marks.length ? ' ' + marks.join(' ') : '')).trim();
    if (t) parts.push(t);
  }
  return parts.join(' ') || ' ';
}

/** 渲染表格为锚点文本（tableDisplayIndex 即 Tn，从 1 开始） */
function renderTable(
  table: any,
  tableDisplayIndex: number,
  ctx: ImageRenderCtx | null = null
): string {
  const rows = (table.content || []).filter((r: any) => r && r.type === 'tblRow');
  if (rows.length === 0) return '';
  const colCount = rows.reduce((max: number, r: any) => {
    const n = (r.content || []).filter((c: any) => c && c.type === 'tblCell').length;
    return Math.max(max, n);
  }, 0);
  if (colCount === 0) return '';

  const lines: string[] = [`[T${tableDisplayIndex}:${rows.length}x${colCount}]`];
  rows.forEach((row: any, ri: number) => {
    const cells = (row.content || []).filter((c: any) => c && c.type === 'tblCell');
    const cellTexts = cells.map((c: any) => extractCellText(c, ctx));
    while (cellTexts.length < colCount) cellTexts.push(' ');
    const rowTag = ri === 0
      ? `[T${tableDisplayIndex}-R${ri}|H]`
      : `[T${tableDisplayIndex}-R${ri}]`;
    lines.push(`  ${rowTag} ${cellTexts.join(' | ')}`);
  });
  return lines.join('\n');
}


/** 转换过程的状态 */
interface WalkerState {
  styles: any;
  numbering: any;
  paraIndex: number;
  tableIndex: number;
  listCounter: number;
  lastListTag: string | null;
  imageCtx: ImageRenderCtx | null;
}

/** 渲染单个段落（含 §N 前缀、样式标签、列表序号） */
function renderParagraph(state: WalkerState, para: any, stableId?: string): string | null {
  const pPr = para.pPr || {};
  const list = resolveList(pPr.numPr, state.numbering);
  const tag = resolveStyleTag(pPr.pStyle, state.styles, list);
  const { text, hasImage, images } = renderContent(para.content || [], state.imageCtx);

  let finalTag = tag;
  if (list) {
    if (state.lastListTag === list.tag) {
      state.listCounter++;
    } else {
      state.listCounter = 1;
      state.lastListTag = list.tag;
    }
    finalTag = `${list.tag}|${formatListNumber(state.listCounter, list.numFmt)}`;
  } else {
    state.listCounter = 0;
    state.lastListTag = null;
  }

  const sid = stableId != null && String(stableId).trim() ? String(stableId).trim() : '';
  const idSeg = sid
      ? `§${state.paraIndex}|@${sid}|`
      : `§${state.paraIndex}|`;

  if (hasImage) {
    const marks = images.filter((m) => m && m !== IMG_MARK);
    if (marks.length > 0) {
      return `[${idSeg}IMG] ${marks.join(' ')}`;
    }
    return `[${idSeg}IMG:placeholder]`;
  }
  const trimmed = text.trim();
  if (!trimmed) return null;
  return `[${idSeg}${finalTag}] ${trimmed}`;
}


/** 文档顺序的锚点块：paragraph = 表格外段落；table = 表格（Tn = index + 1） */
export type AnchorBlock =
  | { kind: 'paragraph'; para: any; stableId?: string }
  | { kind: 'table'; table: any };

/**
 * 将文档顺序的 blocks 转换为 LLM 友好的锚点文本（纯函数）。
 *
 * 编号规则：
 *   - §N 只对【顶层段落】递增（空段落不输出行但占用编号）；表格内段落不参与 §N 计数，
 *     与执行端 GetElementsCount()/GetElement() 的顶层段落索引一一对应；
 *   - 表格作为 Tn 整体（n 从 1 开始，以 [T1-R0|H] 渲染），单元格段落通过 Tn-Rc 引用；
 *   - 表格出现时重置列表序号状态。
 */
export function convertBlocksToAnchoredText(
  styles: any,
  numbering: any,
  blocks: AnchorBlock[],
  options: { imagePathMap?: Map<string, string> } = {}
): string {
  if (!Array.isArray(blocks) || blocks.length === 0) return '';
  const imageCtx: ImageRenderCtx | null = options.imagePathMap
    ? { pathMap: options.imagePathMap, counter: { n: 0 } }
    : null;
  const state: WalkerState = {
    styles: styles || {},
    numbering: numbering || {},
    paraIndex: 0,
    tableIndex: 0,
    listCounter: 0,
    lastListTag: null,
    imageCtx,
  };
  const out: string[] = [];

  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue;
    if (block.kind === 'paragraph') {
      state.paraIndex++;
      const line = renderParagraph(state, block.para, block.stableId);
      if (line) out.push(line);
    } else if (block.kind === 'table') {
      const tableText = renderTable(block.table, state.tableIndex + 1, imageCtx);
      if (tableText) out.push(tableText);
      state.tableIndex++;
      // 表格内段落不参与 §N 计数：§N 只数顶层段落（与执行端 GetElementsCount()/GetElement()
      // 及 doc-read 的新编号一致）。表格作为 Tn 整体，单元格段落通过 Tn-Rc 引用。
      state.listCounter = 0;
      state.lastListTag = null;
    }
  }
  return out.join('\n');
}

