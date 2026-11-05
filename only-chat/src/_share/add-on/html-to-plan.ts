/**
 * HTML -> ONLYOFFICE 操作计划（插件侧，沙箱外执行）
 *
 * 把 `markToHtml` / `markToHtmlWithLatex` 产出的 HTML 解析成**可序列化**的块/run 计划，
 * 供 callCommand 内的执行器用 OnlyOffice `Api` 对象重建文档内容。
 *
 * 设计约束（对应 callCommand 的隔离沙箱）：
 *   1. 本文件运行在插件侧，可以使用 DOMParser / document 等浏览器能力；
 *   2. 产出必须是纯 JSON（无函数、无 OnlyOffice 对象），经 Asc.scope 传入命令函数；
 *   3. 命令函数内只用全局 Api + Asc.scope 机械执行。
 *
 * 支持的富内容：
 *   - 段落/标题（含行内粗/斜/下划线/删除线/代码/链接）
 *   - 公式：<math-inline data-latex> / <math-display data-latex>（保留 LaTeX）
 *   - 图片：<img>（块级单独成段，行内则在 run 内）
 *   - 列表：ul/ol（含嵌套层级）
 *   - 表格：table/thead/tbody/tr/td/th，并从内联 style 提取单元格/表头样式
 *   - 引用块、代码块
 */

// ───────────────────────── 类型（可序列化） ─────────────────────────

export interface RichRun {
  text?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  /** 修订模式删除：渲染为删除线，执行时转成 Word 的「修订删除」 */
  del?: boolean;
  /** 修订模式插入：执行时转成 Word 的「修订插入」 */
  ins?: boolean;
  code?: boolean;
  link?: { url: string; text: string };
  image?: { src: string; width?: number; height?: number; caption?: string };
  math?: { latex: string; display: boolean };
  break?: boolean;
}

export interface CellBorder {
  /** 边框宽度（ONLYOFFICE 单位：1/8 磅，如 1.5pt=12、0.75pt=6、3pt=24） */
  size?: number;
  /** 边框类型：single | double | dashed | dotted（CSS solid 已映射为 single） */
  type?: string;
  /** 边框颜色（十六进制，不带 #，如 000000） */
  color?: string;
}

export interface CellStyle {
  bg?: string;
  color?: string;
  bold?: boolean;
  align?: string;
  /** 单元格内边距（来自 td 的 padding，单位 pt） */
  margin?: {
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
  };
  borders?: {
    top?: CellBorder;
    bottom?: CellBorder;
    left?: CellBorder;
    right?: CellBorder;
  };
}

export type RichCell = RichRun[];          // 一个单元格 = 一段 runs
export type RichTableRow = RichCell[];     // 一行 = 单元格数组

export type RichBlock =
  | { type: 'paragraph'; runs: RichRun[]; align?: string }
  | { type: 'heading'; level: number; runs: RichRun[] }
  | { type: 'list'; ordered: boolean; items: { runs: RichRun[]; level: number }[] }
  | { type: 'table'; header: RichTableRow[]; rows: RichTableRow[]; cellStyles: CellStyle[][] }
  | { type: 'image'; src: string; width?: number; height?: number; caption?: string }
  | { type: 'math'; latex: string; display: boolean };

export interface HtmlPlan {
  blocks: RichBlock[];
}

// ───────────────────────── 工具 ─────────────────────────

type El = Element;

function getTag(el: El | null | undefined): string {
  return el ? (el.nodeName || el.tagName || '').toLowerCase() : '';
}

function isEl(node: Node | null): node is El {
  return !!node && node.nodeType === 1;
}

function childEls(el: El): El[] {
  const out: El[] = [];
  for (let i = 0; i < el.children.length; i++) out.push(el.children[i] as El);
  return out;
}

function ownChildNodes(el: El): Node[] {
  return Array.from(el.childNodes);
}

function attr(el: El, name: string): string | undefined {
  const v = el.getAttribute(name);
  return v === null ? undefined : v;
}

/** 取一个元素解析后的文本（跳过子元素标签，仅拼接文本节点） */
function textOf(node: Node): string {
  let s = '';
  for (const c of Array.from(node.childNodes)) {
    if (c.nodeType === 3) s += c.textContent || '';
    else if (isEl(c)) s += textOf(c);
  }
  return s;
}

function parseCss(style?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!style) return out;
  for (const decl of style.split(';')) {
    const idx = decl.indexOf(':');
    if (idx < 0) continue;
    const k = decl.slice(0, idx).trim().toLowerCase();
    const v = decl.slice(idx + 1).trim();
    if (k && v) out[k] = v;
  }
  return out;
}

