/**
 * 段落锚点转换（基于 GetAllParagraphs / GetAllTables 的同一来源）
 *
 * 背景：之前用 document.toJSON().content 来给 §N 编号，而执行端用
 * doc.GetAllParagraphs()（平铺列表、含表格内段落）来取段落对象，
 * 二者不对齐，导致锚点↔段落映射错位。
 *
 * 本模块统一约定（与 ooxml-converter 的 includeTableParagraphs=true 一致）：
 *   - §N 对【所有段落】计数，含表格内段落（表格内段落占用编号、但不单独输出 § 行）；
 *   - Tn 单独对表格计数（n 从 1 开始，对应 GetAllTables()[n-1]）；
 *   - 通过 GetDocument 收集到的 blocks 是文档顺序，纯函数据此渲染锚点文本。
 *   - §N 与 doc.GetAllParagraphs()（平铺、含表格内段落）的索引一一对应，供执行端/代码解释器按锚点取段。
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
 * 检测 paraDrawing 是否为图片（不再提取 base64 src）。
 * 参考 ooxml-converter：图片一律只输出占位标记，不携带图片数据。
 */
function getImageSrc(paraDrawing: any): string {
  const hasBlip = paraDrawing
    && paraDrawing.graphic
    && paraDrawing.graphic.blipFill;
  return hasBlip ? IMG_MARK : '';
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
      return typeof n.value === 'number' ? toChar(n.value) : '';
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
    case 'supScript': {
      const e = renderMathContent(n.e).trim();
      const sup = renderMathContent(n.sub && n.sub.content).trim();
      return `${e}^{${sup}}`;
    }
    case 'subScript': {
      const e = renderMathContent(n.e).trim();
      const sub = renderMathContent(n.sub && n.sub.content).trim();
      return `${e}_{${sub}}`;
    }
    case 'mathFunc': {
      const name = renderMathContent(n.fName).trim();
      const arg = renderMathContent(n.e).trim();
      return `${name}(${arg})`;
    }
    case 'radical': {
      const e = renderMathContent(n.e).trim();
      const deg = n.deg ? renderMathContent(n.deg.content).trim() : '';
      return deg ? `\\sqrt[${deg}]{${e}}` : `\\sqrt{${e}}`;
    }
    case 'delimiter': {
      const e = renderMathContent(n.e).trim();
      const beg = n.begChr ? toChar(n.begChr) : '';
      const end = n.endChr ? toChar(n.endChr) : '';
      return `${beg}${e}${end}`;
    }
    default:
      return renderMathContent(n.content);
  }
}

function renderMathContent(nodes: any[]): string {
  let out = '';
  for (const n of nodes || []) {
    if (n && typeof n === 'object') out += renderMathElement(n);
  }
  return out;
}



/* ── run / 段落内容渲染 ── */

