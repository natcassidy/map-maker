/* Starts the app: one window, the menus, and the link between the screens and the files on this computer. */
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, protocol, session, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Maps } from './maps.js';
import { Video } from './video.js';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = app.isPackaged ? path.join(process.resourcesPath, 'engine') : path.join(APP, '..', 'engine');
const FFMPEG = app.isPackaged ? path.join(process.resourcesPath, 'ffmpeg') : path.join(APP, 'node_modules', 'ffmpeg-static', 'ffmpeg');

/* Where things are kept. MERIDIAN_HOME moves everything into one folder, for tests. */
const test = process.env.MERIDIAN_HOME;
app.setName('Meridian');
app.setPath('userData', test ? path.join(test, 'Meridian') : path.join(app.getPath('appData'), 'Meridian'));
const movies = () => { if (!test) return app.getPath('videos'); const d = process.env.MERIDIAN_MOVIES || path.join(test, 'Movies'); fs.mkdirSync(d, { recursive: true }); return d; };

if (process.platform === 'linux') { app.commandLine.appendSwitch('use-angle', 'swiftshader'); app.commandLine.appendSwitch('enable-unsafe-swiftshader'); app.commandLine.appendSwitch('disable-accelerated-2d-canvas'); } /* only for tests: the build machine has no graphics chip */

app.commandLine.appendSwitch('disable-renderer-backgrounding'); /* a video goes on at full speed while you work in another app */

/* Two copies would write over each other's maps, so a second one just brings the first forward. */
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

