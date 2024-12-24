function onOpen() {
  onDocOpen();
}

function onInstall() {
  onDocOpen();
}

function showSidePanel(name) {
  var html = HtmlService.createHtmlOutputFromFile(`html/${name}`).setTitle(
    APP_NAME
  );
  SlidesApp.getUi().showSidebar(html);
}

function showChatPanelForDoc() {
  showSidePanel('slide-chat');
}

function showPythonForSlide() {
  showSidePanel('python');
}

function showGenerateSlide() {
  showSidePanel('generate-slides');
}

function showModalDialog(file, title, width = 1500, height = 900) {
  var html = HtmlService.createHtmlOutputFromFile(file)
    .setWidth(width)
    .setHeight(height);
  SlidesApp.getUi().showModalDialog(html, title);
}

function onDocOpen() {
  SlidesApp.getUi() // Or DocumentApp or SlidesApp or FormApp.
    .createMenu(APP_NAME)
    // .addItem('Start', 'showMainPanel')
    .addItem('🚀 Launch', 'showChatPanelForDoc')
    .addItem('🖥️ Generate Slides', 'showGenerateSlide')
    .addItem('👩‍💻 Generate with Python', 'showPythonForSlide')
    .addToUi();
}
