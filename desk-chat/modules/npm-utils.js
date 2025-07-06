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

// 默认的Node目录配置
const DEFAULT_NODE_DIRECTORIES = {
  darwin: 'node-v20.19.3-darwin-arm64',
  win32: 'node-v22.17.0-win-x64',
  linux: 'node-v20.19.3-linux-x64', // 可以根据架构进一步细分
};

// 配置变量，可以从外部设置
let nodeDirectoryConfig = null;

// 设置Node目录配置
function setNodeDirectoryConfig(config) {
  nodeDirectoryConfig = config;
}

// 获取当前平台的Node目录名称
function getNodeDirectoryName() {
  const platform = process.platform;
  const arch = process.arch;
  
  // 如果有自定义配置，优先使用
  if (nodeDirectoryConfig) {
    if (typeof nodeDirectoryConfig === 'string') {
      // 如果是字符串，直接使用
      return nodeDirectoryConfig;
    } else if (typeof nodeDirectoryConfig === 'object') {
      // 如果是对象，根据平台选择
      if (nodeDirectoryConfig[platform]) {
        return nodeDirectoryConfig[platform];
      }
    }
  }
  
  // 使用默认配置
  if (platform === 'darwin') {
    return DEFAULT_NODE_DIRECTORIES.darwin;
  } else if (platform === 'win32') {
    return DEFAULT_NODE_DIRECTORIES.win32;
  } else if (platform === 'linux') {
    // Linux 可以根据架构进一步细分
    return arch === 'arm64' ? 'node-v20.19.3-linux-arm64' : DEFAULT_NODE_DIRECTORIES.linux;
  }
  
  // 默认回退到macOS版本
  return DEFAULT_NODE_DIRECTORIES.darwin;
}

// 获取打包的Node环境路径
function getBundledNodePath() {
  const nodeDirectoryName = getNodeDirectoryName();
  var nodePath;
  
  // Windows 版本的 Node.js 直接在根目录，macOS 版本在 bin 子目录
  const subDir = process.platform === 'win32' ? '' : 'bin';

  if (app && app.isPackaged) {
    // 打包后的应用，node目录作为extraResources直接放在Resources下
    nodePath = path.join(
      process.resourcesPath,
      'node',
      nodeDirectoryName,
      subDir
    );

    // 如果还是找不到，尝试相对路径（开发环境回退）
    if (!fs.existsSync(nodePath)) {
      nodePath = path.join(
        __dirname,
        '..',
        'node',
        nodeDirectoryName,
        subDir
      );
    }
  } else {
    // 开发环境
    nodePath = path.join(
      __dirname,
      '..',
      'node',
      nodeDirectoryName,
      subDir
    );
  }

  return nodePath;
}

// 获取正确的 npm 路径
function getNpmPath() {
  // 首先尝试使用打包的Node环境
  var bundledNodePath = getBundledNodePath();
  var bundledNpmPath;
  
  if (process.platform === 'win32') {
    // Windows 上 npm 是 .cmd 文件
    bundledNpmPath = path.join(bundledNodePath, 'npm.cmd');
  } else {
    // macOS 和 Linux 上 npm 是普通文件
    bundledNpmPath = path.join(bundledNodePath, 'npm');
  }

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
    path.join(process.env.HOME || '', '.nvm/versions/node/*/bin/npm'),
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
  
  if (process.platform === 'win32') {
    // Windows 上 node 是 .exe 文件
    return path.join(bundledNodePath, 'node.exe');
  } else {
    // macOS 和 Linux 上 node 是普通可执行文件
    return path.join(bundledNodePath, 'node');
  }
}

// 检查 npm 是否可用
function checkNpmAvailable(logMessage) {
  return new Promise(function (resolve) {
    var npmPath = getNpmPath();
    var bundledNodeExecutable = getBundledNodeExecutable();

    logMessage('INFO', 'Platform: ' + process.platform + ' (' + process.arch + ')');
    logMessage('INFO', 'Node directory: ' + getNodeDirectoryName());
    logMessage('INFO', 'npm path: ' + npmPath);
    logMessage('INFO', 'bundled node path: ' + bundledNodeExecutable);

    // 如果使用打包的Node环境，需要用打包的node来执行npm
    if (fs.existsSync(bundledNodeExecutable) && fs.existsSync(npmPath)) {
      logMessage('INFO', 'Using bundled Node.js to check npm');

      // 确保npm路径是绝对路径
      var absoluteNpmPath = path.isAbsolute(npmPath)
        ? npmPath
        : path.resolve(npmPath);

      // Windows 需要特殊处理路径引号
      var command;
      if (process.platform === 'win32') {
        command = '"' + bundledNodeExecutable + '" "' + absoluteNpmPath + '" --version';
      } else {
        command = bundledNodeExecutable + ' "' + absoluteNpmPath + '" --version';
      }

      exec(command, function (error, stdout, stderr) {
        if (error) {
          logMessage(
            'ERROR',
            'npm not found with bundled node: ' + error.message
          );
          // 回退到系统npm检查
          var fallbackCommand = process.platform === 'win32' ? 'npm.cmd --version' : 'npm --version';
          exec(fallbackCommand, function (fallbackError, fallbackStdout, fallbackStderr) {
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
          });
        } else {
          logMessage('INFO', 'Bundled npm version: ' + stdout.trim());
          resolve(true);
        }
      });
    } else {
      // 使用系统npm
      logMessage('INFO', 'Using system npm');
      var systemCommand = process.platform === 'win32' ? 'npm.cmd --version' : npmPath + ' --version';
      exec(systemCommand, function (error, stdout, stderr) {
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
  getNodeDirectoryName: getNodeDirectoryName,
  setNodeDirectoryConfig: setNodeDirectoryConfig,
  DEFAULT_NODE_DIRECTORIES: DEFAULT_NODE_DIRECTORIES,
};