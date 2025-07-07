const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

// 安全地导入electron app
let app;
try {
  app = require('electron').app;
} catch (error) {
  app = null;
}

// 获取Electron内置的Node.js路径
function getElectronNodePath() {
  // Electron的Node.js就是当前运行的process.execPath
  return process.execPath;
}

// 获取npm路径 - 优先查找全局npm，然后回退到系统npm
function getNpmPath() {
  // 在不同平台上查找npm
  var possiblePaths = [];

  if (process.platform === 'win32') {
    possiblePaths = [
      'npm.cmd',
      path.join(process.env.APPDATA || '', 'npm', 'npm.cmd'),
      path.join(process.env.ProgramFiles || '', 'nodejs', 'npm.cmd'),
      path.join(process.env['ProgramFiles(x86)'] || '', 'nodejs', 'npm.cmd'),
    ];
  } else {
    possiblePaths = [
      'npm',
      '/usr/local/bin/npm',
      '/opt/homebrew/bin/npm',
      '/usr/bin/npm',
      path.join(process.env.HOME || '', '.nvm/versions/node/*/bin/npm'),
    ];
  }

  // 检查哪个npm路径存在
  for (var i = 0; i < possiblePaths.length; i++) {
    var npmPath = possiblePaths[i];
    try {
      if (fs.existsSync(npmPath)) {
        return npmPath;
      }
    } catch (error) {
      continue;
    }
  }

  // 回退到默认值
  return process.platform === 'win32' ? 'npm.cmd' : 'npm';
}

// 检查npm是否可用
function checkNpmAvailable(logMessage) {
  return new Promise(function (resolve) {
    var npmPath = getNpmPath();
    var electronNodePath = getElectronNodePath();

    logMessage(
      'INFO',
      'Platform: ' + process.platform + ' (' + process.arch + ')'
    );
    logMessage('INFO', 'Electron Node.js path: ' + electronNodePath);
    logMessage('INFO', 'npm path: ' + npmPath);

    // 使用Electron的Node.js来运行npm --version检查
    var command;
    if (process.platform === 'win32') {
      // Windows上需要特殊处理路径引号
      command = '"' + electronNodePath + '" "' + npmPath + '" --version';
    } else {
      command = electronNodePath + ' "' + npmPath + '" --version';
    }

    exec(command, function (error, stdout, stderr) {
      if (error) {
        logMessage(
          'ERROR',
          'npm not found with Electron Node.js: ' + error.message
        );

        // 回退到直接调用npm
        var fallbackCommand =
          process.platform === 'win32' ? 'npm.cmd --version' : 'npm --version';
        exec(
          fallbackCommand,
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
        logMessage(
          'INFO',
          'npm version (via Electron Node.js): ' + stdout.trim()
        );
        resolve(true);
      }
    });
  });
}

// 获取Electron Node.js的版本信息
function getElectronNodeVersion() {
  return {
    node: process.versions.node,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    v8: process.versions.v8,
  };
}

module.exports = {
  getNpmPath: getNpmPath,
  checkNpmAvailable: checkNpmAvailable,
  getElectronNodePath: getElectronNodePath,
  getElectronNodeVersion: getElectronNodeVersion,
  // 保持向后兼容
  getBundledNodePath: function () {
    return path.dirname(getElectronNodePath());
  },
  getBundledNodeExecutable: getElectronNodePath,
};
