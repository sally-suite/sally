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
    setScope({ plan: inDocCommands, userName: getCurrentUserName() });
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

            const executeInDoc = (cmd: any, r: any) => {
              switch (cmd.action) {
                case 'replace_text': {
                  const p = getParagraph(r);
                  p.RemoveAllElements();
                  p.AddText(cmd.new_text || '');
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
            // get_style 的读取结果无法通过修改 cmd 对象回传（callCommand 在隔离的文档上下文中执行，
            // 对入参对象的改动不会同步回插件上下文），只能随 callCommand 的返回值一并带回。
            const styles: any[] = [];
            // ensure_bookmark 解析后的书签名与是否已存在，同样通过返回值回传（原因同上）。
            const bookmarkMeta: any[] = [];
            Asc.scope.plan.forEach((item: any) => {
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

