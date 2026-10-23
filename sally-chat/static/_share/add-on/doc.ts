/**
 * 文档 API 门面（ONLYOFFICE）
 *
 * 本文件只做 re-export，不包含业务逻辑。
 * 各领域实现按职责拆分在下面的模块中：
 *   - doc-insert.ts   插入：文本 / 图片 / 表格 / 文件 / 脚注 / 标题 / 段落
 *   - doc-read.ts     读取：选中文本 / 图片信息 / 文档内容 / OOXML 读写 / deselect
 *   - doc-edit.ts     编辑：选区事件 / 脚本 / 光标 / 去换行 / 替换+批注 / 弹窗 / 侧面板
 *   - doc-style.ts    样式：标题 / 段落 / 表格 / 列表 / 图片样式
 *   - doc-review.ts   评论：添加 / 读取 / 回复 / 删除
 *   - doc-references.ts  参考文献生成
 *   - equation.ts     公式编号
 *   - ooxml-executor.ts  指令执行器
 */
// 插入
export { insertText, insertImage, insertTable, insertFileFromBase64, insertFootnote, insertTitle, insertParagraph } from './doc-insert';
// 读取
export { getSelectedText, deselect, getSelectedImageInfo, getDocumentContent, getDocumentStructure, getOoxml, updateOoxml, updateDocumentContent, extractImages } from './doc-read';
// 编辑
export { registSelectEvent, runScript, moveCursor, removeLineBreaks, replaceTextAndComment, openDialog, showSidePanel } from './doc-edit';
// 样式
export { setTitleStyle, setTitlesStyle, setParagraphStyle, setTableStyle, setListStyle, setImageStyle, getCurrentCursorStyle } from './doc-style';
// 评论
export { getComments, replyToComments, deleteComments, addComment } from './doc-review';
// 参考文献
export { generateDocumentReferences } from './doc-references';
// 公式编号
export { addEquationNumbering, batchAddEquationNumbering } from './equation';
// 指令执行器
export { executeCommands } from './ooxml-executor';
// 底层工具
export { callMethod, runCommand, setScope, isPluginReady, pxToEmu, mmToEmu, ptToHalfPoints, normalizeColor } from './doc-utils';
