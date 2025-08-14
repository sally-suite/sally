// electron/modules/tray.js
const { Tray, Menu, app, nativeImage } = require('electron');
const path = require('path');
const { showWindow, hideWindow } = require('./window');

function createTray(mainWindow) {
  const assettsPath = app.isPackaged ? path.join(process.resourcesPath, 'assets') : path.join(__dirname, '../assets');
  // 创建托盘图标 - 你需要准备一个16x16或32x32的图标文件
  const iconPath = path.join(assettsPath, 'tray-icon.png');

  // 如果没有图标文件，创建一个简单的默认图标
  let trayIcon;
  try {
    trayIcon = nativeImage.createFromPath(iconPath);
  } catch (error) {
    // 创建一个简单的默认图标
    trayIcon = nativeImage.createFromDataURL(
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
    );
  }

  const tray = new Tray(trayIcon);

  // 设置托盘提示文本
  tray.setToolTip(app.getName() || 'My App');

  // 创建托盘菜单
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show Window',
      click: () => {
        showWindow(mainWindow);
      },
    },
    {
      label: 'Hide Window',
      click: () => {
        hideWindow(mainWindow);
      },
    },
    { type: 'separator' },
    {
      label: 'Reload',
      click: () => {
        if (mainWindow) {
          mainWindow.reload();
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        // 移除关闭事件监听器，允许真正退出
        if (mainWindow) {
          mainWindow.removeAllListeners('close');
        }
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);

  // 双击托盘图标显示/隐藏窗口
  tray.on('double-click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        hideWindow(mainWindow);
      } else {
        showWindow(mainWindow);
      }
    }
  });

  // 在某些平台上，单击也可以显示/隐藏窗口
  if (process.platform === 'darwin') {
    tray.on('click', () => {
      if (mainWindow) {
        if (mainWindow.isVisible()) {
          hideWindow(mainWindow);
        } else {
          showWindow(mainWindow);
        }
      }
    });
  }

  return tray;
}

module.exports = { createTray };
