function createTable(slide, element) {
  const { position, size, table, style } = element;
  const presentation = SlidesApp.getActivePresentation();
  var width = presentation.getPageWidth();
  // var height = presentation.getPageHeight();
  var w = 13.3;
  // var h = 7.5;
  var rate = width / w;
  // var fontRate = 10 / 13;
  // const slide = presentation.appendSlide();

  if (!table || !table.rows) {
    throw new Error('Table configuration is required');
  }

  // Calculate rows and columns
  const numRows = table.rows.length;
  const numCols = table.rows[0].length;

  // Create table
  const tableShape = slide.insertTable(
    numRows,
    numCols,
    position.x * rate,
    position.y * rate,
    size.width * rate,
    1
  );

  // // Position the table
  // tableShape.setLeft(position.x * rate);
  // tableShape.setTop(position.y * rate);

  // Apply table-wide options if specified
  const tableOptions = table.options || {};
  // if (tableOptions.fontFace) {
  //   tableShape.getRangeAll().getFontFamily().setValue(tableOptions.fontFace);
  // }

  // Fill in cells
  table.rows.forEach((row, rowIndex) => {
    row.forEach((cell, colIndex) => {
      const tableCell = tableShape.getCell(rowIndex, colIndex);
      // Set cell text
      tableCell.getText().setText(cell.text);
      tableCell.setContentAlignment(SlidesApp.ContentAlignment.MIDDLE);
      if (rowIndex == 0) {
        tableCell
          .getText()
          .getTextStyle()
          .setBold(true)
          .setForegroundColor(style.color);
      }
      // Apply cell options
      if (cell.options) {
        // Apply text alignment
        switch (cell.options.align) {
          case 'left':
            tableCell
              .getText()
              .getParagraphStyle()
              .setParagraphAlignment(SlidesApp.ParagraphAlignment.START);
            break;
          case 'center':
            tableCell
              .getText()
              .getParagraphStyle()
              .setParagraphAlignment(SlidesApp.ParagraphAlignment.CENTER);
            break;
          case 'right':
            tableCell
              .getText()
              .getParagraphStyle()
              .setParagraphAlignment(SlidesApp.ParagraphAlignment.END);
            break;
        }
        tableCell
          .getText()
          .getTextStyle()
          .setFontSize(12)
          .setForegroundColor(style.color);
      }
    });
  });

  return tableShape;
}

/**
 * Converts border type to Google Slides border style
 * @param {Object} border - The border configuration
 * @returns {Object} Google Slides border style configuration
 */
function getBorderStyle(border) {
  const style = {
    dashStyle: SlidesApp.DashStyle.SOLID,
    weight: border.pt,
  };

  switch (border.type) {
    case 'solid':
      style.dashStyle = SlidesApp.DashStyle.SOLID;
      break;
    case 'dashed':
      style.dashStyle = SlidesApp.DashStyle.DASH;
      break;
    case 'none':
      style.dashStyle = SlidesApp.DashStyle.NONE;
      break;
  }

  return style;
}

