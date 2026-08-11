/**
 * 文档参考文献生成（ONLYOFFICE）
 *
 * 收集文档中的所有脚注，去重后追加一个 "References" 参考文献列表。
 *
 * 说明：callCommand 的命令函数运行在独立上下文，返回的标准类型（字符串数组）
 * 会通过 callback 回传，因此这里可以拿到参考文献列表用于返回结果。
 */
import { setScope } from './doc-utils';

/** 清理脚注文本：去除编号前缀、折叠空白 */
function cleanReferenceText(text: string): string {
  let t = text.trim();
  // 去除行首形如 "1." "1)" "[1]" 的编号
  t = t.replace(/^[\[]?\d+[\]\)\.]?\s*/, '');
  t = t.replace(/\s+/g, ' ');
  t = t.replace(/[\u200B-\u200D\uFEFF]/g, '');
  return t;
}

/**
 * 生成参考文献列表。
 *
 * @param options 配置项（addPageBreak / title / removeDuplicates / numberFormat / style）
 * @returns 处理结果 { count, references }
 */
export const generateDocumentReferences = async (
  options: {
    addPageBreak?: boolean;
    title?: string;
    removeDuplicates?: boolean;
    numberFormat?: '[]' | '()';
    style?: { titleFontSize?: number; contentFontSize?: number; lineSpacing?: number };
  } = {}
): Promise<{ count: number; references: string[] }> => {
  const cfg = {
    addPageBreak: options.addPageBreak ?? true,
    title: options.title ?? 'References',
    removeDuplicates: options.removeDuplicates ?? true,
    numberFormat: options.numberFormat ?? '[]',
    style: {
      titleFontSize: options.style?.titleFontSize ?? 16,
      contentFontSize: options.style?.contentFontSize ?? 12,
      lineSpacing: options.style?.lineSpacing ?? 1.5,
    },
  };

  const refs = await new Promise<string[]>((resolve, reject) => {
    setScope({ cfg });
    try {
      (window as any).Asc.plugin.callCommand(
        () => {
          const doc = Api.GetDocument();
          const collected: string[] = [];
          const footnotes = doc.GetAllFootnotes();
          footnotes.forEach((f: any) => {
            const t = f.GetText();
            if (t) collected.push(cleanReferenceText(t));
          });

          const unique = Asc.scope.cfg.removeDuplicates
            ? Array.from(new Set(collected))
            : collected;

          const elements: any[] = [];
          if (Asc.scope.cfg.addPageBreak) {
            const br = Api.CreateParagraph();
            br.InsertPageBreakBefore();
            elements.push(br);
          }
          const title = Api.CreateParagraph();
          title.AddText(Asc.scope.cfg.title);
          title.SetBold(true);
          title.SetFontSize(Asc.scope.cfg.style.titleFontSize * 2);
          title.SetSpacingBefore(12);
          title.SetSpacingAfter(12);
          elements.push(title);

          unique.forEach((r: string, i: number) => {
            const prefix = Asc.scope.cfg.numberFormat === '()' ? `(${i + 1}) ` : `[${i + 1}] `;
            const p = Api.CreateParagraph();
            p.AddText(prefix + r);
            p.SetFontSize(Asc.scope.cfg.style.contentFontSize * 2);
            p.SetSpacingBefore(6);
            p.SetSpacingAfter(6);
            p.SetLineSpacing(Asc.scope.cfg.style.lineSpacing * 240);
            elements.push(p);
          });

          doc.InsertContent(elements);
          return unique;
        },
        false,
        true,
        (value: any) => resolve(Array.isArray(value) ? value : [])
      );
    } catch (e) {
      reject(e);
    }
  });

  return { count: refs.length, references: refs };
};
