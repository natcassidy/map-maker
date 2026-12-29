/* Opens the app for a test, with an empty folder of its own for clips and videos. EXCERPT_APP=path tests a packaged app. EXCERPT_PICTURES=folder keeps pictures of the screen. */
import { _electron } from '../../app/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
export async function open(home = fs.mkdtempSync(path.join(os.tmpdir(), 'excerpt-test-'))) {
  const packaged = process.env.EXCERPT_APP, args = packaged ? [] : [APP], pics = process.env.EXCERPT_PICTURES; if (process.platform === 'linux') args.unshift('--no-sandbox');
  const app = await _electron.launch({ executablePath: packaged || createRequire(path.join(APP, '..', 'app', 'package.json'))('electron'), args, env: { ...process.env, EXCERPT_HOME: home, NODE_OPTIONS: '' } }), page = await app.firstWindow(), errors = [];
  page.on('pageerror', (e) => errors.push(e.stack || String(e))); page.on('console', (m) => { if (m.type() === 'error' && !/Estimating resolution/.test(m.text())) errors.push(m.text()); });
  const [w, h] = (process.env.EXCERPT_WINDOW || '1440x900').split('x').map(Number); await app.evaluate(({ BrowserWindow }, z) => BrowserWindow.getAllWindows()[0].setContentSize(...z), [w, h]); await page.waitForFunction(() => window.home && window.home.state.ready, null, { timeout: 90000 });
  const T = {
    app, page, home, errors, wait, S: (e) => page.evaluate('(()=>{const S=window.app&&window.app.state,E=window.app,H=window.home;return ' + e + '})()'),
    until: async (e, ms = 30000) => { const t0 = Date.now(); do { if (await T.S('!!(' + e + ')').catch(() => false)) return true; await wait(80); } while (Date.now() - t0 < ms); return false; },
    still: async () => { await T.until('S&&!S.playing', 60000); await wait(150); },
    X: async (x, y) => { const b = await page.locator('canvas[aria-label^="Your page"]').boundingBox(); return [b.x + x / 1280 * b.width, b.y + y / 720 * b.height]; },
    /* from the middle of one word to the middle of another, on the page in view */
    word: async (text, end) => T.X(...(await page.evaluate(([t, z]) => { const E = window.app, p = E.current(), f = window.findWords(p.src, t)[0], b = z ? f.boxes[f.boxes.length - 1] : f.boxes[0], h = (b[3] - b[1]) / 2, d = window.PageCore.onDesk(p, z ? b[2] - h : b[0] + h, (b[1] + b[3]) / 2); return E.px(d[0], d[1]); }, [text, end]))),
    drag: async (a, ...to) => { await page.mouse.move(...a); await page.mouse.down(); for (const b of to) { await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); await page.mouse.move(...b); await wait(40); } await page.mouse.up(); await wait(150); },
    over: async (text) => T.drag(await T.word(text), await T.word(text, true)),
    pic: async (n) => { if (pics) { fs.mkdirSync(pics, { recursive: true }); await page.screenshot({ path: path.join(pics, n + '.png') }); } },
  };
  return T;
}
