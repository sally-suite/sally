// electron/modules/server.js
const { createServer: createHttpsServer } = require('https');
const { createServer: createHttpServer } = require('http');
const { parse } = require('url');
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

let nextApp;
let handle;
let httpServer;
let httpsServer;

async function setupServer(serverDir, options = {}) {
  console.log('Setting up server...', serverDir);

  // 默认配置
  const config = {
    httpPort: 3000,
    httpsPort: 3001,
    enableHttp: true,
    enableHttps: true,
    ...options,
  };

  // 确保 node_modules 路径正确
  const nodeModulesPath = path.join(serverDir, 'node_modules');
  process.env.NODE_PATH = nodeModulesPath;
  require('module').Module._initPaths();

  // 检查 node_modules 是否存在
  if (!fs.existsSync(nodeModulesPath)) {
    console.error('❌ Node modules not found at:', nodeModulesPath);
    throw new Error('Node modules not found');
  }

  // 检查 SSL 证书（仅在启用 HTTPS 时）
  let httpsOptions = null;
  if (config.enableHttps) {
    const keyPath = path.join(serverDir, 'certificates/localhost-key.pem');
    const certPath = path.join(serverDir, 'certificates/localhost.pem');

    if (fs.existsSync(keyPath) && fs.existsSync(certPath)) {
      httpsOptions = {
        key: fs.readFileSync(keyPath),
        cert: fs.readFileSync(certPath),
      };
      console.log('✅ SSL certificates loaded');
    } else {
      console.warn('⚠️ SSL certificates not found, HTTPS will be disabled');
      console.warn('Key path:', keyPath);
      console.warn('Cert path:', certPath);
      config.enableHttps = false;
    }
  }

  try {
    // 加载 Next.js 配置和模块
    const conf = require(path.join(serverDir, 'next.config.js'));
    const next = require('next');
    console.log('Next.js config:', conf);

    const dev = process.env.NODE_ENV === 'development';
    console.log('Server directory:', serverDir);
    console.log('Development mode:', dev);
    process.env['NEXTAUTH_SECRET'] =
      process.env.NEXTAUTH_SECRET || 'SOME_RANDOM_SECRET';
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

  // 请求处理函数
  const requestHandler = async (req, res) => {
    try {
      const parsedUrl = parse(req.url, true);
      await handle(req, res, parsedUrl);
    } catch (err) {
      console.error('Error occurred handling', req.url, err);
      res.statusCode = 500;
      res.end('internal server error');
    }
  };

  const servers = [];
  const serverInfo = [];

  // 创建 HTTP 服务器
  if (config.enableHttp) {
    httpServer = createHttpServer(requestHandler);

    await new Promise((resolve, reject) => {
      httpServer.listen(config.httpPort, (error) => {
        if (error) {
          console.error('❌ Failed to start HTTP server:', error);
          reject(error);
        } else {
          console.log(
            `> HTTP Server ready on http://localhost:${config.httpPort}`
          );
          servers.push(httpServer);
          serverInfo.push({
            type: 'HTTP',
            port: config.httpPort,
            url: `http://localhost:${config.httpPort}`,
          });
          resolve();
        }
      });
    });
  }

  // 创建 HTTPS 服务器
  if (config.enableHttps && httpsOptions) {
    httpsServer = createHttpsServer(httpsOptions, requestHandler);

    await new Promise((resolve, reject) => {
      httpsServer.listen(config.httpsPort, (error) => {
        if (error) {
          console.error('❌ Failed to start HTTPS server:', error);
          reject(error);
        } else {
          console.log(
            `> HTTPS Server ready on https://localhost:${config.httpsPort}`
          );
          servers.push(httpsServer);
          serverInfo.push({
            type: 'HTTPS',
            port: config.httpsPort,
            url: `https://localhost:${config.httpsPort}`,
          });
          resolve();
        }
      });
    });
  }

  if (servers.length === 0) {
    throw new Error(
      'No servers were started. Please check your configuration.'
    );
  }

  console.log('\n🚀 Server(s) started successfully:');
  serverInfo.forEach((info) => {
    console.log(`   ${info.type}: ${info.url}`);
  });

  return {
    servers,
    serverInfo,
    httpServer,
    httpsServer,
    close: async () => {
      console.log('Closing servers...');
      const closePromises = servers.map(
        (server) =>
          new Promise((resolve) => {
            server.close(() => {
              console.log('Server closed');
              resolve();
            });
          })
      );
      await Promise.all(closePromises);
      if (nextApp) {
        await nextApp.close();
        console.log('Next.js app closed');
      }
    },
  };
}

// 便捷函数：只启动 HTTP 服务器
async function setupHttpServer(serverDir, port = 3000) {
  return setupServer(serverDir, {
    httpPort: port,
    enableHttp: true,
    enableHttps: false,
  });
}

// 便捷函数：只启动 HTTPS 服务器
async function setupHttpsServer(serverDir, port = 3001) {
  return setupServer(serverDir, {
    httpsPort: port,
    enableHttp: false,
    enableHttps: true,
  });
}

// 便捷函数：同时启动 HTTP 和 HTTPS 服务器
async function setupDualServer(serverDir, httpPort = 3000, httpsPort = 3001) {
  return setupServer(serverDir, {
    httpPort,
    httpsPort,
    enableHttp: true,
    enableHttps: true,
  });
}

module.exports = {
  setupServer,
  setupHttpServer,
  setupHttpsServer,
  setupDualServer,
};
