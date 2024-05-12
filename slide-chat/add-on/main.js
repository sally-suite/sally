function onOpen() {
  // const sheet = SpreadsheetApp.getActiveSheet();
  // if (sheet) {
  // onSheetOpen();
  //   return;
  // }

  // const doc = DocumentApp.getActiveDocument();
  // if (doc) {
  onDocOpen();
  //   return;
  // }
}

function onInstall() {
  onOpen();
}

function showSidePanel(name) {
  var html = HtmlService.createHtmlOutputFromFile(`html/${name}`).setTitle(
    APP_NAME
  );
  SlidesApp.getUi().showSidebar(html);
}

function showChatPanelForDoc() {
  showSidePanel('slide-chat', 'slide');
}

function showModalDialog(file, title, width = 1500, height = 900) {
  var html = HtmlService.createHtmlOutputFromFile(file)
    .setWidth(width)
    .setHeight(height);
  SpreadsheetApp.getUi().showModalDialog(html, title);
}

function onDocOpen() {
  SlidesApp.getUi() // Or DocumentApp or SlidesApp or FormApp.
    .createMenu(APP_NAME)
    // .addItem('Start', 'showMainPanel')
    .addItem('Launch', 'showChatPanelForDoc')
    // .addItem('OpenAI Setting', 'showOpenAIPanelForDoc')
    // .addItem('Profile', 'showLicensePanelForDoc')
    .addToUi();
}
