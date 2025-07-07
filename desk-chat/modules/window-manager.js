const { BrowserWindow, Menu, globalShortcut, clipboard } = require('electron');

let mainWindow = null;

// 创建应用菜单（包含复制粘贴功能）
function createAppMenu() {
  const template = [
    {
      label: 'Edit',
      submenu: [
        {
          label: 'Undo',
          accelerator: 'CmdOrCtrl+Z',
          role: 'undo',
        },
        {
          label: 'Redo',
          accelerator: 'Shift+CmdOrCtrl+Z',
          role: 'redo',
        },
        {
          type: 'separator',
        },
        {
          label: 'Cut',
          accelerator: 'CmdOrCtrl+X',
          role: 'cut',
        },
        {
          label: 'Copy',
          accelerator: 'CmdOrCtrl+C',
          role: 'copy',
        },
        {
          label: 'Paste',
          accelerator: 'CmdOrCtrl+V',
          role: 'paste',
        },
        {
          label: 'Select All',
          accelerator: 'CmdOrCtrl+A',
          role: 'selectall',
        },
      ],
    },
  ];

  // 在 macOS 上添加应用菜单
  if (process.platform === 'darwin') {
    template.unshift({
      label: 'App',
      submenu: [
        {
          label: 'About',
          role: 'about',
        },
        {
          type: 'separator',
        },
        {
          label: 'Quit',
          accelerator: 'Command+Q',
          click: function () {
            app.quit();
          },
        },
      ],
    });
  }

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// 注册全局快捷键
function registerShortcuts() {
  // 注册复制粘贴快捷键
  globalShortcut.register('CommandOrControl+C', () => {
    if (mainWindow && mainWindow.isFocused()) {
      mainWindow.webContents.copy();
    }
  });

  globalShortcut.register('CommandOrControl+V', () => {
    if (mainWindow && mainWindow.isFocused()) {
      mainWindow.webContents.paste();
    }
  });

  globalShortcut.register('CommandOrControl+X', () => {
    if (mainWindow && mainWindow.isFocused()) {
      mainWindow.webContents.cut();
    }
  });

  globalShortcut.register('CommandOrControl+A', () => {
    if (mainWindow && mainWindow.isFocused()) {
      mainWindow.webContents.selectAll();
    }
  });

  globalShortcut.register('CommandOrControl+Z', () => {
    if (mainWindow && mainWindow.isFocused()) {
      mainWindow.webContents.undo();
    }
  });

  globalShortcut.register('CommandOrControl+Y', () => {
    if (mainWindow && mainWindow.isFocused()) {
      mainWindow.webContents.redo();
    }
  });
}

// 创建上下文菜单
function createContextMenu() {
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Cut',
      accelerator: 'CmdOrCtrl+X',
      role: 'cut',
    },
    {
      label: 'Copy',
      accelerator: 'CmdOrCtrl+C',
      role: 'copy',
    },
    {
      label: 'Paste',
      accelerator: 'CmdOrCtrl+V',
      role: 'paste',
    },
    {
      type: 'separator',
    },
    {
      label: 'Select All',
      accelerator: 'CmdOrCtrl+A',
      role: 'selectall',
    },
  ]);

  return contextMenu;
}

