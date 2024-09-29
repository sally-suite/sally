function insertTextAtCursor(text) {
  const presentation = SlidesApp.getActivePresentation();
  const selection = presentation.getSelection();
  const selectionType = selection.getSelectionType();
  if (selectionType == SlidesApp.SelectionType.TEXT) {
    const textRange = presentation.getSelection().getTextRange();
    const start = textRange.getStartIndex();
    const end = textRange.getEndIndex();
    if (start == end) {
      textRange.insertText(0, text);
    } else {
      textRange.insertText(end - start, text);
    }
  } else if (selectionType == SlidesApp.SelectionType.PAGE_ELEMENT) {
    const pageElements = selection.getPageElementRange().getPageElements();
    for (let i = 0; i < pageElements.length; i++) {
      let item = pageElements[i];
      const textRange = getShape(item);
      if (textRange) {
        textRange.getText().insertText(0, text);
        break;
      }
    }
  }
}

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
  // const titles = values[0];
  const presentation = SlidesApp.getActivePresentation();
  const slide = presentation.getSelection().getCurrentPage();
  var table = slide.insertTable(values.length, values[0].length);
  const count = values.length - 1;
  for (let i = 0; i <= count; i++) {
    const rowData = values[i];
    for (let j = 0; j < rowData.length; j++) {
      const cell = table.getCell(i, j);
      const value = rowData[j];
      cell.getText().setText(value);
    }
  }
}

function getShape(item) {
  try {
    return item.asShape();
  } catch (e) {
    return null;
  }
}

function getSelectedText() {
  const presentation = SlidesApp.getActivePresentation();
  const selection = presentation.getSelection();
  const selectionType = selection.getSelectionType();
  if (selectionType == SlidesApp.SelectionType.TEXT) {
    const textRange = selection.getTextRange();
    return textRange.asRenderedString();
  } else if (selectionType == SlidesApp.SelectionType.PAGE_ELEMENT) {
    const pageElements = selection.getPageElementRange().getPageElements();
    return pageElements
      .map((item) => {
        const textRange = getShape(item);
        if (textRange) {
          return textRange.getText().asRenderedString();
        }
        return '';
      })
      .join('\n');
  }
  return '';
}

function getDocumentContent() {
  return '';
}

/**
 * Judge current doc is document or sheet ,and insert table to cell or cursor
 * @param {string[][]} values
 * @returns
 */
function insertTable(values, options = {}) {
  const presentation = SlidesApp.getActivePresentation();
  if (presentation) {
    insertTableAtCursor(values, options);
    return;
  }
}

function insertText(text) {
  const presentation = SlidesApp.getActivePresentation();
  if (presentation) {
    insertTextAtCursor(text);
    return;
  }
}

function insertImage(
  base64Image,
  width = 600,
  height = 400,
  altTitle = 'image',
  altDescription = 'image'
) {
  try {
    let file;
    if (base64Image.startsWith('http')) {
      file = base64Image;
    } else {
      const mimeType = getMimeType(base64Image);
      const base64 = base64Image.split(';')[1].replace('base64,', '');
      file = base64ToFile(base64, mimeType, 'image.png');
    }
    const presentation = SlidesApp.getActivePresentation();
    const page = presentation.getSelection().getCurrentPage();
    var image = page.insertImage(file);
    image.setWidth(width);
    image.setHeight(height);
    image.setTitle(altTitle);
    image.setDescription(altDescription);
    return image;
  } catch (e) {
    return;
  }
}

function getSelectedImageInfo() {
  const presentation = SlidesApp.getActivePresentation();
  const selection = presentation.getSelection();

  if (selection.getSelectionType() === SlidesApp.SelectionType.PAGE_ELEMENT) {
    // Get the page element range.
    const pageElementRange = selection.getPageElementRange();

    // Get the page elements.
    const pageElements = pageElementRange.getPageElements();

    // Check if the first page element is an image.
    if (
      pageElements[0].getPageElementType() === SlidesApp.PageElementType.IMAGE
    ) {
      // Get the image.
      const image = pageElements[0].asImage();
      return {
        title: image.getTitle(),
        description: image.getDescription(),
      };
      // Do something with the image.
    }
  }
  return null;
}

