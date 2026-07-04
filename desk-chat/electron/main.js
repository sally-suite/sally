// electron/main.js
const { app, BrowserWindow, net: electronNet, ipcMain } = require('electron');
const path = require('path');
const nodeNet = require('net');
const { createWindow } = require('./window');
const { registerPdfParser } = require('./pdf-parser');
const { createMenu } = require('./menu');
const { createTray } = require('./tray');
const { setupDualServer } = require('./server');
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
let versionCheckInterval;
let currentLanguage = 'en-US';

// Remote version check API URL
const VERSION_CHECK_URL = 'https://www.sally.bot/api/version';
const VERSION_CHECK_INTERVAL = 6 * 60 * 60 * 1000; // 6 hours

/**
 * Check remote version API and notify renderer if a newer version is available.
 */
async function checkForUpdates() {
  try {
    const appVersion = app.getVersion();
    const url = `${VERSION_CHECK_URL}?lang=${encodeURIComponent(currentLanguage)}`;

    const request = electronNet.request(url);
    request.on('response', (response) => {
      let data = '';
      response.on('data', (chunk) => { data += chunk; });
      response.on('end', () => {
        try {
          const json = JSON.parse(data);
          const remoteVersion = json.version;
          if (remoteVersion && remoteVersion !== appVersion) {
            // Compare versions (semver comparison, checks if remote is newer)
            const remoteParts = remoteVersion.split('.').map(Number);
            const localParts = appVersion.split('.').map(Number);
            let isNewer = false;
            const maxLen = Math.max(remoteParts.length, localParts.length);
            for (let i = 0; i < maxLen; i++) {
              const r = remoteParts[i] || 0;
              const l = localParts[i] || 0;
              if (r > l) { isNewer = true; break; }
              if (r < l) { isNewer = false; break; }
            }
            if (isNewer && mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('update-available', {
                currentVersion: appVersion,
                latestVersion: remoteVersion,
                downloadUrl: json.downloadUrl || '',
                releaseNotes: json.releaseNotes || '',
              });
            }
          }
        } catch (parseErr) {
          console.error('Failed to parse version response:', parseErr);
        }
      });
    });
    request.on('error', (err) => {
      console.error('Version check failed:', err.message);
    });
    request.end();
  } catch (err) {
    console.error('Version check error:', err);
  }
}

/**
 * Start periodic version check.
 */
function startVersionCheck() {
  checkForUpdates(); // Check immediately on startup
  versionCheckInterval = setInterval(checkForUpdates, VERSION_CHECK_INTERVAL);
}

/**
 * Stop periodic version check.
 */
function stopVersionCheck() {
  if (versionCheckInterval) {
    clearInterval(versionCheckInterval);
    versionCheckInterval = null;
  }
}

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

    // 设置服务器
    server = await setupDualServer(serverDir, port, httpsPort);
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

app.whenReady().then(async () => {
  await createMainWindow();
  startVersionCheck();
});

// Listen for language changes from the renderer
ipcMain.on('set-language', (_event, lang) => {
  if (lang && typeof lang === 'string') {
    currentLanguage = lang;
    // Re-check for updates with the new language
    checkForUpdates();
  }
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
  // Stop periodic version check
  stopVersionCheck();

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
