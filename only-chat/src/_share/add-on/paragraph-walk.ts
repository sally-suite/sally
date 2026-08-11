/**
 * 锚点编号的“文档顺序块”纯逻辑（无编辑器依赖）
 *
 * 生成端 doc-read 用 doc.ToJSON().content 渲染 §N/Tn 锚点文本；执行端 ooxml-executor
 * 在 callCommand 内用 doc.GetElement(i) 遍历顶层块取活对象。二者遍历的是同一套顶层文档块
 * （段落 paragraph / 表格 table，表格为单块、单元格段落不参与顶层计数），顺序天然一致。
 *
 * 本模块收拢生成端对 ToJSON 内容的块提取逻辑：
 *   - buildDocumentBlocks —— 从 ToJSON.content 提取文档顺序块（生成端渲染用）
 *
 * 注意：callCommand 会把函数转成字符串在编辑器内运行，无法引用本模块；
 * 因此本模块只提供“作用于可序列化数据”的纯函数，供插件上下文（callCommand 之外）调用。
 */
import { AnchorBlock } from './paragraph-anchors';

/** 从 ToJSON.content 提取文档顺序块（paragraph 参与 §N；table 为 Tn） */
export function buildDocumentBlocks(content: any[]): AnchorBlock[] {
  const blocks: AnchorBlock[] = [];
  for (let i = 0; i < (content || []).length; i++) {
    const it = content[i];
    if (!it) continue;
    if (it.type === 'paragraph') {
      blocks.push({ kind: 'paragraph', para: it });
    } else if (it.type === 'table') {
      blocks.push({ kind: 'table', table: it });
    }
  }
  return blocks;
}