// 创建增强的加载页面
function createLoadingPage(startTime, loadingMessages) {
  var elapsedTime = Math.floor((Date.now() - startTime) / 1000);

  return (
    '<!DOCTYPE html>' +
    '<html>' +
    '<head>' +
    '<title>Loading...</title>' +
    '<style>' +
    'body {' +
    "font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;" +
    'margin: 0;' +
    'padding: 20px;' +
    'background: #f5f5f5;' +
    'display: flex;' +
    'flex-direction: column;' +
    'min-height: 100vh;' +
    '}' +
    '.header {' +
    'text-align: center;' +
    'margin-bottom: 30px;' +
    '}' +
    '.spinner {' +
    'border: 4px solid #f3f3f3;' +
    'border-top: 4px solid #3498db;' +
    'border-radius: 50%;' +
    'width: 40px;' +
    'height: 40px;' +
    'animation: spin 2s linear infinite;' +
    'margin: 0 auto 20px;' +
    '}' +
    '@keyframes spin {' +
    '0% { transform: rotate(0deg); }' +
    '100% { transform: rotate(360deg); }' +
    '}' +
    '.status {' +
    'background: white;' +
    'border-radius: 8px;' +
    'padding: 20px;' +
    'margin-bottom: 20px;' +
    'box-shadow: 0 2px 4px rgba(0,0,0,0.1);' +
    '}' +
    '.time {' +
    'color: #666;' +
    'font-size: 14px;' +
    'margin-bottom: 10px;' +
    '}' +
    '.log-container {' +
    'background: white;' +
    'border-radius: 8px;' +
    'padding: 20px;' +
    'max-height: 400px;' +
    'overflow-y: auto;' +
    'box-shadow: 0 2px 4px rgba(0,0,0,0.1);' +
    '}' +
    '.log-entry {' +
    'margin-bottom: 10px;' +
    'padding: 8px;' +
    'border-radius: 4px;' +
    'font-size: 12px;' +
    "font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;" +
    '}' +
    '.log-info { background: #e8f5e8; border-left: 4px solid #4caf50; }' +
    '.log-warn { background: #fff3cd; border-left: 4px solid #ffc107; }' +
    '.log-error { background: #f8d7da; border-left: 4px solid #dc3545; }' +
    '.timestamp { color: #666; font-size: 10px; }' +
    '.actions {' +
    'margin-top: 20px;' +
    'text-align: center;' +
    '}' +
    '.btn {' +
    'background: #3498db;' +
    'color: white;' +
    'border: none;' +
    'padding: 10px 20px;' +
    'border-radius: 4px;' +
    'cursor: pointer;' +
    'margin: 0 10px;' +
    '}' +
    '.btn:hover { background: #2980b9; }' +
    '.btn-secondary { background: #95a5a6; }' +
    '.btn-secondary:hover { background: #7f8c8d; }' +
    '.troubleshooting {' +
    'background: #fff3cd;' +
    'border: 1px solid #ffc107;' +
    'border-radius: 8px;' +
    'padding: 15px;' +
    'margin-top: 20px;' +
    '}' +
    '.troubleshooting h4 {' +
    'margin-top: 0;' +
    'color: #856404;' +
    '}' +
    '.troubleshooting ul {' +
    'margin: 10px 0;' +
    'padding-left: 20px;' +
    '}' +
    '.troubleshooting li {' +
    'margin: 5px 0;' +
    'font-size: 14px;' +
    '}' +
    '</style>' +
    '</head>' +
    '<body>' +
    '<div class="header">' +
    '<div class="spinner"></div>' +
    '<h2>Starting Application...</h2>' +
    '</div>' +
    '<div class="status">' +
    '<div class="time">启动时间: ' +
    elapsedTime +
    's</div>' +
    '<div id="current-status">正在初始化...</div>' +
    '</div>' +
    '<div class="log-container">' +
    '<h3>启动日志:</h3>' +
    '<div id="logs"></div>' +
    '</div>' +
    '<div class="troubleshooting">' +
    '<h4>故障排除建议:</h4>' +
    '<ul>' +
    '<li>如果看到 "spawn ENOTDIR" 错误，请确保 Node.js 和 npm 已正确安装</li>' +
    '<li>检查系统 PATH 是否包含 Node.js 安装路径</li>' +
    '<li>尝试在终端中运行 "npm --version" 确认 npm 可用</li>' +
    '<li>如果问题持续，请检查应用日志文件</li>' +
    '</ul>' +
    '</div>' +
    '<div class="actions">' +
    '<button class="btn" onclick="location.reload()">刷新页面</button>' +
    '<button class="btn btn-secondary" onclick="showLogFile()">查看日志文件</button>' +
    '<button class="btn btn-secondary" onclick="openDevTools()">开发者工具</button>' +
    '</div>' +
    '<script>' +
    'let logCount = 0;' +
    'window.updateStatus = function(messages) {' +
    'const logsDiv = document.getElementById("logs");' +
    'const statusDiv = document.getElementById("current-status");' +
    'if (messages && messages.length > 0) {' +
    'const latest = messages[messages.length - 1];' +
    'statusDiv.textContent = latest.message;' +
    'messages.forEach(msg => {' +
    'const existingEntry = document.getElementById("log-" + msg.timestamp);' +
    'if (!existingEntry) {' +
    'const logEntry = document.createElement("div");' +
    'logEntry.className = "log-entry log-" + msg.level.toLowerCase();' +
    'logEntry.id = "log-" + msg.timestamp;' +
    'logEntry.innerHTML = ' +
    '"<div class=\\"timestamp\\">" + new Date(msg.timestamp).toLocaleTimeString() + "</div>" +' +
    '"<div>" + msg.message + "</div>" +' +
    '(msg.error ? "<div style=\\"color: red; margin-top: 5px;\\">Error: " + msg.error + "</div>" : "");' +
    'logsDiv.appendChild(logEntry);' +
    'logCount++;' +
    '}' +
    '});' +
    'logsDiv.scrollTop = logsDiv.scrollHeight;' +
    '}' +
    'const timeDiv = document.querySelector(".time");' +
    'if (timeDiv) {' +
    'const elapsed = Math.floor((Date.now() - ' +
    startTime +
    ') / 1000);' +
    'timeDiv.textContent = "启动时间: " + elapsed + "s";' +
    '}' +
    '};' +
    'function showLogFile() {' +
    'if (typeof require !== "undefined") {' +
    'const { shell } = require("electron");' +
    'const path = require("path");' +
    'const app = require("electron").remote ? require("electron").remote.app : require("electron").app;' +
    'const logPath = path.join(app.getPath("userData"), "logs");' +
    'shell.openPath(logPath);' +
    '} else {' +
    'alert("日志文件位置: " + (navigator.platform.includes("Mac") ? "~/Library/Application Support/[AppName]/logs" : "AppData/Roaming/[AppName]/logs"));' +
    '}' +
    '}' +
    'function openDevTools() {' +
    'if (typeof require !== "undefined") {' +
    'const remote = require("electron").remote;' +
    'if (remote) {' +
    'remote.getCurrentWindow().webContents.openDevTools();' +
    '}' +
    '}' +
    '}' +
    // 添加键盘快捷键支持
    'document.addEventListener("keydown", function(e) {' +
    'if (e.ctrlKey || e.metaKey) {' +
    'switch(e.key) {' +
    'case "c":' +
    'if (window.getSelection().toString()) {' +
    'e.preventDefault();' +
    'document.execCommand("copy");' +
    '}' +
    'break;' +
    'case "v":' +
    'e.preventDefault();' +
    'document.execCommand("paste");' +
    'break;' +
    'case "x":' +
    'if (window.getSelection().toString()) {' +
    'e.preventDefault();' +
    'document.execCommand("cut");' +
    '}' +
    'break;' +
    'case "a":' +
    'e.preventDefault();' +
    'document.execCommand("selectAll");' +
    'break;' +
    '}' +
    '}' +
    '});' +
    // 添加右键菜单
    'document.addEventListener("contextmenu", function(e) {' +
    'e.preventDefault();' +
    'if (typeof require !== "undefined") {' +
    'const { remote } = require("electron");' +
    'const { Menu, MenuItem } = remote;' +
    'const menu = new Menu();' +
    'if (window.getSelection().toString()) {' +
    'menu.append(new MenuItem({' +
    'label: "复制",' +
    'accelerator: "CmdOrCtrl+C",' +
    'click: () => document.execCommand("copy")' +
    '}));' +
    'menu.append(new MenuItem({' +
    'label: "剪切",' +
    'accelerator: "CmdOrCtrl+X",' +
    'click: () => document.execCommand("cut")' +
    '}));' +
    '}' +
    'menu.append(new MenuItem({' +
    'label: "粘贴",' +
    'accelerator: "CmdOrCtrl+V",' +
    'click: () => document.execCommand("paste")' +
    '}));' +
    'menu.append(new MenuItem({ type: "separator" }));' +
    'menu.append(new MenuItem({' +
    'label: "全选",' +
    'accelerator: "CmdOrCtrl+A",' +
    'click: () => document.execCommand("selectAll")' +
    '}));' +
    'menu.popup({ window: remote.getCurrentWindow() });' +
    '}' +
    '});' +
    'setInterval(() => {' +
    'const elapsed = Math.floor((Date.now() - ' +
    startTime +
    ') / 1000);' +
    'const timeDiv = document.querySelector(".time");' +
    'if (timeDiv) {' +
    'timeDiv.textContent = "启动时间: " + elapsed + "s";' +
    '}' +
    '}, 1000);' +
    '</script>' +
    '</body>' +
    '</html>'
  );
}

