const { app, BrowserWindow, session, Menu, net, dialog } = require('electron');
const { spawn, exec } = require('child_process');
const path = require('path');
const fs = require('fs');

let nextProcess = null;
let mainWindow = null;
let healthCheckInterval = null;
let loadingMessages = [];
let startTime = Date.now();

const NEXT_PORT = 3000;
const NEXT_URL = `https://localhost:${NEXT_PORT}`;

// 获取正确的 npm 路径
const getNpmPath = () => {
  if (process.platform === 'win32') {
    return 'npm.cmd';
  }

  // 在 macOS 和 Linux 上，尝试找到 npm
  const possiblePaths = [
    'npm',
    '/usr/local/bin/npm',
    '/opt/homebrew/bin/npm',
    path.join(process.env.HOME, '.nvm/versions/node/*/bin/npm'),
  ];

  for (const npmPath of possiblePaths) {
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
};

// 检查 npm 是否可用
const checkNpmAvailable = () => {
  return new Promise((resolve) => {
    const npmPath = getNpmPath();
    exec(`${npmPath} --version`, (error, stdout, stderr) => {
      if (error) {
        logMessage('ERROR', `npm not found: ${error.message}`);
        resolve(false);
      } else {
        logMessage('INFO', `npm version: ${stdout.trim()}`);
        resolve(true);
      }
    });
  });
};

// 日志记录函数
const logMessage = (level, message, error = null) => {
  const timestamp = new Date().toISOString();
  const logEntry = `[${timestamp}] ${level}: ${message}`;

  console.log(logEntry);

  // 记录到内存中供加载页面显示
  loadingMessages.push({
    timestamp,
    level,
    message,
    error: error ? error.toString() : null,
  });

  // 只保留最近的50条消息
  if (loadingMessages.length > 50) {
    loadingMessages = loadingMessages.slice(-50);
  }

  // 更新加载页面
  updateLoadingPage();

  // 在生产环境中写入日志文件
  if (process.env.NODE_ENV === 'production') {
    writeToLogFile(logEntry, error);
  }
};

// 写入日志文件
const writeToLogFile = (logEntry, error = null) => {
  try {
    const logDir = path.join(app.getPath('userData'), 'logs');
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }

    const logFile = path.join(
      logDir,
      `app-${new Date().toISOString().split('T')[0]}.log`
    );
    const fullEntry = error
      ? `${logEntry}\nError Details: ${error}\n---\n`
      : `${logEntry}\n`;

    fs.appendFileSync(logFile, fullEntry);
  } catch (err) {
    console.error('Failed to write to log file:', err);
  }
};

// 更新加载页面的消息
const updateLoadingPage = () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    const currentUrl = mainWindow.webContents.getURL();
    if (currentUrl.startsWith('data:text/html')) {
      // 只在显示加载页面时更新
      mainWindow.webContents
        .executeJavaScript(
          `
        if (window.updateStatus) {
          window.updateStatus(${JSON.stringify(loadingMessages.slice(-10))});
        }
      `
        )
        .catch(() => {
          // 忽略错误，可能页面还没准备好
        });
    }
  }
};

// 设置证书验证和其他安全策略
const setupSecurity = () => {
  logMessage('INFO', 'Setting up security policies...');

  // 信任localhost的所有证书
  session.defaultSession.setCertificateVerifyProc((request, callback) => {
    if (request.hostname === 'localhost' || request.hostname === '127.0.0.1') {
      callback(0); // 接受证书
    } else {
      callback(-3); // 使用默认验证
    }
  });

  // 允许不安全的localhost连接
  session.defaultSession.setPermissionRequestHandler(
    (webContents, permission, callback) => {
      callback(true);
    }
  );

  // 设置忽略证书错误
  session.defaultSession.setPermissionCheckHandler(() => {
    return true;
  });

  logMessage('INFO', 'Security policies configured');
};

