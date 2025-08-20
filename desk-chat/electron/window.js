// electron/modules/window.js
const { BrowserWindow, app } = require('electron');
const { createContextMenu } = require('./contextMenu');

async function createWindow(port) {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
      allowRunningInsecureContent: true,
      experimentalFeatures: true,
    },
  });

  // 设置右键菜单
  const contextMenu = createContextMenu(mainWindow);
  mainWindow.webContents.on('context-menu', (e, params) => {
    contextMenu.popup(mainWindow, params.x, params.y);
  });

  // 处理窗口关闭事件
  mainWindow.on('close', (event) => {
    // 在Mac上隐藏窗口而不是关闭
    if (process.platform === 'darwin') {
      event.preventDefault();
      mainWindow.hide();
      app.dock.hide();
    } else {
      app.quit();
    }

    // 在Windows上直接关闭窗口
  });

  // 处理窗口最小化
  mainWindow.on('minimize', () => {
    if (process.platform === 'darwin') {
      app.dock.hide();
    }
  });

  // 处理窗口恢复
  mainWindow.on('restore', () => {
    if (process.platform === 'darwin') {
      app.dock.show();
    }
  });

  // 处理窗口显示
  mainWindow.on('show', () => {
    if (process.platform === 'darwin') {
      app.dock.show();
    }
  });

  // 加载应用
  mainWindow.loadURL(`http://localhost:${port}/chat`);

  return mainWindow;
}

function showWindow(window) {
  if (window) {
    if (window.isMinimized()) {
      window.restore();
    }
    window.show();
    window.focus();

    if (process.platform === 'darwin') {
      app.dock.show();
    }
  }
}

function hideWindow(window) {
  if (window) {
    window.hide();

    if (process.platform === 'darwin') {
      app.dock.hide();
    }
  }
}

module.exports = { createWindow, showWindow, hideWindow };
