/* The only things the screens may ask the computer to do. */
const { contextBridge, ipcRenderer } = require('electron');
const on = (channel) => (f) => { const g = (_, v) => f(v); ipcRenderer.on(channel, g); return () => ipcRenderer.removeListener(channel, g); };
contextBridge.exposeInMainWorld('computer', {
  maps: { list: () => ipcRenderer.invoke('maps:list'), save: (map) => ipcRenderer.invoke('maps:save', map), saveNow: (map) => ipcRenderer.sendSync('maps:save-now', map), bin: (id) => ipcRenderer.invoke('maps:bin', id) },
  video: { make: (order) => ipcRenderer.invoke('video:make', order), cancel: () => ipcRenderer.invoke('video:cancel'), job: () => ipcRenderer.invoke('video:job'), onChange: on('video') },
  onMenu: on('menu'), onLeave: (f) => on('leave')(async () => { try { await f(); } finally { ipcRenderer.send('left'); } }),
});