// 检查端口是否被占用
const isPortInUse = (port) => {
  return new Promise((resolve) => {
    const net = require('net');
    const server = net.createServer();

    server.listen(port, () => {
      server.once('close', () => {
        resolve(false); // 端口未被占用
      });
      server.close();
    });

    server.on('error', () => {
      resolve(true); // 端口被占用
    });
  });
};

// 强制清理端口
const killPortProcess = async (port) => {
  logMessage('INFO', `Attempting to clear port ${port}...`);

  return new Promise((resolve) => {
    const command =
      process.platform === 'win32'
        ? `netstat -ano | findstr :${port}`
        : `lsof -ti:${port}`;

    exec(command, (error, stdout) => {
      if (error || !stdout.trim()) {
        logMessage('INFO', `No processes found on port ${port}`);
        resolve();
        return;
      }

      logMessage('INFO', `Found processes on port ${port}, terminating...`);

      if (process.platform === 'win32') {
        // Windows: 解析 PID 并终止进程
        const lines = stdout.trim().split('\n');
        const pids = lines
          .map((line) => {
            const parts = line.trim().split(/\s+/);
            return parts[parts.length - 1];
          })
          .filter((pid) => pid && !isNaN(pid));

        pids.forEach((pid) => {
          exec(`taskkill /PID ${pid} /F`, () => {});
        });
      } else {
        // Unix/Linux/macOS: 直接终止进程
        const pids = stdout
          .trim()
          .split('\n')
          .filter((pid) => pid);
        pids.forEach((pid) => {
          exec(`kill -9 ${pid}`, () => {});
        });
      }

      // 等待进程清理完成
      setTimeout(() => {
        logMessage('INFO', `Port ${port} cleanup completed`);
        resolve();
      }, 2000);
    });
  });
};

// 获取服务器路径
const getServerPath = () => {
  let serverPath;

  if (app.isPackaged) {
    // 打包后的应用
    serverPath = path.join(process.resourcesPath, 'app.asar', 'server');

    // 如果使用 asar 打包，尝试提取的路径
    if (!fs.existsSync(serverPath)) {
      serverPath = path.join(process.resourcesPath, 'server');
    }

    // 如果还是找不到，尝试相对路径
    if (!fs.existsSync(serverPath)) {
      serverPath = path.join(__dirname, 'server');
    }
  } else {
    // 开发环境
    serverPath = path.join(__dirname, 'server');
  }

  logMessage('INFO', `Server path: ${serverPath}`);
  return serverPath;
};

const getServerBinaryPath = () => {
  const basePath = app.isPackaged
    ? process.resourcesPath
    : path.join(__dirname, '..'); // 开发环境
  console.log(basePath);
  const platform = process.platform;
  if (platform === 'win32') return path.join(basePath, 'server-win.exe');
  if (platform === 'darwin')
    return path.join(basePath, 'desk-chat/server/dist/server-macos');
  if (platform === 'linux') return path.join(basePath, 'server-linux');

  throw new Error('Unsupported platform: ' + platform);
};

const startNextServer = () => {
  return new Promise((resolve, reject) => {
    const binaryPath = getServerBinaryPath();
    logMessage('INFO', `Launching server binary: ${binaryPath}`);

    nextProcess = spawn(binaryPath, [], {
      env: { ...process.env, PORT: NEXT_PORT.toString() },
      stdio: 'pipe',
    });

    let resolved = false;

    nextProcess.stdout.on('data', (data) => {
      const output = data.toString();
      logMessage('INFO', `Server stdout: ${output}`);
      if (output.includes('Ready on')) {
        if (!resolved) {
          resolved = true;
          resolve();
        }
      }
    });

    nextProcess.stderr.on('data', (data) => {
      logMessage('ERROR', `Server stderr: ${data.toString()}`);
    });

    nextProcess.on('error', (err) => {
      logMessage('ERROR', 'Failed to start server binary', err);
      if (!resolved) reject(err);
    });

    nextProcess.on('close', (code) => {
      logMessage('INFO', `Server binary exited with code ${code}`);
      nextProcess = null;
    });

    // Fallback timeout
    setTimeout(() => {
      if (!resolved) {
        reject(new Error('Server startup timeout'));
      }
    }, 15000);
  });
};

