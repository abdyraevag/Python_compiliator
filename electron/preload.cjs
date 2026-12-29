const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  openFile: () => ipcRenderer.invoke('ide:openFile'),
  saveFile: (payload) => ipcRenderer.invoke('ide:saveFile', payload),
  saveFileAs: (payload) => ipcRenderer.invoke('ide:saveFileAs', payload),
  runPython: (payload) => ipcRenderer.invoke('ide:runPython', payload),
  runBatchTest: (payload) => ipcRenderer.invoke('ide:runBatchTest', payload),
  sendPythonInput: (payload) => ipcRenderer.send('ide:sendPythonInput', payload),
  stopPython: (payload) => ipcRenderer.invoke('ide:stopPython', payload),
  onPythonEvent: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('ide:pythonEvent', listener);
    return () => ipcRenderer.removeListener('ide:pythonEvent', listener);
  },
  readTaskData: () => ipcRenderer.invoke('ide:readTaskData'),
  getAppInfo: () => ipcRenderer.invoke('ide:getAppInfo'),
});
