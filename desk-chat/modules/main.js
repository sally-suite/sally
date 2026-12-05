const { app, BrowserWindow } = require('electron');

// 引入所有模块
const logger = require('./logger');
const npmUtils = require('./npm-utils');
const security = require('./security');
const portUtils = require('./port-utils');
const serverManager = require('./server-manager');
const windowManager = require('./window-manager');
const menu = require('./menu');
const healthCheck = require('./health-check');

// 处理未捕获的异常
process.on('uncaughtException', function (error) {
  logger.logMessage('ERROR', 'Uncaught Exception', error);
  console.error('Uncaught Exception:', error);
});

process.on('unhandledRejection', function (reason, promise) {
  logger.logMessage('ERROR', 'Unhandled Rejection', reason);
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// 应用事件处理
app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') {
    cleanup().then(function () {
      app.quit();
    });
  }
});

app.on('before-quit', function () {
  cleanup();
});

app.on('activate', function () {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// 清理资源
function cleanup() {
  logger.logMessage('INFO', 'Cleaning up application resources...');

  return new Promise(function (resolve) {
    // 停止健康检查
    healthCheck.stopHealthCheck(logger.logMessage);

    // 清理服务器资源
    serverManager
      .cleanup(logger.logMessage, portUtils)
      .then(function () {
        logger.logMessage('INFO', 'Application cleanup completed');
        resolve();
      })
      .catch(function (error) {
        logger.logMessage('ERROR', 'Cleanup failed', error);
        resolve(); // 即使清理失败也要继续
      });
  });
}

// 创建窗口的包装函数
function createWindow() {
  return windowManager.createWindow(logger.logMessage, serverManager, logger);
}

// 应用启动
app.whenReady().then(function () {
  logger.logMessage('INFO', 'Application starting...');
  logger.logMessage(
    'INFO',
    'Environment: ' + (process.env.NODE_ENV || 'production')
  );
  logger.logMessage('INFO', 'Platform: ' + process.platform);
  logger.logMessage('INFO', 'App version: ' + app.getVersion());

  // 设置安全策略
  security.setupSecurity(logger.logMessage);

  // 创建应用菜单
  menu.createMenu(logger.logMessage, windowManager, serverManager, portUtils);

  // 启动服务器和窗口
  serverManager
    .startNextServer(logger.logMessage, npmUtils, portUtils)
    .then(function () {
      return serverManager.checkServerReady(logger.logMessage);
    })
    .then(function (serverUrl) {
      if (serverUrl) {
        return createWindow().then(function () {
          // 延迟启动健康检查
          setTimeout(function () {
            healthCheck.startHealthCheck(
              logger.logMessage,
              windowManager,
              serverManager,
              portUtils
            );
          }, 10000);
        });
      } else {
        logger.logMessage('ERROR', 'Failed to start server');
        return createWindow();
      }
    })
    .catch(function (error) {
      logger.logMessage('ERROR', 'Failed to start application', error);
      createWindow();
    });
});
