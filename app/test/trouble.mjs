/* What can go wrong while a video is made: no room on the disk, a disk that fills up half way, a computer that goes to sleep, a graphics chip that goes missing. */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { checker, newHome, open, wait } from './open.mjs';
const ok = checker('trouble'), ffmpeg = createRequire(import.meta.url)('ffmpeg-static'), mac = process.platform === 'darwin', ls = (d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((f) => !/^\.(Trashes|fseventsd|Spotlight|DS_Store)/.test(f)).sort() : []);

/* a small disk of our own, as a folder */
function disk(mb) {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-disk-')), image = at + '.dmg';
  try { if (mac) { execFileSync('hdiutil', ['create', '-size', mb + 'm', '-fs', 'HFS+', '-volname', 'Small', image], { stdio: 'ignore' }); execFileSync('hdiutil', ['attach', image, '-mountpoint', at, '-nobrowse'], { stdio: 'ignore' }); } else execFileSync('mount', ['-t', 'tmpfs', '-o', `size=${mb}m`, 'tmpfs', at], { stdio: 'ignore' }); } catch { fs.rmSync(at, { recursive: true, force: true }); fs.rmSync(image, { force: true }); return null; }
  return { at, away() { spawnSync(...(mac ? ['hdiutil', ['detach', at, '-force']] : ['umount', ['-l', at]]), { stdio: 'ignore' }); fs.rmSync(image, { force: true }); try { fs.rmdirSync(at); } catch { /* already gone */ } } };
}
const free = (d) => { const s = fs.statfsSync(d); return s.bavail * s.bsize; }, fill = (d, keep) => { const f = fs.openSync(path.join(d, 'filler'), 'a'); for (const n of [262144, 4096, 256]) { const one = Buffer.alloc(n, 1); try { for (let i = 0; i < 4000; i++) { if (keep && free(d) <= keep) break; fs.writeSync(f, one); fs.fsyncSync(f); } } catch { /* full: go on with smaller pieces */ } } fs.closeSync(f); };
const job = (T) => T.page.evaluate(() => home.state.job), ends = async (T, ms = 240000) => { const t0 = Date.now(); let j; do { await wait(120); j = await job(T); } while (j.state === 'making' && Date.now() - t0 < ms); return j; };
const short = async (T, name, secs) => { await T.page.click('[aria-label="Open Suez shortcut"]'); await T.until('S'); await T.page.evaluate(([n, s]) => app.setState((o) => ({ name: n, shots: o.shots.slice(-1).map((x) => ({ ...x, secs: s })), sel: 0, mark: null })), [name, secs]); await T.page.click('.bar >> text=Make video'); await wait(150); }, go = (T) => T.page.locator('.sheet .big').click();
const moving = (T, part = .1) => T.until(`home.state.job.state==="making"&&home.state.job.done>${part}`, 60000);

/* ---- sleep, and a graphics chip that goes missing: the video must come out exactly as if nothing had happened ---- */
async function calm() {
  const home = newHome(), movies = path.join(home, 'Movies'), T = await open(home), pictures = (f) => spawnSync(ffmpeg, ['-v', 'error', '-i', path.join(movies, f), '-map', '0:v', '-f', 'framemd5', '-'], { encoding: 'utf8', maxBuffer: 1e8 }).stdout.split('\n').filter((l) => l && l[0] !== '#');
  await short(T, 'Plain', 2); await go(T); let j = await ends(T); ok('a video to compare with', j.state === 'done', j); const plain = pictures('Plain.mp4');

  await T.page.fill('[aria-label="Map name"]', 'Slept'); await go(T); await moving(T); const ours = () => execFileSync('ps', ['-axo', 'pid,ppid'], { encoding: 'utf8' }).split('\n').slice(1).map((l) => l.trim().split(/\s+/).map(Number)), kin = (root) => { const all = ours(), out = [root]; for (const p of out) all.forEach(([a, b]) => { if (b === p && !out.includes(a)) out.push(a); }); return out; };
  const all = kin(T.app.process().pid), was = await job(T), send = (sig, l) => l.forEach((p) => { try { process.kill(p, sig); } catch { /* gone */ } }); send('SIGSTOP', all.slice(1)); await wait(12000); send('SIGCONT', all.slice(1).reverse()); await wait(1500); const after = await job(T); j = await ends(T);
  ok('it goes on after a sleep', j.state === 'done', j); ok('the time left does not count the sleep', after.state === 'done' || after.left === null || was.left === null || after.left < was.left * 1.5 + 8, [was.left, after.left]); let same = pictures('Slept.mp4'); ok('and every frame is the same as without', plain.length === 96 && same.join() === plain.join(), [plain.length, same.length, same.findIndex((x, i) => x !== plain[i])]);

  await T.page.fill('[aria-label="Map name"]', 'Lost'); await go(T); await moving(T, .05); let hits = 0; for (let i = 0; i < 4; i++) { hits += await T.app.evaluate(async ({ BrowserWindow }) => { let n = 0; for (const w of BrowserWindow.getAllWindows()) if (/video/.test(w.webContents.getURL())) n += await w.webContents.executeJavaScript('(()=>{const g=window.MapCore&&MapCore.chip&&MapCore.chip();if(!g||g.isContextLost())return 0;const e=g.getExtension("WEBGL_lose_context");if(!e)return 0;e.loseContext();return 1})()').catch(() => 0); return n; }); await wait(400); }
  j = await ends(T); ok('it goes on when the graphics chip drops out', hits > 1 && j.state === 'done', [hits, j]); same = pictures('Lost.mp4'); ok('and no frame came out wrong', same.join() === plain.join(), [same.length, same.findIndex((x, i) => x !== plain[i])]); ok('no half videos', !ls(path.join(home, 'Meridian', 'Unfinished videos')).length); return T;
}

