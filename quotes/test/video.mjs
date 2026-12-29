/* Makes both kinds of video from a very short clip with a cutout, and looks at the files. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { APP, open } from './open.mjs';

const T = await open(), { page } = T, ffmpeg = createRequire(path.join(APP, '..', 'app', 'package.json'))('ffmpeg-static'); let bad = 0; const is = (what, ok, more) => { console.log((ok ? 'ok    ' : 'FAIL  ') + what + (ok ? '' : ': ' + more)); if (!ok) bad++; };
await page.click('.map .called >> text=Coffee in London'); await T.until('S&&S.shots'); await page.evaluate(() => window.app.edit((x) => { const m = { ...x[1].marks[0], when: 'moving', secs: .3 }; x.length = 1; x[0].marks.push(m); x[0].secs = 1; x[0].set = 'shot'; return { sel: 0 }; })); await T.wait(300);
const secs = await T.S('E.total()+2'), files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(path.join(d, f.name)) : [path.join(d, f.name)]));
for (const [button, ext, codec, dots] of [['The whole picture', '.mp4', 'h264', 'yuv420p'], ['Everything except the desk', '.mov', 'prores', 'yuva444p']]) {
  if (!(await page.locator('.sheet').count())) await page.click('.bar >> text=Make video'); await page.click('.sheet >> text=' + button); await page.click('.sheet .big'); await T.until('E.props.job.state==="making"', 10000); await T.until('E.props.job.state!=="making"', 400000); const j = await T.S('E.props.job'), f = files(T.home).find((x) => x.endsWith(ext)); is(button + ' is made', j.state === 'done' && !!f, JSON.stringify(j)); if (!f) continue;
  const say = spawnSync(ffmpeg, ['-i', f, '-map', '0:v', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, n = +(say.match(/frame=\s*(\d+)(?![\s\S]*frame=)/) || [])[1]; is(`${codec}, 1920x1080, ${Math.round(secs * 24)} frames`, say.includes(codec) && say.includes(dots) && say.includes('1920x1080') && n === Math.round(secs * 24), say.slice(-900)); if (process.env.EXCERPT_PICTURES) { fs.mkdirSync(process.env.EXCERPT_PICTURES, { recursive: true }); fs.copyFileSync(f, path.join(process.env.EXCERPT_PICTURES, 'clip' + ext)); }
}
is('no errors', !T.errors.length, T.errors.join('\n')); await T.app.close(); process.exit(bad ? 1 : 0);
