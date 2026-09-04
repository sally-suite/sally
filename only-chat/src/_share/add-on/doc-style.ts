/**
 * 文档样式类操作（ONLYOFFICE）
 *
 * 通过 callCommand + Office JS 语法（Api.*）遍历文档元素并应用样式。
 * 说明：ONLYOFFICE 插件 API 能力有限，列表/图片/表格样式为尽力实现，
 * 部分方法（如 SetSpacingLine 的取值约定）可能需要根据实际渲染微调。
 *
 * 注意：runCommand 的回调会被序列化到与插件隔离的编辑器中执行，只能访问
 * 全局 Api、Asc.scope 以及定义在回调函数体内部的局部函数。因此所有外部
 * 工具函数（ptToHalfPoints / normalizeColor / mapAlignment / isBoldWeight 等）
 * 都必须在 runCommand 之外提前换算，再经 Asc.scope 传给回调。
 */
import { ParagraphStyle, ListStyle } from 'chat-list/types/api/doc';
import { TableStyle as BuiltinTableStyle } from 'chat-list/types/table-styles';
import { runCommand, setScope, normalizeColor, ptToHalfPoints, pxToEmu } from './doc-utils';

type TitleStyleOptions = {
  level: number;
  fontSize: number;
  lineSpacing: number;
  lineSpacingUnit?: 'lines' | 'points';
  fontFamily: string;
  spacingBefore: number;
  spacingAfter: number;
  spacingUnit?: 'lines' | 'points';
  fontWeight: string;
  color: string;
  textAlignment?: 'left' | 'center' | 'right' | 'justify';
};

function mapAlignment(align?: string): string {
  switch (align) {
    case 'center': return 'center';
    case 'right': return 'right';
    case 'justify': return 'both';
    default: return 'left';
  }
}

/** 判断字重是否为“加粗” */
function isBoldWeight(weight?: string): boolean {
  if (!weight) return false;
  const w = weight.trim().toLowerCase();
  return w === 'bold' || w === 'bolder' || w === '700' || w === '800' || w === '900';
}

/**
 * 段落样式的“已换算”形态：在 runCommand 之外（插件侧）把原始选项换算好，
 * 供回调内部直接调用 Api 段落方法使用，避免在隔离上下文里调用外部函数。
 */
type ParagraphStyleScope = {
  fontSize?: number; // 半磅
  fontFamily?: string;
  isBold?: boolean;
  color?: string; // 去掉 # 的十六进制
  alignment?: string; // 已映射的 SetJc 取值
  spacingBefore?: number;
  spacingAfter?: number;
  lineSpacing?: number; // 已 ×240
  firstLineIndent?: number; // 已 ×20
};

/** 在 runCommand 外部换算段落样式选项（只做纯计算，不碰 Api）。 */
function buildParagraphStyleScope(opts: Partial<ParagraphStyle>): ParagraphStyleScope {
  const s: ParagraphStyleScope = {};
  if (opts.fontSize != null) s.fontSize = ptToHalfPoints(opts.fontSize);
  if (opts.fontFamily) s.fontFamily = opts.fontFamily;
  if (opts.fontWeight) s.isBold = isBoldWeight(opts.fontWeight);
  if (opts.color) s.color = normalizeColor(opts.color);
  if (opts.textAlignment) s.alignment = mapAlignment(opts.textAlignment);
  // 段前/段后间距：ONLYOFFICE SetSpacingBefore/SetSpacingAfter 单位为“二十分之一磅”，
  // 传入的 spacingBefore/spacingAfter 为磅(pt)，需 ×20（与下方 firstLineIndent 换算一致）。
  if (opts.spacingBefore != null) s.spacingBefore = opts.spacingBefore * 20;
  if (opts.spacingAfter != null) s.spacingAfter = opts.spacingAfter * 20;
  if (opts.lineSpacing != null) {
    // lineSpacing 为“倍数”（如 1.5），ONLYOFFICE 行距单位为 240 分之一磅
    s.lineSpacing = opts.lineSpacing * 240;
  }
  if (opts.firstLineIndent != null) {
    // 首行缩进，磅→二十磅
    s.firstLineIndent = opts.firstLineIndent * 20;
  }
  return s;
}

