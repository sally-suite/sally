/**
 * Splits the contents of the paragraph (or list item) at the given position,
 * producing two adjacent paragraphs (or list items). This function may be used
 * to insert any kind of element at an arbitrary document position, but placing
 * it immediately before the second paragraph (or list item).
 *
 * @param {Position} pos The position where the paragraph (or list item) should
 *     be split. `pos.getElement()` should be either a Text, Paragraph or
 *     ListItem object.
 *
 * @returns {ContainerElement} The second (newly created) Paragraph or ListItem
 *     object.
 *
 */

function splitParagraphAt(pos) {
  let el = pos.getElement();
  const offset = pos.getOffset();
  const inParagraph =
    el.getType() === DocumentApp.ElementType.PARAGRAPH ||
    el.getType() === DocumentApp.ElementType.LIST_ITEM;

  if (!inParagraph && el.getType() !== DocumentApp.ElementType.TEXT) {
    throw new Error('Position must be inside text or paragraph.');
  }

  let par;
  if (inParagraph) {
    par = el;
    if (offset === par.getNumChildren()) {
      return par
        .getParent()
        .insertParagraph(par.getParent().getChildIndex(par) + 1, '');
    }
    el = par.getChild(offset);
  } else {
    par = el.getParent();

    if (
      par === null ||
      (par.getType() !== DocumentApp.ElementType.PARAGRAPH &&
        par.getType() !== DocumentApp.ElementType.LIST_ITEM)
    ) {
      throw new Error('Parent of text is not a paragraph or a list item.');
    }
  }

  const parContainer = par.getParent();

  if (!('insertParagraph' in parContainer)) {
    throw new Error('Cannot insert another paragraph in this container.');
  }

  const doc = DocumentApp.getActiveDocument();
  const elIndex = par.getChildIndex(el);
  const newPar = par.copy();

  let newEl = newPar.getChild(elIndex);

  if (!inParagraph && offset !== 0) {
    newEl.deleteText(0, offset - 1);
  }
  newEl = newEl.getPreviousSibling();
  while (newEl !== null) {
    const prevEl = newEl.getPreviousSibling();
    newEl.removeFromParent();
    newEl = prevEl;
  }

  const nextEl = el.getNextSibling();

  if (!inParagraph && offset !== 0) {
    el.deleteText(offset, el.getText().length - 1);
  } else {
    el.removeFromParent();
  }

  while (el !== null) {
    const nextEl = el.getNextSibling();
    el.removeFromParent();
    el = nextEl;
  }

  switch (par.getType()) {
    case DocumentApp.ElementType.PARAGRAPH:
      parContainer.insertParagraph(parContainer.getChildIndex(par) + 1, newPar);
      break;
    case DocumentApp.ElementType.LIST_ITEM:
      parContainer.insertListItem(parContainer.getChildIndex(par) + 1, newPar);
      break;
  }

  return newPar;
}

function insertTextAtCursor(text) {
  const doc = DocumentApp.getActiveDocument();
  const cursor = doc.getCursor();
  if (cursor) {
    cursor.insertText(text);
  } else {
    doc.getBody().appendParagraph(text);
  }
  doc.saveAndClose();
}

function insertImageAtCursor(
  imageDataUrl,
  width,
  height,
  altTitle = '',
  altDescription = ''
) {
  const doc = DocumentApp.getActiveDocument();
  let img;
  const cursor = doc.getCursor();
  if (cursor) {
    img = cursor.insertInlineImage(imageDataUrl);
  } else {
    img = doc.getBody().appendImage(imageDataUrl);
  }
  img.setAltTitle(altTitle);
  img.setAltDescription(altDescription);
  img.setWidth(width);
  img.setHeight(height);
  doc.saveAndClose();
}

// function insertTableAtCursor(values) {
//   const doc = DocumentApp.getActiveDocument();
//   const cursor = doc.getCursor();
//   const el =
//     cursor.getOffset() === 0 ? cursor.getElement() : splitParagraphAt(cursor);
//   const parentEl = el.getParent();
//   const table = parentEl.insertTable(parentEl.getChildIndex(el), values);
//   doc.setCursor(doc.newPosition(table.getCell(0, 0), 0));
// }