function generateSlide(slidePages) {
  var presentation = SlidesApp.getActivePresentation();
  var width = presentation.getPageWidth();
  var height = presentation.getPageHeight();
  var w = 13.3;
  var h = 7.5;
  var rate = width / w;
  var fontRate = 10 / 13;

  slidePages.forEach(function (slidePage) {
    var slide = presentation.appendSlide();

    if (slidePage.background && slidePage.background.color) {
      slide.getBackground().setSolidFill(slidePage.background.color);
    }
    // Add elements
    slidePage.elements.forEach(function (element) {
      switch (element.type) {
        case 'title':
          var shape = slide.insertTextBox('');
          shape
            .setLeft(element.position.x * rate)
            .setTop(element.position.y * rate)
            .setWidth(element.size.width * rate)
            .setHeight(element.size.height * rate);

          var textRange = shape.getText();
          if (Array.isArray(element.content)) {
            element.content.forEach(function (block) {
              var textParagraph = textRange.appendParagraph(block.text);
              textParagraph
                .getRange()
                .getTextStyle()
                .setFontSize(block.style.fontSize * fontRate)
                .setForegroundColor(block.style.color)
                .setFontFamily(block.style.fontFamily)
                .setBold(block.style.bold)
                .setItalic(!!block.style.italic);
            });
          } else {
            textRange.setText(element.content);
            textRange
              .getTextStyle()
              .setFontSize(element.style.fontSize * fontRate)
              .setForegroundColor(element.style.color)
              .setFontFamily(element.style.fontFamily)
              .setBold(!!element.style.bold)
              .setItalic(!!element.style.italic);

            // .setBackgroundColor(slideData.background.color)
          }
          if (element.style.fill) {
            shape.getFill().setSolidFill(element.style.fill.color);
          }
          shape.setContentAlignment(
            SlidesApp.ContentAlignment[
              (element.style.valign || 'top').toUpperCase()
            ]
          );
          break;
        case 'text':
          var shape = slide.insertTextBox('');
          shape
            .setLeft(element.position.x * rate)
            .setTop(element.position.y * rate)
            .setWidth(element.size.width * rate)
            .setHeight(element.size.height * rate);

          var textRange = shape.getText();
          if (Array.isArray(element.content)) {
            element.content.forEach(function (block, i) {
              var textParagraph = textRange.appendParagraph(block.text);
              textParagraph
                .getRange()
                .getTextStyle()
                .setFontSize(block.style.fontSize * fontRate)
                .setForegroundColor(block.style.color)
                .setFontFamily(block.style.fontFamily)
                .setBold(block.style.bold)
                .setItalic(!!block.style.italic);

              if (i + 1 < element.content.length) {
                if (block.type == 'paragraph') {
                  textRange.appendText('\n');
                }
              }
            });
          } else {
            textRange.setText(element.content);
            textRange
              .getTextStyle()
              .setFontSize(element.style.fontSize * fontRate)
              .setForegroundColor(element.style.color)
              .setFontFamily(element.style.fontFamily)
              .setBold(!!element.style.bold)
              .setItalic(!!element.style.italic);
            if (element.style.fill) {
              style.setBackgroundColor(block.style.fill.color);
            }
            // .setBackgroundColor(slideData.background.color)
          }
          if (element.style.fill) {
            shape.getFill().setSolidFill(element.style.fill.color);
          }
          shape.setContentAlignment(
            SlidesApp.ContentAlignment[
              (element.style.valign || 'top').toUpperCase()
            ]
          );
          break;

        case 'image':
          // Note: This assumes the image is accessible via URL
          var image = insertImageToPage(
            slide,
            element.src,
            element.size.width * rate,
            element.size.height * rate
          );
          image
            .setLeft(element.position.x * rate)
            .setTop(element.position.y * rate);
          break;

        case 'shape':
          var shape = slide.insertShape(SlidesApp.ShapeType.RECTANGLE);
          shape
            .setLeft(element.position.x * rate)
            .setTop(element.position.y * rate)
            .setWidth(element.size.width * rate)
            .setHeight(element.size.height * rate)
            .getBorder()
            .setTransparent();

          if (element.style && element.style.fill && element.style.fill.color) {
            shape
              .getFill()
              .setSolidFill(
                element.style.fill.color,
                (100 - (element.style.fill.transparency || 0)) / 100
              );
          }
          break;
        case 'table':
          createTable(slide, element);
          break;
        case 'chart':
          var image = insertImageToPage(
            slide,
            element.chartImage,
            element.size.width * rate,
            element.size.height * rate
          );
          image
            .setLeft(element.position.x * rate)
            .setTop(element.position.y * rate);
          break;
      }
    });

    // Add speaker notes
    if (slidePage.notes) {
      slide
        .getNotesPage()
        .getSpeakerNotesShape()
        .getText()
        .setText(slidePage.notes);
    }
  });
}

