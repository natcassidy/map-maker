/* Used by both apps: a clip about a page (quotes/) is kept in the same way as a map.
   Each map is one file, `<id>.json`. The version before the last change is kept beside it as `<id>.previous.json`.
   A file is written in full under another name and then swapped in, so a crash can never leave half a map. */
import fs from 'node:fs';
import path from 'node:path';

const ID = /^[a-z0-9-]{4,60}$/i;

export class Maps {
  constructor(folder, format = 4) { this.folder = folder; this.format = format; this.fresh = !fs.existsSync(folder); this.queue = Promise.resolve(); this.turn = {}; fs.mkdirSync(folder, { recursive: true }); }
  file(id, kind = '') { if (!ID.test(id)) throw new Error('Not a map: ' + id); return path.join(this.folder, id + kind + '.json'); }

  read(id) { /* the map, or the version before it if the file is damaged */
    for (const kind of ['', '.previous']) {
      try { const m = JSON.parse(fs.readFileSync(this.file(id, kind), 'utf8')); if (Array.isArray(m.shots) && m.shots.length) return { ...m, id }; } catch { /* try the older one */ }
    }
    return null;
  }

  /* `first` is true the very first time the app runs, when the examples are put in */
  list() {
    const first = this.fresh; this.fresh = false; const ids = new Set(fs.readdirSync(this.folder).filter((f) => f.endsWith('.json')).map((f) => f.replace(/(\.previous)?\.json$/, '')).filter((id) => ID.test(id)));
    return { first, maps: [...ids].map((id) => this.read(id)).filter(Boolean).sort((a, b) => String(b.changed).localeCompare(String(a.changed))) };
  }

  text({ id, name, look, borders, shots, example, changed }) { return JSON.stringify({ format: this.format, id, name, look, borders, example, changed: changed || new Date().toISOString(), shots }); }

  save(map) { /* one at a time, in order. Answers '' or what went wrong, in plain words */
    const n = this.next(map.id), job = this.queue.then(() => this.write(map, n)); this.queue = job.catch(() => {}); return job.then(() => '', trouble);
  }
  next(id) { return (this.turn[id] = (this.turn[id] || 0) + 1); }
  async write(map, n) {
    if (n < this.turn[map.id]) return; /* a newer one is already waiting, or was written as the window closed */
    const to = this.file(map.id), next = to + '.new', f = await fs.promises.open(next, 'w');
    try { await f.writeFile(this.text(map)); await f.sync(); } catch (e) { fs.rmSync(next, { force: true }); throw e; } finally { await f.close(); }
    if (n < this.turn[map.id]) { fs.rmSync(next, { force: true }); return; }
    this.keepPrevious(map.id); fs.renameSync(next, to);
  }
  saveNow(map) { /* used as the window closes, when there is no time to wait */
    try { const to = this.file(map.id); this.next(map.id); fs.writeFileSync(to + '.now', this.text(map)); this.keepPrevious(map.id); fs.renameSync(to + '.now', to); return ''; } catch (e) { return trouble(e); }
  }
  keepPrevious(id) {
    const now = this.file(id), old = this.file(id, '.previous'); let ok = false;
    try { JSON.parse(fs.readFileSync(now, 'utf8')); ok = true; } catch { /* nothing there yet, or damaged: then the older version is the one worth keeping */ }
    if (ok) { fs.copyFileSync(now, old + '.new'); fs.renameSync(old + '.new', old); }
  }

  async bin(id, throwAway) { await this.queue; const f = this.file(id); if (fs.existsSync(f)) await throwAway(f); fs.rmSync(this.file(id, '.previous'), { force: true }); }
}

export function trouble(e) {
  if (e && e.code === 'ENOSPC') return 'Your disk is full.';
  if (e && (e.code === 'EACCES' || e.code === 'EPERM' || e.code === 'EROFS')) return 'This computer did not allow the file to be written.';
  return 'Something went wrong with the file' + (e && e.code ? ' (' + e.code + ')' : '') + '.';
}
