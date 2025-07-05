const fs = require('fs');
const path = require('path');
const { app } = require('electron');

let loadingMessages = [];
let startTime = Date.now();
let mainWindow = null;

// 设置主窗口引用
function setMainWindow(window) {
  mainWindow = window;
}

// 获取加载消息
function getLoadingMessages() {
  return loadingMessages;
}

// 获取启动时间
function getStartTime() {
  return startTime;
}

// 日志记录函数
function logMessage(level, message, error) {
  if (error === void 0) {
    error = null;
  }

  var timestamp = new Date().toISOString();
  var logEntry = '[' + timestamp + '] ' + level + ': ' + message;

  console.log(logEntry);

  // 记录到内存中供加载页面显示
  loadingMessages.push({
    timestamp: timestamp,
    level: level,
    message: message,
    error: error ? error.toString() : null,
  });

  // 只保留最近的50条消息
  if (loadingMessages.length > 50) {
    loadingMessages = loadingMessages.slice(-50);
  }

  // 更新加载页面
  updateLoadingPage();

  // 在生产环境中写入日志文件
  if (process.env.NODE_ENV === 'production') {
    writeToLogFile(logEntry, error);
  }
}

// 写入日志文件
function writeToLogFile(logEntry, error) {
  if (error === void 0) {
    error = null;
  }

  try {
    var logDir = path.join(app.getPath('userData'), 'logs');
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }

    var logFile = path.join(
      logDir,
      'app-' + new Date().toISOString().split('T')[0] + '.log'
    );
    var fullEntry = error
      ? logEntry + '\nError Details: ' + error + '\n---\n'
      : logEntry + '\n';
    console.log('log file:' + logFile);
    fs.appendFileSync(logFile, fullEntry);
  } catch (err) {
    console.error('Failed to write to log file:', err);
  }
}

// 更新加载页面的消息
function updateLoadingPage() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    var currentUrl = mainWindow.webContents.getURL();
    if (currentUrl.startsWith('data:text/html')) {
      // 只在显示加载页面时更新
      mainWindow.webContents
        .executeJavaScript(
          'if (window.updateStatus) {' +
            '  window.updateStatus(' +
            JSON.stringify(loadingMessages) +
            ');' +
            '}'
        )
        .catch(function () {
          // 忽略错误，可能页面还没准备好
        });
    }
  }
}

module.exports = {
  setMainWindow: setMainWindow,
  getLoadingMessages: getLoadingMessages,
  getStartTime: getStartTime,
  logMessage: logMessage,
  writeToLogFile: writeToLogFile,
  updateLoadingPage: updateLoadingPage,
};