function insertTableAtCursor(values, options = {}) {
  const {
    headerRowColor = '#80cf9c',
    headerFontColor = '#000000',
    firstRowColor = '#ffffff',
    secondRowColor = '#eaf8f0',
    footerRowColor = '#bbe7cc',
    borderColor = '#EDEDED',
    rowFontColor = '#000000',
  } = options;
  const titles = values[0];
  const doc = DocumentApp.getActiveDocument();
  const cursor = doc.getCursor();
  const el =
    cursor.getOffset() === 0 ? cursor.getElement() : splitParagraphAt(cursor);
  const parentEl = el.getParent();
  const table = parentEl.insertTable(parentEl.getChildIndex(el), [titles]);
  doc.setCursor(doc.newPosition(table.getCell(0, 0), 0));

  table.setBorderColor(borderColor);
  const headerRow = table.getRow(0);
  for (const n of Object.keys(values[0])) {
    const cell = headerRow.getCell(n);
    cell.setBackgroundColor(headerRowColor);
    cell.editAsText().setForegroundColor(headerFontColor);
  }
  const count = values.length - 1;
  for (let i = 1; i <= count; i++) {
    const rowData = values[i];
    const row = table.appendTableRow();
    for (const j of Object.keys(rowData)) {
      const cell = row.appendTableCell(rowData[j]);
      cell.editAsText().setForegroundColor(rowFontColor);
      if (i % 2 === 0) {
        cell.setBackgroundColor(secondRowColor);
      } else {
        cell.setBackgroundColor(firstRowColor);
      }
    }
  }
}

function getSelectedText() {
  const document = DocumentApp.getActiveDocument();
  const selection = document.getSelection();
  if (!selection) {
    return '';
  }

  const selectedElements = selection.getRangeElements();

  const selectedText = selectedElements
    .map((element) => {
      return element.getElement().asText().getText();
    })
    .join('\n');
  return selectedText;
}

function chatWithPrompt(messages, options) {
  const { prompt, temperature = 0.7 } = options;
  const text = getSelectedText();
  let content = _template(prompt, {
    text,
  });
  const msgs = [
    {
      role: 'system',
      content,
    },
  ].concat(messages);
  const result = chat({
    messages: msgs,
    temperature,
  });

  return result;
}

function getDocumentAllText() {
  const body = DocumentApp.getActiveDocument().getBody();
  const numChildren = body.getNumChildren();
  const lines = [];
  let anchorIndex = 1;
  let listCounter = 0;
  let lastListType = null;

  for (let i = 0; i < numChildren; i++) {
    const child = body.getChild(i);
    const type = child.getType();

    if (
      type === DocumentApp.ElementType.PARAGRAPH ||
      type === DocumentApp.ElementType.LIST_ITEM
    ) {
      const element =
        type === DocumentApp.ElementType.PARAGRAPH
          ? child.asParagraph()
          : child.asListItem();

      // 处理图片
      const images = [];
      // 如果是段落，检查子元素
      if (type === DocumentApp.ElementType.PARAGRAPH) {
        const numGrandChildren = element.getNumChildren();
        for (let j = 0; j < numGrandChildren; j++) {
          const grandchild = element.getChild(j);
          if (grandchild.getType() === DocumentApp.ElementType.INLINE_IMAGE) {
            images.push(grandchild.asInlineImage());
          }
        }
      }

      if (images.length > 0) {
        listCounter = 0;
        lastListType = null;
        for (let j = 0; j < images.length; j++) {
          lines.push(`[§${anchorIndex}|IMG]`);
        }
        anchorIndex++;
        continue;
      }

      let styleTag = 'P';
      if (type === DocumentApp.ElementType.LIST_ITEM) {
        const listItem = child.asListItem();
        const isOrdered =
          listItem.getGlyphType() !== DocumentApp.GlyphType.BULLET &&
          listItem.getGlyphType() !== DocumentApp.GlyphType.HOLLOW_BULLET &&
          listItem.getGlyphType() !== DocumentApp.GlyphType.SQUARE_BULLET;
        styleTag = isOrdered ? 'LN' : 'LB';

        if (lastListType === styleTag) {
          listCounter++;
        } else {
          listCounter = 1;
          lastListType = styleTag;
        }
        styleTag = `${styleTag}|${listCounter}`;
      } else {
        const heading = element.getHeading();
        if (heading === DocumentApp.ParagraphHeading.HEADING1)
          styleTag = 'H1';
        else if (heading === DocumentApp.ParagraphHeading.HEADING2)
          styleTag = 'H2';
        else if (heading === DocumentApp.ParagraphHeading.HEADING3)
          styleTag = 'H3';
        else if (heading === DocumentApp.ParagraphHeading.HEADING4)
          styleTag = 'H4';
        else if (heading === DocumentApp.ParagraphHeading.HEADING5)
          styleTag = 'H5';
        else if (heading === DocumentApp.ParagraphHeading.HEADING6)
          styleTag = 'H6';
        else if (heading === DocumentApp.ParagraphHeading.TITLE)
          styleTag = 'Title';
        else if (heading === DocumentApp.ParagraphHeading.SUBTITLE)
          styleTag = 'Subtitle';

        listCounter = 0;
        lastListType = null;
      }

      const text = element.getText().trim();
      if (text || type === DocumentApp.ElementType.LIST_ITEM) {
        // 列表项即使没文字也显示
        lines.push(`[§${anchorIndex}|${styleTag}] ${text}`);
      }
      anchorIndex++;
    } else if (type === DocumentApp.ElementType.TABLE) {
      const table = child.asTable();
      const numRows = table.getNumRows();
      const numCols = numRows > 0 ? table.getRow(0).getNumCells() : 0;

      listCounter = 0;
      lastListType = null;

      // 按照 ooxml-converter 的 Rows x Cols 格式
      lines.push(`[§${anchorIndex}|TB:${numRows}x${numCols}]`);
      for (let r = 0; r < numRows; r++) {
        const row = table.getRow(r);
        const cellTexts = [];
        for (let c = 0; c < numCols; c++) {
          cellTexts.push(row.getCell(c).getText().trim());
        }
        const rowTag =
          r === 0 ? `[§${anchorIndex}-R${r}|H]` : `[§${anchorIndex}-R${r}]`;
        lines.push(`  ${rowTag} ${cellTexts.join(' | ')}`);
      }
      anchorIndex++;
    }
  }

  return lines.join('\n');
}

