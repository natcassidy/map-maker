/* Stage 2, task 2.7: a 15 second clip in 4K finishes, and the app stays usable all the while. Keeps the video if MERIDIAN_PICTURES is set. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { checker, open } from './open.mjs';
const T = await open(), { page, S, until, still, wait } = T, ok = checker('big'), ffmpeg = createRequire(import.meta.url)('ffmpeg-static'), job = () => page.evaluate(() => home.state.job);
await page.click('[aria-label="Open Suez shortcut"]'); await until('S'); await page.fill('[aria-label="Length in seconds"]', '15'); await page.press('[aria-label="Length in seconds"]', 'Enter'); await until('Math.abs(C.total(S.shots)-15)<.01');
await page.click('.bar >> text=Make video'); await page.selectOption('.sheet select >> nth=0', '4K'); const t0 = Date.now(); await page.locator('.sheet .big').click(); ok('it starts', await until('home.state.job.state==="making"&&home.state.job.done>0', 60000)); await page.keyboard.press('Escape');
/* meanwhile, how long does the app take to answer a click, and how smoothly does it play? */
await page.click('.card >> nth=0 >> .pic'); await page.locator('.looks').waitFor(); let slowest = 0, looks = 0, least = 1e9; for (const n of ['After dark', 'Newsprint', 'Clean', 'Field notes']) { const t = Date.now(); await page.click(`.looks button:has-text("${n}")`); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))); slowest = Math.max(slowest, Date.now() - t); looks++; await wait(300); }
await page.click('.playrow button >> nth=0'); await until('S.playing', 5000); least = await page.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(), go = () => { n++; if (performance.now() - t < 3000) requestAnimationFrame(go); else r(n / 3); }; requestAnimationFrame(go); })); console.log(`     while it draws: slowest answer to a click ${slowest} ms, playing at ${least.toFixed(0)} pictures a second`); ok('the app answers while it draws', looks === 4 && slowest < (process.platform === 'darwin' ? 1000 : 5000), slowest);
let j, said = 0; do { await wait(500); j = await job(); if (Date.now() - said > 30000) { said = Date.now(); console.log(`     ${Math.round(j.done * 100)}% after ${Math.round((Date.now() - t0) / 1000)} s`); } } while (j.state === 'making' && Date.now() - t0 < 20 * 60000);
const took = Math.round((Date.now() - t0) / 1000); ok('a 15 second 4K video finishes', j.state === 'done', j); console.log('     it took ' + took + ' s'); const f = path.join(T.home, 'Movies', 'Suez shortcut.mp4');
const r = spawnSync(ffmpeg, ['-hide_banner', '-stats', '-i', f, '-map', '0:v', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, frames = +(r.match(/frame=\s*(\d+)/g) || ['0']).pop().replace(/\D/g, ''); ok('17 seconds at 24: 408 frames of 3840x2160', frames === 408 && r.includes('3840x2160'), [frames, r.slice(-300)]); console.log('     ' + (fs.statSync(f).size / 1e6).toFixed(0) + ' MB'); if (process.env.MERIDIAN_PICTURES) fs.copyFileSync(f, path.join(process.env.MERIDIAN_PICTURES, 'suez-4k.mp4'));
await still(); await ok.done(T);
