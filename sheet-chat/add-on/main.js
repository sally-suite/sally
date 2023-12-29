function onOpen() {
  // const sheet = SpreadsheetApp.getActiveSheet();
  // if (sheet) {
  onSheetOpen();
  //   return;
  // }

  // const doc = DocumentApp.getActiveDocument();
  // if (doc) {
  //   onDocOpen();
  //   return;
  // }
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
  } else if (type === 'doc') {
    DocumentApp.getUi().showSidebar(html);
  }
}

function showLicensePanelForDoc() {
  showSidePanel('license', 'doc');
}

function showLicensePanelForSheet() {
  showSidePanel('license', 'sheet');
}

function showOpenAIPanelForDoc() {
  showSidePanel('openkey', 'doc');
}
function showOpenAIPanelForSheet() {
  showSidePanel('openkey', 'sheet');
}

function showChatPanelForSheet() {
  showSidePanel('sheet-chat', 'sheet');
}

function showChatPanelForDoc() {
  showSidePanel('doc-chat', 'doc');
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
    .addItem('Launch', 'showChatPanelForSheet')
    // .addItem('OpenAI Setting', 'showOpenAIPanelForSheet')
    .addItem('Profile', 'showLicensePanelForSheet')
    .addToUi();
}

function onDocOpen() {
  DocumentApp.getUi() // Or DocumentApp or SlidesApp or FormApp.
    .createMenu(APP_NAME)
    // .addItem('Start', 'showMainPanel')
    .addItem('Launch', 'showChatPanelForDoc')
    // .addItem('OpenAI Setting', 'showOpenAIPanelForDoc')
    .addItem('Profile', 'showLicensePanelForDoc')
    .addToUi();
}

function showSheetChat() {
  const doc = DocumentApp.getActiveDocument();
  if (doc) {
    showChatPanelForDoc();
    return;
  }
  const sheet = SpreadsheetApp.getActiveSheet();
  if (sheet) {
    showChatPanelForSheet();
    return;
  }
}
