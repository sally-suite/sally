const { net } = require('electron');

let healthCheckInterval = null;

// 健康检查
function startHealthCheck(logMessage, windowManager, serverManager, portUtils) {
  logMessage('INFO', 'Starting health check...');

  var serverConfig = serverManager.getServerConfig();
  var NEXT_URL = serverConfig.NEXT_URL;

  healthCheckInterval = setInterval(function () {
    var mainWindow = windowManager.getMainWindow();
    var nextProcess = serverManager.getServerProcess();

    if (
      mainWindow &&
      !mainWindow.isDestroyed() &&
      nextProcess &&
      !nextProcess.killed
    ) {
      checkServerHealth(NEXT_URL)
        .then(function (response) {
          if (response.statusCode !== 200) {
            throw new Error(
              'Server responded with status ' + response.statusCode
            );
          }
          // 成功的健康检查不记录日志，避免日志过多
        })
        .catch(function (error) {
          logMessage(
            'ERROR',
            'Health check failed, restarting server...',
            error
          );

          if (nextProcess && !nextProcess.killed) {
            nextProcess.kill('SIGTERM');
          }

          // 等待进程清理完成后重启
          setTimeout(function () {
            serverManager
              .startNextServer(logMessage, null, portUtils)
              .then(function () {
                return serverManager.checkServerReady(logMessage);
              })
              .then(function () {
                if (mainWindow && !mainWindow.isDestroyed()) {
                  logMessage('INFO', 'Reloading window after server restart');
                  mainWindow.reload();
                }
              })
              .catch(function (restartError) {
                logMessage('ERROR', 'Failed to restart server', restartError);
              });
          }, 2000);
        });
    }
  }, 30000); // 每30秒检查一次
}

// 检查服务器健康状态
function checkServerHealth(url) {
  return new Promise(function (resolve, reject) {
    try {
      var request = net.request({
        method: 'GET',
        url: url,
        timeout: 5000,
      });

      var timeout = setTimeout(function () {
        reject(new Error('Health check timeout'));
      }, 6000);

      request.on('response', function (response) {
        clearTimeout(timeout);
        resolve(response);
      });

      request.on('error', function (error) {
        clearTimeout(timeout);
        reject(error);
      });

      request.end();
    } catch (error) {
      reject(error);
    }
  });
}

// 停止健康检查
function stopHealthCheck(logMessage) {
  if (healthCheckInterval) {
    clearInterval(healthCheckInterval);
    healthCheckInterval = null;
    logMessage('INFO', 'Health check stopped');
  }
}

// 获取健康检查状态
function getHealthCheckStatus() {
  return healthCheckInterval !== null;
}

module.exports = {
  startHealthCheck: startHealthCheck,
  stopHealthCheck: stopHealthCheck,
  getHealthCheckStatus: getHealthCheckStatus,
};
