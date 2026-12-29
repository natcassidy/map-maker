/* The only things the screens may ask the computer to do. */
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const ask = (channel) => (v) => ipcRenderer.invoke(channel, v), on = (channel) => (f) => { const g = (_, v) => f(v); ipcRenderer.on(channel, g); return () => ipcRenderer.removeListener(channel, g); };
contextBridge.exposeInMainWorld('computer', {
  clips: { list: ask('clips:list'), save: ask('clips:save'), saveNow: (clip) => ipcRenderer.sendSync('clips:save-now', clip), bin: ask('clips:bin') },
  page: { save: ask('page:save'), words: ask('page:words'), keepWords: ask('page:keep-words') },
  copied: ask('copied'), paste: () => ipcRenderer.send('paste'),
  picture: (file) => ipcRenderer.invoke('picture:read', typeof file === 'string' ? file : webUtils.getPathForFile(file)),
  video: { make: ask('video:make'), cancel: ask('video:cancel'), job: ask('video:job'), names: ask('video:names'), show: ask('video:show'), onChange: on('video') },
  onMenu: on('menu'), onLeave: (f) => on('leave')(async () => { let wrong = ''; try { wrong = await f(); } finally { ipcRenderer.send('left', wrong || ''); } }), /* f answers '' or what could not be saved */
});