/**
 * 把 CSS 颜色值归一化为 #RRGGBB 格式（供 ONLYOFFICE Api.HexColor 使用）。
 * - transparent / none / auto / 空 / 无法解析 → 返回 undefined（表示不显式设置该颜色）
 * - rgb(68, 114, 196) / rgba(r, g, b, a) → #4472c4
 * - #000 / #000000 / 常用命名色（black/white/...）→ #000000 等
 */
function cssToHex(v?: string): string | undefined {
  if (!v) return undefined;
  let s = v.trim().toLowerCase();
  if (s === 'transparent' || s === 'none' || s === 'auto') return undefined;

  // rgb() / rgba()：取出 r,g,b 三段（兼容逗号或空格/斜杠分隔）
  const rgb = s.match(/^rgba?\(\s*([\d.]+)[,\s/]+([\d.]+)[,\s/]+([\d.]+)/);
  if (rgb) {
    const to2 = (x: string) => {
      const n = Math.max(0, Math.min(255, Math.round(Number(x))));
      return n.toString(16).padStart(2, '0');
    };
    return '#' + to2(rgb[1]) + to2(rgb[2]) + to2(rgb[3]);
  }

  // 常用命名色最小集
  const named: Record<string, string> = {
    white: 'ffffff', black: '000000', red: 'ff0000', green: '008000',
    blue: '0000ff', yellow: 'ffff00', gray: '808080', grey: '808080',
    silver: 'c0c0c0', maroon: '800000', olive: '808000', lime: '00ff00',
    aqua: '00ffff', teal: '008080', navy: '000080', fuchsia: 'ff00ff',
    purple: '800080', orange: 'ffa500',
  };
  if (named[s]) s = named[s];

  s = s.replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(s)) return '#' + s.toLowerCase();
  if (/^[0-9a-f]{3}$/i.test(s)) {
    return '#' + s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  }
  return undefined;
}

/**
 * 解析"单元格内边距"简写为 ONLYOFFICE cell margin（pt）。
 * 取值来源是代码块 <td> 上的 data-cell-margin 属性（如 `4pt 6pt`），
 * 不使用 CSS padding —— 普通表格的 padding（多为 px）不应映射成 cell margin，避免改变其布局。
 * 支持 1-4 个值：一个=四边同值；两个=上下/左右；三个=上/左右/下；四个=上/右/下/左。
 * 无值或无法解析返回 undefined。
 */
function parsePaddingCss(v?: string): CellStyle['margin'] | undefined {
  if (!v) return undefined;
  const nums = v
    .split(/\s+/)
    .filter(Boolean)
    .map((s) => parseFloat(s))
    .filter((n) => isFinite(n));
  if (!nums.length) return undefined;
  const top = Math.max(0, nums[0]);
  const right = Math.max(0, nums[1] ?? nums[0]);
  const bottom = Math.max(0, nums[2] ?? nums[0]);
  const left = Math.max(0, nums[3] ?? nums[1] ?? nums[0]);
  return { top, bottom, left, right };
}

/**
 * 解析 CSS 边框（如 `3px double #000000`、`1.5px solid #000000`、`0.75px solid #000000`、`none`）。
 * 宽度按 mark.ts 的 borderCss 约定是 px（=磅数），转成 ONLYOFFICE 的 1/8 磅单位（px * 8）。
 * CSS solid -> ONLYOFFICE single；none/空 -> undefined（表示该侧无边框）。
 */
