const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

// 安全地导入electron app
let app;
try {
  app = require('electron').app;
} catch (error) {
  console.log('Running outside Electron environment');
  app = null;
}

function testNodeBundling() {
  console.log('=== Node Bundling Test ===');
  console.log('Current working directory:', process.cwd());
  console.log('__dirname:', __dirname);

  if (app) {
    console.log('app.isPackaged:', app.isPackaged);
    console.log('process.resourcesPath:', process.resourcesPath);
  }

  // 测试不同的路径
  const paths = [
    // 开发环境路径
    path.join(__dirname, 'node', 'node-v20.19.3-darwin-arm64', 'bin'),
    // 打包后extraResources路径
    app && app.isPackaged
      ? path.join(
          process.resourcesPath,
          'node',
          'node-v20.19.3-darwin-arm64',
          'bin'
        )
      : null,
  ].filter(Boolean);

  console.log('\n=== Testing Paths ===');
  paths.forEach((testPath, index) => {
    console.log(`\nPath ${index + 1}: ${testPath}`);
    console.log('Directory exists:', fs.existsSync(testPath));

    if (fs.existsSync(testPath)) {
      try {
        const files = fs.readdirSync(testPath);
        console.log('Files in directory:', files);

        // 测试node可执行文件
        const nodePath = path.join(testPath, 'node');
        const npmPath = path.join(testPath, 'npm');

        console.log('node executable exists:', fs.existsSync(nodePath));
        console.log('npm executable exists:', fs.existsSync(npmPath));

        if (fs.existsSync(nodePath)) {
          // 测试node版本
          exec(`"${nodePath}" --version`, (error, stdout, stderr) => {
            if (error) {
              console.log('Node version check failed:', error.message);
            } else {
              console.log('Node version:', stdout.trim());
            }
          });
        }

        if (fs.existsSync(npmPath)) {
          // 测试npm版本
          exec(
            `"${nodePath}" "${npmPath}" --version`,
            (error, stdout, stderr) => {
              if (error) {
                console.log('NPM version check failed:', error.message);
              } else {
                console.log('NPM version:', stdout.trim());
              }
            }
          );
        }
      } catch (error) {
        console.log('Error reading directory:', error.message);
      }
    }
  });

  // 测试环境变量
  console.log('\n=== Environment Variables ===');
  console.log('PATH:', process.env.PATH);
  console.log('NODE_ENV:', process.env.NODE_ENV);
}

// 运行测试
testNodeBundling();

module.exports = { testNodeBundling };
