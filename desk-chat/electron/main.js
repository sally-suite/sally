const { app, BrowserWindow } = require('electron');

const createWindow = () => {
  const win = new BrowserWindow({
    width: 800,
    height: 600,
  });
  win.webContents.openDevTools();
  if (process.env.NODE_ENV === 'development') {
    win.loadURL('http://localhost:9000');
  } else {
    win.loadURL('https://www.sally.bot/chat');
  }
};

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
