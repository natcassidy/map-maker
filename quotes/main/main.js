/* Starts the app: one window, the menus, and the link between the screens and the files on this computer. Saving and making videos are done by the same code as in the map app. */
import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeImage, net, protocol, session, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Maps, trouble } from '../../app/main/maps.js';
import { Video } from '../../app/main/video.js';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), DIST = path.join(APP, 'dist'); /* this file is built into dist/ */
const ENGINE = app.isPackaged ? path.join(process.resourcesPath, 'engine') : path.join(APP, '..', 'engine');
const FFMPEG = app.isPackaged ? path.join(process.resourcesPath, 'ffmpeg') : path.join(APP, '..', 'app', 'node_modules', 'ffmpeg-static', 'ffmpeg');

/* Where things are kept. EXCERPT_HOME moves everything into one folder, for tests. */
const test = process.env.EXCERPT_HOME;
app.setName('Excerpt');
app.setPath('userData', test ? path.join(test, 'Excerpt') : path.join(app.getPath('appData'), 'Excerpt'));
const movies = () => { if (!test) return app.getPath('videos'); const d = path.join(test, 'Movies'); fs.mkdirSync(d, { recursive: true }); return d; };
const PAGES = path.join(app.getPath('userData'), 'Pages');

if (process.platform === 'linux') { app.commandLine.appendSwitch('use-angle', 'swiftshader'); app.commandLine.appendSwitch('enable-unsafe-swiftshader'); app.commandLine.appendSwitch('disable-accelerated-2d-canvas'); } /* only for tests: the build machine has no graphics chip */
app.commandLine.appendSwitch('enable-features', 'SharedArrayBuffer'); /* lets the outline finder use several cores */
app.commandLine.appendSwitch('disable-renderer-backgrounding'); /* a video goes on at full speed while you work in another app */

if (!app.requestSingleInstanceLock()) app.quit(); /* two copies would write over each other's clips */
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

/* Everything is served from inside the app at map://app/... Nothing is ever fetched from the internet. */
protocol.registerSchemesAsPrivileged([{ scheme: 'map', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
const ROOTS = { '/engine/': ENGINE, '/quotes/': path.join(APP, 'engine'), '/ui/': path.join(DIST, 'ui'), '/video/': path.join(DIST, 'video'), '/fonts/': path.join(DIST, 'fonts'), '/lib/': path.join(DIST, 'lib'), '/example/': path.join(DIST, 'example'), '/pages/': PAGES };
async function serve(request) {
  const url = new URL(request.url), at = Object.keys(ROOTS).find((k) => url.pathname.startsWith(k)); if (!at) return new Response('', { status: 404 });
  const file = path.normalize(path.join(ROOTS[at], decodeURIComponent(url.pathname.slice(at.length)))); if (!file.startsWith(ROOTS[at] + path.sep) || !fs.existsSync(file)) return new Response('', { status: 404 });
  return net.fetch(pathToFileURL(file).href);
}
const OURS = /^(map|data|blob|file|devtools|chrome-extension):/;

let win = null, clips, video, leaving = false, asked = false;
const tell = (channel, value) => { if (win && !win.isDestroyed()) win.webContents.send(channel, value); };

function open() {
  win = new BrowserWindow({ title: 'Excerpt', width: 1440, height: 900, minWidth: 1080, minHeight: 700, show: false, backgroundColor: '#D3E2E7', webPreferences: { preload: path.join(DIST, 'preload.cjs'), contextIsolation: true, sandbox: true, spellcheck: false } });
  win.once('ready-to-show', () => win.show()); win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.on('close', (e) => { if (!leaving) { e.preventDefault(); leave(); } }); win.on('closed', () => { win = null; }); win.loadURL('map://app/ui/index.html');
}

/* The Mac reads kinds of picture a browser cannot, such as photos from an iPhone (HEIC) and TIFF. It would also draw a preview of a letter or a song, so look at what the file really is. */
function photo(file) {
  const b = Buffer.alloc(12), f = fs.openSync(file, 'r'); try { fs.readSync(f, b, 0, 12, 0); } finally { fs.closeSync(f); }
  return (b.toString('latin1', 4, 8) === 'ftyp' && /^(hei|hev|mif1|msf1|avif|crx)/.test(b.toString('latin1', 8, 12))) || ['49492a00', '4d4d002a', '38425053'].includes(b.toString('hex', 0, 4));
}

/* Every way out of the app comes through here: the last change is on disk before the window closes. */
async function leave() {
  if (asked) return; asked = true;
  if (video && video.busy && dialog.showMessageBoxSync(win, { type: 'question', message: 'A video is still being made.', detail: 'If you quit now, that video is thrown away. Your clips are safe.', buttons: ['Keep making it', 'Quit anyway'], defaultId: 0, cancelId: 0 }) === 0) { asked = false; return; }
  const late = () => new Promise((r) => { setTimeout(r, win ? 3000 : 0); }), saved = new Promise((r) => { ipcMain.once('left', (_, wrong) => r(wrong)); tell('leave'); }), wrong = await Promise.race([saved, late()]); await Promise.race([clips.queue, late()]);
  if (wrong && win && dialog.showMessageBoxSync(win, { type: 'warning', message: 'Your last change is not saved.', detail: wrong + ' If you quit now, that change is lost.', buttons: ['Go back', 'Quit anyway'], defaultId: 0, cancelId: 0 }) === 0) { asked = false; return; }
  leaving = true; video.stop(); app.quit();
}

/* What was copied: a file from the Finder, a screenshot, or words */
function copied() {
  const url = process.platform === 'darwin' ? clipboard.read('public.file-url') : '';
  if (url) { try { const f = fileURLToPath(url); return { name: path.basename(f), bytes: fs.readFileSync(f), path: f }; } catch { /* not a file after all */ } }
  const text = clipboard.readText().trim(), im = clipboard.readImage(); if (!im.isEmpty()) return { name: 'Screenshot.png', bytes: im.toPNG() }; return text ? { text } : null;
}

function menu() {
  const mac = process.platform === 'darwin', step = (n) => () => tell('menu', n);
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [{ label: 'Open a page…', accelerator: 'CmdOrCtrl+O', click: step('open') }, { label: 'My clips', accelerator: 'CmdOrCtrl+Shift+M', click: step('home') }, { label: 'Show my clip files', click: () => shell.openPath(clips.folder) }, { type: 'separator' }, mac ? { role: 'close' } : { role: 'quit' }] },
    { label: 'Edit', submenu: [{ label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: step('undo') }, { label: 'Redo', accelerator: 'Shift+CmdOrCtrl+Z', click: step('redo') }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { label: 'Paste', accelerator: 'CmdOrCtrl+V', click: step('paste') }, { role: 'selectAll' }] },
    { label: 'View', submenu: [{ role: 'togglefullscreen' }, ...(app.isPackaged ? [] : [{ role: 'reload' }, { role: 'toggleDevTools' }])] },
    { role: 'windowMenu' },
    { role: 'help', submenu: [{ label: 'Licences', click: () => shell.openPath(app.isPackaged ? path.join(process.resourcesPath, 'licences') : path.join(APP, 'licences')) }] },
  ]));
}

