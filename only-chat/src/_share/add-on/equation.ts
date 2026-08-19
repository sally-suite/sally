/**
 * 公式编号（ONLYOFFICE）
 *
 * 说明：ONLYOFFICE 插件 API 没有 Office JS 那样的公式 SEQ 字段能力，
 * 这里采用“文本编号”降级实现——给公式段落末尾追加 (n) / [n] 形式的编号。
 * 编号为插件会话内的递增计数器（不跨文档持久化）。
 */
import { EquationNumberingOptions } from 'chat-list/types/api/doc';
import { callMethod, runCommand, setScope } from './doc-utils';

/** 公式编号计数器 */
let equationCounter = 0;

/** 粗略判断一段文本是否像公式（含数学符号/希腊字母） */
function isEquationText(text: string): boolean {
  if (!text) return false;
  const trimmed = text.trim();
  if (trimmed.length > 80) return false;
  return /[\u2211\u222B\u221A\u2265\u2264\u2261\u00B1\u2202\u00D7\u00F7\u2192\u2190]/u.test(trimmed)
    || /[\u0391-\u03C9]/u.test(trimmed)
    || /\b[a-zA-Z]\s*=\s*[^\s]/.test(trimmed);
}

/** 解析编号格式，如 '(1)' -> prefix='(' suffix=')'；'[1]' -> prefix='[' suffix=']' */
function parseNumberFormat(format?: string): { prefix: string; suffix: string } {
  const placeholder = '1';
  let prefix = '(';
  let suffix = ')';
  if (format && format.includes(placeholder)) {
    const parts = format.split(placeholder);
    prefix = parts[0] || '(';
    suffix = parts.slice(1).join(placeholder) || ')';
  }
  return { prefix, suffix };
}

/**
 * 给当前选中的公式（或当前段落）追加编号。
 */
export const addEquationNumbering = async (options: EquationNumberingOptions = {}): Promise<void> => {
  const { prefix, suffix } = parseNumberFormat(options.numberFormat);

  let selected = '';
  try {
    selected = ((await callMethod<string>('GetSelectedText', [])) || '').trim();
  } catch (e) {
    // 忽略
  }

  equationCounter += 1;
  const num = equationCounter;
  setScope({ prefix, suffix, num, selected });
  await runCommand(() => {
    const doc = Api.GetDocument();
    // §N 只统计正文【顶层段落】（GetElementsCount()/GetElement() 直接返回的段落）；表格内段落
    // 不参与，故遇表格直接跳过。避开 GetAllParagraphs 会把页眉/页脚段落排到最前的
    // 问题（与 ooxml-executor 一致）。
    const paras = (function collectDocParagraphs(d: any): any[] {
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
    })(doc);
    let target = paras[paras.length - 1];
    if (Asc.scope.selected) {
      for (let pi = 0; pi < paras.length; pi++) {
        const p = paras[pi];
        if ((p.GetText() || '').includes(Asc.scope.selected)) {
          target = p;
          break;
        }
      }
    }
    target.AddText(` ${Asc.scope.prefix}${Asc.scope.num}${Asc.scope.suffix}`);
  });
};

/**
 * 批量给文档中的公式段落追加编号。
 */
export const batchAddEquationNumbering = async (options: EquationNumberingOptions = {}): Promise<void> => {
  const { prefix, suffix } = parseNumberFormat(options.numberFormat);
  const start = equationCounter;
  setScope({ prefix, suffix, start });

  const total = await new Promise<number>((resolve) => {
    try {
      (window as any).Asc.plugin.callCommand(
        () => {
          const doc = Api.GetDocument();
          // §N 只统计正文【顶层段落】（GetElementsCount()/GetElement() 直接返回的段落）；表格内段落
          // 不参与，故遇表格直接跳过。避开 GetAllParagraphs 会把页眉/页脚段落排到最前的
          // 问题（与 ooxml-executor 一致）。
          const paras = (function collectDocParagraphs(d: any): any[] {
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
          })(doc);
          let n = Asc.scope.start;
          paras.forEach((p: any) => {
            const text = p.GetText() || '';
            if (isEquationText(text)) {
              n += 1;
              p.AddText(` ${Asc.scope.prefix}${n}${Asc.scope.suffix}`);
            }
          });
          return n;
        },
        false,
        true,
        (v: any) => resolve(typeof v === 'number' ? v : Asc.scope.start)
      );
    } catch (e) {
      resolve(start);
    }
  });

  equationCounter = total;
};
