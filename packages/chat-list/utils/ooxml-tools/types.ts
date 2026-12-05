/**
 * OOXML 工具集 — 核心类型定义
 */

/** 工具间传递的核心句柄 */
export interface OoxmlHandle {
  /** 内部标识 */
  id: string;
  /** 解析后的 DOM */
  document: Document;
  /** 原始 XML 字符串（用于错误恢复） */
  rawXml: string;
  /** 文档类型 */
  docType: 'word' | 'excel' | 'powerpoint';
  /** 命名空间映射 prefix → URI */
  namespaces: Record<string, string>;
}

/** 描述一个 OOXML 节点的定位信息 */
export interface NodeDescriptor {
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
  /** 节点属性（属性名 → 属性值） */
  attrs: Record<string, string>;
  /** 内部 DOM 节点引用 */
  _node?: Node;
}

/** 纯文本字符偏移量到 OOXML 节点的映射 */
export interface TextMapping {
  /** 字符范围（左闭右开） */
  charRange: [start: number, end: number];
  /** 对应 OOXML 节点的路径 */
  nodePath: string;
  /** 该段文本内容 */
  text: string;
}

/** 插入位置 */
export type InsertPosition = 'before' | 'after' | 'append-child' | 'prepend-child';

/** OOXML 工具集错误 */
export class OoxmlToolError extends Error {
  code: string;
  details?: any;

  constructor(message: string, code: string, details?: any) {
    super(message);
    this.name = 'OoxmlToolError';
    this.code = code;
    this.details = details;
  }
}