function createCover(title, subTitle) {
  const presentation = SlidesApp.getActivePresentation();
  const slide = presentation.appendSlide(SlidesApp.PredefinedLayout.TITLE);
  const titlePlace = slide.getPlaceholder(
    SlidesApp.PlaceholderType.CENTERED_TITLE
  );
  if (titlePlace) {
    titlePlace.asShape().getText().setText(title);
  }
  const subTitlePlace = slide.getPlaceholder(
    SlidesApp.PlaceholderType.SUBTITLE
  );
  if (subTitlePlace) {
    subTitlePlace.asShape().getText().setText(subTitle);
  }
}

function createOverview(content) {
  const presentation = SlidesApp.getActivePresentation();
  const slide = presentation.appendSlide(SlidesApp.PredefinedLayout.MAIN_POINT);
  const titlePlace = slide.getPlaceholder(SlidesApp.PlaceholderType.TITLE);
  if (titlePlace) {
    titlePlace
      .asShape()
      .getText()
      .setText(content)
      .getTextStyle()
      .setFontSize(24);
  }
}

function createSection(title, subTitle, description) {
  const presentation = SlidesApp.getActivePresentation();
  let slide;
  if (description) {
    slide = presentation.appendSlide(
      SlidesApp.PredefinedLayout.SECTION_TITLE_AND_DESCRIPTION
    );
  } else {
    slide = presentation.appendSlide(SlidesApp.PredefinedLayout.SECTION_HEADER);
  }
  const titlePlace = slide.getPlaceholder(SlidesApp.PlaceholderType.TITLE);
  if (titlePlace) {
    titlePlace.asShape().getText().setText(title);
  }
  const subTitlePlace = slide.getPlaceholder(
    SlidesApp.PlaceholderType.SUBTITLE
  );
  if (subTitlePlace) {
    subTitlePlace.asShape().getText().setText(subTitle);
  }
  const desc = slide.getPlaceholder(SlidesApp.PlaceholderType.BODY);
  if (desc) {
    desc.asShape().getText().setText(description);
  }
}

function insertImageToPage(
  page,
  base64Image,
  width,
  height,
  altTitle,
  altDescription
) {
  try {
    let file;
    if (base64Image.startsWith('http')) {
      file = base64Image;
    } else {
      const mimeType = getMimeType(base64Image);
      const base64 = base64Image.split(';')[1].replace('base64,', '');
      file = base64ToFile(base64, mimeType, 'image.png');
    }
    var image = page.insertImage(file);
    if (width) {
      image.setWidth(width);
    }
    if (height) {
      image.setHeight(height);
    }
    if (altTitle) {
      image.setTitle(altTitle);
    }
    if (altDescription) {
      image.setDescription(altDescription);
    }
    return image;
  } catch (e) {
    return;
  }
}

