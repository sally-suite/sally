function convertHtmlToDoc(htmlContent, text, targetElement) {
  const doc = DocumentApp.getActiveDocument();
  let element, parent;

  if (targetElement) {
    if (targetElement.getType() === DocumentApp.ElementType.BODY_SECTION) {
      element = targetElement;
      parent = targetElement;
    } else {
      element = targetElement;
      parent = element.getParent();
    }
  } else {
    const cursor = doc.getCursor();
    if (cursor) {
      // 有光标时使用光标位置
      element = cursor.getElement();
      parent = element.getParent();
    } else {
      // 没有光标时使用文档末尾
      const body = doc.getBody();
      const numChildren = body.getNumChildren();
      element = numChildren > 0 ? body.getChild(numChildren - 1) : body;
      parent = body;
    }
  }

  // 创建插入位置游标
  const insertCursor = {
    element: element,
    parent: parent,
    currentNestingLevel: 0,
  };

  const wrappedHtml = `<?xml version="1.0" encoding="UTF-8"?>
      <root>${htmlContent}</root>`;

  try {
    const document = XmlService.parse(wrappedHtml);
    const root = document.getRootElement();
    processElement(root, insertCursor);
  } catch (e) {
    const lines = text.split('\n');
    for (const line of lines) {
      if (line.trim()) {
        insertParagraphByCursor(insertCursor, line);
      }
    }
  }
}

// 处理元素
function processElement(element, cursor) {
  const tagName = element.getName().toLowerCase();
  switch (tagName) {
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6':
      const level = parseInt(tagName.substring(1));
      const headingText = getAllText(element);
      if (headingText) {
        const heading = insertParagraphByCursor(cursor, headingText);
        heading.setHeading(DocumentApp.ParagraphHeading['HEADING' + level]);
      }
      break;
    case 'p':
      const para = insertParagraphByCursor(cursor, '');
      element.getAllContent().forEach((content) => {
        if (content.getType() === XmlService.ContentTypes.TEXT) {
          const textContent = content.getValue();
          if (textContent.trim()) {
            const text = para.appendText(textContent);
            text.setBold(false).setItalic(false).setBackgroundColor('#FFFFFF');
          }
        } else if (content.getType() === XmlService.ContentTypes.ELEMENT) {
          let childElement = content.asElement();
          // if (childElement.getName().toLowerCase() === 'mjx-container') {
          //   childElement = childElement.getChildren()[0];
          // }
          // const tagName = childElement.getName().toLowerCase();
          // if (tagName === 'img') {
          //   //处理图片
          //   insertImageToParagraph(childElement, para)
          // } else {
          // 处理其他内联元素
          processInlineElement(childElement, para);
          // }
        }
      });
      break;

    case 'ul':
    case 'ol':
      const isOrdered = tagName === 'ol';
      element.getChildren().forEach((li) => {
        if (li.getName().toLowerCase() === 'li') {
          const listItem = insertListItem(cursor, '');
          listItem.setGlyphType(
            isOrdered
              ? DocumentApp.GlyphType.NUMBER
              : DocumentApp.GlyphType.BULLET
          );
          listItem.setNestingLevel(cursor.currentNestingLevel);

          li.getAllContent().forEach((content) => {
            if (content.getType() === XmlService.ContentTypes.TEXT) {
              const textContent = content.getValue();
              if (textContent.trim()) {
                listItem
                  .appendText(textContent)
                  .setBold(false)
                  .setItalic(false);
              }
            } else if (content.getType() === XmlService.ContentTypes.ELEMENT) {
              let childElement = content.asElement();
              // if (childElement.getName().toLowerCase() === 'mjx-container') {
              //   childElement = childElement.getChildren()[0];
              // }
              // if (childElement.getName().toLowerCase() === 'img') {
              //   insertImageToParagraph(childElement, listItem)
              // }
              if (['ul', 'ol'].includes(childElement.getName().toLowerCase())) {
                cursor.currentNestingLevel++;
                processElement(childElement, cursor);
                cursor.currentNestingLevel--;
              } else {
                processInlineElement(childElement, listItem);
              }
            }
          });
        }
      });
      break;

    case 'table':
      insertTableByCursor(element, cursor);
      break;

    case 'blockquote':
      const blockquote = insertParagraphByCursor(cursor, '');
      const text = blockquote.appendText(getAllText(element));
      text.setItalic(true);
      break;

    // case 'pre':
    //   const preBlock = insertParagraphByCursor(cursor, '');
    //   if (element.getChildren().length > 0) {
    //     element.getChildren().forEach(child => {
    //       processElement(child, {
    //         element: preBlock,
    //         parent: cursor.parent,
    //         currentNestingLevel: cursor.currentNestingLevel
    //       });
    //     });
    //   } else {
    //     preBlock.appendText(getAllText(element));
    //   }
    //   break;

    case 'code':
      const codePara = insertParagraphByCursor(cursor, '');
      const codeText = getAllText(element);
      if (codeText) {
        const text = codePara.appendText('\n' + codeText);
        text.setFontFamily('Courier New');
        text.setBackgroundColor('#f6f8fa');
      }
      break;

    case 'br':
      insertParagraphByCursor(cursor, '');
      break;

    case 'img':
      const imgPara = insertParagraphByCursor(cursor, '');
      insertImageToParagraph(element, imgPara);
      break;
    case 'style':
      break;
    case 'root':
      element.getChildren().forEach((child) => {
        processElement(child, cursor);
      });
      break;

    default:
      if (element.getChildren().length > 0) {
        // 如果有子节点,处理所有子节点
        element.getChildren().forEach((child) => {
          processElement(child, cursor);
        });
      } else {
        // 如果没有子节点,提取文本
        const text = getAllText(element);
        if (text.trim()) {
          insertParagraphByCursor(cursor, text);
        }
      }
      break;
  }
}

