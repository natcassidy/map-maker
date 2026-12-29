/* Asks cut-worker.js things, one at a time. It is started when first needed, and put away again a while after the last question: the models take a lot of memory. */
let worker = null, n = 0, rest = 0; const asked = new Map();
const stop = (why) => { if (worker) worker.terminate(); worker = null; asked.forEach((a) => a.no(new Error(why))); asked.clear(); };
export function ask(what, o = {}, give = []) {
  clearTimeout(rest); if (!worker) { worker = new Worker('/lib/cut/worker.js', { type: 'module' }); worker.onmessage = ({ data: { id, r, wrong } }) => { const a = asked.get(id); asked.delete(id); if (!asked.size) rest = setTimeout(() => stop('resting'), 180000); if (a) { if (wrong) a.no(new Error(wrong)); else a.yes(r); } }; worker.onerror = (e) => { e.preventDefault(); stop(e.message || 'the outline finder stopped'); }; }
  return new Promise((yes, no) => { const id = ++n; asked.set(id, { yes, no }); worker.postMessage({ id, what, ...o }, give); });
}
export const warm = () => { ask('warm').catch(() => {}); }; /* while the maker is still choosing a photo */
