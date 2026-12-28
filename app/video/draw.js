/* The hidden windows that make a video. Several of them draw frames; one collects the frames in order and pipes them to ffmpeg.
   Same picture and same settings as tools/export.py: keep the two alike. */
const { ipcRenderer } = require('electron'), { spawn } = require('child_process'), os = require('os');
const say = (m) => ipcRenderer.send('video:step', m), gently = (pid) => { try { os.setPriority(pid, 10); } catch { /* then the rest of the computer waits a little more */ } };
const attempt = (f) => async (...a) => { try { await f(...a); } catch (e) { console.error(e); say({ error: e.plain || 'Something went wrong while drawing the video.' }); } };

/* Pictures are worked out by the processor, not the graphics chip. That keeps the app itself smooth meanwhile, lets several windows share the work, and gives the same video on every computer. */
const plainContext = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (kind, o) { return plainContext.call(this, kind, kind === '2d' ? { ...o, willReadFrequently: true } : o); };

ipcRenderer.on('video:draw', attempt(async (e, { shots, look, w, h, fps }) => {
  gently(process.pid); const C = window.MapCore, port = e.ports[0]; await C.load('/engine/data'); if (shots.some((s) => s.marks.some((m) => (m.keys || []).some((k) => !C.places[k])))) await C.loadStates('/engine/data');
  await C.fonts(shots); const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const ctx = cv.getContext('2d');
  port.onmessage = attempt(async ({ data: i }) => {
    const f = C.frame(shots, i / fps, look, { exact: true }); await C.ready(cv, f); if (!C.render(cv, f)) throw new Error('nothing drawn');
    const px = ctx.getImageData(0, 0, w, h).data.buffer; port.postMessage({ i, px }, [px]);
  });
  port.postMessage({ hello: true });
}));

ipcRenderer.on('video:collect', attempt(async (e, { w, h, fps, frames, out, ffmpeg }) => {
  const ports = [...e.ports], ahead = ports.length * 2 + 1, done = new Map(), idle = []; let next = 0, written = 0, words = '', told = 0, t0 = 0;
  const ff = spawn(ffmpeg, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', w + 'x' + h, '-framerate', String(fps), '-i', 'pipe:0',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '15', '-profile:v', 'high', '-g', String(fps), '-bf', '2',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-video_track_timescale', String(fps * 1000), '-movflags', '+faststart', out], { stdio: ['pipe', 'ignore', 'pipe'] });
  gently(ff.pid); say({ pid: ff.pid }); ff.stderr.on('data', (b) => { words = (words + b).slice(-2000); }); ff.stdin.on('error', () => {});
  const ended = new Promise((r) => { ff.on('error', () => r(-1)); ff.on('close', r); }), wrong = () => { console.error(words); const x = new Error('ffmpeg stopped'); x.plain = /No space left/i.test(words) ? 'Your disk is full.' : 'Something stopped it half way. Try again.'; return x; };
  const hand = () => { while (idle.length && next < frames && next - written < ahead) idle.shift().postMessage(next++); }; /* never so far ahead that frames fill the memory */
  let wake; const news = () => { if (wake) wake(); }; ended.then(news); let over = false; ended.then(() => { over = true; news(); });
  ports.forEach((p) => { p.onmessage = ({ data }) => { if (data.hello) t0 = t0 || performance.now(); else done.set(data.i, data.px); idle.push(p); hand(); news(); }; });
  while (written < frames) {
    if (over) throw wrong(); if (!done.has(written)) { await new Promise((r) => { wake = r; }); wake = null; continue; }
    const px = done.get(written); done.delete(written); if (!ff.stdin.write(Buffer.from(px))) await Promise.race([new Promise((r) => ff.stdin.once('drain', r)), ended]); written++; hand();
    const now = performance.now(), part = written / frames; if (now - told > 200 || written === frames) { told = now; say({ done: part, left: now - t0 > 3000 ? (now - t0) / 1000 * (1 - part) / part : null }); }
  }
  ff.stdin.end(); if (await ended) throw wrong(); say({ finished: true });
}));