/* ---- full disks ---- */
async function full() {
  const small = disk(16), one = disk(260); if (!small || !one) { console.log('     no small disk could be made here, so the full disk was not tried'); if (small) small.away(); if (one) one.away(); return ok('a small disk to try with', false); }
  try {
    /* no room from the start */
    process.env.MERIDIAN_MOVIES = small.at; const home = newHome(); let T = await open(home); await short(T, 'Too big', 8); await go(T); let j = await ends(T, 20000); ok('no room: says so before starting', j.state === 'failed' && /not enough room on your disk.*needs about \d+ MB, and \d+ MB is free/.test(j.why), j); await T.pic('x1-noroom'); ok('and nothing is written', !ls(small.at).length, ls(small.at));
    await T.page.evaluate(() => app.setState((s) => ({ shots: s.shots.map((x) => ({ ...x, secs: .4 })) }))); await go(T); j = await ends(T); ok('a video that fits is moved to the other disk', j.state === 'done' && ls(small.at).join() === 'Too big.mp4', [j, ls(small.at)]); fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }); await T.app.close(); delete process.env.MERIDIAN_MOVIES;

    /* a disk that fills up while it draws, with the maps on it too */
    const at = path.join(one.at, 'home'); fs.mkdirSync(at); T = await open(at); await short(T, 'Half way', 10); await wait(400); await go(T); await moving(T, .04); fill(one.at, 0); j = await ends(T); ok('the disk fills up: says so', j.state === 'failed' && /disk is full/i.test(j.why), j); await T.pic('x2-full'); ok('no half video stays', !ls(path.join(at, 'Meridian', 'Unfinished videos')).length && !ls(path.join(at, 'Movies')).length, [ls(path.join(at, 'Meridian', 'Unfinished videos')), ls(path.join(at, 'Movies'))]);
    const file = () => { try { return JSON.parse(fs.readFileSync(path.join(at, 'Meridian', 'Maps', 'example-suez.json'), 'utf8')).name; } catch (e) { return String(e); } }; fill(one.at, 0); await T.page.fill('[aria-label="Map name"]', 'Changed while full'); await T.page.locator('.trouble').waitFor({ timeout: 10000 }).catch(() => {}); ok('a change that cannot be saved is told', await T.page.isVisible('text=Your last change could not be saved')); await T.pic('x3-notsaved'); ok('the saved map is still whole', file() === 'Half way', file());
    await T.app.evaluate(({ app, dialog }) => { globalThis.asked = []; dialog.showMessageBoxSync = (w, o) => { globalThis.asked.push(o.message); return 0; }; app.quit(); }); await wait(2500); const asked = await T.app.evaluate(() => globalThis.asked).catch((e) => [String(e)]); ok('quitting now asks first, and Go back goes back', asked.join() === 'Your last change is not saved.' && await T.page.isVisible('[aria-label="Map name"]').catch(() => false), asked);
    fs.rmSync(path.join(one.at, 'filler')); let saved = false; for (let i = 0; i < 80 && !saved; i++) { await wait(150); saved = file() === 'Changed while full'; } ok('once there is room it is saved without asking', saved, file()); await wait(300); ok('and the message goes away', !(await T.page.isVisible('text=Your last change could not be saved')));
    await T.app.close();
  } finally { delete process.env.MERIDIAN_MOVIES; small.away(); one.away(); }
}

const T = await calm(); await full(); T.errors = T.errors.filter((e) => !/WebGL|CONTEXT_LOST/i.test(e)); await ok.done(T);
