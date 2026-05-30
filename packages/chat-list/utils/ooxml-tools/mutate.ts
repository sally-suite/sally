/**
 * OOXML 增删改模块
 *
 * 提供节点替换、插入、删除等操作。
 * 所有修改直接在 OoxmlHandle 内部的 DOM 上进行。
 */

import { DOMParser } from '@xmldom/xmldom';
import xpath from 'xpath';
import type { OoxmlHandle, InsertPosition } from './types';
import { OoxmlToolError } from './types';
import { resolveNodeByPath } from './utils/path-builder';

/**
 * 替换指定节点的文本内容
 *
 * @throws {OoxmlToolError} 节点定位失败时抛出
 */
export function replaceText(
  handle: OoxmlHandle,
  nodePath: string,
  newText: string
): void {
  const node = resolveNode(handle, nodePath);
  if (!node) {
    throw new OoxmlToolError(
      `无法定位节点: ${nodePath}`,
      'NODE_NOT_FOUND',
      { nodePath }
    );
  }
  node.textContent = newText;
}

/**
 * 解析目标节点，支持 XPath 和 nodePath 两种格式。
 */
function resolveNode(handle: OoxmlHandle, path: string): Node | null {
  if (path.startsWith('//') || path.startsWith('/')) {
    const select = xpath.useNamespaces(handle.namespaces);
    const result = select(path, handle.document, false);
    if (result && typeof result === 'object' && 'nodeType' in result) {
      return result as Node;
    }
    const arr = result as ArrayLike<Node>;
    return arr?.[0] ?? null;
  }
  return resolveNodeByPath(handle, path);
}

/**
 * 替换指定节点的属性值，支持 XPath 或 nodePath 定位节点。
 *
 * @throws {OoxmlToolError} 节点定位失败时抛出
 */
export function setAttribute(
  handle: OoxmlHandle,
  nodePath: string,
  attrName: string,
  value: string
): void {
  const node = resolveNode(handle, nodePath);
  if (!node) {
    throw new OoxmlToolError(
      `无法定位节点: ${nodePath}`,
      'NODE_NOT_FOUND',
      { nodePath }
    );
  }
  (node as Element).setAttribute(attrName, value);
}

/**
 * 在目标节点前后或内部插入 OOXML 片段
 *
 * @param handle         OOXML 句柄
 * @param targetNodePath 目标节点路径
 * @param position       插入位置（before/after/append-child/prepend-child）
 * @param ooxmlFragment  要插入的 OOXML 片段字符串
 *
 * @throws {OoxmlToolError} 节点定位或片段解析失败时抛出
 */
export function insertFragment(
  handle: OoxmlHandle,
  targetNodePath: string,
  position: InsertPosition,
  ooxmlFragment: string
): void {
  const target = resolveNode(handle, targetNodePath);
  if (!target) {
    throw new OoxmlToolError(
      `无法定位节点: ${targetNodePath}`,
      'NODE_NOT_FOUND',
      { targetNodePath }
    );
  }

  // 将 OOXML 片段解析为 DOM 节点
  // 使用 handle 中已解析的 namespace 声明，支持 w/r/m/a/wp 等所有命名空间
  const nsDecls = Object.entries(handle.namespaces)
    .map(([prefix, uri]) => `xmlns:${prefix}="${uri}"`)
    .join(' ');
  const parser = new DOMParser();
  const fragDoc = parser.parseFromString(
    `<root ${nsDecls}>${ooxmlFragment}</root>`,
    'text/xml'
  );
  const fragRoot = fragDoc.documentElement;

  if (!fragRoot) {
    throw new OoxmlToolError(
      'OOXML 片段解析失败',
      'FRAGMENT_PARSE_ERROR',
      { fragment: ooxmlFragment.substring(0, 200) }
    );
  }

  const children = Array.from(fragRoot.childNodes);

  switch (position) {
    case 'before':
      for (let i = 0; i < children.length; i++) {
        const imported = handle.document.importNode(children[i], true);
        target.parentNode?.insertBefore(imported, target);
      }
      break;

    case 'after':
      // 反向插入以保持顺序
      for (let i = children.length - 1; i >= 0; i--) {
        const imported = handle.document.importNode(children[i], true);
        const ref = target.nextSibling;
        target.parentNode?.insertBefore(imported, ref);
      }
      break;

    case 'append-child':
      for (let i = 0; i < children.length; i++) {
        const imported = handle.document.importNode(children[i], true);
        target.appendChild(imported);
      }
      break;

    case 'prepend-child':
      for (let i = children.length - 1; i >= 0; i--) {
        const imported = handle.document.importNode(children[i], true);
        const firstChild = target.firstChild;
        target.insertBefore(imported, firstChild);
      }
      break;
  }
}

/**
 * 删除指定节点
 *
 * @throws {OoxmlToolError} 节点定位失败时抛出
 */
export function deleteNode(
  handle: OoxmlHandle,
  nodePath: string
): void {
  const node = resolveNode(handle, nodePath);
  if (!node) {
    throw new OoxmlToolError(
      `无法定位节点: ${nodePath}`,
      'NODE_NOT_FOUND',
      { nodePath }
    );
  }
  node.parentNode?.removeChild(node);
}

/**
 * 克隆指定节点并追加到目标位置
 */
export function cloneNode(
  handle: OoxmlHandle,
  sourceNodePath: string,
  targetNodePath: string,
  position: 'before' | 'after' | 'append-child'
): void {
  const source = resolveNode(handle, sourceNodePath);
  if (!source) {
    throw new OoxmlToolError(
      `无法定位源节点: ${sourceNodePath}`,
      'NODE_NOT_FOUND',
      { nodePath: sourceNodePath }
    );
  }

  const target = resolveNode(handle, targetNodePath);
  if (!target) {
    throw new OoxmlToolError(
      `无法定位目标节点: ${targetNodePath}`,
      'NODE_NOT_FOUND',
      { nodePath: targetNodePath }
    );
  }

  const clone = source.cloneNode(true);

  switch (position) {
    case 'before':
      target.parentNode?.insertBefore(clone, target);
      break;
    case 'after':
      target.parentNode?.insertBefore(clone, target.nextSibling);
      break;
    case 'append-child':
      target.appendChild(clone);
      break;
  }
}
