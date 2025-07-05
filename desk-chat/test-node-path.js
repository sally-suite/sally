const {
  getBundledNodePath,
  getBundledNodeExecutable,
  getNpmPath,
} = require('./modules/npm-utils.js');
const fs = require('fs');
const path = require('path');

console.log('Testing Node.js path resolution...\n');

// 测试获取Node路径
const nodePath = getBundledNodePath();
console.log('Node bin directory:', nodePath);
console.log('Node bin directory exists:', fs.existsSync(nodePath));

// 测试获取Node可执行文件
const nodeExecutable = getBundledNodeExecutable();
console.log('Node executable:', nodeExecutable);
console.log('Node executable exists:', fs.existsSync(nodeExecutable));

// 测试获取npm路径
const npmPath = getNpmPath();
console.log('npm path:', npmPath);
console.log('npm exists:', fs.existsSync(npmPath));

// 测试npm可执行性
if (fs.existsSync(npmPath)) {
  const { exec } = require('child_process');
  exec(`"${npmPath}" --version`, (error, stdout, stderr) => {
    if (error) {
      console.log('npm execution error:', error.message);
    } else {
      console.log('npm version:', stdout.trim());
    }
  });
}

// 显示当前环境信息
console.log('\nEnvironment info:');
console.log(
  'process.resourcesPath:',
  process.resourcesPath || 'undefined (development mode)'
);
console.log('__dirname:', __dirname);
console.log(
  'app.isPackaged:',
  (() => {
    try {
      const { app } = require('electron');
      return app ? app.isPackaged : 'app not available';
    } catch (e) {
      return 'electron not available';
    }
  })()
);
