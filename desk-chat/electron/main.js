// electron/main.js
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const { parse } = require('url');
const { createServer } = require('https');

const port = 3000;
const dev = false;

// 使用 extraResources 的路径
const serverDir = app.isPackaged
  ? path.join(process.resourcesPath, 'server')
  : path.join(__dirname, '../server');

// 确保 node_modules 路径正确
const nodeModulesPath = path.join(serverDir, 'node_modules');
process.env.NODE_PATH = nodeModulesPath;
require('module').Module._initPaths();

const conf = require(path.join(serverDir, 'next.config.js'));
// 直接 require next
const next = require('next');
const nextApp = next({
  dev,
  dir: serverDir,
  conf,
});
const handle = nextApp.getRequestHandler();

let mainWindow;

async function createMainWindow() {
  console.log('Server directory:', serverDir);
  console.log('Node modules path:', nodeModulesPath);

  // 检查 node_modules 是否存在
  if (!fs.existsSync(nodeModulesPath)) {
    console.error('❌ Node modules not found at:', nodeModulesPath);
    process.exit(1);
  }

  const keyPath = path.join(serverDir, 'certificates/localhost-key.pem');
  const certPath = path.join(serverDir, 'certificates/localhost.pem');

  if (!fs.existsSync(keyPath) || !fs.existsSync(certPath)) {
    console.error('❌ SSL certificates not found!');
    console.error('Key path:', keyPath);
    console.error('Cert path:', certPath);
    process.exit(1);
  }

  const httpsOptions = {
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath),
  };

  try {
    await nextApp.prepare();
    console.log('✅ Next.js prepared successfully');
  } catch (error) {
    console.error('❌ Failed to prepare Next.js:', error);
    process.exit(1);
  }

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

  server.listen(port, () => {
    console.log(`> Ready on https://localhost:${port}`);
  });

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webSecurity: false,
      allowRunningInsecureContent: true,
      experimentalFeatures: true,
    },
  });

  mainWindow.loadURL(`https://localhost:${port}/chat`);
}

app.commandLine.appendSwitch('ignore-certificate-errors');

app.whenReady().then(createMainWindow);

app.on('window-all-closed', () => {
  app.quit();
});