function insertImageToParagraph(imgElement, paragraph) {
  const base64Image = imgElement.getAttribute('src').getValue();
  try {
    let file;
    if (base64Image.startsWith('http')) {
      file = UrlFetchApp.fetch(base64Image).getBlob();
    } else {
      const mimeType = getMimeType(base64Image);
      const base64 = base64Image.split(';')[1].replace('base64,', '');
      file = base64ToFile(base64, mimeType, 'image.png');
    }
    // 先插入图片，得到 InlineImage 对象
    const inlineImage = paragraph.appendInlineImage(file);

    // 获取图片的原始宽度和高度（单位：像素）
    const originalWidth = inlineImage.getWidth();
    const originalHeight = inlineImage.getHeight();

    // 设置为原始尺寸的二分之一
    const newWidth = originalWidth / 2;
    const newHeight = originalHeight / 2;

    inlineImage.setWidth(newWidth);
    inlineImage.setHeight(newHeight);
  } catch (e) {
    Logger.log(e.message);
  }
}

// 添加一个函数来应用内联样式
function applyInlineStyle(element, text) {
  const tagName = element.getName().toLowerCase();
  switch (tagName) {
    case 'strong':
    case 'b':
      text.setBold(true);
      break;
    case 'em':
    case 'i':
      text.setItalic(true);
      break;
    case 'code':
      text.setFontFamily('Courier New').setBackgroundColor('#f6f8fa');
      break;
  }
}

// 处理行内元素
function processInlineElement(element, parent) {
  const tagName = element.getName().toLowerCase();

  switch (tagName) {
    case 'p':
      element.getAllContent().forEach((content) => {
        if (content.getType() === XmlService.ContentTypes.TEXT) {
          const textContent = content.getValue();
          if (textContent.trim()) {
            const text = parent.appendText(textContent);
            text.setBold(false).setItalic(false).setBackgroundColor('#FFFFFF');
          }
        } else if (content.getType() === XmlService.ContentTypes.ELEMENT) {
          let childElement = content.asElement();
          processInlineElement(childElement, parent);
        }
      });
      break;

    case 'strong':
    case 'b':
      if (element.getChildren().length > 0) {
        // 如果有子节点,处理所有子节点
        element.getChildren().forEach((child) => {
          processInlineElement(child, parent);
        });
      } else {
        const boldText = getAllText(element);
        if (boldText) {
          parent.appendText(boldText).setBold(true);
        }
      }

      break;

    case 'em':
    case 'i':
      const italicText = getAllText(element);
      if (italicText) {
        const text = parent.appendText(italicText);
        text.setBold(false).setItalic(true);
      }
      break;

    case 'code':
      const codeText = getAllText(element);
      if (codeText) {
        const text = parent.appendText(codeText);
        text.setFontFamily('Courier New');
        text.setBackgroundColor('#f6f8fa');
      }
      break;
    case 'img':
      insertImageToParagraph(element, parent);
      break;
    case 'mjx-container':
      const childElement = element.getChildren()[0];
      processInlineElement(childElement, parent);
      break;
    default:
      const text = getAllText(element);
      if (text) {
        parent.appendText(text);
      }
  }
}

