// electron/modules/contextMenu.js
const { Menu } = require('electron');

function createContextMenu(mainWindow, isDev) {
  if (typeof isDev === 'undefined') {
    isDev = false;
  }
  const template = [
    {
      label: 'Cut',
      accelerator: 'CmdOrCtrl+X',
      role: 'cut',
    },
    {
      label: 'Copy',
      accelerator: 'CmdOrCtrl+C',
      role: 'copy',
    },
    {
      label: 'Paste',
      accelerator: 'CmdOrCtrl+V',
      role: 'paste',
    },
    { type: 'separator' },
    {
      label: 'Select All',
      accelerator: 'CmdOrCtrl+A',
      role: 'selectall',
    },
    { type: 'separator' },
    {
      label: 'Reload',
      accelerator: 'CmdOrCtrl+R',
      click: () => {
        if (mainWindow) {
          mainWindow.reload();
        }
      },
    },
  ];

  // 只有开发模式下显示 Inspect Element
  if (isDev) {
    template.push({
      label: 'Inspect Element',
      click: (menuItem, browserWindow, event) => {
        if (mainWindow) {
          // 使用事件的坐标来定位检查元素
          const { x, y } = event || { x: 0, y: 0 };
          mainWindow.webContents.inspectElement(x, y);
        }
      },
    });
  }

  return Menu.buildFromTemplate(template);
}

module.exports = { createContextMenu };
