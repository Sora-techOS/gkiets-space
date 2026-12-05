const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  onSpotifyUpdate: (callback) => {
    ipcRenderer.on('spotify-update', (_event, data) => callback(data));
  },
  sendMediaKey: (action) => {
    ipcRenderer.send('media-key', action);
  },
  showNotification: (payload) => {
    ipcRenderer.send('show-notification', payload);
  },
  openExternal: (url) => {
    ipcRenderer.send('open-external', url);
  },
  setMiniMode: (flag) => {
    ipcRenderer.send('set-mini-mode', Boolean(flag));
  }
});
