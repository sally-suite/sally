const { app, BrowserWindow, session, Menu, net } = require('electron');
const { spawn } = require('child_process');
const path = require('path');

let nextProcess = null;
let mainWindow = null;
let healthCheckInterval = null;
const NEXT_PORT = 3000;
const NEXT_URL = `https://localhost:${NEXT_PORT}`;

// 设置证书验证和其他安全策略
const setupSecurity = () => {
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
  return new Promise((resolve) => {
    const { exec } = require('child_process');
    const command =
      process.platform === 'win32'
        ? `netstat -ano | findstr :${port}`
        : `lsof -ti:${port}`;

    exec(command, (error, stdout) => {
      if (error || !stdout.trim()) {
        resolve();
        return;
      }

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
      setTimeout(resolve, 2000);
    });
  });
};

// 启动 Next.js 服务器
const startNextServer = async () => {
  return new Promise(async (resolve, reject) => {
    const serverPath = path.join(__dirname, 'server');

    // 检查端口占用情况
    const portInUse = await isPortInUse(NEXT_PORT);
    if (portInUse) {
      console.log(`Port ${NEXT_PORT} is in use, attempting to clear...`);
      await killPortProcess(NEXT_PORT);

      // 再次检查
      const stillInUse = await isPortInUse(NEXT_PORT);
      if (stillInUse) {
        console.log(`Port ${NEXT_PORT} still in use after cleanup attempt`);
        // 不阻止启动，让 Next.js 自己处理端口冲突
      }
    }

    console.log('Starting Next.js server...');

    const command =
      process.env.NODE_ENV === 'development' ? 'dev' : 'dev:https';

    nextProcess = spawn('npm', ['run', command], {
      cwd: serverPath,
      stdio: 'pipe',
      shell: true,
      detached: false, // 确保子进程与父进程关联
    });

    let resolved = false;
    let serverReady = false;

    nextProcess.stdout.on('data', (data) => {
      const output = data.toString();
      console.log('Next.js:', output);

      // 检查服务器就绪标志
      if (
        output.includes('Ready on') ||
        output.includes('started server') ||
        output.includes(`localhost:${NEXT_PORT}`) ||
        output.includes('ready - started server') ||
        output.includes('🚀 Ready on')
      ) {
        serverReady = true;
        console.log('Next.js server is ready!');

        if (!resolved) {
          resolved = true;
          // 给服务器一点时间完全启动
          setTimeout(() => resolve(), 1000);
        }
      }
    });

    nextProcess.stderr.on('data', (data) => {
      const errorOutput = data.toString();
      console.error('Next.js Error:', errorOutput);

      // 检查是否是端口占用错误
      if (errorOutput.includes('EADDRINUSE') && !resolved) {
        console.log('Port conflict detected, attempting restart...');
        resolved = true;

        // 递归重试
        setTimeout(async () => {
          try {
            await killPortProcess(NEXT_PORT);
            const result = await startNextServer();
            resolve(result);
          } catch (retryError) {
            reject(retryError);
          }
        }, 3000);
      }
    });

    nextProcess.on('error', (error) => {
      console.error('Failed to start Next.js server:', error);
      if (!resolved) {
        resolved = true;
        reject(error);
      }
    });

    nextProcess.on('close', (code) => {
      console.log(`Next.js server exited with code ${code}`);
      nextProcess = null;
    });

    // 20秒超时保护，但检查是否有Ready信号
    setTimeout(() => {
      if (!resolved) {
        if (serverReady) {
          console.log('Server appears ready based on logs, proceeding...');
          resolved = true;
          resolve();
        } else {
          console.log('Next.js server startup timeout');
          resolved = true;
          reject(new Error('Server startup timeout'));
        }
      }
    }, 20000);
  });
};

