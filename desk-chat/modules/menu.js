const { Menu, app, shell } = require('electron');
const path = require('path');

// 创建应用菜单
function createMenu(logMessage, windowManager, serverManager, portUtils) {
  var template = [
    {
      label: app.getName(),
      submenu: [
        {
          label: '关于 ' + app.getName(),
          role: 'about',
        },
        { type: 'separator' },
        {
          label: '管理后台',
          click: function () {
            var serverConfig = serverManager.getServerConfig();
            var baseUrl =
              serverConfig.NEXT_URL || 'http://127.0.0.1:' + serverConfig.NEXT_PORT;
            shell.openExternal(baseUrl + '/admin/');
          },
        },
        {
          label: '打开日志文件夹',
          click: function () {
            var logPath = path.join(app.getPath('userData'), 'logs');
            shell.openPath(logPath);
          },
        },
        {
          label: '打开开发者工具',
          accelerator: 'F12',
          click: function () {
            var mainWindow = windowManager.getMainWindow();
            if (mainWindow) {
              mainWindow.webContents.openDevTools();
            }
          },
        },
        { type: 'separator' },
        {
          label: '重启应用',
          accelerator: 'Command+R',
          click: function () {
            logMessage('INFO', 'Restarting application...');
            serverManager
              .cleanup(logMessage, portUtils)
              .then(function () {
                app.relaunch();
                app.exit();
              })
              .catch(function (error) {
                logMessage('ERROR', 'Failed to cleanup before restart', error);
                app.relaunch();
                app.exit();
              });
          },
        },
        {
          label: '退出',
          accelerator: 'Command+Q',
          click: function () {
            app.quit();
          },
        },
      ],
    },
  ];

  var menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);

  logMessage('INFO', 'Application menu created');
}

module.exports = {
  createMenu: createMenu,
};