/* Screens and map data are served from inside the app at map://app/... Nothing is ever fetched from the internet. */
protocol.registerSchemesAsPrivileged([{ scheme: 'map', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
const ROOTS = { '/engine/': ENGINE, '/ui/': path.join(APP, 'dist'), '/assets/': path.join(APP, 'assets'), '/video/': path.join(APP, 'video') };
async function serve(request) {
  const url = new URL(request.url), at = Object.keys(ROOTS).find((k) => url.pathname.startsWith(k));
  if (!at) return new Response('', { status: 404 });
  const file = path.normalize(path.join(ROOTS[at], decodeURIComponent(url.pathname.slice(at.length))));
  if (!file.startsWith(ROOTS[at] + path.sep) || !fs.existsSync(file)) return new Response('', { status: 404 });
  return net.fetch(pathToFileURL(file).href);
}
const OURS = /^(map|data|blob|file|devtools|chrome-extension):/;

let win = null, maps, video, leaving = false, asked = false;
const tell = (channel, value) => { if (win && !win.isDestroyed()) win.webContents.send(channel, value); };

function open() {
  win = new BrowserWindow({
    title: 'Meridian', width: 1440, height: 900, minWidth: 1080, minHeight: 700, show: false, backgroundColor: '#D3E2E7',
    webPreferences: { preload: path.join(APP, 'main', 'preload.cjs'), contextIsolation: true, sandbox: true, spellcheck: false },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.on('close', (e) => { if (!leaving) { e.preventDefault(); leave(); } });
  win.on('closed', () => { win = null; });
  win.loadURL('map://app/ui/index.html');
}

/* The Mac reads kinds of picture a browser cannot: photos from an iPhone (HEIC), TIFF, most camera files, Photoshop. It would also draw a preview of a letter or a song, so look at what the file really is. */
function photo(file) {
  const b = Buffer.alloc(12), f = fs.openSync(file, 'r'); try { fs.readSync(f, b, 0, 12, 0); } finally { fs.closeSync(f); }
  return (b.toString('latin1', 4, 8) === 'ftyp' && /^(hei|hev|mif1|msf1|avif|crx)/.test(b.toString('latin1', 8, 12))) || ['49492a00', '4d4d002a', '38425053'].includes(b.toString('hex', 0, 4));
}

/* A half-made video is lost if the app closes, so ask first. */
function mayLeave() {
  if (!video || !video.busy) return true;
  const n = dialog.showMessageBoxSync(win, { type: 'question', message: 'A video is still being made.', detail: 'If you quit now, that video is thrown away. Your maps are safe.', buttons: ['Keep making it', 'Quit anyway'], defaultId: 0, cancelId: 0 });
  return n === 1;
}

/* Every way out of the app comes through here: the last change is on disk before the window closes. */
async function leave() {
  if (asked) return; asked = true; if (!mayLeave()) { asked = false; return; }
  const saved = new Promise((r) => { ipcMain.once('left', (_, wrong) => r(wrong)); tell('leave'); }), wrong = await Promise.race([saved, new Promise((r) => { setTimeout(r, win ? 3000 : 0); })]); await Promise.race([maps.queue, new Promise((r) => { setTimeout(r, 3000); })]); /* a screen that hangs may not keep the app open */
  if (wrong && win && dialog.showMessageBoxSync(win, { type: 'warning', message: 'Your last change is not saved.', detail: wrong + ' If you quit now, that change is lost.', buttons: ['Go back', 'Quit anyway'], defaultId: 0, cancelId: 0 }) === 0) { asked = false; return; }
  leaving = true; video.stop(); app.quit();
}

function menu() {
  const mac = process.platform === 'darwin', step = (n) => () => tell('menu', n);
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [{ label: 'My maps', accelerator: 'CmdOrCtrl+Shift+M', click: step('home') }, { label: 'Show my map files', click: () => shell.openPath(maps.folder) }, { type: 'separator' }, mac ? { role: 'close' } : { role: 'quit' }] },
    { label: 'Edit', submenu: [{ label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: step('undo') }, { label: 'Redo', accelerator: 'Shift+CmdOrCtrl+Z', click: step('redo') }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'View', submenu: [{ role: 'togglefullscreen' }, ...(app.isPackaged ? [] : [{ role: 'reload' }, { role: 'toggleDevTools' }])] },
    { role: 'windowMenu' },
    { role: 'help', submenu: [{ label: 'Show me around', click: step('guide') }, { label: 'Licences', click: () => shell.openPath(app.isPackaged ? path.join(process.resourcesPath, 'licences') : path.join(APP, 'licences')) }] },
  ]));
}

app.whenReady().then(() => {
  protocol.handle('map', serve);
  session.defaultSession.webRequest.onBeforeRequest((d, go) => go({ cancel: !OURS.test(d.url) }));
  session.defaultSession.setSpellCheckerEnabled(false); /* or it fetches a dictionary */
  session.defaultSession.setPermissionRequestHandler((_, __, answer) => answer(false));

  maps = new Maps(path.join(app.getPath('userData'), 'Maps'));
  video = new Video({ scratch: path.join(app.getPath('userData'), 'Unfinished videos'), record: path.join(app.getPath('userData'), 'Videos.json'), movies, ffmpeg: FFMPEG, onChange: (job) => { tell('video', job); if (win) win.setProgressBar(job.state === 'making' ? job.done : -1); } });

  ipcMain.handle('maps:list', () => maps.list());
  ipcMain.handle('maps:save', (_, map) => maps.save(map));
  ipcMain.on('maps:save-now', (e, map) => { e.returnValue = maps.saveNow(map); });
  ipcMain.handle('maps:bin', (_, id) => maps.bin(id, (f) => (test ? fs.promises.rm(f) : shell.trashItem(f))));
  ipcMain.handle('video:make', (_, order) => video.make(order));
  ipcMain.handle('video:cancel', () => video.cancel());
  ipcMain.handle('video:job', () => video.job);
  ipcMain.handle('video:names', (_, o) => video.names(o));
  ipcMain.handle('video:show', () => { const f = video.job.file; if (f && fs.existsSync(f)) shell.showItemInFolder(f); else shell.openPath(movies()); });
  const seen = path.join(app.getPath('userData'), 'Seen.json'), read = () => { try { return JSON.parse(fs.readFileSync(seen, 'utf8')) || {}; } catch { return {}; } }; /* what the app has already explained. Not part of any map */
  ipcMain.handle('seen:read', read);
  ipcMain.handle('seen:keep', (_, o) => { try { fs.writeFileSync(seen, JSON.stringify({ ...read(), ...o })); } catch { /* then it explains itself once more */ } });
  ipcMain.handle('picture:read', async (_, file) => { if (!photo(file)) throw new Error('not a picture'); return (await nativeImage.createThumbnailFromPath(file, { width: 1024, height: 1024 })).toDataURL(); });
  menu(); open();
});
app.on('activate', () => { if (!win && app.isReady()) open(); });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', (e) => { if (!leaving && maps) { e.preventDefault(); leave(); } });