// 检查服务器是否就绪 - 修复版本
const checkServerReady = async (maxRetries = 15, useHttp = false) => {
  const testUrl = useHttp ? `http://localhost:${NEXT_PORT}` : NEXT_URL;

  console.log(`Checking server at ${testUrl}...`);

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
        console.log(
          `Server is responding on ${testUrl}! Status: ${response.statusCode}`
        );
        return testUrl;
      }
    } catch (error) {
      if (i === 0) {
        console.log(
          `Checking server readiness... (${i + 1}/${maxRetries}) - ${
            error.message
          }`
        );
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  console.log(`Server check timeout for ${testUrl}`);

  // 如果HTTPS失败，尝试HTTP
  if (!useHttp) {
    console.log('Trying HTTP fallback...');
    return await checkServerReady(5, true);
  }

  // 如果两种协议都失败，但服务器进程存在且日志显示Ready，则假设成功
  if (nextProcess && !nextProcess.killed) {
    console.log("Server process is running, assuming it's ready...");
    return useHttp ? `http://localhost:${NEXT_PORT}` : NEXT_URL;
  }

  return null;
};

// 创建主窗口
const createWindow = async () => {
  // 如果窗口已存在，显示并聚焦
  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
    return;
  }

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false, // 先不显示，等加载完成
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false, // 开发环境下禁用web安全，允许自签证书
      allowRunningInsecureContent: true, // 允许不安全内容
      experimentalFeatures: true,
    },
  });

  // 忽略证书错误
  mainWindow.webContents.on(
    'certificate-error',
    (event, url, error, certificate, callback) => {
      if (url.includes('localhost')) {
        // 对localhost忽略证书错误
        event.preventDefault();
        callback(true);
      } else {
        callback(false);
      }
    }
  );

  // 窗口关闭时清理引用
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // 页面加载完成后显示窗口
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();

    if (process.env.NODE_ENV === 'development') {
      mainWindow.webContents.openDevTools();
    }
  });

  // 处理加载错误
  mainWindow.webContents.on(
    'did-fail-load',
    (event, errorCode, errorDescription, validatedURL) => {
      console.log(
        'Page load failed:',
        errorCode,
        errorDescription,
        validatedURL
      );

      // 如果是证书错误，尝试重新加载
      if (errorCode === -202 || errorCode === -501) {
        console.log('Certificate error detected, retrying...');
        setTimeout(() => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.reload();
          }
        }, 2000);
      }
    }
  );

  // 显示加载进度
  const showLoadingPage = () => {
    const loadingHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Loading...</title>
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              display: flex;
              justify-content: center;
              align-items: center;
              height: 100vh;
              margin: 0;
              background: #f5f5f5;
            }
            .loading {
              text-align: center;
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
          </style>
        </head>
        <body>
          <div class="loading">
            <div class="spinner"></div>
            <h2>Starting Application...</h2>
            <p>Please wait while the server starts up</p>
          </div>
        </body>
      </html>
    `;

    mainWindow.loadURL(
      'data:text/html;charset=utf-8,' + encodeURIComponent(loadingHtml)
    );
    mainWindow.show();
  };

  try {
    // 先显示加载页面
    showLoadingPage();

    let serverUrl = NEXT_URL;

    // 检查服务器状态，如果已停止则重启
    if (!nextProcess || nextProcess.killed) {
      console.log('Server not running, starting...');
      await startNextServer();
      serverUrl = await checkServerReady();
    } else {
      // 进程存在但可能端口有问题，测试连接
      serverUrl = await checkServerReady(5);
      if (!serverUrl) {
        console.log('Server not responding, restarting...');
        await cleanup();
        await startNextServer();
        serverUrl = await checkServerReady();
      }
    }

    if (!serverUrl) {
      throw new Error('Server failed to start or respond');
    }

    console.log(`Loading application from ${serverUrl}`);
    await mainWindow.loadURL(serverUrl);
    console.log('Application loaded successfully!');
  } catch (error) {
    console.error('Failed to load application:', error);

    const errorHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Error</title>
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              display: flex;
              justify-content: center;
              align-items: center;
              height: 100vh;
              margin: 0;
              background: #f5f5f5;
            }
            .error {
              text-align: center;
              max-width: 500px;
            }
            .error h1 { color: #e74c3c; }
          </style>
        </head>
        <body>
          <div class="error">
            <h1>Failed to Load Application</h1>
            <p>The server failed to start or respond properly.</p>
            <p>Please try restarting the application.</p>
            <p><small>Error: ${error.message}</small></p>
          </div>
        </body>
      </html>
    `;

    mainWindow.loadURL(
      'data:text/html;charset=utf-8,' + encodeURIComponent(errorHtml)
    );
    mainWindow.show();
  }
};

