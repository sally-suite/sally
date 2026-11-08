/**
 * 锚点编号的“文档顺序块”纯逻辑（无编辑器依赖）
 *
 * 生成端 doc-read 用 doc.ToJSON().content 渲染 §N/Tn 锚点文本；执行端 ooxml-executor
 * 在 callCommand 内用 doc.GetElementsCount()/GetElement() 遍历正文取顶层段落活对象。
 * 二者遍历的是同一套
 * 文档顺序顶层段落（§N 只数顶层段落、不含表格内段落，与执行端 GetElementsCount()/GetElement() 一致），
 * 顺序天然一致。注意：不能用 doc.GetAllParagraphs()——设置页眉/页脚时它会把这些段落排到最前。
 *
 * 本模块收拢生成端对 ToJSON 内容的块提取逻辑：
 *   - buildDocumentBlocks —— 从 ToJSON.content 提取文档顺序块（生成端渲染用）
 *
 * 注意：callCommand 会把函数转成字符串在编辑器内运行，无法引用本模块；
 * 因此本模块只提供“作用于可序列化数据”的纯函数，供插件上下文（callCommand 之外）调用。
 */
import { AnchorBlock } from './paragraph-anchors';

/** 从 ToJSON.content 提取文档顺序块（paragraph 参与 §N；table 为 Tn，其内段落由渲染端计入 §N 偏移） */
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
