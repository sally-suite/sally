// electron/modules/server.js
const { createServer } = require('https');
const { parse } = require('url');
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

let nextApp;
let handle;

async function setupServer(serverDir, port) {
  console.log('Setting up server...', serverDir);

  // 确保 node_modules 路径正确
  const nodeModulesPath = path.join(serverDir, 'node_modules');
  process.env.NODE_PATH = nodeModulesPath;
  require('module').Module._initPaths();
  // 检查 node_modules 是否存在
  if (!fs.existsSync(nodeModulesPath)) {
    console.error('❌ Node modules not found at:', nodeModulesPath);
    throw new Error('Node modules not found');
  }

  // 检查 SSL 证书
  const keyPath = path.join(serverDir, 'certificates/localhost-key.pem');
  const certPath = path.join(serverDir, 'certificates/localhost.pem');

  if (!fs.existsSync(keyPath) || !fs.existsSync(certPath)) {
    console.error('❌ SSL certificates not found!');
    console.error('Key path:', keyPath);
    console.error('Cert path:', certPath);
    throw new Error('SSL certificates not found');
  }

  const httpsOptions = {
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath),
  };

  try {
    // 加载 Next.js 配置和模块
    const conf = require(path.join(serverDir, 'next.config.js'));
    const next = require('next');
    console.log(conf);
    const dev = process.env.NODE_ENV === 'development';
    console.log('serverDir', serverDir);
    nextApp = next({
      dev,
      dir: serverDir,
      conf,
    });

    handle = nextApp.getRequestHandler();

    await nextApp.prepare();
    console.log('✅ Next.js prepared successfully');
  } catch (error) {
    console.error('❌ Failed to prepare Next.js:', error);
    throw error;
  }

  // 创建 HTTPS 服务器
  const server = createServer(httpsOptions, async (req, res) => {
    try {
      const parsedUrl = parse(req.url, true);
      await handle(req, res, parsedUrl);
    } catch (err) {
      console.error('Error occurred handling', req.url, err);
      res.statusCode = 500;
      res.end('internal server error');
    }
  });

  return new Promise((resolve, reject) => {
    server.listen(port, (error) => {
      if (error) {
        console.error('❌ Failed to start server:', error);
        reject(error);
      } else {
        console.log(`> Ready on https://localhost:${port}`);
        resolve(server);
      }
    });
  });
}

module.exports = { setupServer };