// 启动 Next.js 服务器
const startNextServer1 = async () => {
  logMessage('INFO', 'Starting Next.js server...');

  return new Promise(async (resolve, reject) => {
    const serverPath = getServerPath();

    // 检查服务器目录是否存在
    if (!fs.existsSync(serverPath)) {
      const error = new Error(`Server directory not found: ${serverPath}`);
      logMessage('ERROR', 'Server directory not found', error);
      reject(error);
      return;
    }

    // 检查 package.json 是否存在
    const packageJsonPath = path.join(serverPath, 'package.json');
    if (!fs.existsSync(packageJsonPath)) {
      const error = new Error(`package.json not found: ${packageJsonPath}`);
      logMessage('ERROR', 'package.json not found', error);
      reject(error);
      return;
    }

    // 检查 npm 是否可用
    const npmAvailable = await checkNpmAvailable();
    if (!npmAvailable) {
      const error = new Error('npm is not available in the system PATH');
      logMessage('ERROR', 'npm not available', error);
      reject(error);
      return;
    }

    // 检查端口占用情况
    const portInUse = await isPortInUse(NEXT_PORT);
    if (portInUse) {
      logMessage('WARN', `Port ${NEXT_PORT} is in use, attempting to clear...`);
      await killPortProcess(NEXT_PORT);

      // 再次检查
      const stillInUse = await isPortInUse(NEXT_PORT);
      if (stillInUse) {
        logMessage(
          'WARN',
          `Port ${NEXT_PORT} still in use after cleanup attempt`
        );
      }
    }

    const command =
      process.env.NODE_ENV === 'development' ? 'dev' : 'dev:https';
    const npmPath = getNpmPath();

    logMessage('INFO', `Running: ${npmPath} run ${command} in ${serverPath}`);

    // 设置环境变量
    const env = {
      ...process.env,
      NODE_ENV: process.env.NODE_ENV || 'production',
      PORT: NEXT_PORT.toString(),
    };

    // 在 macOS 上，确保 PATH 包含常见的 node/npm 路径
    if (process.platform === 'darwin') {
      env.PATH = [
        '/usr/local/bin',
        '/opt/homebrew/bin',
        '/usr/bin',
        '/bin',
        process.env.PATH,
      ].join(':');
    }

    nextProcess = spawn(npmPath, ['run', command], {
      cwd: serverPath,
      stdio: 'pipe',
      shell: true,
      detached: false,
      env: env,
    });

    let resolved = false;
    let serverReady = false;

    nextProcess.stdout.on('data', (data) => {
      const output = data.toString();
      logMessage('INFO', `Next.js stdout: ${output.trim()}`);

      // 检查服务器就绪标志
      if (
        output.includes('Ready on') ||
        output.includes('started server') ||
        output.includes(`localhost:${NEXT_PORT}`) ||
        output.includes('ready - started server') ||
        output.includes('🚀 Ready on')
      ) {
        serverReady = true;
        logMessage('INFO', 'Next.js server is ready!');

        if (!resolved) {
          resolved = true;
          setTimeout(() => resolve(), 1000);
        }
      }
    });

    nextProcess.stderr.on('data', (data) => {
      const errorOutput = data.toString();
      logMessage('ERROR', `Next.js stderr: ${errorOutput.trim()}`);

      // 检查是否是端口占用错误
      if (errorOutput.includes('EADDRINUSE') && !resolved) {
        logMessage('WARN', 'Port conflict detected, attempting restart...');
        resolved = true;

        setTimeout(async () => {
          try {
            await killPortProcess(NEXT_PORT);
            const result = await startNextServer();
            resolve(result);
          } catch (retryError) {
            logMessage(
              'ERROR',
              'Failed to restart server after port conflict',
              retryError
            );
            reject(retryError);
          }
        }, 3000);
      }
    });

    nextProcess.on('error', (error) => {
      logMessage('ERROR', 'Failed to start Next.js server', error);
      if (!resolved) {
        resolved = true;
        reject(error);
      }
    });

    nextProcess.on('close', (code) => {
      logMessage('INFO', `Next.js server exited with code ${code}`);
      nextProcess = null;
    });

    // 30秒超时保护
    setTimeout(() => {
      if (!resolved) {
        if (serverReady) {
          logMessage(
            'INFO',
            'Server appears ready based on logs, proceeding...'
          );
          resolved = true;
          resolve();
        } else {
          const error = new Error('Server startup timeout (30s)');
          logMessage('ERROR', 'Next.js server startup timeout', error);
          resolved = true;
          reject(error);
        }
      }
    }, 30000);
  });
};