function getDocumentContent() {
  return getDocumentAllText();
}

/**
 * Judge current doc is document or sheet ,and insert table to cell or cursor
 * @param {string[][]} values
 * @returns
 */
function insertTable(values, options = {}) {
  const doc = DocumentApp.getActiveDocument();
  if (doc) {
    insertTableAtCursor(values, options);
    return;
  }
}

function insertText(content, options = { type: 'html', text: '' }) {
  const { type, text } = options;
  if (type == 'html') {
    insertHtml(content, text);
  } else {
    const doc = DocumentApp.getActiveDocument();
    if (doc) {
      insertTextAtCursor(content);
      return;
    }
  }
}

function insertImage(
  base64Image,
  width = 600,
  height = 400,
  altTitle = 'image',
  altDescription = 'image'
) {
  let file;
  if (base64Image.startsWith('http')) {
    file = UrlFetchApp.fetch(base64Image).getBlob();
  } else {
    const mimeType = getMimeType(base64Image);
    const base64 = base64Image.split(';')[1].replace('base64,', '');
    file = base64ToFile(base64, mimeType, 'image.png');
  }

  const doc = DocumentApp.getActiveDocument();
  const cursor = doc.getCursor();
  var selected = getSelectedImage();
  let posImage;
  if (selected) {
    var parent = selected.getParent();
    posImage = parent.insertInlineImage(
      parent.getChildIndex(selected) + 1,
      file
    );
    selected.removeFromParent();
  }
  if (!posImage && cursor) {
    posImage = cursor.insertInlineImage(file);
  }

  if (!posImage) {
    var body = doc.getBody();
    var paragraph = body.appendParagraph('');
    posImage = paragraph.appendInlineImage(file);
  }

  posImage.setAltTitle(altTitle);
  posImage.setAltDescription(altDescription);
  posImage.setWidth(width);
  posImage.setHeight(height);
  doc.saveAndClose();
}

function getSelectedImage() {
  return DocumentApp.getActiveDocument()
    .getSelection()
    ?.getRangeElements()
    ?.map((rangeElement) => rangeElement.getElement())
    .find(
      (element) => element.getType() == DocumentApp.ElementType.INLINE_IMAGE
    )
    ?.asInlineImage();
}

function getSelectedImageInfo() {
  const selected = DocumentApp.getActiveDocument()
    .getSelection()
    ?.getRangeElements()
    ?.map((rangeElement) => rangeElement.getElement())
    .find(
      (element) => element.getType() == DocumentApp.ElementType.INLINE_IMAGE
    )
    ?.asInlineImage();

  if (!selected) {
    return null;
  }

  let description = selected.getAltDescription();
  let title = selected.getAltTitle();
  return {
    title,
    description,
  };
}

