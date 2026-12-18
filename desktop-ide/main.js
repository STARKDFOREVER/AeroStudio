const { app, BrowserWindow, shell, Menu } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

let mainWindow = null;
let dsBridgeProc = null;

function startDatasheetBridge() {
  try {
    const resBase = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..');
    const script = path.join(resBase, 'tools', 'datasheet_updater.py');
    const pyCmd = process.platform === 'win32' ? 'python' : 'python3';
    dsBridgeProc = spawn(pyCmd, [script, '--serve', '--port', '7842'], {
      stdio: 'ignore',
      windowsHide: true
    });
    dsBridgeProc.on('error', () => { dsBridgeProc = null; });
  } catch (_) {}
}

function createWindow() {
  Menu.setApplicationMenu(null);
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'AeroStudio — Flight Controller IDE',
    backgroundColor: '#181818',
    icon: path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'web', 'aerostudio.html'));

  // Open official manufacturer PDFs & external links in system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(() => {
  startDatasheetBridge();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (dsBridgeProc) { try { dsBridgeProc.kill(); } catch (_) {} }
  if (process.platform !== 'darwin') app.quit();
});
