/**
 * OOXML 前端操作工具集
 *
 * 提供 OOXML 的解析、查询、修改、序列化全套 API。
 * 不依赖 Office JavaScript API —— 可在任意前端环境使用。
 *
 * @example
 * ```ts
 * import { parseOoxml, queryOoxml, replaceText, serializeOoxml } from './ooxml-tools';
 *
 * const handle = parseOoxml(xmlString);
 * const headings = queryOoxml(handle, "//w:p[w:pPr/w:pStyle[@w:val='Heading1']]");
 * // ... 修改 ...
 * const result = serializeOoxml(handle);
 * ```
 */

// -- parse --
export { parseOoxml } from './parse';

// -- query --
export { queryOoxml } from './query';

// -- text --
export { extractText, findMappingAtOffset, findMappingsByText } from './text';
export type { TextExtractionResult } from './text';

// -- mutate --
export {
  replaceText,
  setAttribute,
  insertFragment,
  deleteNode,
  cloneNode,
} from './mutate';

// -- serialize --
export { serializeOoxml, serializeNode, disposeHandle } from './serialize';

// -- clean --
export { stripNoiseAttrs } from './clean';

// -- reader (high-level document navigation) --
export {
  OoxmlDocumentReader,
  getOoxmlMap,
  readOoxml,
} from './reader';
export type {
  IOoxmlDocMapOptions,
  IOoxmlHeading,
  IOoxmlParagraph,
  IOoxmlTable,
  IOoxmlImage,
  IOoxmlDocMap,
  IOoxmlReadOptions,
  IOoxmlReadMetadata,
  IOoxmlReadResponse,
} from './reader';

// -- types --
export type {
  OoxmlHandle,
  NodeDescriptor,
  TextMapping,
  InsertPosition,
} from './types';
export { OoxmlToolError } from './types';

// -- utils (selective) --
export { buildNodePath, resolveNodeByPath } from './utils/path-builder';
export { KNOWN_NAMESPACES, resolveNamespace, createNSResolver } from './utils/namespace';
