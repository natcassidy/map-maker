/* The hidden windows that make a video. Several of them draw frames; one collects the frames in order and pipes them to ffmpeg.
   Same picture and same settings as tools/export.py: keep the two alike. */
const { ipcRenderer } = require('electron'), { spawn } = require('child_process'), os = require('os');
const say = (m) => ipcRenderer.send('video:step', m), gently = (pid) => { try { os.setPriority(pid, 10); } catch { /* then the rest of the computer waits a little more */ } }, pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const attempt = (f) => async (...a) => { try { await f(...a); } catch (e) { console.error(e); say({ error: e.plain || 'Something went wrong while drawing the video.' }); } };

/* Pictures are worked out by the processor, not the graphics chip. That keeps the app itself smooth meanwhile, lets several windows share the work, and gives the same video on every computer. */
const plainContext = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (kind, o) { return plainContext.call(this, kind, kind === '2d' ? { ...o, willReadFrequently: true } : o); };

const MP4 = (fps) => ['-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '15', '-profile:v', 'high', '-g', String(fps), '-bf', '2', '-movflags', '+faststart'];
const MOV = () => ['-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuva444p10le', '-c:v', 'prores_ks', '-profile:v', '4444', '-vendor', 'apl0', '-alpha_bits', '16']; /* see-through. The colours are not mixed with black at the edges ("straight" alpha) */
const TAGS = (fps) => ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-video_track_timescale', String(fps * 1000)];

/* The tilt is done by the graphics chip, which can go missing for a moment, for example when the computer wakes up. Then the picture comes out empty. A finished map has no see-through pixels, so that is easy to notice. */
const whole = (px, clear) => { const g = window.MapCore.chip(); if (g && g.isContextLost()) return false; if (clear) return true; const n = px.length / 4; for (let i = 0; i < 64; i++) if (px[Math.floor((i + .5) / 64 * n) * 4 + 3] !== 255) return false; return true; };

ipcRenderer.on('video:draw', attempt(async (e, { shots, look, borders, clear, w, h, fps }) => {
  gently(process.pid); const C = window.MapCore, port = e.ports[0]; await C.load('/engine/data'); if (shots.some((s) => s.marks.some((m) => (m.keys || []).some((k) => !C.places[k])))) await C.loadStates('/engine/data');
  await C.fonts(shots); const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const ctx = cv.getContext('2d');
  port.onmessage = attempt(async ({ data: i }) => {
    const f = C.frame(shots, i / fps, look, { exact: true, clear, borders }); await C.ready(cv, f); let px;
    for (let go = 1; ; go++) { if (!C.render(cv, f)) throw new Error('nothing drawn'); px = ctx.getImageData(0, 0, w, h).data; if (whole(px, clear)) break; if (go > 40) throw new Error('the picture stays empty'); await pause(250); }
    port.postMessage({ i, px: px.buffer }, [px.buffer]);
  });
  port.postMessage({ hello: true });
}));

ipcRenderer.on('video:collect', attempt(async (e, { clear, w, h, fps, frames, out, ffmpeg }) => {
  const ports = [...e.ports], ahead = ports.length * 2 + 1, done = new Map(), idle = []; let next = 0, written = 0, words = '', told = 0, busy = 0, last = 0;
  const ff = spawn(ffmpeg, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', w + 'x' + h, '-framerate', String(fps), '-i', 'pipe:0', ...(clear ? MOV() : MP4(fps)), ...TAGS(fps), out], { stdio: ['pipe', 'ignore', 'pipe'] });
  gently(ff.pid); say({ pid: ff.pid }); ff.stderr.on('data', (b) => { words = (words + b).slice(-2000); }); ff.stdin.on('error', () => {});
  const plainly = (m, plain) => Object.assign(new Error(m), { plain }), ended = new Promise((r) => { ff.on('error', () => r(-1)); ff.on('close', r); }), wrong = () => { console.error(words); return plainly('ffmpeg stopped', /No space left/i.test(words) ? 'Your disk is full. Make some room, then try again.' : 'Something stopped it half way. Try again.'); };
  const hand = () => { while (idle.length && next < frames && next - written < ahead) idle.shift().postMessage(next++); }; /* never so far ahead that frames fill the memory */
  let wake; const news = () => { if (wake) wake(); }; ended.then(news); let over = false; ended.then(() => { over = true; news(); });
  /* If nothing happens for two minutes, say so, instead of a bar that never moves. Counted in small steps, so a computer that slept for hours is not "stuck". */
  let quiet = 0, stuck = false; setInterval(() => { if (last && ++quiet > 24) { stuck = true; news(); } }, 5000); const moved = () => { const now = performance.now(), gap = last ? now - last : 0, usual = written > 1 ? busy / (written - 1) : gap; busy += gap > Math.max(3000, usual * 6) ? usual : gap; last = now; quiet = 0; }; /* a sleep counts as one ordinary frame, or the time left would jump */
  ports.forEach((p) => { p.onmessage = ({ data }) => { if (data.hello) last = last || performance.now(); else done.set(data.i, data.px); idle.push(p); hand(); news(); }; });
  const check = () => { if (over) throw wrong(); if (stuck) throw plainly('stuck', 'It got stuck half way. Try again.'); };
  while (written < frames) {
    check(); if (!done.has(written)) { await new Promise((r) => { wake = r; }); wake = null; continue; }
    const px = done.get(written); done.delete(written); if (!ff.stdin.write(Buffer.from(px))) { let dry = false; ff.stdin.once('drain', () => { dry = true; news(); }); while (!dry) { check(); await new Promise((r) => { wake = r; }); wake = null; } }
    written++; moved(); hand(); const now = performance.now(), part = written / frames; if (now - told > 200 || written === frames) { told = now; say({ done: part, left: busy > 3000 ? busy / 1000 * (1 - part) / part : null }); }
  }
  ff.stdin.end(); if (await ended) throw wrong(); say({ finished: true });
}));
