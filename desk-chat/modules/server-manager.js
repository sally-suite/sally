const { spawn } = require('child_process');
const { net } = require('electron');
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

let nextProcess = null;
const NEXT_PORT = 3000;
const NEXT_URL = 'https://localhost:' + NEXT_PORT;

// 获取服务器路径
function getServerPath(logMessage) {
  var serverPath;

  if (app.isPackaged) {
    // 打包后的应用
    serverPath = path.join(process.resourcesPath, 'app.asar', 'server');

    // 如果使用 asar 打包，尝试提取的路径
    if (!fs.existsSync(serverPath)) {
      serverPath = path.join(process.resourcesPath, 'server');
    }

    // 如果还是找不到，尝试相对路径
    if (!fs.existsSync(serverPath)) {
      serverPath = path.join(__dirname, '..', 'server');
    }
  } else {
    // 开发环境
    serverPath = path.join(__dirname, '..', 'server');
  }

  logMessage('INFO', 'Server path: ' + serverPath);
  return serverPath;
}

// 启动 Next.js 服务器
function startNextServer(logMessage, npmUtils, portUtils) {
  logMessage('INFO', 'Starting Next.js server...');

  return new Promise(function (resolve, reject) {
    var serverPath = getServerPath(logMessage);

    // 检查服务器目录是否存在
    if (!fs.existsSync(serverPath)) {
      var error = new Error('Server directory not found: ' + serverPath);
      logMessage('ERROR', 'Server directory not found', error);
      reject(error);
      return;
    }

    // 检查 package.json 是否存在
    var packageJsonPath = path.join(serverPath, 'package.json');
    if (!fs.existsSync(packageJsonPath)) {
      var error = new Error('package.json not found: ' + packageJsonPath);
      logMessage('ERROR', 'package.json not found', error);
      reject(error);
      return;
    }

    // 检查 npm 是否可用
    npmUtils.checkNpmAvailable(logMessage).then(function (npmAvailable) {
      if (!npmAvailable) {
        var error = new Error('npm is not available in the system PATH');
        logMessage('ERROR', 'npm not available', error);
        reject(error);
        return;
      }

      // 检查端口占用情况
      portUtils.isPortInUse(NEXT_PORT).then(function (portInUse) {
        if (portInUse) {
          logMessage(
            'WARN',
            'Port ' + NEXT_PORT + ' is in use, attempting to clear...'
          );
          portUtils.killPortProcess(NEXT_PORT, logMessage).then(function () {
            // 再次检查
            portUtils.isPortInUse(NEXT_PORT).then(function (stillInUse) {
              if (stillInUse) {
                logMessage(
                  'WARN',
                  'Port ' + NEXT_PORT + ' still in use after cleanup attempt'
                );
              }
              startServer();
            });
          });
        } else {
          startServer();
        }
      });

      function startServer() {
        var command =
          process.env.NODE_ENV === 'development' ? 'dev' : 'dev:https';
        var npmPath = npmUtils.getNpmPath();

        logMessage(
          'INFO',
          'Running: ' + npmPath + ' run ' + command + ' in ' + serverPath
        );

        // 设置环境变量
        var env = Object.assign({}, process.env, {
          NODE_ENV: process.env.NODE_ENV || 'production',
          PORT: NEXT_PORT.toString(),
        });

        // 获取打包的Node环境路径
        var bundledNodePath = npmUtils.getBundledNodePath();
        var bundledNodeExecutable = npmUtils.getBundledNodeExecutable();

        // 在 macOS 上，确保 PATH 包含打包的Node路径和常见的 node/npm 路径
        if (process.platform === 'darwin') {
          env.PATH = [
            bundledNodePath,
            '/usr/local/bin',
            '/opt/homebrew/bin',
            '/usr/bin',
            '/bin',
            process.env.PATH,
          ].join(':');
        }

        // 如果存在打包的Node环境，使用打包的Node来运行npm
        if (fs.existsSync(bundledNodeExecutable)) {
          logMessage('INFO', 'Using bundled Node.js: ' + bundledNodeExecutable);

          // 确保npm路径是绝对路径
          var absoluteNpmPath = path.isAbsolute(npmPath)
            ? npmPath
            : path.resolve(npmPath);

          // 使用打包的node来执行npm脚本
          nextProcess = spawn(
            bundledNodeExecutable,
            [absoluteNpmPath, 'run', command],
            {
              cwd: serverPath,
              stdio: 'pipe',
              shell: false,
              detached: false,
              env: env,
            }
          );
        } else {
          // 回退到系统Node环境
          logMessage('INFO', 'Using system Node.js with npm: ' + npmPath);
          nextProcess = spawn(npmPath, ['run', command], {
            cwd: serverPath,
            stdio: 'pipe',
            shell: true,
            detached: false,
            env: env,
          });
        }

        var resolved = false;
        var serverReady = false;

        nextProcess.stdout.on('data', function (data) {
          var output = data.toString();
          logMessage('INFO', 'Next.js stdout: ' + output.trim());

          // 检查服务器就绪标志
          if (
            output.includes('Ready on') ||
            output.includes('started server') ||
            output.includes('localhost:' + NEXT_PORT) ||
            output.includes('ready - started server') ||
            output.includes('🚀 Ready on')
          ) {
            serverReady = true;
            logMessage('INFO', 'Next.js server is ready!');

            if (!resolved) {
              resolved = true;
              setTimeout(function () {
                resolve();
              }, 1000);
            }
          }
        });

        nextProcess.stderr.on('data', function (data) {
          var errorOutput = data.toString();
          logMessage('ERROR', 'Next.js stderr: ' + errorOutput.trim());

          // 检查是否是端口占用错误
          if (errorOutput.includes('EADDRINUSE') && !resolved) {
            logMessage('WARN', 'Port conflict detected, attempting restart...');
            resolved = true;

            setTimeout(function () {
              portUtils
                .killPortProcess(NEXT_PORT, logMessage)
                .then(function () {
                  return startNextServer(logMessage, npmUtils, portUtils);
                })
                .then(function (result) {
                  resolve(result);
                })
                .catch(function (retryError) {
                  logMessage(
                    'ERROR',
                    'Failed to restart server after port conflict',
                    retryError
                  );
                  reject(retryError);
                });
            }, 3000);
          }
        });

        nextProcess.on('error', function (error) {
          logMessage('ERROR', 'Failed to start Next.js server', error);
          if (!resolved) {
            resolved = true;
            reject(error);
          }
        });

        nextProcess.on('close', function (code) {
          logMessage('INFO', 'Next.js server exited with code ' + code);
          nextProcess = null;
        });

        // 30秒超时保护
        setTimeout(function () {
          if (!resolved) {
            if (serverReady) {
              logMessage(
                'INFO',
                'Server appears ready based on logs, proceeding...'
              );
              resolved = true;
              resolve();
            } else {
              var error = new Error('Server startup timeout (30s)');
              logMessage('ERROR', 'Next.js server startup timeout', error);
              resolved = true;
              reject(error);
            }
          }
        }, 30000);
      }
    });
  });
}

