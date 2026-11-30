'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('trgvcDesktop', Object.freeze({
  isNativeDesktop: true,
  platform: process.platform,
  arch: process.arch,
  electronVersion: process.versions.electron || '',
  chromeVersion: process.versions.chrome || '',
  nodeVersion: process.versions.node || '',

  getDesktopInfo: () => ipcRenderer.invoke('trgvc:get-desktop-info'),

  saveFileDialog: (payload) => ipcRenderer.invoke('trgvc:save-file', payload),

  openMediaFilesDialog: () => ipcRenderer.invoke('trgvc:open-media-files'),

  getPathForFile: (file) => {
    try {
      if (webUtils && typeof webUtils.getPathForFile === 'function' && file) {
        return webUtils.getPathForFile(file) || '';
      }
    } catch {
      // Fallback for non-File objects
    }
    return '';
  },

  openExternal: (url) => ipcRenderer.invoke('trgvc:open-external', url),

  openAppFolder: (folderKey) => ipcRenderer.invoke('trgvc:open-app-folder', folderKey),

  openApiKeyManager: () => ipcRenderer.invoke('trgvc:configure-api-key'),

  windowControl: (action) => ipcRenderer.invoke('trgvc:window-control', action),

  setTitleBarTheme: (theme) => ipcRenderer.invoke('trgvc:set-titlebar-theme', theme),

  installGithubUpdate: (payload) => ipcRenderer.invoke('trgvc:install-github-update', payload),

  onWindowStateChange: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('trgvc:window-state', handler);
    return () => {
      ipcRenderer.removeListener('trgvc:window-state', handler);
    };
  },

  onOpenApiKeyModal: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = () => callback();
    ipcRenderer.on('trgvc:open-api-key-modal', handler);
    return () => {
      ipcRenderer.removeListener('trgvc:open-api-key-modal', handler);
    };
  },

  onOpenUpdateModal: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = () => callback();
    ipcRenderer.on('trgvc:open-update-modal', handler);
    return () => {
      ipcRenderer.removeListener('trgvc:open-update-modal', handler);
    };
  },

  onUpdateProgress: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('trgvc:update-progress', handler);
    return () => {
      ipcRenderer.removeListener('trgvc:update-progress', handler);
    };
  },
}));
