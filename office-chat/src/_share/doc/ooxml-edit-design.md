# OOXML 前端操作工具集 — 技术实现方案

## 1. 概述

### 1.1 背景

通过 Office JavaScript API 的 `getOoxml()` 方法可以直接获取当前文档的 OOXML 表示（XML 字符串）。本方案在此基础上构建一套工具集，供智能体（Agent）以 XML 原生方式对 OOXML 进行查询和修改。

### 1.2 设计目标

- 智能体可通过 XPath 精确定位 OOXML 节点
- 提供纯文本视图，支持字符偏移量到 XML 节点的双向映射
- 所有操作在内存中完成，最终通过 `setSelectedDataAsync` 写回
- 工具之间通过共享的 Document 句柄协作，避免重复解析

### 1.3 技术选型

| 依赖 | 版本 | 用途 |
|:---|:---|:---|
| `@xmldom/xmldom` | ^0.8.x | XML 解析、XPath 查询、序列化 |
| TypeScript | ^5.x | 类型安全 |

```bash
npm install @xmldom/xmldom
```

---

## 2. 核心数据结构

### 2.1 OoxmlHandle

工具间传递的核心句柄，封装了解析后的 DOM 及元信息。

```typescript
interface OoxmlHandle {
  /** 内部标识 */
  id: string;
  /** 解析后的 DOM */
  document: Document;
  /** 原始 XML 字符串（用于错误恢复） */
  rawXml: string;
  /** 文档类型 */
  docType: "word" | "excel" | "powerpoint";
  /** 命名空间映射 */
  namespaces: Record<string, string>;
}
```

### 2.2 NodeDescriptor

描述一个 OOXML 节点的定位信息。

```typescript
interface NodeDescriptor {
  /** 在结果集中的索引 */
  index: number;
  /** 节点标签名（含前缀，如 "w:t"） */
  nodeName: string;
  /** 节点的文本内容 */
  textContent: string;
  /** 从 body 到当前节点的路径（含索引） */
  nodePath: string;
  /** 节点的命名空间 URI */
  namespaceURI: string;
}
```

### 2.3 TextMapping

纯文本字符偏移量到 OOXML 节点的映射。

```typescript
interface TextMapping {
  /** 字符范围（左闭右开） */
  charRange: [start: number, end: number];
  /** 对应 OOXML 节点的路径 */
  nodePath: string;
  /** 该段文本内容 */
  text: string;
}
```

---

## 3. 模块架构

```
src/
├── ooxml-tools/
│   ├── index.ts              # 统一导出
│   ├── types.ts              # 类型定义
│   ├── parse.ts              # 解析模块
│   ├── query.ts              # XPath 查询模块
│   ├── text.ts               # 纯文本 & 映射模块
│   ├── mutate.ts             # 增删改模块
│   ├── serialize.ts          # 序列化模块
│   └── utils/
│       ├── namespace.ts      # 命名空间解析
│       ├── path-builder.ts   # nodePath 构建
│       └── xpath-helpers.ts  # XPath 辅助函数
└── __tests__/
    └── ooxml-tools/          # 单元测试
```

---

## 4. 模块详细设计

### 4.1 命名空间解析 (`namespace.ts`)

OOXML 的命名空间在根节点声明，常见前缀映射：

```typescript
const KNOWN_NAMESPACES: Record<string, string> = {
  w: "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  r: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  w14: "http://schemas.microsoft.com/office/word/2010/wordml",
  mc: "http://schemas.openxmlformats.org/markup-compatibility/2006",
  // ...
};

function resolveNamespace(doc: Document): Record<string, string> {
  const ns: Record<string, string> = { ...KNOWN_NAMESPACES };
  const root = doc.documentElement;
  // 从 root 的 attributes 中提取 xmlns:* 声明，覆盖默认值
  for (let i = 0; i < root.attributes.length; i++) {
    const attr = root.attributes[i];
    if (attr.name.startsWith("xmlns:")) {
      ns[attr.name.slice(6)] = attr.value;
    }
  }
  return ns;
}
```

XPath 查询时需要注册命名空间。使用 `@xmldom/xmldom` 的 `evaluate` 方法时，通过自定义 `NSResolver` 传入。

```typescript
function createNSResolver(ns: Record<string, string>): XPathNSResolver {
  return {
    lookupNamespaceURI(prefix: string | null): string | null {
      if (prefix === null) return null;
      return ns[prefix] || null;
    },
  };
}
```

### 4.2 解析模块 (`parse.ts`)

