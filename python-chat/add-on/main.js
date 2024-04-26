function onOpen() {
  onSheetOpen();
}

function onInstall() {
  onOpen();
}

function showSidePanel(name, type = 'sheet') {
  var html = HtmlService.createHtmlOutputFromFile(`html/${name}`).setTitle(
    APP_NAME
  );
  if (type === 'sheet') {
    SpreadsheetApp.getUi().showSidebar(html);
  }
}

function showPythonForSheet() {
  showSidePanel('python-chat', 'sheet');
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
    .addItem('Launch', 'showPythonForSheet')
    // .addItem('OpenAI Setting', 'showOpenAIPanelForSheet')
    // .addItem('Profile', 'showLicensePanelForSheet')
    .addToUi();
}
