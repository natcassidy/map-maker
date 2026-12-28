/* The see-through video, "Show in Finder" and "Replace the old file". */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { checker, newHome, open } from './open.mjs';
const home = newHome(), movies = path.join(home, 'Movies'), scratch = path.join(home, 'Meridian', 'Unfinished videos'), ok = checker('replace'), ffmpeg = createRequire(import.meta.url)('ffmpeg-static'), ls = (d) => (fs.existsSync(d) ? fs.readdirSync(d).sort() : []), sum = (f) => crypto.createHash('md5').update(fs.readFileSync(path.join(movies, f))).digest('hex');
const facts = (f) => { const r = spawnSync(ffmpeg, ['-hide_banner', '-i', path.join(movies, f), '-map', '0:v', '-stats', '-f', 'null', '-'], { encoding: 'utf8' }).stderr; return { frames: +(r.match(/frame=\s*(\d+)/g) || ['0']).pop().replace(/\D/g, ''), kind: (r.match(/Video: ([^\n]*)/) || [])[1] || '' }; };
const still = (f, t) => spawnSync(ffmpeg, ['-v', 'error', '-ss', String(t), '-i', path.join(movies, f), '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e8 }).stdout;
let T = await open(home), { page, S, until, click, P, wait, pic } = T; const job = () => T.page.evaluate(() => home.state.job), ends = async (ms = 240000) => { const t0 = Date.now(); let j; do { await wait(150); j = await job(); } while (j.state === 'making' && Date.now() - t0 < ms); return j; }, finder = async () => { await T.app.evaluate(({ shell }) => { globalThis.shown = []; shell.showItemInFolder = (f) => globalThis.shown.push(f); shell.openPath = async () => ''; }); }, shown = () => T.app.evaluate(() => globalThis.shown);
await finder();

/* a map with a spelling mistake on it, made short */
await page.click('text=Or start with an empty map'); await page.click('nav >> text=Marker'); await click(await P(31.248, 30.05)); await until('app.cur()&&app.cur().text==="Cairo"'); await T.still(); await page.fill('label:has-text("Words") input', 'Ciaro'); await page.fill('[aria-label="Map name"]', 'Egypt trip'); await page.evaluate(() => app.setState((s) => ({ shots: s.shots.map((x) => ({ ...x, secs: 1, marks: x.marks.map((m) => ({ ...m, when: 'moving' })) })) }))); await wait(300);

/* see-through */
await page.click('.bar >> text=Make video'); ok('it starts with the whole map', await page.locator('.kind >> nth=0').getAttribute('aria-pressed') === 'true' && await page.isVisible('text=Egypt trip.mp4, 3.0 seconds')); await page.click('.kind:has-text("Everything except the map")'); await until('S.kind==="clear"'); await wait(250); await pic('r1-clear');
const corner = () => page.evaluate(() => { const c = document.querySelector('canvas[aria-label^="Your map"]'); return c.getContext('2d').getImageData(8, 8, 1, 1).data[3]; }); ok('the screen shows what will be in the file', await corner() === 0, await corner()); ok('the file will be a MOV', await page.isVisible('text=Egypt trip.mov, 3.0 seconds'));
await page.locator('.sheet .big').click(); let j = await ends(); ok('the see-through video is made', j.state === 'done' && ls(movies).join() === 'Egypt trip.mov', [j, ls(movies)]); await pic('r2-done');
let v = facts('Egypt trip.mov'); ok('ProRes 4444 with a see-through layer, 72 frames', v.frames === 72 && /prores.*4444.*yuva444p1\dle\((tv, )?bt709/.test(v.kind) && v.kind.includes('1920x1080'), v); let p = still('Egypt trip.mov', 2), solid = 0, empty = 0; for (let i = 3; i < p.length; i += 4) { if (p[i] > 250) solid++; else if (p[i] < 2) empty++; } ok('the marker is solid and the map is gone', p.length === 1920 * 1080 * 4 && solid > 1500 && empty > 1.9e6, [p.length, solid, empty]);
ok('says how to use it', await page.isVisible('text=Put it on a track above your footage')); await page.click('.sheet >> text=Show in Finder'); await wait(150); ok('Show in Finder shows that file', (await shown()).join() === path.join(movies, 'Egypt trip.mov'), await shown());

/* the whole map, then the mistake is put right */
await page.click('.kind:has-text("Whole map")'); ok('a see-through video is not offered to be replaced by a map', !(await page.isVisible('text=Replace the old file'))); await until('S.kind==="map"'); await page.locator('.sheet .big').click(); j = await ends(); ok('the whole map too', ls(movies).join() === 'Egypt trip.mov,Egypt trip.mp4', ls(movies)); const first = sum('Egypt trip.mp4');
await page.keyboard.press('Escape'); await click(await P(31.248, 30.05)); if (!(await S('app.cur()'))) await page.evaluate(() => app.setState((s) => ({ mark: s.shots[0].marks[0].id }))); await page.fill('label:has-text("Words") input', 'Cairo'); await wait(300); await page.click('.bar >> text=Make video'); await wait(300); await pic('r3-replace');
ok('Replace the old file is offered, by name', await page.isVisible('text=Puts the new video in the place of Egypt trip.mp4.')); ok('and the big button would make a second file', await page.isVisible('text=Egypt trip 2.mp4, 3.0 seconds'));
await page.click('text=Replace the old file'); await until('home.state.job.state==="making"&&home.state.job.done>.05', 30000); await page.click('.sheet >> text=Cancel'); await wait(400); ok('a cancelled replacement leaves the old video alone', sum('Egypt trip.mp4') === first && ls(movies).length === 2 && !ls(scratch).length, ls(movies));
await page.click('text=Replace the old file'); j = await ends(); ok('the old file is replaced', j.state === 'done' && j.replaced && ls(movies).join() === 'Egypt trip.mov,Egypt trip.mp4' && sum('Egypt trip.mp4') !== first, [j, ls(movies)]); ok('says what to do if Resolve still shows the old one', await page.isVisible('text=quit Resolve and open it again')); await pic('r4-replaced'); v = facts('Egypt trip.mp4'); ok('the new one is whole', v.frames === 72, v);

/* other settings, another name, another day */
await page.selectOption('.sheet select >> nth=1', '30'); ok('warns when the new one is not the same', await page.isVisible('text=The old one is HD, 24 frames a second')); await page.selectOption('.sheet select >> nth=1', '24'); await page.fill('[aria-label="Map name"]', 'Nile trip'); await wait(400); await T.app.close();
T = await open(home); ({ page, S, until, click, P, wait, pic } = T); await finder(); await page.click('[aria-label="Open Nile trip"]'); await until('S'); await page.click('.bar >> text=Make video'); await wait(300); ok('after a restart and a new name it still knows the old file', await page.isVisible('text=in the place of Egypt trip.mp4') && await page.isVisible('text=Nile trip.mp4, 3.0 seconds'));
fs.renameSync(path.join(movies, 'Egypt trip.mp4'), path.join(movies, 'moved by hand.mp4')); await page.click('.kind:has-text("Everything")'); await wait(150); await page.click('.kind:has-text("Whole map")'); await wait(300); ok('a file that was moved is not offered', !(await page.isVisible('text=Replace the old file')) && !(await page.isVisible('text=in the place of')));
await ok.done(T);
