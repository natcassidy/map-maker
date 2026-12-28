/* Make video. Hidden windows draw the clip frame by frame and hand it to ffmpeg (see video/draw.js), so the app stays usable.
   The file is made in a private folder and moved to Movies only when it is finished. */
import { BrowserWindow, ipcMain, MessageChannelMain, powerSaveBlocker } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { trouble } from './maps.js';

const SIZES = { HD: [1920, 1080], '4K': [3840, 2160] }, SPARE = 2;

export class Video {
  constructor(o) {
    Object.assign(this, o); this.wins = []; this.job = { state: 'idle' }; fs.rmSync(this.scratch, { recursive: true, force: true }); /* whatever a crash left behind */
    ipcMain.on('video:step', (e, m) => { if (this.busy && this.wins.some((w) => !w.isDestroyed() && w.webContents === e.sender)) this.step(m); });
  }
  get busy() { return this.job.state === 'making'; }
  set(job) { this.job = job; this.onChange(job); }

  /* order: { map: { id, name, look, shots }, size: 'HD' | '4K', fps: 24 | 25 | 30 } */
  async make({ map, size, fps }) {
    if (this.busy) return this.job; const n = (this.n = (this.n || 0) + 1), [w, h] = SIZES[size] || SIZES.HD; fps = [24, 25, 30].includes(+fps) ? +fps : 24;
    const name = fileName(map.name), secs = map.shots.reduce((a, s) => a + s.secs, 0) + SPARE; this.goal = { name, map: map.id };
    this.set({ state: 'making', done: 0, name: name + '.mp4', map: map.id, size, fps, secs });
    this.awake = powerSaveBlocker.start('prevent-app-suspension');
    try {
      fs.mkdirSync(this.scratch, { recursive: true }); this.part = path.join(this.scratch, `video-${process.pid}-${n}.mp4`);
      const many = hands(w), wins = (this.wins = Array.from({ length: many + 1 }, () => this.hidden())), ports = []; await Promise.all(wins.map((x) => x.loadURL('map://app/video/index.html'))); if (this.wins !== wins) return this.job; /* cancelled meanwhile */
      const o = { shots: map.shots, look: map.look, w, h, fps, frames: Math.round(secs * fps), out: this.part, ffmpeg: this.ffmpeg };
      wins.slice(1).forEach((x) => { const { port1, port2 } = new MessageChannelMain(); ports.push(port1); x.webContents.postMessage('video:draw', o, [port2]); }); wins[0].webContents.postMessage('video:collect', o, ports);
    } catch (e) { if (this.n === n && this.busy) this.fail(trouble(e)); }
    return this.job;
  }

  hidden() {
    const w = new BrowserWindow({ show: false, width: 400, height: 300, webPreferences: { nodeIntegration: true, contextIsolation: false, sandbox: false, backgroundThrottling: false, spellcheck: false } });
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', (e) => e.preventDefault()); w.webContents.on('render-process-gone', () => { if (this.wins.includes(w)) this.fail('The part of the app that draws the video stopped.'); }); return w;
  }

  step(m) {
    if (m.pid) this.pid = m.pid;
    if (m.done !== undefined) { this.set({ ...this.job, done: m.done, left: m.left }); }
    if (m.error) this.fail(m.error);
    if (m.finished) {
      try { const to = this.place(this.goal.name); this.pid = null; this.close(); this.set({ ...this.job, state: 'done', done: 1, name: path.basename(to) }); } catch (e) { this.fail(trouble(e)); }
    }
  }
  place(name) { /* never writes over a video that is already there: "Suez.mp4", "Suez 2.mp4", "Suez 3.mp4" */
    const dir = this.movies(); let i = 1, to; do { to = path.join(dir, name + (i > 1 ? ' ' + i : '') + '.mp4'); i++; } while (fs.existsSync(to));
    try { fs.renameSync(this.part, to); } catch (e) { if (e.code !== 'EXDEV') throw e; const half = path.join(dir, '.' + path.basename(to) + '.part'); try { fs.copyFileSync(this.part, half); fs.renameSync(half, to); } finally { fs.rmSync(half, { force: true }); } } /* Movies is on another disk */
    return to;
  }
  cancel() { if (this.busy) { this.stop(); this.set({ state: 'idle' }); } return this.job; }
  fail(why) { this.stop(); this.set({ ...this.job, state: 'failed', why }); }
  stop() { if (this.pid) { try { process.kill(this.pid, 'SIGKILL'); } catch { /* already gone */ } } this.pid = null; this.close(); }
  close() {
    const wins = this.wins; this.wins = []; wins.forEach((w) => { if (!w.isDestroyed()) w.destroy(); }); if (this.awake !== undefined) powerSaveBlocker.stop(this.awake); this.awake = undefined;
    if (this.part) fs.rmSync(this.part, { force: true, maxRetries: 5 }); this.part = null;
  }
}

/* How many windows draw at once. They run at low priority, so the app stays smooth. Each needs about 1.3 GB of memory for 4K and a third of that for HD. */
function hands(w) { const cores = os.cpus().length, memory = Math.floor(os.totalmem() / (w > 2000 ? 3e9 : 1e9)); return Math.max(1, Math.min(5, cores < 8 ? cores - 1 : cores - 3, memory)); }

export function fileName(s) { return String(s || '').replace(/[\u0000-\u001f/\\:*?"<>|]+/g, '-').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '').slice(0, 80).trim() || 'My map'; }