var pageCoun = 0;
function createPage(title, text, list, image, notes) {
  const presentation = SlidesApp.getActivePresentation();
  const slide = presentation.appendSlide(
    SlidesApp.PredefinedLayout.TITLE_AND_BODY
  );
  const titlePlace = slide.getPlaceholder(SlidesApp.PlaceholderType.TITLE);
  if (titlePlace) {
    titlePlace.asShape().getText().setText(title);
  }
  const pageHeight = presentation.getPageHeight();
  const pageWidth = presentation.getPageWidth();
  Logger.log('pageWidth', pageWidth);
  Logger.log(pageWidth);
  Logger.log('pageHeight', pageHeight);
  Logger.log(pageHeight);
  if (image && image.src) {
    // let file,
    //   base64Image = typeof image == 'string' ? image : image.src;
    // if (base64Image.startsWith('http')) {
    //   file = UrlFetchApp.fetch(base64Image).getBlob();
    // } else {
    //   const mimeType = getMimeType(base64Image);
    //   const base64 = base64Image.split(';')[1].replace('base64,', '');
    //   file = base64ToFile(base64, mimeType, 'image.png');
    // }
    // var shape = slide.insertImage(file);
    var imageWidth = 300;
    var gap = 20;
    if (pageCoun++ % 2 == 0) {
      var shape = insertImageToPage(slide, image.src);
      // var shape = slide.insertImage(image.src);
      // Logger.log('imageWidth', shape.getWidth())
      // Logger.log(shape.getWidth())
      // Logger.log('imageHeight', shape.getHeight())
      // Logger.log(shape.getHeight())
      // shape.duplicate()
      //   .setWidth(imageWidth)
      //   .setHeight(pageHeight)
      //   .asImage()
      //   .replace(image.src, true)

      if (shape) {
        let rate = shape.getHeight() / shape.getWidth();
        shape.setWidth(imageWidth);
        if ((imageWidth * rate) / pageHeight > 0.7) {
          shape.setHeight(pageHeight);
        } else {
          shape.setHeight(imageWidth * rate);
        }
        shape.setTop(0);
        shape.setLeft(pageWidth - imageWidth);
        shape.alignOnPage(SlidesApp.AlignmentPosition.VERTICAL_CENTER);
        const bodyPlace = slide.getPlaceholder(SlidesApp.PlaceholderType.BODY);
        const titlePlace = slide.getPlaceholder(
          SlidesApp.PlaceholderType.TITLE
        );
        bodyPlace.asShape().setContentAlignment(SlidesApp.ContentAlignment.TOP);
        bodyPlace.setLeft(gap);
        titlePlace.setLeft(gap);
        bodyPlace.setWidth(shape.getLeft() - bodyPlace.getLeft() - gap);
        titlePlace.setWidth(shape.getLeft() - bodyPlace.getLeft() - gap);
      }
    } else {
      var shape = insertImageToPage(slide, image.src);
      if (shape) {
        let rate = shape.getHeight() / shape.getWidth();
        shape.setWidth(imageWidth);
        if ((imageWidth * rate) / pageHeight > 0.7) {
          shape.setHeight(pageHeight);
        } else {
          shape.setHeight(imageWidth * rate);
        }
        shape.setTop(0);
        shape.setLeft(0);
        shape.alignOnPage(SlidesApp.AlignmentPosition.VERTICAL_CENTER);

        const bodyPlace = slide.getPlaceholder(SlidesApp.PlaceholderType.BODY);
        const titlePlace = slide.getPlaceholder(
          SlidesApp.PlaceholderType.TITLE
        );
        bodyPlace.asShape().setContentAlignment(SlidesApp.ContentAlignment.TOP);
        bodyPlace.setLeft(imageWidth + gap);
        titlePlace.setLeft(imageWidth + gap);
        bodyPlace.setWidth(pageWidth - imageWidth - gap);
        titlePlace.setWidth(pageWidth - imageWidth - gap);
      }
    }
  }

  if (text) {
    const bodyPlace = slide.getPlaceholder(SlidesApp.PlaceholderType.BODY);
    if (bodyPlace) {
      bodyPlace.asShape().getText().setText(text);
    }
  }
  if (list && list.length > 0) {
    const listPlace = slide.getPlaceholder(SlidesApp.PlaceholderType.BODY);
    // const content = list.join('\n');
    if (listPlace) {
      list.forEach((item) => {
        listPlace.asShape().getText().appendParagraph(item);
      });
    }
  }

  if (notes) {
    const notesPage = slide.getNotesPage();
    const notePlace = notesPage.getSpeakerNotesShape().getText();
    notePlace.setText(notes);
  }
}

function createEnd(title, content) {
  if (!title) {
    return;
  }
  const presentation = SlidesApp.getActivePresentation();
  const slide = presentation.appendSlide(
    SlidesApp.PredefinedLayout.TITLE_AND_BODY
  );
  const titlePlace = slide.getPlaceholder(SlidesApp.PlaceholderType.TITLE);
  if (titlePlace) {
    titlePlace
      .asShape()
      .getText()
      .setText(title)
      .getParagraphStyle()
      .setParagraphAlignment(SlidesApp.ParagraphAlignment.CENTER);
  }
  const bodyPlace = slide.getPlaceholder(SlidesApp.PlaceholderType.BODY);
  if (bodyPlace) {
    bodyPlace
      .asShape()
      .setContentAlignment(SlidesApp.ContentAlignment.MIDDLE)
      .getText()
      .setText(content);
  }
}