function generatePresentation(slideData) {
  var presentation = SlidesApp.getActivePresentation();
  var width = presentation.getPageWidth();
  var height = presentation.getPageHeight();
  var w = 13.3;
  var h = 7.5;
  var rate = width / w;
  var fontRate = 10 / 13;
  // Insert slides
  slideData.slides.forEach(function (slidePage) {
    var slide = presentation.appendSlide();

    // Set background
    if (slidePage.background && slidePage.background.color) {
      slide.getBackground().setSolidFill(slidePage.background.color);
    }

    // Add elements
    slidePage.elements.forEach(function (element) {
      switch (element.type) {
        case 'title':
          var shape = slide.insertTextBox('');
          shape
            .setLeft(element.position.x * rate)
            .setTop(element.position.y * rate)
            .setWidth(element.size.width * rate)
            .setHeight(element.size.height * rate);

          var textRange = shape.getText();
          if (Array.isArray(element.content)) {
            element.content.forEach(function (block) {
              var textParagraph = textRange.appendParagraph(block.text);
              textParagraph
                .getRange()
                .getTextStyle()
                .setFontSize(block.style.fontSize * fontRate)
                .setForegroundColor(block.style.color)
                .setFontFamily(block.style.fontFamily)
                .setBold(block.style.bold)
                .setItalic(!!block.style.italic);
            });
          } else {
            textRange.setText(element.content);
            textRange
              .getTextStyle()
              .setFontSize(element.style.fontSize * fontRate)
              .setForegroundColor(element.style.color)
              .setFontFamily(element.style.fontFamily)
              .setBold(!!element.style.bold)
              .setItalic(!!element.style.italic);

            // .setBackgroundColor(slideData.background.color)
          }

          shape.setContentAlignment(
            SlidesApp.ContentAlignment[
              (element.style.valign || 'middle').toUpperCase()
            ]
          );
          break;
        case 'text':
          var shape = slide.insertTextBox('');
          shape
            .setLeft(element.position.x * rate)
            .setTop(element.position.y * rate)
            .setWidth(element.size.width * rate)
            .setHeight(element.size.height * rate);

          var textRange = shape.getText();
          if (Array.isArray(element.content)) {
            element.content.forEach(function (block) {
              var textParagraph = textRange.appendParagraph(block.text);
              textParagraph
                .getRange()
                .getTextStyle()
                .setFontSize(block.style.fontSize * fontRate)
                .setForegroundColor(block.style.color)
                .setFontFamily(block.style.fontFamily)
                .setBold(block.style.bold)
                .setItalic(!!block.style.italic);
              if (block.type == 'paragraph') {
                textRange.appendText('\n');
              }
            });
          } else {
            textRange.setText(element.content);
            textRange
              .getTextStyle()
              .setFontSize(element.style.fontSize * fontRate)
              .setForegroundColor(element.style.color)
              .setFontFamily(element.style.fontFamily)
              .setBold(!!element.style.bold)
              .setItalic(!!element.style.italic);

            // .setBackgroundColor(slideData.background.color)
          }

          shape.setContentAlignment(
            SlidesApp.ContentAlignment[
              (element.style.valign || 'middle').toUpperCase()
            ]
          );
          break;

        case 'image':
          // Note: This assumes the image is accessible via URL
          var image = insertImageToPage(
            slide,
            element.src,
            element.size.width * rate,
            element.size.height * rate
          );
          image
            .setLeft(element.position.x * rate)
            .setTop(element.position.y * rate);
          break;

        case 'shape':
          var shape = slide.insertShape(SlidesApp.ShapeType.RECTANGLE);
          shape
            .setLeft(element.position.x * rate)
            .setTop(element.position.y * rate)
            .setWidth(element.size.width * rate)
            .setHeight(element.size.height * rate)
            .getBorder()
            .setTransparent();

          if (element.style && element.style.fill && element.style.fill.color) {
            shape
              .getFill()
              .setSolidFill(
                element.style.fill.color,
                (100 - element.style.fill.transparency) / 100
              );
          }
          break;

        case 'chart':
          console.log('Chart creation not implemented in this example');
          break;
      }
    });

    // Add speaker notes
    if (slidePage.notes) {
      slide
        .getNotesPage()
        .getSpeakerNotesShape()
        .getText()
        .setText(slidePage.notes);
    }
  });
}
