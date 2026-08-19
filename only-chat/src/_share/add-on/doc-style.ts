/**
 * 文档样式类操作（ONLYOFFICE）
 *
 * 通过 callCommand + Office JS 语法（Api.*）遍历文档元素并应用样式。
 * 说明：ONLYOFFICE 插件 API 能力有限，列表/图片/表格样式为尽力实现，
 * 部分方法（如 SetLineSpacing 的取值约定）可能需要根据实际渲染微调。
 */
import { ParagraphStyle, TableStyle, ListStyle } from 'chat-list/types/api/doc';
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

/** 对单个段落应用基础文字样式 */
function applyParagraphTextStyle(p: any, opts: Partial<ParagraphStyle>) {
  if (opts.fontSize != null) p.SetFontSize(ptToHalfPoints(opts.fontSize));
  if (opts.fontFamily) p.SetFontFamily(opts.fontFamily);
  if (opts.fontWeight) p.SetBold(isBoldWeight(opts.fontWeight));
  if (opts.color) p.SetColor(normalizeColor(opts.color));
  if (opts.textAlignment) p.SetJc(mapAlignment(opts.textAlignment));
  if (opts.spacingBefore != null) p.SetSpacingBefore(opts.spacingBefore);
  if (opts.spacingAfter != null) p.SetSpacingAfter(opts.spacingAfter);
  if (opts.lineSpacing != null) {
    // lineSpacing 为“倍数”（如 1.5），ONLYOFFICE 行距单位为 240 分之一磅
    p.SetLineSpacing(opts.lineSpacing * 240);
  }
  if (opts.firstLineIndent != null) {
    // 首行缩进，磅→二十磅
    p.SetFirstLineIndent(opts.firstLineIndent * 20);
  }
}

/**
 * 设置标题样式：对文本等于/包含 headerText 的段落应用标题样式。
 */
export const setTitleStyle = async (headerText: string, options: TitleStyleOptions): Promise<void> => {
  setScope({ headerText, options });
  await runCommand(() => {
    const doc = Api.GetDocument();
    // §N 只统计正文【顶层段落】（GetElementsCount()/GetElement() 直接返回的段落）；表格内段落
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
    const paragraphs = collectDocParagraphs(doc);
    paragraphs.forEach((p: any) => {
      const text = p.GetText() || '';
      if (!headerText || text.trim() === headerText.trim()) {
        applyParagraphTextStyle(p, Asc.scope.options as any);
      }
    });
  });
};

/**
 * 设置段落样式：对文档所有（非空、非表格内）段落应用样式。
 */
export const setParagraphStyle = async (options: ParagraphStyle): Promise<void> => {
  setScope({ options });
  await runCommand(() => {
    const doc = Api.GetDocument();
    // §N 只统计正文【顶层段落】（GetElementsCount()/GetElement() 直接返回的段落）；表格内段落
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
    const paragraphs = collectDocParagraphs(doc);
    paragraphs.forEach((p: any) => {
      const text = p.GetText() || '';
      if (Asc.scope.options.skipEmptyParagraphs && !text.trim()) return;
      applyParagraphTextStyle(p, Asc.scope.options);
    });
  });
};

/**
 * 设置表格样式：对文档所有表格的单元格文字应用样式。
 */
export const setTableStyle = async (options: TableStyle): Promise<void> => {
  setScope({ options });
  await runCommand(() => {
    const doc = Api.GetDocument();
    const tables = doc.GetAllTables();
    tables.forEach((table: any) => {
      try {
        const rows = table.GetRowsCount();
        const cols = table.GetColumnsCount();
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cell = table.GetCell(r, c);
            const content = cell.GetContent();
            // 用 GetElementsCount()/GetElement() 遍历单元格内容段落，避开 GetAllParagraphs
            // 受页眉/页脚影响的边界问题（与 ooxml-executor 一致）。
            const paras = (function collectContentParagraphs(c: any): any[] {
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
            paras.forEach((p: any) => applyParagraphTextStyle(p, Asc.scope.options));
          }
        }
      } catch (e) {
        // 单个表格处理失败不中断整体
      }
    });
  });
};

/**
 * 设置列表样式（尽力实现）。
 *
 * 说明：ONLYOFFICE 插件 API 难以直接重排列表编号，这里对文档所有段落
 * 应用文字样式（字号/颜色/行距等），并支持左缩进。
 */
export const setListStyle = async (options: ListStyle): Promise<void> => {
  setScope({ options });
  await runCommand(() => {
    const doc = Api.GetDocument();
    // §N 只统计正文【顶层段落】（GetElementsCount()/GetElement() 直接返回的段落）；表格内段落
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
    const paragraphs = collectDocParagraphs(doc);
    paragraphs.forEach((p: any) => {
      applyParagraphTextStyle(p, Asc.scope.options);
      if (Asc.scope.options.leftIndent != null) {
        try {
          p.SetLeftIndent(Asc.scope.options.leftIndent * 20);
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
  setScope({ option, widthEmu, heightEmu });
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
          parent.SetJc(mapAlignment(Asc.scope.option.alignment));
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