// 创建主窗口
function createWindow(logMessage, serverManager, logger) {
  logMessage('INFO', 'Creating main window...');

  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
    return Promise.resolve();
  }

  // 创建应用菜单
  createAppMenu();

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webSecurity: false,
      allowRunningInsecureContent: true,
      experimentalFeatures: true,
    },
  });

  // 注册快捷键
  // registerShortcuts();

  // 创建上下文菜单
  const contextMenu = createContextMenu();

  // 设置主窗口引用到日志模块
  logger.setMainWindow(mainWindow);

  // 添加右键菜单事件
  mainWindow.webContents.on('context-menu', (event, params) => {
    contextMenu.popup(mainWindow);
  });

  // 忽略证书错误
  mainWindow.webContents.on(
    'certificate-error',
    function (event, url, error, certificate, callback) {
      if (url.includes('localhost')) {
        event.preventDefault();
        callback(true);
        logMessage('INFO', 'Certificate error ignored for ' + url);
      } else {
        callback(false);
      }
    }
  );

  // 窗口关闭时清理引用和快捷键
  mainWindow.on('closed', function () {
    logMessage('INFO', 'Main window closed');
    // 清理全局快捷键
    globalShortcut.unregisterAll();
    mainWindow = null;
  });

  // 页面加载完成后显示窗口
  mainWindow.once('ready-to-show', function () {
    logMessage('INFO', 'Main window ready to show');
    mainWindow.show();

    if (process.env.NODE_ENV === 'development') {
      mainWindow.webContents.openDevTools();
    }
  });

  // 处理加载错误
  mainWindow.webContents.on(
    'did-fail-load',
    function (event, errorCode, errorDescription, validatedURL) {
      logMessage(
        'ERROR',
        'Page load failed: ' +
          errorCode +
          ' - ' +
          errorDescription +
          ' - ' +
          validatedURL
      );

      if (errorCode === -202 || errorCode === -501) {
        logMessage('INFO', 'Certificate error detected, retrying...');
        setTimeout(function () {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.reload();
          }
        }, 2000);
      }
    }
  );

  return loadApplication(logMessage, serverManager, logger);
}

