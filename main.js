const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, nativeImage } = require('electron');
const path = require('path');

let mainWindow = null;
let tray = null;
let isQuitting = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 420,
    height: 680,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    title: '番茄钟',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // 关闭窗口时最小化到托盘，而不是退出
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createTray() {
  // 创建 16x16 的托盘图标 (透明底色 + 红色圆形)
  const icon = nativeImage.createFromDataURL(
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAABhGlDQ1BJQ0MgcHJvZmlsZQAAKJF9kT1Iw0AcxV9TpUUqDnYQcchQnSyIijhKFYtgobQVWnUwufQLmjQkKS6OgmvBwY/FqoOLs64OroIg+AHi5uak6CIl/i8ptIjx4Lgf7+497t4BQr3MNKtrAtB020wl4mImuyoGXxFEEMMIITLLmJOkJHzH1z0CfL2L8Sz/c3+uXjVnMSAgEs8yw7SJN4inN22D8z5xhBVllfic+IxBFyR+5Lrs8hvnossOzxgxM6l54gixUGxjuY1Z0VCJp4ijqqZRvpB1WeG8xVkt11jzHvYk9GVl7g6HU0hiCUsQIUJBDUWUYSNGu06KhRSdx338w65fIpdCrhIYORZQgQbZ9YP/wW9urcLUhJcUigNBF8f5OAYCu0Cj5jjfx47TOAECz8CV3vJX6sDMJ+m1lhY5AgLbwMV1S1P2gMsdYPDJkE3ZlQI0hXweeD+jb8oC/bdA15o3t+Y5Th+ANM0qfQMcHAKjBcpe93l3d+fc/u1pzu8HlRlypbF1vgsAAA6aSURBVHjaYvz//z8DJQAggJgYCgQAAggwAEGjkYBBAcrSQAAAABJRU5ErkJggg=='
  );
  tray = new Tray(icon);

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '显示番茄钟',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setToolTip('番茄钟');
  tray.setContextMenu(contextMenu);

  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

// IPC: 发送系统通知
ipcMain.handle('send-notification', async (event, { title, body }) => {
  if (Notification.isSupported()) {
    const notification = new Notification({ title, body, silent: false });
    notification.show();
    return true;
  }
  return false;
});

// IPC: 更新托盘文字
ipcMain.handle('update-tray', async (event, { text }) => {
  if (tray) {
    tray.setTitle(text);
  }
});

app.whenReady().then(() => {
  createTray();
  createWindow();

  app.on('activate', () => {
    if (mainWindow === null) {
      createWindow();
    } else {
      mainWindow.show();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