// 检查服务器是否就绪
const checkServerReady = async (maxRetries = 15, useHttp = false) => {
  const testUrl = useHttp ? `http://localhost:${NEXT_PORT}` : NEXT_URL;
  logMessage('INFO', `Checking server at ${testUrl}...`);

  for (let i = 0; i < maxRetries; i++) {
    try {
      const request = net.request({
        method: 'GET',
        url: testUrl,
        timeout: 5000,
      });

      const response = await new Promise((resolve, reject) => {
        request.on('response', (response) => {
          resolve(response);
        });

        request.on('error', (error) => {
          reject(error);
        });

        request.end();
      });

      if (response.statusCode === 200) {
        logMessage(
          'INFO',
          `Server is responding! Status: ${response.statusCode}`
        );
        return testUrl;
      } else {
        logMessage(
          'WARN',
          `Server responded with status: ${response.statusCode}`
        );
      }
    } catch (error) {
      logMessage(
        'WARN',
        `Server check failed (${i + 1}/${maxRetries}): ${error.message}`
      );
    }

    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  logMessage('ERROR', `Server check timeout for ${testUrl}`);

  // 如果HTTPS失败，尝试HTTP
  if (!useHttp) {
    logMessage('INFO', 'Trying HTTP fallback...');
    return await checkServerReady(5, true);
  }

  // 如果两种协议都失败，但服务器进程存在，则假设成功
  if (nextProcess && !nextProcess.killed) {
    logMessage('WARN', "Server process is running, assuming it's ready...");
    return useHttp ? `http://localhost:${NEXT_PORT}` : NEXT_URL;
  }

  return null;
};

// 创建增强的加载页面
const createLoadingPage = () => {
  const elapsedTime = Math.floor((Date.now() - startTime) / 1000);

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Loading...</title>
        <style>
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            margin: 0;
            padding: 20px;
            background: #f5f5f5;
            display: flex;
            flex-direction: column;
            min-height: 100vh;
          }
          .header {
            text-align: center;
            margin-bottom: 30px;
          }
          .spinner {
            border: 4px solid #f3f3f3;
            border-top: 4px solid #3498db;
            border-radius: 50%;
            width: 40px;
            height: 40px;
            animation: spin 2s linear infinite;
            margin: 0 auto 20px;
          }
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
          .status {
            background: white;
            border-radius: 8px;
            padding: 20px;
            margin-bottom: 20px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
          }
          .time {
            color: #666;
            font-size: 14px;
            margin-bottom: 10px;
          }
          .log-container {
            background: white;
            border-radius: 8px;
            padding: 20px;
            max-height: 400px;
            overflow-y: auto;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
          }
          .log-entry {
            margin-bottom: 10px;
            padding: 8px;
            border-radius: 4px;
            font-size: 12px;
            font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
          }
          .log-info { background: #e8f5e8; border-left: 4px solid #4caf50; }
          .log-warn { background: #fff3cd; border-left: 4px solid #ffc107; }
          .log-error { background: #f8d7da; border-left: 4px solid #dc3545; }
          .timestamp { color: #666; font-size: 10px; }
          .actions {
            margin-top: 20px;
            text-align: center;
          }
          .btn {
            background: #3498db;
            color: white;
            border: none;
            padding: 10px 20px;
            border-radius: 4px;
            cursor: pointer;
            margin: 0 10px;
          }
          .btn:hover { background: #2980b9; }
          .btn-secondary { background: #95a5a6; }
          .btn-secondary:hover { background: #7f8c8d; }
          .troubleshooting {
            background: #fff3cd;
            border: 1px solid #ffc107;
            border-radius: 8px;
            padding: 15px;
            margin-top: 20px;
          }
          .troubleshooting h4 {
            margin-top: 0;
            color: #856404;
          }
          .troubleshooting ul {
            margin: 10px 0;
            padding-left: 20px;
          }
          .troubleshooting li {
            margin: 5px 0;
            font-size: 14px;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="spinner"></div>
          <h2>Starting Application...</h2>
        </div>
        
        <div class="status">
          <div class="time">启动时间: ${elapsedTime}s</div>
          <div id="current-status">正在初始化...</div>
        </div>
        
        <div class="log-container">
          <h3>启动日志:</h3>
          <div id="logs"></div>
        </div>
        
        <div class="troubleshooting">
          <h4>故障排除建议:</h4>
          <ul>
            <li>如果看到 "spawn ENOTDIR" 错误，请确保 Node.js 和 npm 已正确安装</li>
            <li>检查系统 PATH 是否包含 Node.js 安装路径</li>
            <li>尝试在终端中运行 "npm --version" 确认 npm 可用</li>
            <li>如果问题持续，请检查应用日志文件</li>
          </ul>
        </div>
        
        <div class="actions">
          <button class="btn" onclick="location.reload()">刷新页面</button>
          <button class="btn btn-secondary" onclick="showLogFile()">查看日志文件</button>
          <button class="btn btn-secondary" onclick="openDevTools()">开发者工具</button>
        </div>

        <script>
          let logCount = 0;
          
          window.updateStatus = function(messages) {
            const logsDiv = document.getElementById('logs');
            const statusDiv = document.getElementById('current-status');
            
            if (messages && messages.length > 0) {
              const latest = messages[messages.length - 1];
              statusDiv.textContent = latest.message;
              
              messages.forEach(msg => {
                const existingEntry = document.getElementById('log-' + msg.timestamp);
                if (!existingEntry) {
                  const logEntry = document.createElement('div');
                  logEntry.className = 'log-entry log-' + msg.level.toLowerCase();
                  logEntry.id = 'log-' + msg.timestamp;
                  logEntry.innerHTML = 
                    '<div class="timestamp">' + new Date(msg.timestamp).toLocaleTimeString() + '</div>' +
                    '<div>' + msg.message + '</div>' +
                    (msg.error ? '<div style="color: red; margin-top: 5px;">Error: ' + msg.error + '</div>' : '');
                  logsDiv.appendChild(logEntry);
                  logCount++;
                }
              });
              
              // 滚动到底部
              logsDiv.scrollTop = logsDiv.scrollHeight;
            }
            
            // 更新时间
            const timeDiv = document.querySelector('.time');
            if (timeDiv) {
              const elapsed = Math.floor((Date.now() - ${startTime}) / 1000);
              timeDiv.textContent = '启动时间: ' + elapsed + 's';
            }
          };
          
          function showLogFile() {
            if (typeof require !== 'undefined') {
              const { shell } = require('electron');
              const path = require('path');
              const app = require('electron').remote ? require('electron').remote.app : require('electron').app;
              const logPath = path.join(app.getPath('userData'), 'logs');
              shell.openPath(logPath);
            } else {
              alert('日志文件位置: ' + (navigator.platform.includes('Mac') ? '~/Library/Application Support/[AppName]/logs' : 'AppData/Roaming/[AppName]/logs'));
            }
          }
          
          function openDevTools() {
            if (typeof require !== 'undefined') {
              const remote = require('electron').remote;
              if (remote) {
                remote.getCurrentWindow().webContents.openDevTools();
              }
            }
          }
          
          // 自动刷新状态
          setInterval(() => {
            const elapsed = Math.floor((Date.now() - ${startTime}) / 1000);
            const timeDiv = document.querySelector('.time');
            if (timeDiv) {
              timeDiv.textContent = '启动时间: ' + elapsed + 's';
            }
          }, 1000);
        </script>
      </body>
    </html>
  `;
};

// 创建主窗口
const createWindow = async () => {
  logMessage('INFO', 'Creating main window...');

  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
    return;
  }

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
      allowRunningInsecureContent: true,
      experimentalFeatures: true,
    },
  });

  // 忽略证书错误
  mainWindow.webContents.on(
    'certificate-error',
    (event, url, error, certificate, callback) => {
      if (url.includes('localhost')) {
        event.preventDefault();
        callback(true);
        logMessage('INFO', `Certificate error ignored for ${url}`);
      } else {
        callback(false);
      }
    }
  );

  // 窗口关闭时清理引用
  mainWindow.on('closed', () => {
    logMessage('INFO', 'Main window closed');
    mainWindow = null;
  });

  // 页面加载完成后显示窗口
  mainWindow.once('ready-to-show', () => {
    logMessage('INFO', 'Main window ready to show');
    mainWindow.show();

    if (process.env.NODE_ENV === 'development') {
      mainWindow.webContents.openDevTools();
    }
  });

  // 处理加载错误
  mainWindow.webContents.on(
    'did-fail-load',
    (event, errorCode, errorDescription, validatedURL) => {
      logMessage(
        'ERROR',
        `Page load failed: ${errorCode} - ${errorDescription} - ${validatedURL}`
      );

      if (errorCode === -202 || errorCode === -501) {
        logMessage('INFO', 'Certificate error detected, retrying...');
        setTimeout(() => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.reload();
          }
        }, 2000);
      }
    }
  );

  // 显示增强的加载页面
  const showLoadingPage = () => {
    logMessage('INFO', 'Showing loading page...');
    const loadingHtml = createLoadingPage();
    mainWindow.loadURL(
      'data:text/html;charset=utf-8,' + encodeURIComponent(loadingHtml)
    );
    mainWindow.show();
  };

  try {
    showLoadingPage();

    let serverUrl = NEXT_URL;

    if (!nextProcess || nextProcess.killed) {
      logMessage('INFO', 'Server not running, starting...');
      await startNextServer();
      serverUrl = await checkServerReady();
    } else {
      logMessage('INFO', 'Checking existing server...');
      serverUrl = await checkServerReady(5);
      if (!serverUrl) {
        logMessage('INFO', 'Server not responding, restarting...');
        await cleanup();
        await startNextServer();
        serverUrl = await checkServerReady();
      }
    }

    if (!serverUrl) {
      throw new Error('Server failed to start or respond');
    }

    logMessage('INFO', `Loading application from ${serverUrl}`);
    await mainWindow.loadURL(serverUrl);
    logMessage('INFO', 'Application loaded successfully!');
  } catch (error) {
    logMessage('ERROR', 'Failed to load application', error);

    // 显示错误信息但保持加载页面，这样用户可以看到日志
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.executeJavaScript(`
          document.getElementById('current-status').innerHTML = 
            '<span style="color: red;">启动失败: ${error.message}</span><br>' +
            '<small>请检查日志信息或尝试重新启动应用</small>';
          document.querySelector('.spinner').style.display = 'none';
        `);
      }
    }, 1000);
  }
};

// 清理资源
const cleanup = async () => {
  logMessage('INFO', 'Cleaning up resources...');

  if (healthCheckInterval) {
    clearInterval(healthCheckInterval);
    healthCheckInterval = null;
  }

  if (nextProcess && !nextProcess.killed) {
    logMessage('INFO', 'Terminating Next.js server...');
    nextProcess.kill('SIGTERM');

    await new Promise((resolve) => {
      const timeout = setTimeout(() => {
        if (nextProcess && !nextProcess.killed) {
          logMessage('WARN', 'Force killing Next.js server...');
          nextProcess.kill('SIGKILL');
        }
        resolve();
      }, 5000);

      if (nextProcess) {
        nextProcess.on('close', () => {
          clearTimeout(timeout);
          resolve();
        });
      } else {
        clearTimeout(timeout);
        resolve();
      }
    });

    nextProcess = null;
    await killPortProcess(NEXT_PORT);
  }

  logMessage('INFO', 'Cleanup completed');
};

// 创建应用菜单
const createMenu = () => {
  const template = [
    {
      label: app.getName(),
      submenu: [
        {
          label: '关于 ' + app.getName(),
          role: 'about',
        },
        { type: 'separator' },
        {
          label: '打开日志文件夹',
          click: () => {
            const { shell } = require('electron');
            const logPath = path.join(app.getPath('userData'), 'logs');
            shell.openPath(logPath);
          },
        },
        {
          label: '打开开发者工具',
          accelerator: 'F12',
          click: () => {
            if (mainWindow) {
              mainWindow.webContents.openDevTools();
            }
          },
        },
        { type: 'separator' },
        {
          label: '重启应用',
          accelerator: 'Command+R',
          click: async () => {
            await cleanup();
            app.relaunch();
            app.exit();
          },
        },
        {
          label: '退出',
          accelerator: 'Command+Q',
          click: () => {
            app.quit();
          },
        },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
};

// 健康检查
const startHealthCheck = () => {
  logMessage('INFO', 'Starting health check...');

  healthCheckInterval = setInterval(async () => {
    if (
      mainWindow &&
      !mainWindow.isDestroyed() &&
      nextProcess &&
      !nextProcess.killed
    ) {
      try {
        const request = net.request({
          method: 'GET',
          url: NEXT_URL,
          timeout: 5000,
        });

        const response = await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => {
            reject(new Error('Health check timeout'));
          }, 6000);

          request.on('response', (response) => {
            clearTimeout(timeout);
            resolve(response);
          });

          request.on('error', (error) => {
            clearTimeout(timeout);
            reject(error);
          });

          request.end();
        });

        if (response.statusCode !== 200) {
          throw new Error(
            `Server responded with status ${response.statusCode}`
          );
        }

        // 成功的健康检查不记录日志，避免日志过多
      } catch (error) {
        logMessage('ERROR', 'Health check failed, restarting server...', error);

        if (nextProcess && !nextProcess.killed) {
          nextProcess.kill('SIGTERM');
        }

        try {
          await new Promise((resolve) => setTimeout(resolve, 2000));
          await startNextServer();
          await checkServerReady();

          if (mainWindow && !mainWindow.isDestroyed()) {
            logMessage('INFO', 'Reloading window after server restart');
            mainWindow.reload();
          }
        } catch (restartError) {
          logMessage('ERROR', 'Failed to restart server', restartError);
        }
      }
    }
  }, 30000);
};

// 处理未捕获的异常
process.on('uncaughtException', (error) => {
  logMessage('ERROR', 'Uncaught Exception', error);
  console.error('Uncaught Exception:', error);
});

process.on('unhandledRejection', (reason, promise) => {
  logMessage('ERROR', 'Unhandled Rejection', reason);
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// 应用事件处理
app.on('window-all-closed', async () => {
  if (process.platform !== 'darwin') {
    await cleanup();
    app.quit();
  }
});

app.on('before-quit', async () => {
  await cleanup();
});

app.on('activate', async () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    await createWindow();
  }
});

// 应用启动
app.whenReady().then(async () => {
  logMessage('INFO', 'Application starting...');
  logMessage('INFO', `Environment: ${process.env.NODE_ENV || 'production'}`);
  logMessage('INFO', `Platform: ${process.platform}`);
  logMessage('INFO', `App version: ${app.getVersion()}`);

  setupSecurity();
  createMenu();

  try {
    await startNextServer();
    const serverUrl = await checkServerReady();

    if (serverUrl) {
      await createWindow();
      setTimeout(startHealthCheck, 10000);
    } else {
      logMessage('ERROR', 'Failed to start server');
      await createWindow();
    }
  } catch (error) {
    logMessage('ERROR', 'Failed to start application', error);
    await createWindow();
  }
});