/**
 * 设置标题样式：对文本匹配 headerText（归一化空白后包含匹配）的段落应用标题样式。
 * headerText 为空时直接跳过，不做任何操作。
 */
export const setTitleStyle = async (headerText: string, options: TitleStyleOptions): Promise<void> => {
  // 关键防护：headerText 为空时绝不能执行——否则回调里 "!Asc.scope.headerText" 的
  // 匹配分支会命中所有段落，把标题样式（大字号/加粗/居中）错误地应用到整篇正文。
  const text = (headerText || '').trim();
  if (!text) {
    console.warn('[setTitleStyle] headerText 为空，跳过标题样式应用');
    return;
  }
  const style = buildParagraphStyleScope(options as Partial<ParagraphStyle>);
  setScope({ headerText: text, style, level: options.level });
  await runCommand(() => {
    // 只统计正文【顶层段落】（GetElementsCount()/GetElement() 直接返回的段落）；表格内段落
    // 不参与，故遇表格直接跳过。避开 GetAllParagraphs 会把页眉/页脚段落排到最前的
    // 问题（与 ooxml-executor 一致）。
    const collectDocParagraphs = function (d: any): any[] {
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
    };
    const applyParagraphTextStyle = function (p: any, s: any) {
      if (s.fontSize != null) p.SetFontSize(s.fontSize);
      if (s.fontFamily) p.SetFontFamily(s.fontFamily);
      if (s.isBold != null) p.SetBold(s.isBold);
      if (s.color) p.SetColor(Api.HexColor(s.color));
      if (s.alignment) p.SetJc(s.alignment);
      if (s.spacingBefore != null) p.SetSpacingBefore(s.spacingBefore);
      if (s.spacingAfter != null) p.SetSpacingAfter(s.spacingAfter);
      if (s.lineSpacing != null) p.SetSpacingLine(s.lineSpacing, 'auto');
      if (s.firstLineIndent != null) p.SetIndFirstLine(s.firstLineIndent);
    };
    const doc = Api.GetDocument();
    const paragraphs = collectDocParagraphs(doc);
    const applyTitleStyle = function (p: any) {
      // 编号保护：段落已经是目标标题样式时跳过 SetStyle（ONLYOFFICE 下样式赋值同样可能
      // 连带清掉段落原有的自动列表编号 "1. 2."），只更新字体/间距/对齐等直接格式。
      // 只有普通段落→标题或标题级别变更时才真正赋样式（结构上标记为标题，供
      // setParagraphStyle 跳过），再用预设样式直接覆盖字符/段落属性（直接层优先于样式层）。
      try {
        const name = Asc.scope.level === 0 ? 'Title' : 'Heading ' + Asc.scope.level;
        let needSetStyle = true;
        try {
          // 读当前段落样式名，与目标样式名归一化（合并空白、忽略大小写）比较；
          // 读不到时按“需要设置”处理，保持原有行为。
          const cur = p.GetStyle();
          const curName = String(cur && cur.GetName ? cur.GetName() : '')
            .replace(/\s+/g, ' ').trim().toLowerCase();
          if (curName === name.toLowerCase()) needSetStyle = false;
        } catch (e) { /* 忽略 */ }
        const st = doc.GetStyle(name);
        if (st && needSetStyle) p.SetStyle(st);
      } catch (e) { /* 忽略 */ }
      applyParagraphTextStyle(p, Asc.scope.style);
    };
    const normalize = function (v: any): string {
      return String(v || '').replace(/\s+/g, '').trim();
    };
    const target = normalize(Asc.scope.headerText);
    let applied = false;
    paragraphs.forEach((p: any) => {
      if (applied) return;
      const raw = p.GetText() || '';
      // 非空匹配（入口已保证 headerText 非空）：归一化空白后包含匹配，
      // 容忍 LLM 解析出的标题与文档实际段落文字间的空白/标点差异；只取第一个命中段落。
      if (target && normalize(raw).indexOf(target) !== -1) {
        applyTitleStyle(p);
        applied = true;
      }
    });
  });
};

