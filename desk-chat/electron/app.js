// electron/app.js
const { app, BrowserWindow } = require('electron');
const ServerManager = require('./server');
const WindowManager = require('./window');

class ElectronApp {
  constructor() {
    this.isDev = process.env.NODE_ENV === 'development';
    this.port = 3000;
    this.serverManager = new ServerManager(this.port, this.isDev);
    this.windowManager = null;
    this.isQuitting = false;

    this.init();
  }

  /**
   * 初始化应用
   */
  init() {
    // 设置命令行参数
    this.setupCommandLine();

    // 设置应用事件监听器
    this.setupAppEvents();
  }

  /**
   * 设置命令行参数
   */
  setupCommandLine() {
    app.commandLine.appendSwitch('ignore-certificate-errors');
  }

  /**
   * 设置应用事件监听器
   */
  setupAppEvents() {
    // 应用准备就绪
    app.whenReady().then(() => {
      this.onAppReady();
    });

    // 所有窗口关闭
    app.on('window-all-closed', () => {
      this.onWindowAllClosed();
    });

    // 应用激活 (macOS)
    app.on('activate', () => {
      this.onAppActivate();
    });

    // 应用退出前
    app.on('before-quit', () => {
      this.onBeforeQuit();
    });

    // 应用即将退出
    app.on('will-quit', (event) => {
      this.onWillQuit(event);
    });
  }

  /**
   * 应用准备就绪事件处理
   */
  async onAppReady() {
    try {
      console.log('🚀 Starting Electron app...');

      // 启动服务器
      const serverUrl = await this.serverManager.startServer();

      // 创建窗口
      await this.createMainWindow(serverUrl);

      console.log('✅ Electron app started successfully');
    } catch (error) {
      console.error('❌ Failed to start Electron app:', error);
      app.quit();
    }
  }

  /**
   * 创建主窗口
   */
  async createMainWindow(baseUrl) {
    const chatUrl = `${baseUrl}/chat`;

    this.windowManager = new WindowManager(chatUrl, this.isDev);
    const mainWindow = this.windowManager.createMainWindow();

    return mainWindow;
  }

  /**
   * 所有窗口关闭事件处理
   */
  onWindowAllClosed() {
    // 在 macOS 上，应用通常保持活跃状态，即使所有窗口都被关闭
    if (process.platform !== 'darwin') {
      this.quit();
    }
  }

  /**
   * 应用激活事件处理 (macOS)
   */
  onAppActivate() {
    if (BrowserWindow.getAllWindows().length === 0) {
      // 如果没有窗口，重新创建
      this.createMainWindow(this.serverManager.getServerUrl());
    } else if (this.windowManager) {
      // 如果有窗口，显示它
      this.windowManager.showWindow();
    }
  }

  /**
   * 应用退出前事件处理
   */
  onBeforeQuit() {
    console.log('📝 Preparing to quit...');
    this.isQuitting = true;

    // 通知窗口管理器准备退出
    if (this.windowManager) {
      this.windowManager.prepareForQuit();
    }
  }

  /**
   * 应用即将退出事件处理
   */
  async onWillQuit(event) {
    if (!this.isQuitting) {
      event.preventDefault();
      await this.cleanup();
      app.quit();
    }
  }

  /**
   * 清理资源
   */
  async cleanup() {
    console.log('🧹 Cleaning up resources...');

    try {
      // 停止服务器
      await this.serverManager.stopServer();

      // 销毁窗口
      if (this.windowManager) {
        this.windowManager.destroy();
      }

      console.log('✅ Cleanup completed');
    } catch (error) {
      console.error('❌ Error during cleanup:', error);
    }
  }

  /**
   * 退出应用
   */
  quit() {
    this.isQuitting = true;
    app.quit();
  }

  /**
   * 重启应用
   */
  restart() {
    app.relaunch();
    this.quit();
  }

  /**
   * 获取应用状态
   */
  getAppStatus() {
    return {
      isDev: this.isDev,
      isQuitting: this.isQuitting,
      server: this.serverManager.getServerStatus(),
      windows: BrowserWindow.getAllWindows().length,
    };
  }

  /**
   * 获取服务器管理器
   */
  getServerManager() {
    return this.serverManager;
  }

  /**
   * 获取窗口管理器
   */
  getWindowManager() {
    return this.windowManager;
  }
}

module.exports = ElectronApp;
