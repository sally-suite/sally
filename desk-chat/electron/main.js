// electron/main.js
const { app, BrowserWindow } = require('electron');
const path = require('path');
const { createWindow } = require('./window');
const { registerPdfParser } = require('./pdf-parser');
const { createMenu } = require('./menu');
const { createTray } = require('./tray');
const { setupDualServer } = require('./server');
const port = 5893;
const httpsPort = 5894;
const dev = process.env.NODE_ENV === 'development';

let mainWindow;
let tray;

// 使用 extraResources 的路径
const serverDir = app.isPackaged
  ? path.join(process.resourcesPath, 'server')
  : path.join(__dirname, '../server');

async function createMainWindow() {
  console.log('Server directory:', serverDir);
  console.log('Development mode:', dev);

  try {
    // 设置服务器
    await setupDualServer(serverDir, port, httpsPort);
    console.log('✅ Server setup completed');

    // 创建窗口
    mainWindow = await createWindow(port);
    console.log('✅ Window created');

    // 创建菜单
    createMenu(mainWindow, dev);
    console.log('✅ Menu created');

    // 创建系统托盘
    tray = createTray(mainWindow);
    console.log('✅ Tray created');

    return mainWindow;
  } catch (error) {
    console.error('❌ Failed to create main window:', error);
    process.exit(1);
  }
}

// 忽略证书错误
app.commandLine.appendSwitch('ignore-certificate-errors');

// 注册全局 IPC handler（只需 ipcMain，不需要等待 app ready，避免重复注册）
registerPdfParser();

app.whenReady().then(createMainWindow);

// 修改退出逻辑 - 在非 macOS 系统上，关闭所有窗口时不退出应用
app.on('window-all-closed', () => {
  // 不退出应用，保持在后台运行
  console.log('All windows closed, app continues running in background');
});

// macOS 特殊处理
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createMainWindow();
  } else if (mainWindow) {
    mainWindow.show();
    if (process.platform === 'darwin') {
      app.dock.show();
    }
  }
});

// 处理应用退出前的清理
app.on('before-quit', () => {
  // 移除关闭事件监听器，允许真正退出
  if (mainWindow) {
    mainWindow.removeAllListeners('close');
  }

  // 销毁托盘
  if (tray) {
    tray.destroy();
  }
});

// 导出变量供其他模块使用
module.exports = { mainWindow, tray, dev };