app.whenReady().then(() => {
  protocol.handle('map', serve); session.defaultSession.webRequest.onBeforeRequest((d, go) => go({ cancel: !OURS.test(d.url) })); session.defaultSession.setSpellCheckerEnabled(false); session.defaultSession.setPermissionRequestHandler((_, __, answer) => answer(false));

  clips = new Maps(path.join(app.getPath('userData'), 'Clips'), 1); fs.mkdirSync(PAGES, { recursive: true });
  video = new Video({ scratch: path.join(app.getPath('userData'), 'Unfinished videos'), record: path.join(app.getPath('userData'), 'Videos.json'), movies, ffmpeg: FFMPEG, room: { map: .25, clear: 2 } /* film grain takes a lot of room */, onChange: (job) => { tell('video', job); if (win) win.setProgressBar(job.state === 'making' ? job.done : -1); } });

  ipcMain.handle('clips:list', () => clips.list());
  ipcMain.handle('clips:save', (_, clip) => clips.save(clip));
  ipcMain.on('clips:save-now', (e, clip) => { e.returnValue = clips.saveNow(clip); });
  ipcMain.handle('clips:bin', (_, id) => clips.bin(id, (f) => (test ? fs.promises.rm(f) : shell.trashItem(f))));
  /* A page is a picture and, beside it, where its words are. Several clips may use the same one, so it is never deleted with a clip. */
  const SRC = /^page-[a-z0-9-]+\.(png|jpg)$/;
  ipcMain.handle('page:save', async (_, { bytes, ext }) => { const src = `page-${new Date().toISOString().slice(0, 10)}-${Math.random().toString(36).slice(2, 10)}.${ext === 'jpg' ? 'jpg' : 'png'}`, to = path.join(PAGES, src); try { await fs.promises.writeFile(to + '.new', Buffer.from(bytes)); await fs.promises.rename(to + '.new', to); return { src }; } catch (e) { fs.rmSync(to + '.new', { force: true }); return { wrong: trouble(e) }; } });
  ipcMain.handle('page:words', async (_, src) => { if (!SRC.test(src)) return null; try { return JSON.parse(await fs.promises.readFile(path.join(PAGES, src + '.json'), 'utf8')); } catch { return null; } });
  ipcMain.handle('page:keep-words', async (_, { src, words }) => { if (!SRC.test(src)) return ''; const to = path.join(PAGES, src + '.json'); try { await fs.promises.writeFile(to + '.new', JSON.stringify(words)); await fs.promises.rename(to + '.new', to); return ''; } catch (e) { return trouble(e); } }); /* words that could not be kept are read again next time */
  ipcMain.handle('copied', () => copied());
  ipcMain.on('paste', () => { if (win) win.webContents.paste(); });
  ipcMain.handle('picture:read', async (_, file) => { if (!photo(file)) throw new Error('not a picture'); return (await nativeImage.createThumbnailFromPath(file, { width: 4000, height: 4000 })).toDataURL(); });
  ipcMain.handle('video:make', (_, order) => video.make(order));
  ipcMain.handle('video:cancel', () => video.cancel());
  ipcMain.handle('video:job', () => video.job);
  ipcMain.handle('video:names', (_, o) => video.names(o));
  ipcMain.handle('video:show', () => { const f = video.job.file; if (f && fs.existsSync(f)) shell.showItemInFolder(f); else shell.openPath(movies()); });
  menu(); open();
});
app.on('activate', () => { if (!win && app.isReady()) open(); });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', (e) => { if (!leaving && clips) { e.preventDefault(); leave(); } });