function insertTitle(titleText, headingLevel) {
  // 打开Google Docs文档
  var doc = DocumentApp.getActiveDocument();

  // 获取文档的正文
  var body = doc.getBody();

  var heading;
  switch (headingLevel) {
    case 0:
      heading = DocumentApp.ParagraphHeading.TITLE;
      break;
    case 0.5:
      heading = DocumentApp.ParagraphHeading.SUBTITLE;
      break;
    case 1:
      heading = DocumentApp.ParagraphHeading.HEADING1;
      break;
    case 2:
      heading = DocumentApp.ParagraphHeading.HEADING2;
      break;
    case 3:
      heading = DocumentApp.ParagraphHeading.HEADING3;
      break;
    case 4:
      heading = DocumentApp.ParagraphHeading.HEADING4;
      break;
    case 5:
      heading = DocumentApp.ParagraphHeading.HEADING5;
      break;
    case 6:
      heading = DocumentApp.ParagraphHeading.HEADING6;
      break;
    default:
      heading = DocumentApp.ParagraphHeading.NORMAL;
  }

  // 插入标题在文档末尾
  body.appendParagraph(titleText).setHeading(heading);
}
function insertParagraph(paragraphText) {
  // 打开Google Docs文档
  var doc = DocumentApp.getActiveDocument();

  // 获取文档的正文
  var body = doc.getBody();

  // 插入段落文本在文档末尾
  body.appendParagraph(paragraphText);
}

function removeLineBreaks() {
  const doc = DocumentApp.getActiveDocument();
  const selection = doc.getSelection();

  if (!selection) {
    return;
  }

  const elements = selection.getRangeElements();
  const contentArray = []; // 用于存储提取的文本和图片

  // 遍历选择的所有元素，按顺序提取文本和图片
  elements.forEach(function (rangeElement) {
    const element = rangeElement.getElement();

    // 处理段落元素
    if (element.getType() === DocumentApp.ElementType.PARAGRAPH) {
      const paragraph = element.asParagraph();
      const numChildren = paragraph.getNumChildren();

      // 遍历段落中的所有子元素
      for (let i = 0; i < numChildren; i++) {
        const child = paragraph.getChild(i);

        // 处理文本
        if (child.getType() === DocumentApp.ElementType.TEXT) {
          const text = child.asText().getText();
          contentArray.push({ type: 'text', content: text });
        }

        // 处理图片
        if (child.getType() === DocumentApp.ElementType.INLINE_IMAGE) {
          const image = child.asInlineImage();
          const imageBlob = image.getBlob();
          const imageAttributes = {
            width: image.getWidth(),
            height: image.getHeight(),
          };
          contentArray.push({
            type: 'image',
            content: imageBlob,
            attributes: imageAttributes,
          });
        }
      }
    }

    // 处理独立的文本元素（非段落中的部分）
    if (element.getType() === DocumentApp.ElementType.TEXT) {
      const text = element.asText();

      if (rangeElement.isPartial()) {
        const start = rangeElement.getStartOffset();
        const end = rangeElement.getEndOffsetInclusive();
        const selectedText = text.getText().substring(start, end + 1);
        contentArray.push({ type: 'text', content: selectedText });
      } else {
        contentArray.push({ type: 'text', content: text.getText() });
      }
    }

    // 处理独立的图片元素
    if (element.getType() === DocumentApp.ElementType.INLINE_IMAGE) {
      const image = element.asInlineImage();
      const imageBlob = image.getBlob();
      const imageAttributes = {
        width: image.getWidth(),
        height: image.getHeight(),
      };
      contentArray.push({
        type: 'image',
        content: imageBlob,
        attributes: imageAttributes,
      });
    }
  });

  // 找到选择区域的最后一个元素，并在其后添加内容
  const lastElement = elements[elements.length - 1].getElement();
  const lastParent = lastElement.getParent();

  // 确定插入的位置
  const body = doc.getBody();

  // 检查 lastParent 是否是段落，确保可以追加内容
  if (lastParent.getType() === DocumentApp.ElementType.PARAGRAPH) {
    const lastParagraph = lastParent.asParagraph();

    // 输出保存的文本和图片，按顺序，且不换行
    contentArray.forEach(function (item) {
      if (item.type === 'text') {
        lastParagraph.appendText(item.content); // 追加文本到段落中
      } else if (item.type === 'image') {
        const insertedImage = lastParagraph.appendInlineImage(item.content); // 追加图片到段落中
        insertedImage.setWidth(item.attributes.width); // 保持图片的原始宽度
        insertedImage.setHeight(item.attributes.height); // 保持图片的原始高度
      }
    });
  } else {
    // 插入一个新的段落
    const newParagraph = body.appendParagraph(''); // 插入一个空段落
    let insertIndex = body.getChildIndex(newParagraph);

    // 输出保存的文本和图片，按顺序，且不换行
    contentArray.forEach(function (item) {
      if (item.type === 'text') {
        newParagraph.appendText(item.content); // 追加文本到段落中
      } else if (item.type === 'image') {
        const insertedImage = newParagraph.appendInlineImage(item.content); // 追加图片到段落中
        insertedImage.setWidth(item.attributes.width); // 保持图片的原始宽度
        insertedImage.setHeight(item.attributes.height); // 保持图片的原始高度
      }
    });
  }
}

function deselect() {
  // TODO
}