// ── 批量标题样式（一次 callCommand 处理所有标题，供 ai-format applyPresetConfig 使用）──

export interface TitleStyleItem {
  text: string;
  level: number;
  fontSize: number;
  lineSpacing: number;
  lineSpacingUnit?: 'lines' | 'points';
  fontFamily: string;
  spacingBefore: number;
  spacingAfter: number;
  spacingUnit?: 'lines' | 'points';
  fontWeight: string;
  color: string;
  textAlignment?: 'left' | 'center' | 'right' | 'justify';
  matchMode?: 'exact' | 'contain' | 'start';
}

export interface TitleStyleResult {
  text: string;
  level: number;
  matchCount: number;
  success: boolean;
}

/**
 * 批量设置标题样式：一次遍历文档顶层段落，对文本匹配任一标题项的段落应用标题样式。
 * 与 setTitleStyle 相同的匹配规则（归一化空白后包含匹配，每个标题项只取第一个命中段落）
 * 与相同的编号保护（段落已是目标标题样式时跳过 SetStyle，保留自动编号），
 * 但只做一次全文档遍历，N 个标题不再产生 N 次往返。
 */
export const setTitlesStyle = async (items: TitleStyleItem[]): Promise<TitleStyleResult[]> => {
  const list = Array.isArray(items) ? items : [];
  // 插件侧预处理：过滤空文本项 + 预换算样式（回调里只做纯 Api 操作，符合序列化约束）
  const scopeItems = list
    .filter((it) => it && (it.text || '').trim())
    .map((it) => ({
      text: (it.text || '').trim(),
      level: it.level,
      style: buildParagraphStyleScope(it as Partial<ParagraphStyle>),
    }));
  const results: TitleStyleResult[] = list.map((it) => ({
    text: (it && it.text) || '',
    level: (it && it.level) || 0,
    matchCount: 0,
    success: false,
  }));
  if (scopeItems.length === 0) {
    // 没有有效标题项：标记 success（无操作成功），避免调用方误判为失败
    results.forEach((r) => { r.success = true; });
    return results;
  }
  setScope({ items: scopeItems });
  await runCommand(() => {
    const collectDocParagraphs = function (d: any): any[] {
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
    };
    const applyParagraphTextStyle = function (p: any, s: any) {
      if (s.fontSize != null) p.SetFontSize(s.fontSize);
      if (s.fontFamily) p.SetFontFamily(s.fontFamily);
      if (s.isBold != null) p.SetBold(s.isBold);
      if (s.color) p.SetColor(Api.HexColor(s.color));
      if (s.alignment) p.SetJc(s.alignment);
      if (s.spacingBefore != null) p.SetSpacingBefore(s.spacingBefore);
      if (s.spacingAfter != null) p.SetSpacingAfter(s.spacingAfter);
      if (s.lineSpacing != null) p.SetSpacingLine(s.lineSpacing, 'auto');
      if (s.firstLineIndent != null) p.SetIndFirstLine(s.firstLineIndent);
    };
    const doc = Api.GetDocument();
    const paragraphs = collectDocParagraphs(doc);
    // 与 setTitleStyle.applyTitleStyle 相同的“同样式跳过”编号保护
    const applyTitleStyleToParagraph = function (p: any, level: number, styleScope: any) {
      try {
        const name = level === 0 ? 'Title' : 'Heading ' + level;
        let needSetStyle = true;
        try {
          const cur = p.GetStyle();
          const curName = String(cur && cur.GetName ? cur.GetName() : '')
            .replace(/\s+/g, ' ').trim().toLowerCase();
          if (curName === name.toLowerCase()) needSetStyle = false;
        } catch (e) { /* 忽略 */ }
        const st = doc.GetStyle(name);
        if (st && needSetStyle) p.SetStyle(st);
      } catch (e) { /* 忽略 */ }
      applyParagraphTextStyle(p, styleScope);
    };
    const normalize = function (v: any): string {
      return String(v || '').replace(/\s+/g, '').trim();
    };
    const items: any[] = Asc.scope.items || [];
    // 每个标题项准备匹配文本与“是否已命中段落”标记（只取第一个命中段落，与单标题版一致）
    const pending = items.map(function (it: any) {
      return { text: normalize(it.text), level: it.level, style: it.style, matched: false };
    });
    paragraphs.forEach(function (p: any) {
      if (pending.every(function (it) { return it.matched; })) return;
      const raw = p.GetText() || '';
      if (!raw) return;
      const norm = normalize(raw);
      if (!norm) return;
      pending.forEach(function (it: any) {
        if (it.matched) return;
        if (it.text && norm.indexOf(it.text) !== -1) {
          applyTitleStyleToParagraph(p, it.level, it.style);
          it.matched = true;
        }
      });
    });
    // 把匹配结果带回插件侧（经命令返回值）
    return pending.map(function (it: any) { return !!it.matched; });
  }).then((matched: boolean[]) => {
    // results 与 list 同序；matched 与 scopeItems 同序（跳过的空文本项 success=true、matchCount=0）
    let mi = 0;
    list.forEach((it, idx) => {
      const r = results[idx];
      r.success = true;
      if (it && (it.text || '').trim()) {
        const m = Array.isArray(matched) ? matched[mi] : false;
        r.matchCount = m ? 1 : 0;
        mi++;
      }
    });
  });
  return results;
};