// function generateSlide(title, subTitle, elements, endText) {
//   createCover(title, subTitle);
//   elements.forEach((item) => {
//     createPage(item.title, item.text, item.list, item.image, item.notes);
//   });
//   createEnd(endText);
// }

// function generateSlide(elements) {
//   for (let i = 0; i < elements.length; i++) {
//     const item = elements[i];
//     const { type, title, subtitle, image, text, list, notes } = item;
//     if (type == 'cover') {
//       createCover(title, subtitle);
//       continue;
//     } else if (type === 'overview') {
//       createOverview(text);
//       continue;
//     } else if (type == 'end') {
//       createEnd(title, text);
//       continue;
//     }
//     createPage(title, text, list, image, notes);
//   }
// }

function getSlideTextsBySlide(slide) {
  var texts = [];
  var pageElements = slide.getPageElements();

  for (var j = 0; j < pageElements.length; j++) {
    var element = pageElements[j];

    if (element.getPageElementType() == SlidesApp.PageElementType.SHAPE) {
      var shape = element.asShape();
      var text = shape.getText().asString();

      // 将文本添加到数组中
      texts.push(text);
    }
  }
  return texts;
}

function getSlidesText(id) {
  // 获取当前活跃的幻灯片
  var presentation = SlidesApp.getActivePresentation();

  if (id) {
    const slide = presentation.getSlideById(id);
    const texts = getSlideTextsBySlide(slide);
    return [
      {
        id,
        texts,
      },
    ];
  }

  var slides = presentation.getSlides();
  var allTexts = [];
  for (var i = 0; i < slides.length; i++) {
    var slide = slides[i];
    var slideId = slide.getObjectId();
    var texts = getSlideTextsBySlide(slide);
    allTexts.push([
      {
        id: slideId,
        texts,
      },
    ]);
  }

  return allTexts;
}

function getSlides(isSelected) {
  var presentation = SlidesApp.getActivePresentation();
  var slides = presentation.getSlides();
  if (isSelected) {
    // 获取用户当前的选择
    var selection = presentation.getSelection();
    if (!selection) {
      return [];
    }

    // 获取当前选中的幻灯片范围
    var slideRange = selection.getPageRange();
    if (!slideRange) {
      return [];
    }
    var ids = slides.map((slide) => {
      return slide.getObjectId();
    });
    var list = [];
    // 获取选中的幻灯片
    var pages = slideRange.getPages();
    for (var i = 0; i < pages.length; i++) {
      var page = pages[i];
      var slide = page.asSlide();
      var id = slide.getObjectId();
      var num = ids.indexOf(id) + 1;
      list.push({
        id,
        num,
      });
    }
    return list;
  }
  return slides.map((slide, i) => {
    return {
      id: slide.getObjectId(),
      num: i + 1,
    };
  });
}

function setSpeakerNote(id, content) {
  var presentation = SlidesApp.getActivePresentation();
  var slide = presentation.getSlideById(id);
  // slide.getS
  const notesPage = slide.getNotesPage();
  const notePlace = notesPage.getSpeakerNotesShape().getText();
  notePlace.setText(content);
}
function getSelectedSlides() {
  // 获取当前活跃的幻灯片
  var presentation = SlidesApp.getActivePresentation();

  // 获取用户当前的选择
  var selection = presentation.getSelection();
  if (!selection) {
    // Logger.log("No slides are selected.");
    return [];
  }

  // 获取当前选中的幻灯片范围
  var slideRange = selection.getPageRange();
  if (!slideRange) {
    // Logger.log("No slides are selected.");
    return [];
  }
  var slides = presentation.getSlides();
  var ids = slides.map((slide) => {
    return slide.getObjectId();
  });
  var allTexts = [];
  // 获取选中的幻灯片
  var pages = slideRange.getPages();
  for (var i = 0; i < pages.length; i++) {
    var page = pages[i];
    var slide = page.asSlide();
    var id = slide.getObjectId();
    var texts = getSlideTextsBySlide(slide);
    var num = ids.indexOf(id) + 1;
    allTexts.push({
      id,
      num,
      texts,
    });
  }
  return allTexts;
}

function insertSlidesFromBase64() {
  // TODO
}