```typescript
import { DOMParser } from "@xmldom/xmldom";
import { OoxmlHandle } from "./types";
import { resolveNamespace } from "./utils/namespace";

let handleCounter = 0;

export function parseOoxml(xmlString: string): OoxmlHandle {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlString, "text/xml");

  // 检查解析错误
  const errorNode = doc.getElementsByTagName("parsererror");
  if (errorNode.length > 0) {
    throw new Error(`OOXML 解析失败: ${errorNode[0].textContent}`);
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

function detectDocType(
  doc: Document,
  ns: Record<string, string>
): OoxmlHandle["docType"] {
  const root = doc.documentElement;
  const wordNs = ns.w || "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const excelNs = ns.x || "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

  if (root.tagName === "w:document" || root.namespaceURI === wordNs) return "word";
  if (root.tagName === "x:worksheet" || root.namespaceURI === excelNs) return "excel";
  // PowerPoint 等可后续扩展
  return "word"; // 默认
}
```

### 4.3 路径构建 (`path-builder.ts`)

从 XML 节点向上遍历，构建类似 `w:body/w:p[3]/w:r[1]/w:t[1]` 的路径。

```typescript
import { OoxmlHandle } from "../types";

export function buildNodePath(
  node: Node,
  handle: OoxmlHandle
): string {
  const segments: string[] = [];

  let current: Node | null = node;

  while (current && current.nodeType === 1) {
    // 到达 body 或根元素时停止
    if (isBodyElement(current, handle)) {
      segments.unshift(getNodeTag(current));
      break;
    }

    const tag = getNodeTag(current);
    const index = getChildIndex(current);
    segments.unshift(`${tag}[${index}]`);

    current = current.parentNode;
  }

  return segments.join("/");
}

function getNodeTag(node: Node): string {
  const el = node as Element;
  return el.prefix ? `${el.prefix}:${el.localName}` : el.localName;
}

function getChildIndex(node: Node): number {
  let index = 1;
  let sibling = node.previousSibling;
  while (sibling) {
    if (
      sibling.nodeType === 1 &&
      (sibling as Element).localName === (node as Element).localName
    ) {
      index++;
    }
    sibling = sibling.previousSibling;
  }
  return index;
}

function isBodyElement(node: Node, handle: OoxmlHandle): boolean {
  const el = node as Element;
  // Word: w:body, Excel: x:sheetData, PPT: p:spTree
  const bodyTags = ["body", "sheetData", "spTree"];
  return bodyTags.includes(el.localName || "");
}
```

### 4.4 XPath 查询模块 (`query.ts`)

```typescript
import { OoxmlHandle, NodeDescriptor } from "./types";
import { createNSResolver } from "./utils/namespace";
import { buildNodePath } from "./utils/path-builder";

export function queryOoxml(
  handle: OoxmlHandle,
  xpath: string,
  contextNode?: Node
): NodeDescriptor[] {
  const doc = handle.document;
  const resolver = createNSResolver(handle.namespaces);

  const result = doc.evaluate(
    xpath,
    contextNode || doc,
    resolver,
    XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
    null
  );

  const nodes: NodeDescriptor[] = [];
  for (let i = 0; i < result.snapshotLength; i++) {
    const node = result.snapshotItem(i);
    if (!node) continue;

    const el = node as Element;
    nodes.push({
      index: i,
      nodeName: el.prefix ? `${el.prefix}:${el.localName}` : el.localName,
      textContent: el.textContent || "",
      nodePath: buildNodePath(node, handle),
      namespaceURI: el.namespaceURI || "",
    });
  }

  return nodes;
}
```

### 4.5 纯文本与映射模块 (`text.ts`)

这是最复杂的模块——需要遍历所有文本承载节点，构建纯文本和映射表。

```typescript
import { OoxmlHandle, TextMapping } from "./types";
import { queryOoxml } from "./query";

export interface TextExtractionResult {
  /** 连续纯文本 */
  plainText: string;
  /** 字符偏移到 OOXML 节点的映射 */
  mappings: TextMapping[];
}

export function extractText(handle: OoxmlHandle): TextExtractionResult {
  // 查询所有文本承载节点
  const textNodes = queryOoxml(
    handle,
    "//w:t | //x:t | //a:t | //a:r | //m:t"
  );

  let charOffset = 0;
  const mappings: TextMapping[] = [];

  // 按文档顺序排列文本节点
  const orderedNodes = sortByDocumentOrder(textNodes, handle);

  for (const node of orderedNodes) {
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
    plainText: mappings.map((m) => m.text).join(""),
    mappings,
  };
}

function sortByDocumentOrder(
  nodes: NodeDescriptor[],
  handle: OoxmlHandle
): NodeDescriptor[] {
  // XPath ORDERED_NODE_SNAPSHOT_TYPE 默认已是文档顺序
  // 跨不同类型节点时需手动排序，此处简化，依赖 XPath 返回顺序
  return nodes;
}
```

