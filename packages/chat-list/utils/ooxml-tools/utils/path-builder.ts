/**
 * OOXML 节点路径构建与解析
 *
 * 路径格式: w:body/w:p[3]/w:r[1]/w:t[1]
 * - 从文档的 body 元素开始
 * - segment 包含 tagName 和可选的 [index]
 * - index 仅计数同级同 tagName 的元素（1-based）
 */

import type { OoxmlHandle } from '../types';
import { parseTagName } from './namespace';

/** Word/Excel/PPT 的 body 元素 localName */
const BODY_TAGS = new Set([
  'body',        // Word: w:body
  'sheetData',   // Excel: x:sheetData
  'sld',         // PPT: p:sld
  'spTree',      // PPT 形状树
]);

function isBodyElement(el: Element, _handle: OoxmlHandle): boolean {
  return BODY_TAGS.has(el.localName || '');
}

/**
 * 获取元素标签名（含前缀）
 */
function getNodeTag(el: Element): string {
  const { prefix, localName } = parseTagName(el);
  return prefix ? `${prefix}:${localName}` : localName;
}

/**
 * 获取当前元素在同级同 tagName 兄弟中的 1-based 索引
 */
function getChildIndex(node: Node): number {
  let index = 1;
  let sibling = node.previousSibling;
  const el = node as Element;
  const targetLocal = el.localName;
  const targetNs = el.namespaceURI;

  while (sibling) {
    if (sibling.nodeType === 1) {
      const s = sibling as Element;
      if (s.localName === targetLocal && s.namespaceURI === targetNs) {
        index++;
      }
    }
    sibling = sibling.previousSibling;
  }
  return index;
}

/**
 * 从 XML 节点向上遍历，构建从 body 到该节点的路径
 */
export function buildNodePath(node: Node, handle: OoxmlHandle): string {
  const segments: string[] = [];
  let current: Node | null = node;

  while (current && current.nodeType === 1) {
    const el = current as Element;
    const tag = getNodeTag(el);

    if (isBodyElement(el, handle)) {
      segments.unshift(tag);
      break;
    }

    const index = getChildIndex(current);
    segments.unshift(`${tag}[${index}]`);

    current = current.parentNode;
  }

  return segments.join('/');
}

/**
 * 通过路径字符串定位节点（DOM 树遍历，不依赖 XPath）
 *
 * @param handle OOXML 句柄
 * @param path   路径字符串，如 "w:body/w:p[3]/w:r[1]/w:t[1]"
 * @returns 匹配的 DOM 节点，未找到返回 null
 */
export function resolveNodeByPath(
  handle: OoxmlHandle,
  path: string
): Node | null {
  const segments = path.split('/').filter((s) => s.length > 0);
  if (segments.length === 0) return null;

  const doc = handle.document;

  // 第一步：找到 body 元素（第一个 segment 不含 [index]）
  const firstSeg = segments[0];
  const firstTag = firstSeg.replace(/\[\d+\]$/, '');
  const { prefix: firstPrefix, localName: firstLocal } = parseTagNameFromParts(firstTag, handle);

  let current: Element | null = findFirstChildByTag(
    doc.documentElement,
    firstLocal,
    firstPrefix ? handle.namespaces[firstPrefix] || null : null,
    true // recursive search for body element
  );

  if (!current) return null;

  // 后续 segments
  for (let i = 1; i < segments.length; i++) {
    const seg = segments[i];
    const match = seg.match(/^([^[]+)(?:\[(\d+)\])?$/);
    if (!match) return null;

    const tagName = match[1];
    let index = match[2] ? parseInt(match[2], 10) : 1;
    const { prefix, localName } = parseTagNameFromParts(tagName, handle);
    const nsUri = prefix ? handle.namespaces[prefix] || null : null;

    current = findNthChildByTag(current, localName, nsUri, index);
    if (!current) return null;
  }

  return current;
}

/**
 * 从 tagName 字符串（如 "w:p"）解析出前缀和本地名
 */
function parseTagNameFromParts(
  tagName: string,
  handle: OoxmlHandle
): { prefix: string | null; localName: string } {
  const colonIdx = tagName.indexOf(':');
  if (colonIdx >= 0) {
    return {
      prefix: tagName.substring(0, colonIdx),
      localName: tagName.substring(colonIdx + 1),
    };
  }
  return { prefix: null, localName: tagName };
}

/**
 * 在指定节点下递归查找第一个匹配 tag 的元素
 */
function findFirstChildByTag(
  root: Element,
  localName: string,
  nsUri: string | null,
  recursive: boolean
): Element | null {
  const children = root.childNodes;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.nodeType !== 1) continue;
    const el = child as Element;
    if (el.localName === localName) {
      if (nsUri === null || el.namespaceURI === nsUri) {
        return el;
      }
    }
    if (recursive) {
      const found = findFirstChildByTag(el, localName, nsUri, true);
      if (found) return found;
    }
  }
  return null;
}

/**
 * 在指定节点的直接子节点中，查找第 n 个匹配 tag 的元素（1-based）
 */
function findNthChildByTag(
  parent: Element,
  localName: string,
  nsUri: string | null,
  n: number
): Element | null {
  let count = 0;
  const children = parent.childNodes;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.nodeType !== 1) continue;
    const el = child as Element;
    if (el.localName === localName) {
      if (nsUri === null || el.namespaceURI === nsUri) {
        count++;
        if (count === n) return el;
      }
    }
  }
  return null;
}
