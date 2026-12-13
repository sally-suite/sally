// electron/server.js
const { createServer: createHttpsServer } = require('https');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

let fastifyProcess = null;
let httpsServer = null;

/**
 * Start the Fastify server as a child process.
 * In development, runs src/app.ts via tsx.
 * In production, runs the compiled dist/app.js via node.
 */
function startFastifyServer(serverDir, port, httpsPort) {
  return new Promise((resolve, reject) => {
    const isDev = process.env.NODE_ENV === 'development';
    let runner, args;

    if (isDev) {
      // Development: use tsx to run TypeScript source
      // Use process.execPath + tsx CLI entry to avoid .cmd wrapper issues on Windows
      const appPath = path.join(serverDir, 'src', 'app.ts');
      const tsxCliPath = path.join(serverDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');
      if (fs.existsSync(tsxCliPath)) {
        runner = process.execPath;
        args = [tsxCliPath, appPath];
      } else {
        // Fallback: use npx (requires shell on Windows)
        runner = 'npx';
        args = ['tsx', appPath];
      }
    } else {
      // Production: use the Node.js bundled inside Electron (process.execPath).
      // IMPORTANT: Do NOT use bare 'node' here. When the app is launched by clicking
      // the .app icon, macOS gives Electron a minimal PATH that does NOT include
      // Homebrew/nvm/pyenv paths, so 'node' would fail with ENOENT. process.execPath
      // always points to the correct binary regardless of how the app was launched.
      const appPath = path.join(serverDir, 'dist', 'app.js');
      runner = process.execPath;
      args = [appPath];
    }

    console.log(`Starting Fastify server: ${runner} ${args.join(' ')}`);
    console.log(`Server directory: ${serverDir}`);
    console.log(`Mode: ${isDev ? 'development (tsx)' : 'production (node)'}`);

    fastifyProcess = spawn(runner, args, {
      cwd: serverDir,
      env: {
        ...process.env,
        // When runner is process.execPath (the Electron binary), this flag makes
        // it behave as plain Node.js instead of launching a new Electron window.
        // Without this, each spawn would create a new Electron instance → infinite loop.
        ELECTRON_RUN_AS_NODE: '1',
        PORT: String(port),
        HTTPS_PORT: String(httpsPort || port + 1),
        NODE_ENV: process.env.NODE_ENV || 'production',
        NODE_TLS_REJECT_UNAUTHORIZED: '0',
        SALLY_BROWSER_BRIDGE_URL: process.env.SALLY_BROWSER_BRIDGE_URL || '',
        SALLY_BROWSER_BRIDGE_TOKEN: process.env.SALLY_BROWSER_BRIDGE_TOKEN || '',
      },
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let started = false;
    const timeout = setTimeout(() => {
      if (!started) {
        reject(new Error('Fastify server startup timed out'));
      }
    }, 30000);

    fastifyProcess.stdout.on('data', (data) => {
      const output = data.toString();
      console.log(`[Fastify] ${output.trim()}`);

      // Detect server ready message
      if (!started && output.includes('Server running at')) {
        started = true;
        clearTimeout(timeout);
        resolve();
      }
    });

    fastifyProcess.stderr.on('data', (data) => {
      console.error(`[Fastify Error] ${data.toString().trim()}`);
    });

    fastifyProcess.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });

    fastifyProcess.on('exit', (code) => {
      if (!started) {
        clearTimeout(timeout);
        reject(new Error(`Fastify server exited with code ${code} before ready`));
      }
    });
  });
}

/**
 * Create an HTTPS proxy server that forwards requests to the internal Fastify HTTP server.
 */
function createHttpsProxy(httpsOptions, targetPort) {
  return createHttpsServer(httpsOptions, (req, res) => {
    const http = require('http');
    const options = {
      hostname: '127.0.0.1',
      port: targetPort,
      path: req.url,
      method: req.method,
      headers: { ...req.headers },
    };

    const proxyReq = http.request(options, (proxyRes) => {
      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res);
    });

    proxyReq.on('error', (err) => {
      console.error('HTTPS proxy error:', err);
      res.statusCode = 500;
      res.end('Internal Server Error');
    });

    req.pipe(proxyReq);
  });
}

async function setupServer(serverDir, options = {}) {
  console.log('Setting up Fastify server...', serverDir);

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

  // Start the Fastify server (handles HTTP directly)
  try {
    await startFastifyServer(serverDir, config.httpPort, config.httpsPort);
    console.log('✅ Fastify server started successfully');
  } catch (error) {
    console.error('❌ Failed to start Fastify server:', error);
    throw error;
  }

  const servers = [];
  const serverInfo = [];

  // Fastify already listens on HTTP, so we just record it
  serverInfo.push({
    type: 'HTTP (Fastify)',
    port: config.httpPort,
    url: `http://localhost:${config.httpPort}`,
  });

  // Create HTTPS proxy server (proxies to the internal Fastify HTTP server)
  if (config.enableHttps && httpsOptions) {
    httpsServer = createHttpsProxy(httpsOptions, config.httpPort);

    await new Promise((resolve, reject) => {
      httpsServer.listen(config.httpsPort, (error) => {
        if (error) {
          console.error('❌ Failed to start HTTPS proxy server:', error);
          reject(error);
        } else {
          console.log(`> HTTPS Server ready on https://localhost:${config.httpsPort}`);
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

  console.log('\n🚀 Server(s) started successfully:');
  serverInfo.forEach((info) => {
    console.log(`   ${info.type}: ${info.url}`);
  });

  return {
    servers,
    serverInfo,
    httpServer: null, // Fastify handles HTTP directly
    httpsServer,
    close: async () => {
      console.log('Closing servers...');

      // Close HTTPS proxy server
      if (httpsServer) {
        await new Promise((resolve) => {
          httpsServer.close(() => {
            console.log('HTTPS proxy server closed');
            resolve();
          });
        });
      }

      // Kill the Fastify process
      if (fastifyProcess) {
        fastifyProcess.kill('SIGTERM');
        console.log('Fastify server process terminated');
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
