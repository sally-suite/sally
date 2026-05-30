/**
 * OOXML 命名空间解析工具
 */

/** 已知命名空间映射 */
export const KNOWN_NAMESPACES: Record<string, string> = {
  w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  w14: 'http://schemas.microsoft.com/office/word/2010/wordml',
  w15: 'http://schemas.microsoft.com/office/word/2012/wordml',
  wp: 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  pic: 'http://schemas.openxmlformats.org/drawingml/2006/picture',
  mc: 'http://schemas.openxmlformats.org/markup-compatibility/2006',
  x: 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
  p: 'http://schemas.openxmlformats.org/presentationml/2006/main',
  m: 'http://schemas.openxmlformats.org/officeDocument/2006/math',
};

/**
 * 从解析后的文档中提取命名空间映射
 * 以 KNOWN_NAMESPACES 为基准，文档中的声明会覆盖默认值
 */
export function resolveNamespace(doc: Document): Record<string, string> {
  const ns: Record<string, string> = { ...KNOWN_NAMESPACES };
  const root = doc.documentElement;
  if (!root) return ns;

  // 从 root 的 attributes 中提取 xmlns:* 声明
  for (let i = 0; i < root.attributes.length; i++) {
    const attr = root.attributes[i];
    if (attr.name.startsWith('xmlns:')) {
      ns[attr.name.slice(6)] = attr.value;
    } else if (attr.name === 'xmlns') {
      // 默认命名空间
      ns[''] = attr.value;
    }
  }
  return ns;
}

/**
 * 根据前缀查找命名空间 URI
 */
export function lookupNamespaceURI(
  prefix: string | null,
  namespaces: Record<string, string>
): string | null {
  if (prefix === null || prefix === '') return namespaces[''] || null;
  return namespaces[prefix] || null;
}

/**
 * 根据 URI 查找前缀
 */
export function lookupPrefix(
  uri: string,
  namespaces: Record<string, string>
): string | null {
  for (const [prefix, nsUri] of Object.entries(namespaces)) {
    if (nsUri === uri) return prefix || null;
  }
  return null;
}

/**
 * 创建 XPath NSResolver
 * 注意：不同环境下 evaluate 对 resolver 的要求不同
 */
export function createNSResolver(
  namespaces: Record<string, string>
): (prefix: string | null) => string | null {
  return (prefix: string | null): string | null => {
    return lookupNamespaceURI(prefix, namespaces);
  };
}

/**
 * 从元素标签名中解析前缀和本地名
 */
export function parseTagName(
  el: Element
): { prefix: string | null; localName: string } {
  if (el.prefix !== undefined && el.prefix !== null) {
    return { prefix: el.prefix || null, localName: el.localName };
  }
  // 回退：从 nodeName 解析
  const colonIdx = el.nodeName.indexOf(':');
  if (colonIdx >= 0) {
    return {
      prefix: el.nodeName.substring(0, colonIdx),
      localName: el.nodeName.substring(colonIdx + 1),
    };
  }
  return { prefix: null, localName: el.nodeName };
}