/**
 * 设置段落样式：对文档所有（非空、非表格内）段落应用样式。
 */
export const setParagraphStyle = async (options: ParagraphStyle): Promise<void> => {
  const style = buildParagraphStyleScope(options);
  const skipEmptyParagraphs = options.skipEmptyParagraphs;
  setScope({ options, style, skipEmptyParagraphs });
  await runCommand(() => {
    const collectDocParagraphs = function (d: any): any[] {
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
    };
    const applyParagraphTextStyle = function (p: any, s: any) {
      if (s.fontSize != null) p.SetFontSize(s.fontSize);
      if (s.fontFamily) p.SetFontFamily(s.fontFamily);
      if (s.isBold != null) p.SetBold(s.isBold);
      if (s.color) p.SetColor(Api.HexColor(s.color));
      if (s.alignment) p.SetJc(s.alignment);
      if (s.spacingBefore != null) p.SetSpacingBefore(s.spacingBefore);
      if (s.spacingAfter != null) p.SetSpacingAfter(s.spacingAfter);
      if (s.lineSpacing != null) p.SetSpacingLine(s.lineSpacing, 'auto');
      if (s.firstLineIndent != null) p.SetIndFirstLine(s.firstLineIndent);
    };
    const doc = Api.GetDocument();
    const isHeadingParagraph = function (p: any): boolean {
      try {
        const st = p.GetStyle();
        const n = String(st && st.GetName ? st.GetName() : '').toLowerCase();
        return n === 'title' || n === 'subtitle' || /^heading\s+\d+$/.test(n);
      } catch (e) { return false; }
    };
    const paragraphs = collectDocParagraphs(doc);
    paragraphs.forEach((p: any) => {
      if (isHeadingParagraph(p)) return;
      const text = p.GetText() || '';
      if (Asc.scope.skipEmptyParagraphs && !text.trim()) return;
      applyParagraphTextStyle(p, Asc.scope.style);
    });
  });
};

/**
 * 设置表格样式：对文档所有表格应用内置表格样式（边框 / 底纹 / 表头加粗与字体色）。
 *
 * 参考 ooxml-executor 的逐格处理方式：边框用 ApiTableCell.SetCellBorder*(type, size, space, r, g, b)，
 * 底纹用 SetBackgroundColor(Api.HexColor(...))。颜色、RGB 换算等辅助函数必须在
 * runCommand 回调内部定义（callCommand 序列化执行），配置数据经 Asc.scope 传入。
 */
