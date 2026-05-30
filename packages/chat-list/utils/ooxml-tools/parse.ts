/**
 * OOXML 解析模块
 *
 * 将 OOXML XML 字符串解析为 OoxmlHandle，供后续查询/编辑使用。
 * 不依赖 Office JavaScript API —— 纯前端通用实现。
 */

import { DOMParser } from '@xmldom/xmldom';
import type { OoxmlHandle } from './types';
import { OoxmlToolError } from './types';
import { resolveNamespace } from './utils/namespace';

let handleCounter = 0;

/**
 * 解析 OOXML 字符串，生成可操作的句柄
 *
 * @param xmlString OOXML XML 字符串（如 Word document.xml 的内容）
 * @returns OoxmlHandle，可传给 query / mutate 等工具
 * @throws {OoxmlToolError} XML 解析失败时抛出
 */
export function parseOoxml(xmlString: string): OoxmlHandle {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlString, 'text/xml');
  console.log(doc)
  // 检查解析错误（xmldom 会将错误放入 <parsererror> 节点）
  const errorNodes = doc.getElementsByTagName('parsererror');
  if (errorNodes.length > 0) {
    const preview = xmlString.substring(0, 200);
    throw new OoxmlToolError(
      `OOXML 解析失败: ${errorNodes[0].textContent}`,
      'PARSE_ERROR',
      { rawPreview: preview }
    );
  }

  const namespaces = resolveNamespace(doc);
  const docType = detectDocType(doc, namespaces);

  return {
    id: `handle_${++handleCounter}`,
    document: doc,
    rawXml: xmlString,
    docType,
    namespaces,
  };
}

/**
 * 从文档根元素检测文档类型
 */
function detectDocType(
  doc: Document,
  ns: Record<string, string>
): OoxmlHandle['docType'] {
  const root = doc.documentElement;
  if (!root) return 'word';

  const localName = root.localName || root.nodeName;

  // Word: 根元素为 w:document 或包含 wordprocessingml 命名空间
  const wordNs = ns.w || 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  if (
    localName === 'document' &&
    (root.namespaceURI === wordNs || ns.w === root.namespaceURI)
  ) {
    return 'word';
  }

  // Excel: 根元素为 x:worksheet 或包含 spreadsheetml 命名空间
  const excelNs = ns.x || 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  if (
    (localName === 'worksheet' || localName === 'workbook') &&
    (root.namespaceURI === excelNs || ns.x === root.namespaceURI)
  ) {
    return 'excel';
  }

  // PPT: 根元素为 p:sld 或 p:presentation
  const pptNs = ns.p || 'http://schemas.openxmlformats.org/presentationml/2006/main';
  if (
    (localName === 'sld' || localName === 'presentation' || localName === 'spTree') &&
    (root.namespaceURI === pptNs || ns.p === root.namespaceURI)
  ) {
    return 'powerpoint';
  }

  // 回退：根据常见 body 子元素判断
  const wordBody = doc.getElementsByTagNameNS(wordNs, 'body');
  if (wordBody.length > 0) return 'word';

  const excelSheet = doc.getElementsByTagNameNS(excelNs, 'sheetData');
  if (excelSheet.length > 0) return 'excel';

  return 'word';
}
