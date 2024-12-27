function onOpen() {
  onSheetOpen();
}

function onInstall() {
  onSheetOpen();
}

function showSidePanel(name, type = 'sheet') {
  var html = HtmlService.createHtmlOutputFromFile(`html/${name}`).setTitle(
    APP_NAME
  );
  if (type === 'sheet') {
    SpreadsheetApp.getUi().showSidebar(html);
  }
}

function showChatPanelForSheet() {
  showSidePanel('sheet-chat', 'sheet');
}

function showCoderForSheet() {
  showSidePanel('coder', 'sheet');
}

function showPythonForSheet() {
  showSidePanel('python', 'sheet');
}

function showJupyterForSheet() {
  showSidePanel('jupyter', 'sheet');
}

function showModalDialog(file, title, width = 1500, height = 900) {
  var html = HtmlService.createHtmlOutputFromFile(file)
    .setWidth(width)
    .setHeight(height);
  SpreadsheetApp.getUi().showModalDialog(html, title);
}

function onSheetOpen() {
  SpreadsheetApp.getUi() // Or DocumentApp or SlidesApp or FormApp.
    .createMenu(APP_NAME)
    // .addItem('Start', 'showMainPanel')
    .addItem('🚀 Start Chat', 'showChatPanelForSheet')
    .addItem('👩‍💻 Edit Sheets with Chat', 'showCoderForSheet')
    .addItem('🧑‍🔬 Analyze Data with Python', 'showPythonForSheet')
    // .addItem('📓 Data Analysis Flow', 'showJupyterForSheet')
    .addToUi();
}
