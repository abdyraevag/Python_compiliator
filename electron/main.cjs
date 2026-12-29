const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const { PythonRunner } = require('./pythonRunner.cjs');

let mainWindow = null;
const pythonRunner = new PythonRunner();

function getUserProjectsDir() {
  const docs = app.getPath('documents');
  const dir = path.join(docs, 'Python_EDU_IDE_Projects');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    title: 'Python EDU IDE',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  pythonRunner.stopAll();
  if (process.platform !== 'darwin') app.quit();
});

// IPC: Open .py file
ipcMain.handle('ide:openFile', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    defaultPath: getUserProjectsDir(),
    filters: [
      { name: 'Python Files', extensions: ['py'] },
      { name: 'All Files', extensions: ['*'] },
    ],
    properties: ['openFile'],
  });

  if (result.canceled || result.filePaths.length === 0) {
    return { canceled: true, filePath: null, fileName: '' };
  }

  const filePath = result.filePaths[0];
  const content = fs.readFileSync(filePath, 'utf8');
  return {
    canceled: false,
    filePath,
    fileName: path.basename(filePath),
    content,
  };
});

// IPC: Save .py file
ipcMain.handle('ide:saveFile', async (_event, payload) => {
  if (!payload || typeof payload.content !== 'string') {
    throw new Error('Invalid saveFile payload');
  }

  let targetPath = typeof payload.filePath === 'string' && payload.filePath ? payload.filePath : null;
  if (!targetPath) {
    const res = await dialog.showSaveDialog(mainWindow, {
      defaultPath: path.join(getUserProjectsDir(), payload.fileName || 'program.py'),
      filters: [{ name: 'Python Files', extensions: ['py'] }],
    });
    if (res.canceled || !res.filePath) {
      return { canceled: true, filePath: null, fileName: '' };
    }
    targetPath = res.filePath;
  }

  fs.writeFileSync(targetPath, payload.content, 'utf8');
  return {
    canceled: false,
    filePath: targetPath,
    fileName: path.basename(targetPath),
  };
});

// IPC: Save As
ipcMain.handle('ide:saveFileAs', async (_event, payload) => {
  if (!payload || typeof payload.content !== 'string') {
    throw new Error('Invalid saveFileAs payload');
  }
  const res = await dialog.showSaveDialog(mainWindow, {
    defaultPath: path.join(getUserProjectsDir(), payload.defaultName || 'program.py'),
    filters: [{ name: 'Python Files', extensions: ['py'] }],
  });
  if (res.canceled || !res.filePath) {
    return { canceled: true, filePath: null, fileName: '' };
  }
  fs.writeFileSync(res.filePath, payload.content, 'utf8');
  return {
    canceled: false,
    filePath: res.filePath,
    fileName: path.basename(res.filePath),
  };
});

// IPC: Run Python (CPython subprocess, NO arbitrary shell)
ipcMain.handle('ide:runPython', async (_event, payload) => {
  if (!payload || typeof payload.code !== 'string') {
    throw new Error('Invalid runPython payload');
  }
  const timeoutMs =
    typeof payload.timeoutMs === 'number' && payload.timeoutMs > 0 ? payload.timeoutMs : 15000;
  const workingDir =
    typeof payload.workingDir === 'string' && fs.existsSync(payload.workingDir)
      ? payload.workingDir
      : getUserProjectsDir();

  const runId = pythonRunner.run(payload.code, { timeoutMs, workingDir }, (ev) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('ide:pythonEvent', ev);
    }
  });
  return { runId };
});

// IPC: Run isolated Python batch test for automated task grading
ipcMain.handle('ide:runBatchTest', async (_event, payload) => {
  if (!payload || typeof payload.code !== 'string') {
    return {
      stdout: '',
      stderr: 'Invalid runBatchTest payload',
      exitCode: 1,
      durationMs: 0,
      timedOut: false,
    };
  }
  const stdinInput = typeof payload.stdinInput === 'string' ? payload.stdinInput : '';
  const timeoutMs =
    typeof payload.timeoutMs === 'number' && payload.timeoutMs > 0 ? payload.timeoutMs : 10000;
  return pythonRunner.runBatch(payload.code, stdinInput, timeoutMs);
});

ipcMain.on('ide:sendPythonInput', (_event, payload) => {
  if (payload && typeof payload.runId === 'string' && typeof payload.value === 'string') {
    pythonRunner.sendInput(payload.runId, payload.value);
  }
});

ipcMain.handle('ide:stopPython', async (_event, payload) => {
  if (payload && typeof payload.runId === 'string') {
    pythonRunner.stop(payload.runId);
  }
});

ipcMain.handle('ide:readTaskData', async () => {
  const tasksPath = path.join(__dirname, '..', 'src', 'data', 'tasks.json');
  if (fs.existsSync(tasksPath)) {
    return JSON.parse(fs.readFileSync(tasksPath, 'utf8'));
  }
  return [];
});

ipcMain.handle('ide:getAppInfo', async () => {
  return {
    version: app.getVersion(),
    pythonVersion: pythonRunner.detectPythonVersion(),
    platform: process.platform,
    userDataPath: app.getPath('userData'),
  };
});
