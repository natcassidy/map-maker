/* Make video, for both apps. Hidden windows draw the clip frame by frame and hand it to ffmpeg (see video/draw.js), so the app stays usable.
   The file is made in a private folder and moved to Movies only when it is finished. */
import { BrowserWindow, ipcMain, MessageChannelMain, powerSaveBlocker } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { trouble } from './maps.js';

const SIZES = { HD: [1920, 1080], '4K': [3840, 2160] }, SPARE = 2;
const KINDS = { map: { ext: '.mp4', room: .07 }, clear: { ext: '.mov', room: .25 } }; /* room: bytes of disk for each pixel of each frame, on a busy map */

export class Video {
  /* o: { scratch, record, movies(), ffmpeg, onChange(job), room: the numbers of KINDS, if they are others } */
  constructor(o) {
    Object.assign(this, o); this.wins = []; this.job = { state: 'idle' }; this.tidy();
    try { this.made = JSON.parse(fs.readFileSync(this.record, 'utf8')); } catch { this.made = {}; } if (!this.made || typeof this.made !== 'object') this.made = {};
    ipcMain.on('video:step', (e, m) => { if (this.busy && this.wins.some((w) => !w.isDestroyed() && w.webContents === e.sender)) this.step(m); });
  }
  get busy() { return this.job.state === 'making'; }
  set(job) { this.job = job; this.onChange(job); }
  tidy() { /* whatever a crash left behind: half a video here, or half a copy on another disk */
    try { const half = fs.readFileSync(path.join(this.scratch, 'copying.txt'), 'utf8'); if (path.basename(half).startsWith('.meridian-')) fs.rmSync(half, { force: true }); } catch { /* nothing was being copied */ }
    fs.rmSync(this.scratch, { recursive: true, force: true });
  }

  /* ---- which file ---- */
  /* the last video of this kind made from this map, if it is still where it was put */
  old(id, kind) { const o = (this.made[id] || {})[kind]; return o && fs.existsSync(o.file) ? o : null; }
  free(name, ext) { const dir = this.movies(); let i = 1, to; do { to = path.join(dir, name + (i > 1 ? ' ' + i : '') + ext); i++; } while (fs.existsSync(to)); return to; } /* never writes over a video by itself: "Suez.mp4", "Suez 2.mp4", "Suez 3.mp4" */
  names({ id, name, kind }) { const o = this.old(id, kind); return { next: path.basename(this.free(fileName(name), KINDS[kind].ext)), old: o && { name: path.basename(o.file), size: o.size, fps: o.fps, secs: o.secs } }; }
  remember(id, kind, o) { this.made[id] = { ...this.made[id], [kind]: o }; try { fs.writeFileSync(this.record + '.new', JSON.stringify(this.made)); fs.renameSync(this.record + '.new', this.record); } catch { /* then "Replace the old file" is not offered next time */ } }

  /* order: { map: { id, name, look, borders, shots }, kind: 'map' | 'clear', size: 'HD' | '4K', fps: 24 | 25 | 30, replace } */
  async make({ map, kind, size, fps, replace }) {
    if (this.busy) return this.job; const n = (this.n = (this.n || 0) + 1); kind = KINDS[kind] ? kind : 'map'; size = SIZES[size] ? size : 'HD'; fps = [24, 25, 30].includes(+fps) ? +fps : 24;
    const [w, h] = SIZES[size], secs = Math.round((map.shots.reduce((a, s) => a + s.secs, 0) + SPARE) * 100) / 100, frames = Math.round(secs * fps), old = replace && this.old(map.id, kind), name = old ? path.basename(old.file) : fileName(map.name) + KINDS[kind].ext;
    this.goal = { name: fileName(map.name), kind, old: old && old.file }; this.set({ state: 'making', done: 0, name, map: map.id, kind, size, fps, secs, replaced: !!old });
    this.awake = powerSaveBlocker.start('prevent-app-suspension');
    try {
      fs.mkdirSync(this.scratch, { recursive: true }); fs.mkdirSync(this.movies(), { recursive: true }); const need = frames * w * h * ((this.room || {})[kind] || KINDS[kind].room), room = Math.min(...[this.scratch, this.movies()].map(left)); if (room < need) { this.fail(`There is not enough room on your disk. This video needs about ${bytes(need)}, and ${bytes(room)} is free.`); return this.job; }
      this.part = path.join(this.scratch, `video-${process.pid}-${n}${KINDS[kind].ext}`);
      const many = hands(w), wins = (this.wins = Array.from({ length: many + 1 }, () => this.hidden())), ports = []; await Promise.all(wins.map((x) => x.loadURL('map://app/video/index.html'))); if (this.wins !== wins) return this.job; /* cancelled meanwhile */
      const o = { shots: map.shots, look: map.look, borders: map.borders, clear: kind === 'clear', w, h, fps, frames, out: this.part, ffmpeg: this.ffmpeg };
      wins.slice(1).forEach((x) => { const { port1, port2 } = new MessageChannelMain(); ports.push(port1); x.webContents.postMessage('video:draw', o, [port2]); }); wins[0].webContents.postMessage('video:collect', o, ports);
    } catch (e) { if (this.n === n && this.busy) this.fail(trouble(e)); }
    return this.job;
  }