// 加载应用程序
function loadApplication(logMessage, serverManager, logger) {
  return new Promise(function (resolve, reject) {
    // 显示增强的加载页面
    function showLoadingPage() {
      logMessage('INFO', 'Showing loading page...');
      var loadingHtml = createLoadingPage(
        logger.getStartTime(),
        logger.getLoadingMessages()
      );
      mainWindow.loadURL(
        'data:text/html;charset=utf-8,' + encodeURIComponent(loadingHtml)
      );
      mainWindow.show();
    }

    try {
      showLoadingPage();

      var serverConfig = serverManager.getServerConfig();
      var serverUrl = serverConfig.NEXT_URL;
      var nextProcess = serverManager.getServerProcess();

      if (!nextProcess || nextProcess.killed) {
        logMessage('INFO', 'Server not running, starting...');
        serverManager
          .startNextServer(logMessage)
          .then(function () {
            return serverManager.checkServerReady(logMessage);
          })
          .then(function (url) {
            serverUrl = url;
            return loadServerUrl(serverUrl);
          })
          .catch(reject);
      } else {
        logMessage('INFO', 'Checking existing server...');
        serverManager
          .checkServerReady(logMessage, 5)
          .then(function (url) {
            if (!url) {
              logMessage('INFO', 'Server not responding, restarting...');
              return serverManager
                .cleanup(logMessage)
                .then(function () {
                  return serverManager.startNextServer(logMessage);
                })
                .then(function () {
                  return serverManager.checkServerReady(logMessage);
                });
            }
            return url;
          })
          .then(function (url) {
            serverUrl = url;
            return loadServerUrl(serverUrl + '/chat');
          })
          .catch(reject);
      }

      function loadServerUrl(url) {
        if (!url) {
          throw new Error('Server failed to start or respond');
        }

        logMessage('INFO', 'Loading application from ' + url);
        // return mainWindow.loadURL(url).then(function () {
        //   logMessage('INFO', 'Application loaded successfully!');
        //   resolve();
        // });
        resolve();
      }
    } catch (error) {
      logMessage('ERROR', 'Failed to load application', error);

      // 显示错误信息但保持加载页面，这样用户可以看到日志
      setTimeout(function () {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.executeJavaScript(
            'document.getElementById("current-status").innerHTML = ' +
              '"<span style=\\"color: red;\\">启动失败: ' +
              error.message +
              '</span><br>" +' +
              '"<small>请检查日志信息或尝试重新启动应用</small>";' +
              'document.querySelector(".spinner").style.display = "none";'
          );
        }
      }, 1000);

      reject(error);
    }
  });
}

// 获取主窗口
function getMainWindow() {
  return mainWindow;
}

module.exports = {
  createWindow: createWindow,
  getMainWindow: getMainWindow,
  createLoadingPage: createLoadingPage,
};