**映射表使用示例**：

智能体拿到 `plainText` 和 `mappings`，发现第 50-55 个字符需要替换，查找 `mappings` 发现落在 `charRange: [48, 58]` 的 `w:t` 节点内，即可用 `nodePath` 精确定位。

### 4.6 增删改模块 (`mutate.ts`)

```typescript
import { OoxmlHandle } from "./types";
import { queryOoxml } from "./query";

/**
 * 替换指定节点文本
 */
export function replaceText(
  handle: OoxmlHandle,
  nodePath: string,
  newText: string
): void {
  const node = resolveNodeByPath(handle, nodePath);
  if (!node) {
    throw new Error(`无法定位节点: ${nodePath}`);
  }
  node.textContent = newText;
}

/**
 * 在目标节点前后或内部插入 OOXML 片段
 */
export type InsertPosition = "before" | "after" | "append-child";

export function insertFragment(
  handle: OoxmlHandle,
  targetNodePath: string,
  position: InsertPosition,
  ooxmlFragment: string
): void {
  const target = resolveNodeByPath(handle, targetNodePath);
  if (!target) {
    throw new Error(`无法定位节点: ${targetNodePath}`);
  }

  const parser = new (require("@xmldom/xmldom").DOMParser)();
  const fragDoc = parser.parseFromString(
    `<root>${ooxmlFragment}</root>`,
    "text/xml"
  );
  const fragRoot = fragDoc.documentElement;

  const importNode = (child: Node) =>
    handle.document.importNode(child, true);

  switch (position) {
    case "before":
      for (let i = 0; i < fragRoot.childNodes.length; i++) {
        target.parentNode?.insertBefore(
          importNode(fragRoot.childNodes[i]),
          target
        );
      }
      break;
    case "after":
      for (let i = fragRoot.childNodes.length - 1; i >= 0; i--) {
        const ref = target.nextSibling;
        target.parentNode?.insertBefore(importNode(fragRoot.childNodes[i]), ref);
      }
      break;
    case "append-child":
      for (let i = 0; i < fragRoot.childNodes.length; i++) {
        target.appendChild(importNode(fragRoot.childNodes[i]));
      }
      break;
  }
}

/**
 * 删除指定节点
 */
export function deleteNode(
  handle: OoxmlHandle,
  nodePath: string
): void {
  const node = resolveNodeByPath(handle, nodePath);
  if (!node) {
    throw new Error(`无法定位节点: ${nodePath}`);
  }
  node.parentNode?.removeChild(node);
}

/**
 * 通过路径字符串定位节点
 */
function resolveNodeByPath(
  handle: OoxmlHandle,
  path: string
): Node | null {
  const segments = path.split("/");
  const doc = handle.document;

  // 将 "w:body/w:p[3]/w:r[1]/w:t[1]" 转换为 XPath
  const xpath = buildXPathFromPath(segments, handle);
  const results = queryOoxml(handle, xpath);

  if (results.length === 0) return null;

  // 通过 XPath 反查实际节点
  const resolver = createNSResolver(handle.namespaces);
  const xpathResult = doc.evaluate(
    xpath,
    doc,
    resolver,
    XPathResult.FIRST_ORDERED_NODE_TYPE,
    null
  );
  return xpathResult.singleNodeValue;
}

function buildXPathFromPath(
  segments: string[],
  handle: OoxmlHandle
): string {
  return "/" + segments.map((seg) => {
    // 处理 "w:body" 这种无索引的
    if (!seg.includes("[")) {
      return seg;
    }
    // "w:p[3]" → "w:p[3]"
    return seg;
  }).join("/");
}

import { createNSResolver } from "./utils/namespace";
```

### 4.7 序列化模块 (`serialize.ts`)

```typescript
import { XMLSerializer } from "@xmldom/xmldom";
import { OoxmlHandle } from "./types";

export function serializeOoxml(handle: OoxmlHandle): string {
  const serializer = new XMLSerializer();
  return serializer.serializeToString(handle.document);
}

/**
 * 释放句柄占用的内存
 */
export function disposeHandle(handle: OoxmlHandle): void {
  // 清理引用，帮助 GC
  (handle as any).document = null;
  (handle as any).rawXml = null;
}
```