// 插入段落并更新游标
function insertParagraphByCursor(cursor, text) {
  if (cursor.parent.getType() === DocumentApp.ElementType.BODY_SECTION) {
    // 如果父元素是body,直接appendParagraph
    const newPara = cursor.parent.appendParagraph(text);
    cursor.element = newPara;
    return newPara;
  } else {
    // 否则在当前元素后插入
    const newPara = cursor.parent.insertParagraph(
      cursor.parent.getChildIndex(cursor.element) + 1,
      text
    );
    cursor.element = newPara;
    return newPara;
  }
}

// 插入列表项并更新游标
function insertListItem(cursor, text) {
  const newItem = cursor.parent.insertListItem(
    cursor.parent.getChildIndex(cursor.element) + 1,
    text
  );
  cursor.element = newItem;
  return newItem;
}

// 插入表格
function insertTableByCursor(tableElement, cursor) {
  const table = cursor.parent.insertTable(
    cursor.parent.getChildIndex(cursor.element) + 1
  );
  cursor.element = table;

  const headerRowColor = '#d9d9d9';
  const headerFontColor = '#000000';
  const firstRowColor = '#ffffff';
  const secondRowColor = '#f3f3f3';
  const borderColor = '#EDEDED';

  table.setBorderColor(borderColor);
  let maxCols = 0;

  // 处理 thead
  const thead = tableElement.getChild('thead');
  if (thead) {
    processTableSection(thead, table, true);
  }

  // 处理 tbody
  const tbody = tableElement.getChild('tbody');
  if (tbody) {
    processTableSection(tbody, table, false);
  } else {
    const rows = tableElement.getChildren('tr');
    processRows(rows, table, false);
  }

  function processTableSection(section, table, isHeader) {
    const rows = section.getChildren('tr');
    processRows(rows, table, isHeader);
  }

  function processRows(rows, table, isHeader) {
    rows.forEach((row, i) => {
      const tableRow = table.appendTableRow();
      const cells = row
        .getChildren()
        .filter((cell) => ['td', 'th'].includes(cell.getName().toLowerCase()));
      cells.forEach((cell) => {
        const tableCell = tableRow.appendTableCell();
        const cellText = getAllText(cell);
        tableCell.setText(cellText).setBold(false).setItalic(false);

        if (isHeader || cell.getName().toLowerCase() === 'th') {
          tableCell.setBackgroundColor(headerRowColor);
          tableCell
            .getChild(0)
            .asParagraph()
            .setAttributes({
              [DocumentApp.Attribute.BOLD]: true,
            });
        } else {
          tableCell.setBackgroundColor(
            i % 2 === 0 ? secondRowColor : firstRowColor
          );
        }
      });

      maxCols = Math.max(maxCols, cells.length);
    });
  }

  // 确保所有行都有相同的列数
  const numRows = table.getNumRows();
  for (let i = 0; i < numRows; i++) {
    const row = table.getRow(i);
    while (row.getNumCells() < maxCols) {
      row.appendTableCell();
    }
  }

  return table;
}

function getAllText(element) {
  let text = '';
  element.getAllContent().forEach((content) => {
    if (content.getType() === XmlService.ContentTypes.TEXT) {
      const textContent = content.getValue();
      if (textContent.trim()) {
        text += textContent;
      }
    } else if (content.getType() === XmlService.ContentTypes.ELEMENT) {
      const el = content.asElement();
      text += el.getText();
    }
  });
  return text;
}

function cleanHtml(html) {
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  html = html.replace(
    /<(br|hr|img)([^>]*)>/gi,
    function (match, tagName, attributes) {
      if (match.endsWith('/>')) {
        return match;
      }
      return `<${tagName}${attributes}/>`;
    }
  );
  html = html.replace(/<\/?[A-Z]+/g, (tag) => tag.toLowerCase());
  return html;
}

function insertHtml(html, text, targetElement) {
  const cleanedHtml = cleanHtml(html);
  convertHtmlToDoc(cleanedHtml, text, targetElement);
}

// 测试用例
function testConversion() {
  const html = `
  `;
  const cleanedHtml = cleanHtml(html);

  convertHtmlToDoc(cleanedHtml);
}
