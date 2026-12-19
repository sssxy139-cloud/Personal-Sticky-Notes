'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sticky', {
  load: () => ipcRenderer.invoke('store:load'),
  save: (state) => ipcRenderer.invoke('store:save', state),
  saveSync: (state) => ipcRenderer.sendSync('store:save-sync', state),
  getWindowState: () => ipcRenderer.invoke('window:get-state'),
  setPinned: (value) => ipcRenderer.invoke('window:set-pinned', value),
  startWindowResize: (corner, x, y) => ipcRenderer.send('window:resize-start', { corner, x, y }),
  dragWindowResize: (x, y) => ipcRenderer.send('window:resize-drag', { x, y }),
  endWindowResize: () => ipcRenderer.send('window:resize-end'),
  hide: () => ipcRenderer.send('window:hide'),
  quit: () => ipcRenderer.send('app:quit'),
  exportBackup: (state) => ipcRenderer.invoke('backup:export', state),
  pickImages: () => ipcRenderer.invoke('attachment:pick'),
  captureScreen: () => ipcRenderer.invoke('attachment:screenshot'),
  deleteAttachments: (files) => ipcRenderer.invoke('attachment:delete', files),
  platform: process.platform,
  onCommand: (callback) => {
    const listener = (_event, command) => callback(command);
    ipcRenderer.on('command', listener);
    return () => ipcRenderer.removeListener('command', listener);
  },
  onPinChanged: (callback) => {
    const listener = (_event, value) => callback(Boolean(value));
    ipcRenderer.on('pin-changed', listener);
    return () => ipcRenderer.removeListener('pin-changed', listener);
  },
});
