// electron/modules/window.js
const { BrowserWindow, app, ipcMain, dialog } = require('electron');
const path = require('path');
const { createContextMenu } = require('./contextMenu');

async function createWindow(port, devFrontendPort) {
  const isMac = process.platform === 'darwin';
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    // macOS: 隐藏标题栏，使用叠加层显示窗口控制按钮；其他平台（Windows）保留原生标题栏以显示菜单
    titleBarStyle: isMac ? 'hidden' : 'default',
    titleBarOverlay: isMac ? true : false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
      allowRunningInsecureContent: true,
      experimentalFeatures: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  // Register IPC handler: open URL in system browser
  ipcMain.handle('shell:openExternal', async (event, url) => {
    const { shell } = require('electron');
    if (
      typeof url === 'string' &&
      (url.startsWith('http://') || url.startsWith('https://'))
    ) {
      await shell.openExternal(url);
    }
  });

  // Register IPC handler: open a local file/directory path in system file manager
  ipcMain.handle('shell:openPath', async (event, filePath) => {
    const { shell } = require('electron');
    if (typeof filePath === 'string' && filePath.length > 0) {
      await shell.openPath(filePath);
    }
  });

  // Register IPC handler for native folder selection dialog
  ipcMain.handle('dialog:selectFolder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  ipcMain.handle('dialog:selectFile', async (_event, options) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      filters: options?.filters,
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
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
  const loadPort = devFrontendPort || port;
  mainWindow.loadURL(`http://localhost:${loadPort}/`);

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
