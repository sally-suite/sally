const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

// 安全地导入electron app，在非Electron环境中可能不存在
let app;
try {
  app = require('electron').app;
} catch (error) {
  // 在非Electron环境中运行时，app为undefined
  app = null;
}

// 获取打包的Node环境路径
function getBundledNodePath() {
  var nodePath;

  if (app && app.isPackaged) {
    // 打包后的应用，node目录作为extraResources直接放在Resources下
    nodePath = path.join(
      process.resourcesPath,
      'node',
      'node-v20.19.3-darwin-arm64',
      'bin'
    );

    // 如果直接路径不存在，尝试 app.asar.unpacked 路径（备用方案）
    // if (!fs.existsSync(nodePath)) {
    //   nodePath = path.join(
    //     process.resourcesPath,
    //     'app.asar.unpacked',
    //     'node',
    //     'node-v20.19.3-darwin-arm64',
    //     'bin'
    //   );
    // }

    // 如果还是找不到，尝试相对路径（开发环境回退）
    if (!fs.existsSync(nodePath)) {
      nodePath = path.join(
        __dirname,
        '..',
        'node',
        'node-v20.19.3-darwin-arm64',
        'bin'
      );
    }
  } else {
    // 开发环境
    nodePath = path.join(
      __dirname,
      '..',
      'node',
      'node-v20.19.3-darwin-arm64',
      'bin'
    );
  }

  return nodePath;
}

// 获取正确的 npm 路径
function getNpmPath() {
  // 首先尝试使用打包的Node环境
  var bundledNodePath = getBundledNodePath();
  var bundledNpmPath = path.join(bundledNodePath, 'npm');

  if (fs.existsSync(bundledNpmPath)) {
    return bundledNpmPath;
  }

  // 如果打包的npm不存在，回退到系统npm
  if (process.platform === 'win32') {
    return 'npm.cmd';
  }

  // 在 macOS 和 Linux 上，尝试找到 npm
  var possiblePaths = [
    'npm',
    '/usr/local/bin/npm',
    '/opt/homebrew/bin/npm',
    path.join(process.env.HOME, '.nvm/versions/node/*/bin/npm'),
  ];

  for (var i = 0; i < possiblePaths.length; i++) {
    var npmPath = possiblePaths[i];
    try {
      // 测试路径是否存在且可执行
      if (fs.existsSync(npmPath)) {
        return npmPath;
      }
    } catch (error) {
      continue;
    }
  }

  return 'npm'; // 回退到默认值
}

// 获取打包的Node可执行文件路径
function getBundledNodeExecutable() {
  var bundledNodePath = getBundledNodePath();
  return path.join(bundledNodePath, 'node');
}

// 检查 npm 是否可用
function checkNpmAvailable(logMessage) {
  return new Promise(function (resolve) {
    var npmPath = getNpmPath();
    var bundledNodeExecutable = getBundledNodeExecutable();

    logMessage('INFO', 'npm path: ' + npmPath);
    logMessage('INFO', 'bundled node path: ' + bundledNodeExecutable);

    // 如果使用打包的Node环境，需要用打包的node来执行npm
    if (fs.existsSync(bundledNodeExecutable) && fs.existsSync(npmPath)) {
      logMessage('INFO', 'Using bundled Node.js to check npm');

      // 确保npm路径是绝对路径
      var absoluteNpmPath = path.isAbsolute(npmPath)
        ? npmPath
        : path.resolve(npmPath);

      exec(
        bundledNodeExecutable + ' "' + absoluteNpmPath + '" --version',
        function (error, stdout, stderr) {
          if (error) {
            logMessage(
              'ERROR',
              'npm not found with bundled node: ' + error.message
            );
            // 回退到系统npm检查
            exec(
              'npm --version',
              function (fallbackError, fallbackStdout, fallbackStderr) {
                if (fallbackError) {
                  logMessage(
                    'ERROR',
                    'System npm also not found: ' + fallbackError.message
                  );
                  resolve(false);
                } else {
                  logMessage(
                    'INFO',
                    'System npm version: ' + fallbackStdout.trim()
                  );
                  resolve(true);
                }
              }
            );
          } else {
            logMessage('INFO', 'Bundled npm version: ' + stdout.trim());
            resolve(true);
          }
        }
      );
    } else {
      // 使用系统npm
      logMessage('INFO', 'Using system npm');
      exec(npmPath + ' --version', function (error, stdout, stderr) {
        if (error) {
          logMessage('ERROR', 'npm not found: ' + error.message);
          resolve(false);
        } else {
          logMessage('INFO', 'npm version: ' + stdout.trim());
          resolve(true);
        }
      });
    }
  });
}

module.exports = {
  getNpmPath: getNpmPath,
  checkNpmAvailable: checkNpmAvailable,
  getBundledNodePath: getBundledNodePath,
  getBundledNodeExecutable: getBundledNodeExecutable,
};
