/**
 * OOXML XPath 查询模块
 *
 * 基于 xpath 库实现完整的 XPath 查询，
 * 通过 handle.namespaces 自动注册命名空间映射。
 */

import xpath from 'xpath';
import type { OoxmlHandle, NodeDescriptor } from './types';
import { OoxmlToolError } from './types';
import { buildNodePath } from './utils/path-builder';

// ── public API ───────────────────────────────────────────────

/**
 * 用 XPath 查询 OOXML 文档节点
 *
 * @param handle      OOXML 句柄
 * @param xpathStr    XPath 表达式
 * @param contextNode 可选的上下文节点（用于相对查询如 ".//w:t"）
 * @returns 匹配节点的描述符数组
 */
export function queryOoxml(
  handle: OoxmlHandle,
  xpathStr: string,
  contextNode?: Node
): NodeDescriptor[] {
  try {
    const select = xpath.useNamespaces(handle.namespaces);
    const context = contextNode || handle.document;

    const rawResult = select(xpathStr, context, false);
    const resultNodes: Node[] = (Array.isArray(rawResult) ? rawResult : [rawResult]).filter(
      (n): n is Node => n != null
    );

    return resultNodes.map((node, i) => {
      const el = node as Element;
      const prefix = el.prefix ?? null;

      const attrs: Record<string, string> = {};
      if (el.attributes) {
        for (let j = 0; j < el.attributes.length; j++) {
          const attr = el.attributes[j];
          attrs[attr.name] = attr.value;
        }
      }

      return {
        index: i,
        nodeName: prefix ? `${prefix}:${el.localName}` : el.localName || el.nodeName,
        attrs,
        textContent: el.textContent || '',
        nodePath: buildNodePath(node, handle),
        namespaceURI: el.namespaceURI || '',
      };
    });
  } catch (err: any) {
    throw new OoxmlToolError(
      `XPath 查询失败: ${err.message}`,
      'XPATH_ERROR',
      { xpath: xpathStr, originalError: err.message }
    );
  }
}

// ── re-export resolveNodeByPath for convenience ──────────────

export { resolveNodeByPath } from './utils/path-builder';
