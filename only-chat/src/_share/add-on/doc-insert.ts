/**
 * 文档插入类操作（ONLYOFFICE）
 *
 * 负责向文档中插入文本、图片、表格、文件、脚注、标题与段落。
 * 大部分操作通过 callCommand 使用 Office JS 语法（Api.GetDocument() 等）完成；
 * 纯文本/HTML 直接使用 executeMethod（PasteText / PasteHtml）更简单可靠。
 */
import { IInsertTextOption, Footnote } from 'chat-list/types/api/doc';
import { ITableOption } from 'chat-list/types/api/sheet';
import { callMethod, runCommand, setScope, pxToEmu, ptToHalfPoints } from './doc-utils';
import { executeCommands } from './ooxml-executor';

/**
 * 插入文本。
 *
 * 统一走 insert_element 渲染管线（markdown -> html -> plan -> buildBlocks 用 Api 逐 run 重建），
 * 不依赖 PasteHtml —— 避免粘贴对英文排版/字体处理不可靠的问题，格式渲染是确定性的。
 *
 * 不提供锚点时在【光标位置】插入（InsertContent 自动替换选区、并在段落中间正确切分段落）；
 * 提供 anchor（§N/Tn/§0）时按锚点相对位置插入。
 * type = 'title' / 'paragraph' 时沿用对应的专用方法。
 */
export const insertText = async (value: string, options: IInsertTextOption = {}): Promise<void> => {
  const { type = 'markdown', anchor } = options || {};
  console.log('[only-chat] insertText:');
  console.log(value);
  console.log(options);
  if (!value) return;

  if (type === 'title') {
    await insertTitle(value, 1);
    return;
  }
  if (type === 'paragraph') {
    await insertParagraph(value);
    return;
  }

  // markdown / text / html 统一走 insert_element 命令；无锚点时为 '§c'（光标）。
  const result = await executeCommands([
    {
      action: 'insert_element',
      anchor: anchor || '§c',
      style: 'P',
      text: value,
    },
  ]);
  if (!result.success) {
    const reason = (result.failed && result.failed[0] && result.failed[0].reason) || '指令执行失败';
    throw new Error(`插入失败: ${reason}`);
  }
};

/**
 * 插入图片。
 *
 * 使用 callCommand 在光标处插入一个含图片绘制的段落。
 * width / height 单位为像素，转换为 EMU 后传给 Api.CreateImage。
 */
export const insertImage = async (
  base64: string,
  width?: number,
  height?: number,
  _altTitle?: string,
  _altDescription?: string,
  _position?: string
): Promise<void> => {
  const dataUrl = base64.startsWith('data:')
    ? base64
    : `data:image/png;base64,${base64}`;
  const w = pxToEmu(width || 100);
  const h = pxToEmu(height || 100);

  setScope({ src: dataUrl, w, h });
  await runCommand(() => {
    const doc = Api.GetDocument();
    const paragraph = Api.CreateParagraph();
    paragraph.AddDrawing(Api.CreateImage(Asc.scope.src, Asc.scope.w, Asc.scope.h));
    doc.InsertContent([paragraph]);
  });
};

/**
 * 插入表格。
 *
 * 使用 callCommand + Api.CreateTable 创建表格并填充数据，
 * 首行作为表头：加粗、设置表头颜色与字体颜色；其余行做斑马纹底纹。
 */
export const insertTable = async (values: string[][], options: ITableOption = {}): Promise<void> => {
  const {
    headerRowColor = '#80cf9c',
    headerFontColor = '#000000',
    firstRowColor = '#ffffff',
    secondRowColor = '#eaf8f0',
    rowFontColor = '#000000',
  } = options;

  if (!values || values.length === 0 || !values[0]) {
    return;
  }
  const rows = values.length;
  const cols = values[0].length;

  // ptToHalfPoints 只能在调用环境（插件侧）计算，命令函数运行在与插件隔离的上下文中，
  // 只能通过 Asc.scope 读取外部数据，因此这里先换算好字号（半磅）再传给命令函数。
  const headerFontSize = ptToHalfPoints(11);
  const rowFontSize = ptToHalfPoints(10.5);

  setScope({ values, rows, cols, headerRowColor, headerFontColor, firstRowColor, secondRowColor, rowFontColor, headerFontSize, rowFontSize });
  await runCommand(() => {
    const doc = Api.GetDocument();
    const table = Api.CreateTable(Asc.scope.rows, Asc.scope.cols);
    table.SetWidth('percent', 100);

    // 参考官方示例：基于 "Bordered" 创建自定义表格样式并应用到表格上。
    // 注意必须先应用样式再修改单元格，否则后应用的样式会用默认的表头/底纹覆盖
    // 前面设置的单元格属性，导致文字带上默认底色、垂直对齐失效。
    const tableStyle = doc.CreateStyle('CustomTableStyle', 'table');
    tableStyle.SetBasedOn(doc.GetStyle('Bordered'));
    const cellPr = tableStyle.GetTableCellPr();
    // 单元格上下内边距，避免文字紧贴单元格边缘
    cellPr.SetCellMarginTop(40);
    cellPr.SetCellMarginBottom(40);
    table.SetStyle(tableStyle);

    // 表头行：背景色 + 加粗 + 表头字体色 + 水平居中 + 垂直居中
    const headerRow = table.GetRow(0);
    headerRow.SetBackgroundColor(Api.HexColor(Asc.scope.headerRowColor));
    for (let c = 0; c < Asc.scope.cols; c++) {
      const cell = table.GetCell(0, c);
      cell.SetVerticalAlign('center');
      // 复用单元格自带的段落（GetElement(0)），而不是 RemoveAllElements 后新建段落：
      // 新建的 Api.CreateParagraph() 属于文档 "Normal" 上下文，不会继承表格样式的
      // 底纹清除属性，会导致文字出现白色背景而单元格却有底色（两者不一致）。
      const paragraph = cell.GetContent().GetElement(0);
      // AddText 返回 ApiRun，段落内文本的加粗/颜色/字号需作用到 run 上
      const run = paragraph.AddText(Asc.scope.values[0][c]);
      run.SetBold(true);
      run.SetColor(Asc.scope.headerFontColor);
      run.SetFontSize(Asc.scope.headerFontSize);
      // 水平居中
      paragraph.SetJc('center');
    }

    // 数据行：斑马纹背景色 + 垂直居中 + 水平居中
    for (let r = 1; r < Asc.scope.rows; r++) {
      const row = table.GetRow(r);
      const rowColor = r % 2 === 0 ? Asc.scope.secondRowColor : Asc.scope.firstRowColor;
      row.SetBackgroundColor(Api.HexColor(rowColor));
      for (let c = 0; c < Asc.scope.cols; c++) {
        const cell = table.GetCell(r, c);
        cell.SetVerticalAlign('center');
        // 同样复用单元格自带段落，避免新建段落导致文字出现白色背景
        const paragraph = cell.GetContent().GetElement(0);
        const run = paragraph.AddText(Asc.scope.values[r][c]);
        run.SetColor(Asc.scope.rowFontColor);
        run.SetFontSize(Asc.scope.rowFontSize);
        paragraph.SetJc('center');
      }
    }

    doc.InsertContent([table]);
  });
};