export const setTableStyle = async (options: { theme?: string; config?: BuiltinTableStyle }): Promise<void> => {
  const config = options?.config;
  console.log('[setTableStyle] 入口', JSON.stringify({
    theme: options?.theme,
    hasConfig: !!config,
    borders: config && config.borders,
    cells: config && config.cells,
  }));
  if (!config) return;
  setScope({ config });
  // callCommand 的回调在编辑器沙箱内执行，console.log 进不到插件面板；因此把诊断信息
  // 通过命令返回值回传，runCommand 结束后在插件侧统一打印（同 ooxml-executor 的做法）。
  const diag = await runCommand((): any => {
    // 判定是否为合法 hex 色（#RRGGBB / RRGGBB）
    const isHexColor = function (v: any): boolean {
      return typeof v === 'string' && /^#?[0-9a-fA-F]{6}$/.test(v.trim());
    };
    // hex(#RRGGBB / RRGGBB) -> [r,g,b]（0-255），供 SetCellBorder*/SetBackgroundColor 使用
    const hexToRgb = function (hex: any): number[] {
      let h = String(hex || '000000').replace(/^#/, '');
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      const n = parseInt(h, 16);
      if (isNaN(n)) return [0, 0, 0];
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };
    // 边框类型：ONLYOFFICE 的 BorderType 枚举只有 'none' 与 'single' 两种，
    // 并没有 'double'（双线）。预设里的 'double' 传进去会静默失败（不抛错也不绘制），
    // 导致整表无边框；这里统一降级为 'single'（'nil'/'none' 表示该侧无线，调用方已先行跳过）。
    const toBorderType = function (type?: string): string {
      return 'single';
    };
    const report: any = { tableCount: 0, tables: [] };
    const cfg: any = Asc.scope.config;
    const doc = Api.GetDocument();
    const tables = doc.GetAllTables();
    report.tableCount = tables ? tables.length : 0;
    if (!tables || tables.length === 0) {
      console.log('[setTableStyle] 未找到任何表格 GetAllTables() =', tables);
      return report;
    }
    tables.forEach((table: any, ti: number) => {
      const tInfo: any = { index: ti, rows: 0, cols: 0, cellCount: 0, bordersSet: 0, bgSet: 0, errors: [], fatal: '' };
      try {
        const borders = cfg.borders || {};
        const cells = cfg.cells || {};
        const dataRows = cells.dataRows || {};
        const rows = table.GetRowsCount();
        tInfo.rows = rows;
        // ApiTable 没有 GetColumnsCount()（会抛 "GetColumnsCount is not a function"）；
        // 改经 ApiTableRow.GetCellsCount() 逐行取单元格数（也能正确处理合并单元格导致
        // 每行列数不一致的情况）。
        // 逐格设置单边边框；预设 size 单位为 1/8 磅，ONLYOFFICE SetCellBorder* 的 nSize 也按
        // 1/8 磅计（与 ooxml-executor 表格创建一致），故直接传 bd.size，不要 /8，否则
        // 12 → 1.5（≈0.19pt）会细到看不见 —— 这正是“设置了但看不到边框”的原因之一。
        const applyCellBorder = function (cell: any, side: 'Top' | 'Bottom' | 'Left' | 'Right', bd: any) {
          // bd 缺失或 type 为 nil（该侧无线）时直接跳过：不要调用 SetCellBorder*，
          // 否则会抛错被 catch 后回退成 'single'，画出本不该有的线（同 ooxml-executor）。
          if (!bd) return;
          const rawType = bd.type || 'single';
          if (rawType === 'nil' || rawType === 'none') return;
          try {
            const type = toBorderType(rawType);
            const size = typeof bd.size === 'number' && bd.size > 0 ? bd.size : 0;
            const rgb = hexToRgb(bd.color || '000000');
            (cell as any)['SetCellBorder' + side](type, size, 0, rgb[0], rgb[1], rgb[2]);
            tInfo.bordersSet++;
          } catch (e) {
            tInfo.errors.push('border' + side + '@T' + ti + ': ' + String((e && (e as any).message) || e));
            try {
              (cell as any)['SetCellBorder' + side]('single', 0.75, 0, 0, 0, 0);
            } catch (e2) {
              tInfo.errors.push('borderFallback' + side + '@T' + ti + ': ' + String((e2 && (e2 as any).message) || e2));
            }
          }
        };
        // 单元格底纹：有显式背景色就上色；没有/为空（如三线表）则显式设成白色，
        // 避免上一个样式（如蓝色表头）的背景残留（不能跳过，否则旧底色会透出来）。
        const applyCellBg = function (cell: any, color?: string) {
          try {
            if (color && isHexColor(color)) {
              cell.SetBackgroundColor(Api.HexColor(color));
              tInfo.bgSet++;
            } else {
              cell.SetBackgroundColor(Api.HexColor('FFFFFF'));
            }
          } catch (e) {
            tInfo.errors.push('bg@T' + ti + ': ' + String((e && (e as any).message) || e));
          }
        };
        // 应用新样式前先重置该单元格：清掉四条边框 + 清底纹，避免上一个样式残留。
        // 边框清空用 'none'（ONLYOFFICE 标准“无边框”类型）。底纹不要用 SetBackgroundColor()
        // 无参/'none'——在该版本里会被解析成黑色；显式设成白色 FFFFFF（预设中即“无底色”
        // 的约定值）来等效清空，白纸上看不到、也不会变黑。
        const resetCell = function (cell: any) {
          ['Top', 'Bottom', 'Left', 'Right'].forEach(function (side: string) {
            try { (cell as any)['SetCellBorder' + side]('none', 0, 0, 0, 0, 0); }
            catch (e) { tInfo.errors.push('resetBorder' + side + '@T' + ti + ': ' + String((e && (e as any).message) || e)); }
          });
          try { cell.SetBackgroundColor(Api.HexColor('FFFFFF')); }
          catch (e) { tInfo.errors.push('resetBg@T' + ti + ': ' + String((e && (e as any).message) || e)); }
        };
        for (let r = 0; r < rows; r++) {
          const row = table.GetRow(r);
          const colCount = row.GetCellsCount();
          tInfo.cols = Math.max(tInfo.cols, colCount);
          const isHeader = r === 0;
          const isLastRow = r === rows - 1;
          for (let c = 0; c < colCount; c++) {
            const cell = row.GetCell(c);
            tInfo.cellCount++;
            resetCell(cell);
            // 上边框：表头用 headerTop，其余用内横线
            applyCellBorder(cell, 'Top', isHeader ? (borders.headerTop || borders.outer) : borders.innerHorizontal);
            // 下边框：末行用 tableBottom，表头用 headerBottom，其余用内横线
            if (isLastRow) {
              applyCellBorder(cell, 'Bottom', borders.tableBottom || borders.innerHorizontal);
            } else if (isHeader) {
              applyCellBorder(cell, 'Bottom', borders.headerBottom || borders.innerHorizontal);
            } else {
              applyCellBorder(cell, 'Bottom', borders.innerHorizontal);
            }
            // 左右边框
            applyCellBorder(cell, 'Left', c === 0 ? borders.outer : borders.innerVertical);
            applyCellBorder(cell, 'Right', c === colCount - 1 ? borders.outer : borders.innerVertical);

            // 底纹与字体
            if (isHeader) {
              const h = cells.header;
              if (h) {
                applyCellBg(cell, h.backgroundColor);
                try {
                  const para = cell.GetContent().GetElement(0);
                  if (h.bold) para.SetBold(true);
                  if (h.fontColor && isHexColor(h.fontColor)) para.SetColor(Api.HexColor(h.fontColor));
                } catch (e) {
                  tInfo.errors.push('headerText@T' + ti + ': ' + String((e && (e as any).message) || e));
                }
              }
            } else {
              let rowStyle;
              if (dataRows.odd && dataRows.even) {
                rowStyle = r % 2 === 0 ? dataRows.odd : dataRows.even;
              } else {
                rowStyle = dataRows.default;
              }
              if (rowStyle) {
                applyCellBg(cell, rowStyle.backgroundColor);
                try {
                  const para = cell.GetContent().GetElement(0);
                  if (rowStyle.fontColor && isHexColor(rowStyle.fontColor)) para.SetColor(Api.HexColor(rowStyle.fontColor));
                } catch (e) {
                  tInfo.errors.push('dataText@T' + ti + ': ' + String((e && (e as any).message) || e));
                }
              }
            }
          }
        }
      } catch (e) {
        tInfo.fatal = String((e && (e as any).message) || e);
      }
      report.tables.push(tInfo);
    });
    return report;
  });
  console.log('[setTableStyle] 执行完成，诊断 =', JSON.stringify(diag));
};

/**
 * 设置列表样式（尽力实现）。
 *
 * 说明：ONLYOFFICE 插件 API 难以直接重排列表编号，这里对文档所有段落
 * 应用文字样式（字号/颜色/行距等），并支持左缩进。
 */
export const setListStyle = async (options: ListStyle): Promise<void> => {
  const style = buildParagraphStyleScope(options);
  const leftIndent = options.leftIndent != null ? options.leftIndent * 20 : undefined;
  setScope({ style, leftIndent });
  await runCommand(() => {
    const collectDocParagraphs = function (d: any): any[] {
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
    };
    const applyParagraphTextStyle = function (p: any, s: any) {
      if (s.fontSize != null) p.SetFontSize(s.fontSize);
      if (s.fontFamily) p.SetFontFamily(s.fontFamily);
      if (s.isBold != null) p.SetBold(s.isBold);
      if (s.color) p.SetColor(Api.HexColor(s.color));
      if (s.alignment) p.SetJc(s.alignment);
      if (s.spacingBefore != null) p.SetSpacingBefore(s.spacingBefore);
      if (s.spacingAfter != null) p.SetSpacingAfter(s.spacingAfter);
      if (s.lineSpacing != null) p.SetSpacingLine(s.lineSpacing, 'auto');
      if (s.firstLineIndent != null) p.SetIndFirstLine(s.firstLineIndent);
    };
    const doc = Api.GetDocument();
    const paragraphs = collectDocParagraphs(doc);
    paragraphs.forEach((p: any) => {
      applyParagraphTextStyle(p, Asc.scope.style);
      if (Asc.scope.leftIndent != null) {
        try {
          // ONLYOFFICE 没有 SetLeftIndent，正确的 API 是 SetIndLeft（继承自 ApiParaPr），
          // 单位为 1/20 磅（1440 = 1 英寸），与上方 leftIndent * 20 的换算一致。
          p.SetIndLeft(Asc.scope.leftIndent);
        } catch (e) {
          // 忽略
        }
      }
    });
  });
};

/**
 * 设置图片样式：对齐方式 / 尺寸 / 题注。
 */
export const setImageStyle = async (option: {
  alignment: 'left' | 'center' | 'right';
  width?: number;
  height?: number;
  caption?: boolean;
}): Promise<void> => {
  const widthEmu = option.width ? pxToEmu(option.width) : 0;
  const heightEmu = option.height ? pxToEmu(option.height) : 0;
  const alignment = mapAlignment(option.alignment);
  setScope({ option, widthEmu, heightEmu, alignment });
  await runCommand(() => {
    const doc = Api.GetDocument();
    const images = doc.GetAllImages();
    images.forEach((img: any, index: number) => {
      try {
        if (Asc.scope.widthEmu && Asc.scope.heightEmu) {
          img.SetSize(Asc.scope.widthEmu, Asc.scope.heightEmu);
        }
        // 对齐方式：作用于图片所在段落
        const parent = img.GetParentParagraph ? img.GetParentParagraph() : null;
        if (parent) {
          parent.SetJc(Asc.scope.alignment);
        }
        // 题注：图片后追加“图 N”
        if (Asc.scope.option.caption && parent) {
          const caption = Api.CreateParagraph();
          caption.AddText(`图 ${index + 1}`);
          caption.SetJc('center');
          doc.InsertContent([caption]);
        }
      } catch (e) {
        // 忽略单张图片失败
      }
    });
  });
};

/**
 * 获取当前光标所在位置的样式（尽力实现）。
 *
 * 说明：ONLYOFFICE 无直接 API 读取当前段落样式，这里返回可识别的最小子集。
 */
export const getCurrentCursorStyle = async (): Promise<Partial<ParagraphStyle>> => {
  return {} as Partial<ParagraphStyle>;
};
