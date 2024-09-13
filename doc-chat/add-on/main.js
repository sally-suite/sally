function onOpen() {
  onDocOpen();
}

function onInstall() {
  onDocOpen();
}

function showSidePanel(name, type = 'doc') {
  var html = HtmlService.createHtmlOutputFromFile(`html/${name}`).setTitle(
    APP_NAME
  );
  DocumentApp.getUi().showSidebar(html);
}

function showChatPanelForDoc() {
  showSidePanel('doc-chat', 'doc');
}

function showModalDialog(file, title, width = 1500, height = 900) {
  var html = HtmlService.createHtmlOutputFromFile(file)
    .setWidth(width)
    .setHeight(height);
  DocumentApp.getUi().showModalDialog(html, title);
}

function onDocOpen() {
  DocumentApp.getUi() // Or DocumentApp or SlidesApp or FormApp.
    .createMenu(APP_NAME)
    .addItem('🚀 Launch', 'showChatPanelForDoc')
    .addToUi();
}
