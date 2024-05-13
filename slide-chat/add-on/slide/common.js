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
  let file;
  if (base64Image.startsWith('http')) {
    file = UrlFetchApp.fetch(base64Image).getBlob();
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

function createPage(title, text, list, image, notes) {
  const presentation = SlidesApp.getActivePresentation();
  const slide = presentation.appendSlide(
    SlidesApp.PredefinedLayout.TITLE_AND_BODY
  );
  const titlePlace = slide.getPlaceholder(SlidesApp.PlaceholderType.TITLE);
  if (titlePlace) {
    titlePlace.asShape().getText().setText(title);
  }

  if (image) {
    let file,
      base64Image = image.src;
    if (base64Image.startsWith('http')) {
      file = UrlFetchApp.fetch(base64Image).getBlob();
    } else {
      const mimeType = getMimeType(base64Image);
      const base64 = base64Image.split(';')[1].replace('base64,', '');
      file = base64ToFile(base64, mimeType, 'image.png');
    }
    var shape = slide.insertImage(file);
    shape.setWidth(image.width || 250);
    shape.setHeight(image.height || 250);
    shape.setTop(130);
    shape.setLeft(450);

    const bodyPlace = slide.getPlaceholder(SlidesApp.PlaceholderType.BODY);
    Logger.log(bodyPlace.getLeft());
    bodyPlace.setWidth(shape.getLeft() - bodyPlace.getLeft());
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

function createEnd(title) {
  const presentation = SlidesApp.getActivePresentation();
  const slide = presentation.appendSlide(
    SlidesApp.PredefinedLayout.SECTION_HEADER
  );
  const titlePlace = slide.getPlaceholder(SlidesApp.PlaceholderType.TITLE);
  if (titlePlace) {
    titlePlace.asShape().getText().setText(title);
  }
}

function generateSlide(title, subTitle, elements) {
  createCover(title, subTitle);
  elements.forEach((item) => {
    createPage(item.title, item.text, item.list);
  });
  createEnd('End');
}
