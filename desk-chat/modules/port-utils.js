const { exec } = require('child_process');
const net = require('net');

// 检查端口是否被占用
function isPortInUse(port) {
  return new Promise(function (resolve) {
    var server = net.createServer();

    server.listen(port, function () {
      server.once('close', function () {
        resolve(false); // 端口未被占用
      });
      server.close();
    });

    server.on('error', function () {
      resolve(true); // 端口被占用
    });
  });
}

// 强制清理端口
function killPortProcess(port, logMessage) {
  logMessage('INFO', 'Attempting to clear port ' + port + '...');

  return new Promise(function (resolve) {
    var command =
      process.platform === 'win32'
        ? 'netstat -ano | findstr :' + port
        : 'lsof -ti:' + port;

    exec(command, function (error, stdout) {
      if (error || !stdout.trim()) {
        logMessage('INFO', 'No processes found on port ' + port);
        resolve();
        return;
      }

      logMessage(
        'INFO',
        'Found processes on port ' + port + ', terminating...'
      );

      if (process.platform === 'win32') {
        // Windows: 解析 PID 并终止进程
        var lines = stdout.trim().split('\n');
        var pids = lines
          .map(function (line) {
            var parts = line.trim().split(/\s+/);
            return parts[parts.length - 1];
          })
          .filter(function (pid) {
            return pid && !isNaN(pid);
          });

        pids.forEach(function (pid) {
          exec('taskkill /PID ' + pid + ' /F', function () {});
        });
      } else {
        // Unix/Linux/macOS: 直接终止进程
        var pids = stdout
          .trim()
          .split('\n')
          .filter(function (pid) {
            return pid;
          });
        pids.forEach(function (pid) {
          exec('kill -9 ' + pid, function () {});
        });
      }

      // 等待进程清理完成
      setTimeout(function () {
        logMessage('INFO', 'Port ' + port + ' cleanup completed');
        resolve();
      }, 2000);
    });
  });
}

module.exports = {
  isPortInUse: isPortInUse,
  killPortProcess: killPortProcess,
};