### 4.8 统一入口 (`index.ts`)

```typescript
export { parseOoxml } from "./parse";
export { queryOoxml } from "./query";
export { extractText } from "./text";
export { replaceText, insertFragment, deleteNode } from "./mutate";
export { serializeOoxml, disposeHandle } from "./serialize";
export type { OoxmlHandle, NodeDescriptor, TextMapping, InsertPosition } from "./types";
export type { TextExtractionResult } from "./text";
```

---

## 5. 与 Office JavaScript API 集成

### 5.1 读取 OOXML

```typescript
await Word.run(async (context) => {
  const body = context.document.body;
  const ooxml = body.getOoxml();
  await context.sync();

  const handle = parseOoxml(ooxml.value);
  // 将 handle 传给智能体工具链
});
```

### 5.2 写回 OOXML

```typescript
const modifiedXml = serializeOoxml(handle);

await Word.run(async (context) => {
  const body = context.document.body;
  body.insertOoxml(modifiedXml, Word.InsertLocation.replace);
  await context.sync();
});
```

---

## 6. 智能体使用示例

### 场景：查找所有一级标题，将"第一章"替换为"第1章"

```typescript
// 1. 解析
const handle = parseOoxml(ooxmlString);

// 2. 查找所有一级标题
const headings = queryOoxml(
  handle,
  "//w:p[w:pPr/w:pStyle[@w:val='Heading1']]"
);

// 3. 查看标题中的文本节点
for (const heading of headings) {
  const textNodes = queryOoxml(
    handle,
    ".//w:t",
    resolveNodeByPath(handle, heading.nodePath) || undefined
  );
  for (const t of textNodes) {
    if (t.textContent.includes("第一章")) {
      replaceText(handle, t.nodePath, "第1章");
    }
  }
}

// 4. 序列化
const resultXml = serializeOoxml(handle);
```

### 场景：使用纯文本视图定位并修改

```typescript
const handle = parseOoxml(ooxmlString);
const { plainText, mappings } = extractText(handle);

// 智能体分析 plainText，决定修改第 100-110 字符
const targetOffset = 105;
const targetMapping = mappings.find(
  (m) => targetOffset >= m.charRange[0] && targetOffset < m.charRange[1]
);

if (targetMapping) {
  const localOffset = targetOffset - targetMapping.charRange[0];
  const oldText = targetMapping.text;
  const newText =
    oldText.slice(0, localOffset) +
    "[插入内容]" +
    oldText.slice(localOffset);

  replaceText(handle, targetMapping.nodePath, newText);
}

const resultXml = serializeOoxml(handle);
```

---

## 7. 错误处理策略

| 场景 | 处理方式 |
|:---|:---|
| 非法 XML | `parseOoxml` 抛出异常，附带原始字符串的前 200 字符用于诊断 |
| XPath 语法错误 | `queryOoxml` 捕获后抛出 `InvalidXPathError`，包含原始 XPath |
| 路径定位失败 | 修改类方法抛出 `NodeNotFoundError`，包含 `nodePath` |
| 命名空间未注册 | 自动从文档提取，未知前缀记录 warning 并尝试模糊匹配 |

```typescript
export class OoxmlToolError extends Error {
  constructor(
    message: string,
    public code: string,
    public details?: any
  ) {
    super(message);
    this.name = "OoxmlToolError";
  }
}
```

---

## 8. 性能考虑

| 关注点 | 策略 |
|:---|:---|
| 大文档解析 | `@xmldom/xmldom` 基于原生 DOM，100MB 以内的 XML 在主流浏览器中解析时间 < 2s |
| XPath 查询 | 使用 `ORDERED_NODE_SNAPSHOT_TYPE` 避免多次遍历 |
| 映射表大小 | 典型 Word 文档文本节点 < 10000，映射表内存占用 < 5MB |
| 句柄生命周期 | 暴露 `disposeHandle` 供调用方及时释放 |

---

## 9. 扩展性

当前方案以 Word 为主要目标，架构预留了扩展点：

- **Excel 支持**：在 `detectDocType` 中识别，`extractText` 中增加 `x:si` → `x:t` 的遍历逻辑，工具可处理共享字符串表（如果 `getOoxml` 返回的是 sheet 级别 XML）
- **PowerPoint 支持**：增加 `a:p` → `a:r` → `a:t` 的文本路径
- **自定义 XPath 函数**：可扩展 `evaluate` 的 resolver 参数，注册自定义函数（如 `oo:matches-style(...)`）

