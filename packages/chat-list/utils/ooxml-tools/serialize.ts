/**
 * OOXML 序列化模块
 *
 * 将修改后的 DOM 序列化回 XML 字符串。
 */

import { XMLSerializer } from '@xmldom/xmldom';
import type { OoxmlHandle } from './types';
import { resolveNodeByPath } from './utils/path-builder';
import { OoxmlToolError } from './types';

/**
 * 将 OoxmlHandle 序列化回 XML 字符串
 * @returns 完整的 XML 字符串
 */
export function serializeOoxml(handle: OoxmlHandle): string {
  const serializer = new XMLSerializer();
  return serializer.serializeToString(handle.document);
}

/**
 * 序列化单个节点的 OOXML（outerHTML）
 *
 * @param handle   OOXML 句柄
 * @param nodePath 节点路径，如 "w:body/w:p[3]"
 * @returns 该节点的完整 OOXML 字符串
 * @throws {OoxmlToolError} 节点定位失败时抛出
 */
export function serializeNode(handle: OoxmlHandle, nodePath: string): string {
  const node = resolveNodeByPath(handle, nodePath);
  if (!node) {
    throw new OoxmlToolError(
      `无法定位节点: ${nodePath}`,
      'NODE_NOT_FOUND',
      { nodePath }
    );
  }
  const serializer = new XMLSerializer();
  return serializer.serializeToString(node);
}

/**
 * 释放句柄占用的内存（清除内部引用，帮助垃圾回收）
 */
export function disposeHandle(handle: OoxmlHandle): void {
  (handle as any).document = null;
  (handle as any).rawXml = null;
}