// 检查服务器是否就绪
function checkServerReady(logMessage, maxRetries, useHttp) {
  if (maxRetries === void 0) {
    maxRetries = 15;
  }
  if (useHttp === void 0) {
    useHttp = false;
  }

  var testUrl = useHttp ? 'http://localhost:' + NEXT_PORT : NEXT_URL;
  logMessage('INFO', 'Checking server at ' + testUrl + '...');

  return new Promise(function (resolve) {
    var retryCount = 0;

    function checkServer() {
      if (retryCount >= maxRetries) {
        logMessage('ERROR', 'Server check timeout for ' + testUrl);

        // 如果HTTPS失败，尝试HTTP
        if (!useHttp) {
          logMessage('INFO', 'Trying HTTP fallback...');
          checkServerReady(logMessage, 5, true).then(resolve);
          return;
        }

        // 如果两种协议都失败，但服务器进程存在，则假设成功
        if (nextProcess && !nextProcess.killed) {
          logMessage(
            'WARN',
            "Server process is running, assuming it's ready..."
          );
          resolve(useHttp ? 'http://localhost:' + NEXT_PORT : NEXT_URL);
          return;
        }

        resolve(null);
        return;
      }

      try {
        var request = net.request({
          method: 'GET',
          url: testUrl,
          timeout: 5000,
        });

        request.on('response', function (response) {
          if (response.statusCode === 200) {
            logMessage(
              'INFO',
              'Server is responding! Status: ' + response.statusCode
            );
            resolve(testUrl);
          } else {
            logMessage(
              'WARN',
              'Server responded with status: ' + response.statusCode
            );
            retryCount++;
            setTimeout(checkServer, 1000);
          }
        });

        request.on('error', function (error) {
          logMessage(
            'WARN',
            'Server check failed (' +
              (retryCount + 1) +
              '/' +
              maxRetries +
              '): ' +
              error.message
          );
          retryCount++;
          setTimeout(checkServer, 1000);
        });

        request.end();
      } catch (error) {
        logMessage(
          'WARN',
          'Server check failed (' +
            (retryCount + 1) +
            '/' +
            maxRetries +
            '): ' +
            error.message
        );
        retryCount++;
        setTimeout(checkServer, 1000);
      }
    }

    checkServer();
  });
}

// 清理服务器进程
function cleanup(logMessage, portUtils) {
  logMessage('INFO', 'Cleaning up server resources...');

  return new Promise(function (resolve) {
    if (nextProcess && !nextProcess.killed) {
      logMessage('INFO', 'Terminating Next.js server...');
      nextProcess.kill('SIGTERM');

      var timeout = setTimeout(function () {
        if (nextProcess && !nextProcess.killed) {
          logMessage('WARN', 'Force killing Next.js server...');
          nextProcess.kill('SIGKILL');
        }
        finishCleanup();
      }, 5000);

      if (nextProcess) {
        nextProcess.on('close', function () {
          clearTimeout(timeout);
          finishCleanup();
        });
      } else {
        clearTimeout(timeout);
        finishCleanup();
      }
    } else {
      finishCleanup();
    }

    function finishCleanup() {
      nextProcess = null;
      portUtils.killPortProcess(NEXT_PORT, logMessage).then(function () {
        logMessage('INFO', 'Server cleanup completed');
        resolve();
      });
    }
  });
}

// 获取服务器进程状态
function getServerProcess() {
  return nextProcess;
}

// 获取服务器配置
function getServerConfig() {
  return {
    NEXT_PORT: NEXT_PORT,
    NEXT_URL: NEXT_URL,
  };
}

module.exports = {
  startNextServer: startNextServer,
  checkServerReady: checkServerReady,
  cleanup: cleanup,
  getServerProcess: getServerProcess,
  getServerConfig: getServerConfig,
  getServerPath: getServerPath,
};
