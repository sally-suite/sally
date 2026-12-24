// electron/main.js
const { app, BrowserWindow, net: electronNet, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const nodeNet = require('net');
const { createWindow } = require('./window');
const { registerPdfParser } = require('./pdf-parser');
const { createMenu } = require('./menu');
const { createTray } = require('./tray');
const { setupDualServer } = require('./server');
const { initBrowserBridge, registerBrowserIpc } = require('./browser/bridge');
const { ensureUserDir } = require('./init-user-dir');
const DEFAULT_PORT = 5893;
const DEFAULT_HTTPS_PORT = 5894;
const dev = process.env.NODE_ENV === 'development';

/**
 * Try to find an available port starting from the preferred port.
 * If the preferred port is occupied, use a random available port.
 */
function findAvailablePort(preferredPort) {
  return new Promise((resolve, reject) => {
    const server = nodeNet.createServer();
    server.unref();
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        // Preferred port is occupied, let the OS assign a random port
        const fallbackServer = nodeNet.createServer();
        fallbackServer.unref();
        fallbackServer.on('error', reject);
        fallbackServer.listen(0, '127.0.0.1', () => {
          const port = fallbackServer.address().port;
          fallbackServer.close(() => resolve(port));
        });
      } else {
        reject(err);
      }
    });
    server.listen(preferredPort, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}


let mainWindow;
let tray;
let server;

// 使用 extraResources 的路径
const serverDir = app.isPackaged
  ? path.join(process.resourcesPath, 'server')
  : path.join(__dirname, '../server');

async function createMainWindow() {
  console.log('Server directory:', serverDir);
  console.log('Development mode:', dev);

  try {
    // 初始化用户目录 ~/.Sally（首次启动时从 seed 复制）
    const userDir = await ensureUserDir(app);
    process.env.SALLY_USER_DIR = userDir;
    console.log(`📁 User directory: ${userDir}`);

    // 查找可用端口：默认 5893，被占用则使用随机端口
    const port = await findAvailablePort(DEFAULT_PORT);
    const httpsPort = port === DEFAULT_PORT ? DEFAULT_HTTPS_PORT : port + 1;
    console.log(`🔍 Using HTTP port: ${port}, HTTPS port: ${httpsPort}`);

    // 设置环境变量以允许自签名证书（开发环境）
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

    const browserBridge = await initBrowserBridge();
    process.env.SALLY_BROWSER_BRIDGE_URL = browserBridge.baseUrl;
    process.env.SALLY_BROWSER_BRIDGE_TOKEN = browserBridge.token;
    try {
      fs.writeFileSync(
        path.join(userDir, 'browser-bridge.json'),
        JSON.stringify({
          baseUrl: browserBridge.baseUrl,
          token: browserBridge.token,
          port: browserBridge.port,
        }),
        { mode: 0o600 },
      );
    } catch (err) {
      console.warn('[browser-bridge] could not write browser-bridge.json:', err?.message || err);
    }
    registerBrowserIpc(ipcMain);

    // 设置服务器
    server = await setupDualServer(serverDir, port, httpsPort);
    console.log('✅ Server setup completed');

    // 创建窗口
    const devFrontendPort = process.env.DEV_FRONTEND_PORT;
    mainWindow = await createWindow(port, devFrontendPort);
    browserBridge.attachWindow(mainWindow);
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

// Expose app version to renderer
ipcMain.handle('app:getVersion', () => app.getVersion());

app.whenReady().then(async () => {
  await createMainWindow();
});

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
app.on('before-quit', async () => {
  // 移除关闭事件监听器，允许真正退出
  if (mainWindow) {
    mainWindow.removeAllListeners('close');
  }

  // 销毁托盘
  if (tray) {
    tray.destroy();
  }

  // 关闭服务器（杀死子进程 + 关闭 HTTPS 服务器）
  if (server) {
    await server.close();
    console.log('✅ Server closed');
  }
});

// 导出变量供其他模块使用
module.exports = { mainWindow, tray, dev };
