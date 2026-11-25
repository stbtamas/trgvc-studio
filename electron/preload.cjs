'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vexoraDesktop', Object.freeze({
  isNativeDesktop: true,
  platform: process.platform,
  arch: process.arch,
  electronVersion: process.versions.electron || '',
  chromeVersion: process.versions.chrome || '',
  nodeVersion: process.versions.node || '',

  getDesktopInfo: () => ipcRenderer.invoke('vexora:get-desktop-info'),

  saveFileDialog: (payload) => ipcRenderer.invoke('vexora:save-file', payload),

  openExternal: (url) => ipcRenderer.invoke('vexora:open-external', url),

  openAppFolder: (folderKey) => ipcRenderer.invoke('vexora:open-app-folder', folderKey),

  openApiKeyManager: () => ipcRenderer.invoke('vexora:configure-api-key'),

  windowControl: (action) => ipcRenderer.invoke('vexora:window-control', action),

  onWindowStateChange: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('vexora:window-state', handler);
    return () => {
      ipcRenderer.removeListener('vexora:window-state', handler);
    };
  },

  onOpenApiKeyModal: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = () => callback();
    ipcRenderer.on('vexora:open-api-key-modal', handler);
    return () => {
      ipcRenderer.removeListener('vexora:open-api-key-modal', handler);
    };
  },
}));
