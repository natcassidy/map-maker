/* Opens the app for a test, with its own empty folder for maps and videos. MERIDIAN_APP=path tests a packaged app instead of this folder. MERIDIAN_WINDOW=1080x672 tries a small window. */
import { _electron } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const newHome = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-test-')); fs.mkdirSync(path.join(d, 'Meridian')); fs.writeFileSync(path.join(d, 'Meridian', 'Seen.json'), '{"guide":true}'); return d; }; /* without the three first notes */
const PICS = process.env.MERIDIAN_PICTURES; /* a folder, to keep pictures of the screen from every step */

export async function open(home = newHome()) {
  const packaged = process.env.MERIDIAN_APP, args = packaged ? [] : [APP]; if (process.platform === 'linux') args.unshift('--no-sandbox');
  const app = await _electron.launch({ executablePath: packaged || createRequire(import.meta.url)('electron'), args, env: { ...process.env, MERIDIAN_HOME: home, NODE_OPTIONS: '' } });
  const page = await app.firstWindow(), errors = []; page.on('pageerror', (e) => errors.push(e.stack || String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const [w, h] = (process.env.MERIDIAN_WINDOW || '1440x860').split('x').map(Number); await app.evaluate(({ BrowserWindow }, z) => BrowserWindow.getAllWindows()[0].setContentSize(...z), [w, h]); await page.waitForFunction(() => window.home && window.home.state.ready, null, { timeout: 60000 });

  const box = () => page.locator('canvas[aria-label^="Your map"]').boundingBox(), T = {
    app, page, home, errors, wait,
    /* ask the open map something. S is its state, C the engine */
    S: (e) => page.evaluate('(()=>{const S=app.state,C=MapCore;return ' + e + '})()'),
    until: async (e, ms = 15000) => { const t0 = Date.now(); do { if (await T.S('!!(' + e + ')').catch(() => false)) return true; await wait(60); } while (Date.now() - t0 < ms); return false; },
    still: async () => { await T.until('!S.playing', 40000); await wait(80); },
    /* a point of the 1280 x 720 frame, or a place on the map, as a point on screen */
    X: async (x, y) => { const b = await box(); return [b.x + x / 1280 * b.width, b.y + y / 720 * b.height]; },
    P: async (lon, lat) => T.X(...(await page.evaluate(([a, b]) => app.px(a, b).slice(0, 2), [lon, lat]))),
    click: async (at, times = 1) => { await page.mouse.move(...at); await wait(40); for (let i = 0; i < times; i++) { await page.mouse.click(...at); if (i < times - 1) await wait(110); } },
    drag: async (a, ...to) => { await page.mouse.move(...a); await page.mouse.down(); for (const b of to) { await page.mouse.move(...b); await wait(30); } await page.mouse.up(); await wait(120); },
    pic: async (n) => { if (PICS) { fs.mkdirSync(PICS, { recursive: true }); await page.screenshot({ path: path.join(PICS, n + '.png') }); } },
  };
  return T;
}

/* one line per check. A suite ends with done(), which also fails it if the screens reported an error */
export function checker(name) {
  let bad = 0; const ok = (what, good, extra = '') => { console.log((good ? 'PASS ' : 'FAIL ') + name + ': ' + what + (good || extra === '' ? '' : '  -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); if (!good) bad++; return !!good; };
  ok.done = async (T) => { ok('no errors along the way', !T.errors.length, T.errors.slice(0, 3)); await T.app.close().catch(() => {}); fs.rmSync(T.home, { recursive: true, force: true, maxRetries: 5 }); process.exit(bad ? 1 : 0); }; return ok;
}
