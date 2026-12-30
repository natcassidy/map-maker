/* The only things the screens may ask the computer to do. */
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const on = (channel) => (f) => { const g = (_, v) => f(v); ipcRenderer.on(channel, g); return () => ipcRenderer.removeListener(channel, g); };
contextBridge.exposeInMainWorld('computer', {
  maps: { list: () => ipcRenderer.invoke('maps:list'), save: (map) => ipcRenderer.invoke('maps:save', map), saveNow: (map) => ipcRenderer.sendSync('maps:save-now', map), bin: (id) => ipcRenderer.invoke('maps:bin', id) },
  video: { make: (order) => ipcRenderer.invoke('video:make', order), cancel: () => ipcRenderer.invoke('video:cancel'), job: () => ipcRenderer.invoke('video:job'), names: (o) => ipcRenderer.invoke('video:names', o), show: () => ipcRenderer.invoke('video:show'), onChange: on('video') },
  seen: { read: () => ipcRenderer.invoke('seen:read'), keep: (o) => ipcRenderer.invoke('seen:keep', o) },
  picture: (file) => ipcRenderer.invoke('picture:read', webUtils.getPathForFile(file)),
  onMenu: on('menu'), onLeave: (f) => on('leave')(async () => { let wrong = ''; try { wrong = await f(); } finally { ipcRenderer.send('left', wrong || ''); } }), /* f answers '' or what could not be saved */
});
