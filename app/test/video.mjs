/* Make video: the file is right, the app stays usable, cancelling and failing leave nothing behind, and the length matches. */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { checker, newHome, open } from './open.mjs';
const home = newHome(), movies = path.join(home, 'Movies'), scratch = path.join(home, 'Meridian', 'Unfinished videos'), ok = checker('video'), ffmpeg = createRequire(import.meta.url)('ffmpeg-static'), ls = (d) => (fs.existsSync(d) ? fs.readdirSync(d).sort() : []);
const look = (f) => { const r = spawnSync(ffmpeg, ['-hide_banner', '-i', f, '-map', '0:v', '-stats', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, frames = +(r.match(/frame=\s*(\d+)/g) || ['0']).pop().replace(/\D/g, ''); return { frames, size: (r.match(/, (\d+x\d+)/) || [])[1], fps: +(r.match(/([\d.]+) fps/) || [])[1], kind: (r.match(/Video: ([^\n]*?bt709[^,)]*)/) || [])[1] }; };
const T = await open(home), { page, S, X, P, until, still, click, wait, pic } = T, job = () => page.evaluate(() => home.state.job), ends = async (ms = 240000) => { const t0 = Date.now(); let j; do { await wait(150); j = await job(); } while (j.state === 'making' && Date.now() - t0 < ms); return j; }, start = () => page.locator('.sheet .big').click();

/* make a short clip the way a person would, type its length, press the button */
await page.locator('.say', { hasText: 'Zoom in on' }).locator('text=Make it').click(); await until('S.playing', 3000); await still(); await page.fill('[aria-label="Length in seconds"]', '4.5'); await page.press('[aria-label="Length in seconds"]', 'Enter'); await until('Math.abs(C.total(S.shots)-4.5)<.01');
await page.click('.bar >> text=Make video'); await pic('v1-sheet'); ok('says what will be made', await page.isVisible('text=Egypt.mp4, 6.5 seconds with the 2 spare')); const t0 = Date.now(); await start(); ok('shows progress', await until('home.state.job.state==="making"&&home.state.job.done>.03', 30000)); await pic('v2-making');

/* carry on working while it draws */
const t1 = Date.now(); await page.keyboard.press('Escape'); await page.click('nav >> text=Marker'); await click(await P(32.9, 24.09)); await until('app.cur()&&app.cur().kind==="icon"'); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.type('Aswan'); ok('the map can be changed meanwhile', await until('app.cur().text==="Aswan"') && (await job()).state === 'making', await S('app.cur()')); console.log('     placing and naming a marker meanwhile took ' + (Date.now() - t1) + ' ms'); ok('the button shows how far it is', /Making video, \d+%/.test(await page.innerText('.bar .main')));
await still(); await page.click('.bar >> text=Making video'); await wait(200); await pic('v3-meanwhile'); let j = await ends(); console.log('     156 frames of 1080p took ' + Math.round((Date.now() - t0) / 1000) + ' s'); ok('it finishes', j.state === 'done', j); ok('says where it is', await page.isVisible('text=Egypt.mp4 is in your Movies folder')); await pic('v4-done');
let v = look(path.join(movies, 'Egypt.mp4')); ok('length: 4.5 typed + 2 spare = 156 frames at 24', v.frames === 156 && v.fps === 24, v); ok('1080p, plain H.264', v.size === '1920x1080' && /h264 \(High\).*yuv420p\(tv, bt709/.test(v.kind), v); ok('nothing else was left behind', ls(movies).join() === 'Egypt.mp4' && !ls(scratch).length, [ls(movies), ls(scratch)]);

/* cancel */
await start(); await until('home.state.job.done>.02', 30000); await page.click('.sheet >> text=Cancel'); await wait(500); ok('cancel stops it', (await job()).state === 'idle' && await page.isVisible('.sheet .big')); ok('and leaves nothing', ls(movies).length === 1 && !ls(scratch).length, [ls(movies), ls(scratch)]);

/* very short clips from here on. Same name again, an awkward name, and 25 frames a second */
await page.evaluate(() => app.setState((s) => ({ shots: s.shots.slice(0, 1).map((x) => ({ ...x, secs: .4, marks: [] })), sel: 0, mark: null }))); await page.selectOption('.sheet select >> nth=1', '25'); await start(); j = await ends(); ok('a second video never writes over the first', j.name === 'Egypt 2.mp4' && ls(movies).join() === 'Egypt 2.mp4,Egypt.mp4', ls(movies)); v = look(path.join(movies, 'Egypt 2.mp4')); ok('25 frames a second', v.fps === 25 && v.frames === 60, v);
await page.fill('[aria-label="Map name"]', '  Cairo/Suez: 50%? '); await start(); await ends(); ok('a name with odd signs still works', ls(movies).includes('Cairo-Suez- 50%-.mp4'), ls(movies));

/* ffmpeg dies half way, as on a full disk */
await page.evaluate(() => app.setState((s) => ({ shots: s.shots.map((x) => ({ ...x, secs: 5 })) }))); await start(); await until('home.state.job.done>.02', 30000); const pid = execFileSync('ps', ['-axo', 'pid,args'], { encoding: 'utf8' }).split('\n').find((l) => l.includes('rawvideo') && l.includes(home)); process.kill(+pid.trim().split(' ')[0], 'SIGKILL'); j = await ends(); ok('a failure is told in plain words', j.state === 'failed' && await page.isVisible('text=The video was not made'), j); await pic('v5-failed'); ok('and leaves nothing either', ls(movies).length === 3 && !ls(scratch).length, [ls(movies), ls(scratch)]);

/* force-quit while drawing: the next start clears up */
await start(); await until('home.state.job.done>.02', 30000); ok('there is a half-made file while it draws', ls(scratch).length === 1); const gone = new Promise((r) => T.app.process().once('exit', r)); T.app.process().kill('SIGKILL'); await gone; await wait(1500); const U = await open(home); ok('after a force-quit no half video stays', ls(movies).length === 3 && !ls(scratch).length, [ls(movies), ls(scratch)]); T.errors.length = 0; T.app = U.app; const left = execFileSync('ps', ['-axo', 'pid,args'], { encoding: 'utf8' }).split('\n').filter((l) => l.includes('rawvideo') && l.includes(home)); ok('and nothing keeps running', !left.length, left);
await ok.done(T);