  hidden() {
    const w = new BrowserWindow({ show: false, width: 400, height: 300, webPreferences: { nodeIntegration: true, contextIsolation: false, sandbox: false, backgroundThrottling: false, spellcheck: false } });
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', (e) => e.preventDefault()); w.webContents.on('render-process-gone', () => { if (this.wins.includes(w)) this.fail('The part of the app that draws the video stopped. Try again.'); }); return w;
  }

  step(m) {
    if (m.pid) this.pid = m.pid;
    if (m.done !== undefined) this.set({ ...this.job, done: m.done, left: m.left });
    if (m.error) this.fail(m.error); else if (m.finished) this.finish();
  }
  async finish() {
    const n = this.n; this.pid = null;
    try {
      const to = await this.place(() => this.n === n && this.busy); if (!to) return; const { kind, map, size, fps, secs } = this.job; this.close(); this.remember(map, kind, { file: to, size, fps, secs });
      this.set({ ...this.job, state: 'done', done: 1, name: path.basename(to), file: to });
    } catch (e) { if (this.n === n && this.busy) this.fail(trouble(e)); }
  }
  async place(wanted) { /* puts the finished video where it belongs, in one move: there is never half a file there, and an old file stays until the new one takes its place */
    const { name, kind, old } = this.goal, to = () => (old && fs.existsSync(old) ? old : this.free(name, KINDS[kind].ext));
    try { const t = to(); fs.renameSync(this.part, t); return t; } catch (e) { if (e.code !== 'EXDEV') throw e; }
    const half = path.join(path.dirname(to()), `.meridian-${process.pid}-${this.n}.part`); fs.writeFileSync(path.join(this.scratch, 'copying.txt'), half); /* that folder is on another disk */
    try { await fs.promises.copyFile(this.part, half); if (!wanted()) return null; const t = to(); fs.renameSync(half, t); return t; } finally { fs.rmSync(half, { force: true }); fs.rmSync(path.join(this.scratch, 'copying.txt'), { force: true }); }
  }
  cancel() { if (this.busy) { this.stop(); this.set({ state: 'idle' }); } return this.job; }
  fail(why) { this.stop(); this.set({ ...this.job, state: 'failed', why }); }
  stop() { if (this.pid) { try { process.kill(this.pid, 'SIGKILL'); } catch { /* already gone */ } } this.pid = null; this.close(); }
  close() {
    const wins = this.wins; this.wins = []; wins.forEach((w) => { if (!w.isDestroyed()) w.destroy(); }); if (this.awake !== undefined) powerSaveBlocker.stop(this.awake); this.awake = undefined;
    if (this.part) fs.rmSync(this.part, { force: true, maxRetries: 5 }); this.part = null;
  }
}

const left = (dir) => { try { const s = fs.statfsSync(dir); return s.bavail * s.bsize; } catch { return Infinity; } }; /* bytes free on the disk this folder is on */
export const bytes = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1).replace('.0', '') + ' GB' : Math.max(1, Math.round(n / 1e6)) + ' MB');

/* How many windows draw at once. They run at low priority, so the app stays smooth. Each needs up to 2 GB of memory for a long 4K clip and a third of that for HD, and DaVinci Resolve may be open too: so 4 windows for 4K on a Mac with 16 GB, 2 on one with 8. */
function hands(w) { const cores = os.cpus().length, memory = Math.floor(os.totalmem() / (w > 2000 ? 3.6e9 : 1.2e9)); return Math.max(1, Math.min(5, cores < 8 ? cores - 1 : cores - 3, memory)); }

export function fileName(s) { return String(s || '').replace(/[\u0000-\u001f/\\:*?"<>|]+/g, '-').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '').slice(0, 80).trim() || 'My map'; }