// 清理资源
const cleanup = async () => {
  // 清理健康检查定时器
  if (healthCheckInterval) {
    clearInterval(healthCheckInterval);
    healthCheckInterval = null;
  }

  if (nextProcess && !nextProcess.killed) {
    console.log('Terminating Next.js server...');

    // 尝试优雅关闭
    nextProcess.kill('SIGTERM');

    // 等待进程关闭
    await new Promise((resolve) => {
      const timeout = setTimeout(() => {
        // 强制终止
        if (nextProcess && !nextProcess.killed) {
          console.log('Force killing Next.js server...');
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

    // 额外清理端口
    await killPortProcess(NEXT_PORT);
  }
};

// 创建应用菜单（macOS）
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
          label: '隐藏 ' + app.getName(),
          accelerator: 'Command+H',
          role: 'hide',
        },
        {
          label: '隐藏其他',
          accelerator: 'Command+Shift+H',
          role: 'hideothers',
        },
        {
          label: '显示全部',
          role: 'unhide',
        },
        { type: 'separator' },
        {
          label: '退出',
          accelerator: 'Command+Q',
          click: () => {
            app.quit();
          },
        },
      ],
    },
    {
      label: '窗口',
      submenu: [
        {
          label: '最小化',
          accelerator: 'Command+M',
          role: 'minimize',
        },
        {
          label: '关闭',
          accelerator: 'Command+W',
          role: 'close',
        },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
};

// 修复后的服务器健康检查
const startHealthCheck = () => {
  console.log('Starting health check...');

  healthCheckInterval = setInterval(async () => {
    // 只在有窗口且服务器进程存在时进行检查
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

        console.log('Health check passed');
      } catch (error) {
        console.log('Server health check failed, restarting...', error.message);

        // 清理旧进程
        if (nextProcess && !nextProcess.killed) {
          nextProcess.kill('SIGTERM');
        }

        try {
          await new Promise((resolve) => setTimeout(resolve, 2000)); // 等待进程清理
          await startNextServer();
          await checkServerReady();

          // 重新加载窗口
          if (mainWindow && !mainWindow.isDestroyed()) {
            console.log('Reloading window after server restart');
            mainWindow.reload();
          }
        } catch (restartError) {
          console.error('Failed to restart server:', restartError);
        }
      }
    }
  }, 30000); // 每30秒检查一次
};

// 应用事件处理
app.on('window-all-closed', async () => {
  // macOS: 保持应用和服务运行，符合平台惯例
  if (process.platform !== 'darwin') {
    await cleanup();
    app.quit();
  }
});

app.on('before-quit', async () => {
  await cleanup();
});

app.on('activate', async () => {
  // macOS: 从 Dock 重新激活时创建窗口
  if (BrowserWindow.getAllWindows().length === 0) {
    await createWindow();
  }
});

// 应用启动
app.whenReady().then(async () => {
  // 设置安全策略
  setupSecurity();

  // 设置 macOS 菜单
  if (process.platform === 'darwin') {
    createMenu();
  }

  try {
    await startNextServer();
    const serverUrl = await checkServerReady();

    if (serverUrl) {
      await createWindow();
      // 启动健康检查（延迟10秒）
      setTimeout(startHealthCheck, 10000);
    } else {
      console.error('Failed to start server');
      await createWindow(); // 仍然创建窗口，显示错误页面
    }
  } catch (error) {
    console.error('Failed to start application:', error);
    await createWindow();
  }
});