/**
 * 插入文件（base64）。
 *
 * 说明：ONLYOFFICE 插件 API 无法直接把 docx/pptx 等二进制文件 base64 解析后插入。
 * 本方法做尽力降级——若内容是 base64 编码的 HTML 则解码后粘贴，否则给出警告。
 * 如需完整支持，建议由后端把 base64 文件转换为 HTML 或图片后再调用。
 */
export const insertFileFromBase64 = async (base64String: string, _position?: 'End' | 'After' | 'Replace'): Promise<void> => {
  if (!base64String) return;
  // 若传入的是 base64 编码的 HTML，尝试解码后粘贴
  try {
    const decoded = decodeURIComponent(escape(atob(base64String)));
    if (/<[a-z][\s\S]*>/i.test(decoded)) {
      await callMethod('PasteHtml', [decoded]);
      return;
    }
  } catch (e) {
    // 不是 base64 文本，忽略
  }
  console.warn('[only-chat] insertFileFromBase64：ONLYOFFICE 暂不支持直接插入二进制文件，已跳过。');
};

/**
 * 插入脚注。
 *
 * 使用 ApiDocument.AddFootnote 在文档中添加脚注，脚注文本由 Footnote 对象格式化生成。
 */
export const insertFootnote = async (footnote: Footnote): Promise<void> => {
  const authors = (footnote.authors || [])
    .map((a: any) => `${a.lastName || ''}${a.initials ? ' ' + a.initials : ''}`.trim())
    .filter(Boolean)
    .join(', ');
  const parts = [authors, footnote.title, footnote.journal?.name, String(footnote.year), footnote.url].filter(Boolean);
  const text = parts.join('. ');

  setScope({ text });
  await runCommand(() => {
    const doc = Api.GetDocument();
    doc.AddFootnote(Asc.scope.text, false, true);
  });
};

/**
 * 插入标题。
 *
 * 通过 ApiDocument.GetStyle("Heading N") 应用内置标题样式；
 * 若样式取不到，则降级为手动加粗并放大字号。
 */
export const insertTitle = async (title: string, headingLevel: number = 1): Promise<void> => {
  const level = headingLevel || 1;
  // ptToHalfPoints 需在调用环境（插件侧）换算，命令函数内只能通过 Asc.scope 取外部数据
  const fontSize = ptToHalfPoints(18 - (level - 1) * 2);
  setScope({ title, level, fontSize });
  await runCommand(() => {
    const doc = Api.GetDocument();
    const paragraph = Api.CreateParagraph();
    paragraph.AddText(Asc.scope.title);

    let style = null;
    try {
      style = doc.GetStyle(`Heading ${Asc.scope.level}`);
    } catch (e) {
      style = null;
    }
    if (style) {
      paragraph.SetStyle(style);
    } else {
      // 降级：加粗 + 字号随级别递减
      paragraph.SetBold(true);
      paragraph.SetFontSize(Asc.scope.fontSize);
    }
    doc.InsertContent([paragraph]);
  });
};

/**
 * 插入段落。
 *
 * text 为字符串时插入一个段落；为数组时每个元素作为独立段落依次插入。
 */
export const insertParagraph = async (text?: string | string[]): Promise<void> => {
  if (!text) return;
  const paragraphs = Array.isArray(text) ? text : [text];
  setScope({ paragraphs });
  await runCommand(() => {
    const doc = Api.GetDocument();
    const elements = Asc.scope.paragraphs.map((t: string) => {
      const p = Api.CreateParagraph();
      p.AddText(t || '');
      return p;
    });
    doc.InsertContent(elements);
  });
};
