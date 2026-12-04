/**
 * OOXML 纯文本提取与字符映射模块
 *
 * 从 OOXML 文档中提取连续纯文本，并为每个文本片段建立字符偏移量
 * 到 OOXML 节点的双向映射表。
 */

import type { OoxmlHandle, TextMapping } from './types';
import { queryOoxml } from './query';

/** 文本提取结果 */
export interface TextExtractionResult {
  /** 连续纯文本 */
  plainText: string;
  /** 字符偏移到 OOXML 节点的映射 */
  mappings: TextMapping[];
}

/** 各文档类型的文本节点 XPath */
const TEXT_NODE_XPATHS: Record<string, string> = {
  word: '//w:t',
  excel: '//x:t | //x:r',
  powerpoint: '//a:t | //a:r | //p:t',
};

/**
 * 从 OOXML 文档提取纯文本及映射表
 *
 * @param handle          OOXML 句柄
 * @param additionalXPath 可选：额外查询的文本节点 XPath
 * @returns 纯文本 + 映射表
 */
export function extractText(
  handle: OoxmlHandle,
  additionalXPath?: string
): TextExtractionResult {
  const baseXPath = TEXT_NODE_XPATHS[handle.docType] || '//w:t | //x:t | //a:t | //a:r | //m:t';
  const xpath = additionalXPath ? `${baseXPath} | ${additionalXPath}` : baseXPath;

  const textNodes = queryOoxml(handle, xpath);

  let charOffset = 0;
  const mappings: TextMapping[] = [];

  for (const node of textNodes) {
    const text = node.textContent;
    if (text.length === 0) continue;

    mappings.push({
      charRange: [charOffset, charOffset + text.length],
      nodePath: node.nodePath,
      text,
    });

    charOffset += text.length;
  }

  return {
    plainText: mappings.map((m) => m.text).join(''),
    mappings,
  };
}

/**
 * 根据字符偏移量查找对应的文本映射
 *
 * @returns 匹配的映射项，未找到返回 null
 */
export function findMappingAtOffset(
  mappings: TextMapping[],
  offset: number
): TextMapping | null {
  for (const m of mappings) {
    if (offset >= m.charRange[0] && offset < m.charRange[1]) {
      return m;
    }
  }
  return null;
}

/**
 * 在所有映射中查找包含指定文本的映射项
 */
export function findMappingsByText(
  mappings: TextMapping[],
  searchText: string
): TextMapping[] {
  return mappings.filter((m) => m.text.includes(searchText));
}
