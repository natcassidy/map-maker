/* Small still pictures: the shot cards and My maps. Drawn one at a time, between other work, so they never hold up the map itself. */
const C = () => window.MapCore, jobs = new Map(), spare = {}; let running = false, held = false;

/* id: something that changes when the picture would. The same id is not drawn twice */
export function picture(canvas, id, shots, t, look, borders, small) { if (!canvas || canvas.dataset.id === id) return; jobs.set(canvas, { id, shots, t, look, borders, small }); run(); }
export function hold(on) { held = on; if (!on) run(); } /* while something is playing */

async function run() {
  if (running) return; running = true;
  try {
    while (jobs.size && !held) {
      const [canvas, j] = jobs.entries().next().value; jobs.delete(canvas); if (!canvas.isConnected || canvas.dataset.id === j.id) continue;
      const w = canvas.width, h = canvas.height, own = spare[w + 'x' + h] || (spare[w + 'x' + h] = Object.assign(document.createElement('canvas'), { width: w, height: h })), f = C().frame(j.shots, j.t, j.look, { small: !!j.small, borders: j.borders });
      await C().ready(own, f); await new Promise((r) => setTimeout(r, 0)); if (jobs.has(canvas) || !canvas.isConnected) continue; /* it changed again meanwhile */
      if (C().render(own, f)) { canvas.getContext('2d').drawImage(own, 0, 0); canvas.dataset.id = j.id; }
    }
  } finally { running = false; }
}