function parseBorderCss(v?: string): CellBorder | undefined {
  if (!v) return undefined;
  const s = v.trim().toLowerCase();
  if (!s || s === 'none' || s === '0' || s === 'initial' || s === 'medium') return undefined;
  const m = s.match(/^([\d.]+)px\s+(solid|double|dashed|dotted|inset|outset|groove|ridge|none)(?:\s+(#?[0-9a-fA-F]{3,8}))?/);
  if (!m) return undefined;
  const size = Math.round(parseFloat(m[1]) * 8);
  let type = m[2];
  if (type === 'solid') type = 'single';
  let color: string | undefined;
  if (m[3]) color = m[3].replace(/^#/, '').toLowerCase();
  return { size, type, color };
}

function isBoldCss(fw?: string): boolean {
  if (!fw) return false;
  const w = fw.trim().toLowerCase();
  return w === 'bold' || w === 'bolder' || w === '700' || w === '800' || w === '900';
}

/** 解析 img 元素为图片信息 */
function imgInfo(el: El): { src: string; width?: number; height?: number; caption?: string } {
  const src = attr(el, 'src') || '';
  let width: number | undefined;
  let height: number | undefined;
  const w = attr(el, 'width');
  const h = attr(el, 'height');
  if (w) { const n = parseFloat(w); if (isFinite(n)) width = n; }
  if (h) { const n = parseFloat(h); if (isFinite(n)) height = n; }
  // 只给了单边时，按 4:3 补齐另一边，避免执行端对缺失的一边退回 100px 把图拉成方块
  if (width && !height) height = Math.round(width * 3 / 4);
  if (height && !width) width = Math.round(height * 4 / 3);
  return { src, width, height, caption: attr(el, 'alt') };
}

/** 解析一个 math-inline/math-display 元素 */
function mathInfo(el: El): { latex: string; display: boolean } {
  const latex = attr(el, 'data-latex') || textOf(el) || '';
  const display = getTag(el) === 'math-display';
  return { latex, display };
}

// ───────────────────────── 行内 run 解析 ─────────────────────────

/**
 * 清理文本节点。
 * - 只处理含换行(\n)的文本——这些多来自 HTML 块边界（如列表项与嵌套 <ul> 之间）的空白节点，
 *   若原样写入，OnlyOffice 会把 \n 渲染成多余的空段落/换行。
 * - 把 \n 及其两侧空白折叠为单个空格再 trim；不含 \n 的纯行内文本原样返回（保留单词间空格）。
 */
function cleanTextNode(raw: string): string {
  if (!/\n/.test(raw)) return raw;
  return raw.replace(/\s*\n\s*/g, ' ').trim();
}

/**
 * 解析一个块（p/h/td 等）的子节点为 runs。
 */
function parseRuns(parent: El): RichRun[] {
  const runs: RichRun[] = [];
  const walk = (
    node: Node,
    bold = false, italic = false, underline = false, strike = false, code = false,
    del = false, ins = false,
  ) => {
    if (node.nodeType === 3) {
      const raw = (node.textContent || '').replace(/\u00a0/g, ' ');
      // 代码文本保留换行：拆成多行 + break run，避免 cleanTextNode 把换行折叠成空格
      const LF = String.fromCharCode(10);
      const CR = String.fromCharCode(13);
      if (code && (raw.indexOf(LF) >= 0 || raw.indexOf(CR) >= 0)) {
        // split 会把 "line1\nline2\n" 切成 ["line1","line2",""]，末尾空段会多产一个 {break}，
        // 使代码末尾多一行；首尾空行通常不是有效代码，一并去掉，避免出现多余空行。
        const parts = raw.split(LF)
          .map((p) => p && p.charCodeAt(p.length - 1) === 13 ? p.slice(0, -1) : p);
        while (parts.length && parts[parts.length - 1] === '') parts.pop();
        while (parts.length && parts[0] === '') parts.shift();
        for (let pi = 0; pi < parts.length; pi++) {
          if (pi > 0) runs.push({ break: true });
          if (parts[pi]) runs.push({ text: parts[pi], bold, italic, underline, strike, code: true, del, ins });
        }
        return;
      }
      const txt = cleanTextNode(raw);
      if (txt) runs.push({ text: txt, bold, italic, underline, strike, code, del, ins });
      return;
    }
    if (!isEl(node)) return;
    const tag = getTag(node);

    switch (tag) {
      case 'b':
      case 'strong':
        for (const c of ownChildNodes(node)) walk(c, true, italic, underline, strike, code, del, ins);
        return;
      case 'i':
      case 'em':
        for (const c of ownChildNodes(node)) walk(c, bold, true, underline, strike, code, del, ins);
        return;
      case 'u':
        for (const c of ownChildNodes(node)) walk(c, bold, italic, true, strike, code, del, ins);
        return;
      case 's':
      case 'strike':
        // 纯删除线（非修订）
        for (const c of ownChildNodes(node)) walk(c, bold, italic, underline, true, code, del, ins);
        return;
      case 'del':
        // 修订删除：既保留删除线（strike），又标记为修订删除（del）
        for (const c of ownChildNodes(node)) walk(c, bold, italic, underline, true, code, true, ins);
        return;
      case 'ins':
        // 修订插入：标记为修订插入（ins）
        for (const c of ownChildNodes(node)) walk(c, bold, italic, underline, strike, code, del, true);
        return;
      case 'code':
      case 'tt':
        for (const c of ownChildNodes(node)) walk(c, bold, italic, underline, strike, true, del, ins);
        return;
      case 'a': {
        const url = attr(node, 'href') || '';
        const text = textOf(node);
        if (text) runs.push({ text, bold, italic, underline, strike, code, del, ins, link: { url, text } });
        return;
      }
      case 'img': {
        const info = imgInfo(node);
        runs.push({ image: { src: info.src, width: info.width, height: info.height, caption: info.caption } });
        return;
      }
      case 'math-inline':
      case 'math-display': {
        const m = mathInfo(node);
        runs.push({ math: m });
        return;
      }
      case 'br':
        runs.push({ break: true });
        return;
      case 'span':
      default:
        // 其他标签（含 span）递归
        for (const c of ownChildNodes(node)) walk(c, bold, italic, underline, strike, code, del, ins);
        return;
    }
  };

  for (const c of ownChildNodes(parent)) walk(c);
  return runs;
}

// ───────────────────────── 表格解析 ─────────────────────────

function parseTable(el: El): RichBlock {
  const header: RichTableRow[] = [];
  const rows: RichTableRow[] = [];
  const cellStyles: CellStyle[][] = [];

  const pushRow = (tr: El, isHeader: boolean) => {
    const cells: RichCell[] = [];
    const styles: CellStyle[] = [];
    for (const cell of childEls(tr)) {
      const tag = getTag(cell);
      if (tag !== 'td' && tag !== 'th') continue;
      const st = parseCss(attr(cell, 'style'));
      // 解析各侧边框；未指定某侧时回退到 border 简写
      const borders: CellStyle['borders'] = {};
      const bTop = parseBorderCss(st['border-top']);
      const bBottom = parseBorderCss(st['border-bottom']);
      const bLeft = parseBorderCss(st['border-left']);
      const bRight = parseBorderCss(st['border-right']);
      if (bTop) borders.top = bTop;
      if (bBottom) borders.bottom = bBottom;
      if (bLeft) borders.left = bLeft;
      if (bRight) borders.right = bRight;
      if (!st['border-top'] && !st['border-bottom'] && !st['border-left'] && !st['border-right']) {
        const bShorthand = parseBorderCss(st['border']);
        if (bShorthand) {
          borders.top = bShorthand;
          borders.bottom = bShorthand;
          borders.left = bShorthand;
          borders.right = bShorthand;
        }
      }
      const style: CellStyle = {
        bg: cssToHex(st['background-color']),
        color: cssToHex(st['color']),
        bold: isHeader || isBoldCss(st['font-weight']),
        align: st['text-align'] || undefined,
        borders,
        margin: parsePaddingCss(attr(cell, 'data-cell-margin')),
      };
      cells.push(parseRuns(cell));
      styles.push(style);
    }
    if (isHeader) {
      header.push(cells);
      cellStyles.push(styles);
    } else {
      rows.push(cells);
      cellStyles.push(styles);
    }
  };

  const thead = el.querySelector('thead');
  const tbody = el.querySelector('tbody');
  if (thead) for (const tr of childEls(thead)) pushRow(tr, true);
  if (tbody) for (const tr of childEls(tbody)) pushRow(tr, false);
  if (!thead && !tbody) {
    for (const tr of childEls(el)) pushRow(tr, false);
  }
  // 统一列数
  const cols = Math.max(header[0]?.length || 0, ...rows.map(r => r.length), 1);
  const pad = (row: RichTableRow) => {
    while (row.length < cols) row.push([{ text: '' }]);
    return row;
  };
  header.forEach(pad); rows.forEach(pad);
  if (cellStyles.length < header.length + rows.length) {
    while (cellStyles.length < header.length + rows.length) cellStyles.push([]);
  }

  return { type: 'table', header, rows, cellStyles };
}

// ───────────────────────── 列表解析 ─────────────────────────

function parseList(el: El, level = 0): { ordered: boolean; items: { runs: RichRun[]; level: number }[] } {
  const ordered = getTag(el) === 'ol';
  const items: { runs: RichRun[]; level: number }[] = [];

  // 深度优先、按文档顺序扁平化：嵌套列表紧跟其父 <li> 之后（否则会出现"父项后面的兄弟项
  // 跑到子列表前面"的顺序错乱）。每个 item 带所在层级 level，供 SetNumbering(GetLevel(level)) 用。
  const collect = (container: El, lv: number) => {
    for (const li of childEls(container)) {
      if (getTag(li) !== 'li') continue;
      const runs: RichRun[] = [];
      const nested: El[] = [];
      for (const c of ownChildNodes(li)) {
        if (isEl(c) && (getTag(c) === 'ul' || getTag(c) === 'ol')) {
          nested.push(c);
        } else if (isEl(c) && getTag(c) === 'p') {
          runs.push(...parseRuns(c));
        } else if (isEl(c)) {
          runs.push(...parseRuns(c));
        } else {
          const txt = cleanTextNode((c.textContent || '').replace(/\u00a0/g, ' '));
          if (txt) runs.push({ text: txt });
        }
      }
      items.push({ runs, level: lv });      // 父项先入
      for (const n of nested) collect(n, lv + 1); // 再递归子列表，紧跟父项
    }
  };

  collect(el, level);
  return { ordered, items };
}

// ───────────────────────── 块级解析 ─────────────────────────

function parseBlock(el: El): RichBlock | null {
  const tag = getTag(el);

  switch (tag) {
    case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6': {
      const level = parseInt(tag[1], 10) || 1;
      const runs = parseRuns(el);
      return { type: 'heading', level, runs };
    }
    case 'p': {
      const align = parseCss(attr(el, 'style'))['text-align'];
      const runs = parseRuns(el);
      if (runs.length === 1 && runs[0].math) {
        return { type: 'math', latex: runs[0].math.latex, display: runs[0].math.display || true };
      }
      if (runs.length === 1 && runs[0].image) {
        return { type: 'image', src: runs[0].image.src, width: runs[0].image.width, height: runs[0].image.height, caption: runs[0].image.caption };
      }
      return { type: 'paragraph', runs, align };
    }
    case 'math-display': {
      const m = mathInfo(el);
      return { type: 'math', latex: m.latex, display: true };
    }
    case 'math-inline': {
      const m = mathInfo(el);
      return { type: 'paragraph', runs: [{ math: m }] };
    }
    case 'img': {
      const info = imgInfo(el);
      return { type: 'image', src: info.src, width: info.width, height: info.height, caption: info.caption };
    }
    case 'table':
      return parseTable(el);
    case 'ul':
    case 'ol': {
      const list = parseList(el, 0);
      if (!list || list.items.length === 0) return null;
      return { type: 'list', ordered: list.ordered, items: list.items };
    }
    case 'blockquote':
      return { type: 'paragraph', runs: [{ text: textOf(el) }] };
    case 'pre': {
      // markdown 流程里 <pre> 已被 wrapCodeBlockInTable 包进表格（走 parseTable），
      // 顶层裸 <pre> 不会出现；`code` block 类型已移除，这里直接丢弃。
      return null;
    }
    case 'hr':
      return { type: 'paragraph', runs: [] };
    default:
      return null;
  }
}

// ───────────────────────── 入口 ─────────────────────────

function defaultParser(): DOMParser {
  const g = globalThis as any;
  if (typeof g.DOMParser !== 'undefined') return new g.DOMParser();
  // node 测试兜底：期望调用方注入
  throw new Error('html-to-plan: DOMParser 不可用（请注入或使用 jsdom/linkedom）');
}

/**
 * 将单元格 new_text（行内 HTML，含 ins/del 等）解析为 runs，不经过 remark。
 * 用临时 <td> 包裹，复用 parseRuns。
 */
export function cellHtmlToRuns(html: string, parser?: DOMParser): RichRun[] {
  const raw = html || '';
  if (!raw.trim()) return [{ text: '' }];
  const P = parser || defaultParser();
  const doc = P.parseFromString('<table><tbody><tr><td></td></tr></tbody></table>', 'text/html');
  const td = doc.querySelector('td');
  if (!td) return [{ text: raw }];
  td.innerHTML = raw;
  return parseRuns(td);
}

export function htmlToPlan(html: string, parser?: DOMParser): HtmlPlan {
  const P = parser || defaultParser();
  const doc = P.parseFromString(html || '', 'text/html');
  // 浏览器：内容在 body；部分轻量解析器（如 linkedom）body 为空、顶层元素是 #document 的直接子节点
  const children: Node[] = doc.body && doc.body.children.length > 0
    ? Array.from(doc.body.children)
    : Array.from(doc.childNodes || []);

  const blocks: RichBlock[] = [];

  for (const node of children) {
    if (!isEl(node)) {
      const txt = (node.textContent || '').trim();
      if (txt) blocks.push({ type: 'paragraph', runs: [{ text: txt }] });
      continue;
    }
    const block = parseBlock(node);
    if (block) blocks.push(block);
  }

  return { blocks };
}

export default htmlToPlan;