/** 渲染单个 run（文本 + 行内格式标记 + 图片 src） */
function renderRun(run: any): { text: string; imageSrc: string } {
  let text = '';
  let imageSrc = '';
  for (const child of run.content || []) {
    if (typeof child === 'string') {
      text += child;
    } else if (child && typeof child === 'object') {
      if (child.type === 'paraDrawing') {
        if (!imageSrc) imageSrc = getImageSrc(child);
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
  return { text, imageSrc };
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
function renderContent(blocks: any[]): { text: string; hasImage: boolean; imageSrc: string } {
  let text = '';
  let hasImage = false;
  let imageSrc = '';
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
              const s = getImageSrc(child);
              if (s) { hasImage = true; if (!imageSrc) imageSrc = s; }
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
        const r = renderRun(b);
        text += r.text;
        if (r.imageSrc) { hasImage = true; if (!imageSrc) imageSrc = r.imageSrc; }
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
  return { text, hasImage, imageSrc };
}

/** 提取表格单元格文本（多个段落用空格连接） */
function extractCellText(cell: any): string {
  const docContent = cell && cell.content;
  const paras = docContent && Array.isArray(docContent.content) ? docContent.content : [];
  const parts: string[] = [];
  for (const p of paras) {
    if (!p || typeof p !== 'object' || p.type !== 'paragraph') continue;
    const { text } = renderContent(p.content || []);
    const t = text.trim();
    if (t) parts.push(t);
  }
  return parts.join(' ') || ' ';
}

/** 渲染表格为锚点文本（tableDisplayIndex 即 Tn，从 1 开始） */
function renderTable(
  table: any,
  tableDisplayIndex: number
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
    const cellTexts = cells.map((c: any) => extractCellText(c));
    while (cellTexts.length < colCount) cellTexts.push(' ');
    const rowTag = ri === 0
      ? `[T${tableDisplayIndex}-R${ri}|H]`
      : `[T${tableDisplayIndex}-R${ri}]`;
    lines.push(`  ${rowTag} ${cellTexts.join(' | ')}`);
  });
  return lines.join('\n');
}


/**
 * 统计表格内所有单元格的段落数。
 *
 * 用于 §N 偏移：与 ooxml-converter 的 includeTableParagraphs=true 一致——
 * 表格内段落参与 §N 计数（被编号占用，但不单独输出 § 行，表格仍以 [T1-R0|H] 渲染）。
 * 结构：table.content[]（tblRow）.content[]（tblCell）.content.content[]（paragraph），
 * 与 extractCellText 使用的结构一致。
 */
function countTableParagraphs(table: any): number {
  const rows = ((table && table.content) || []).filter((r: any) => r && r.type === 'tblRow');
  let count = 0;
  for (const row of rows) {
    const cells = ((row && row.content) || []).filter((c: any) => c && c.type === 'tblCell');
    for (const cell of cells) {
      const docContent = cell && cell.content;
      const paras = docContent && Array.isArray(docContent.content) ? docContent.content : [];
      count += paras.filter((p: any) => p && p.type === 'paragraph').length;
    }
  }
  return count;
}


/** 转换过程的状态 */
interface WalkerState {
  styles: any;
  numbering: any;
  paraIndex: number;
  tableIndex: number;
  listCounter: number;
  lastListTag: string | null;
}

/** 渲染单个段落（含 §N 前缀、样式标签、列表序号） */
function renderParagraph(state: WalkerState, para: any): string | null {
  const pPr = para.pPr || {};
  const list = resolveList(pPr.numPr, state.numbering);
  const tag = resolveStyleTag(pPr.pStyle, state.styles, list);
  const { text, hasImage } = renderContent(para.content || []);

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

  if (hasImage) {
    return `[§${state.paraIndex}|IMG:placeholder]`;
  }
  const trimmed = text.trim();
  if (!trimmed) return null;
  return `[§${state.paraIndex}|${finalTag}] ${trimmed}`;
}


/** 文档顺序的锚点块：paragraph = 表格外段落；table = 表格（Tn = index + 1） */
export type AnchorBlock =
  | { kind: 'paragraph'; para: any }
  | { kind: 'table'; table: any };

/**
 * 将文档顺序的 blocks 转换为 LLM 友好的锚点文本（纯函数）。
 *
 * 编号规则（与 ooxml-converter 的 includeTableParagraphs=true 一致）：
 *   - §N 对每个【段落】递增（含空段落与表格内段落，保证 §N 与平铺段落数组一一对应），
 *     空段落不输出行但占用编号；
 *   - 表格内段落占用 §N 编号但不单独输出 § 行（表格以 [T1-R0|H] 渲染）；
 *   - Tn 对每个表格递增（n 从 1 开始）；
 *   - 表格出现时重置列表序号状态。
 */
export function convertBlocksToAnchoredText(
  styles: any,
  numbering: any,
  blocks: AnchorBlock[]
): string {
  if (!Array.isArray(blocks) || blocks.length === 0) return '';
  const state: WalkerState = {
    styles: styles || {},
    numbering: numbering || {},
    paraIndex: 0,
    tableIndex: 0,
    listCounter: 0,
    lastListTag: null,
  };
  const out: string[] = [];

  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue;
    if (block.kind === 'paragraph') {
      state.paraIndex++;
      const line = renderParagraph(state, block.para);
      if (line) out.push(line);
    } else if (block.kind === 'table') {
      const tableText = renderTable(block.table, state.tableIndex + 1);
      if (tableText) out.push(tableText);
      state.tableIndex++;
      // 表格内段落参与 §N 偏移（与 ooxml-converter 的 includeTableParagraphs=true 一致）：
      // 表格内段落占用编号但不单独输出 § 行，保证表格后的 §N 与平铺段落数组（GetAllParagraphs）索引一一对应。
      state.paraIndex += countTableParagraphs(block.table);
      state.listCounter = 0;
      state.lastListTag = null;
    }
  }
  return out.join('\n');
}

