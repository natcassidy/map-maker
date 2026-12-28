/* The 22 checks of prototype/test_prototype.py, in the real app. */
import { APP, checker, open } from './open.mjs';
import path from 'node:path';
const T = await open(), { page, S, X, P, until, still, click, drag, wait, pic } = T, ok = checker('interface');

await page.click('text=Or start with an empty map'); await until('S'); const maps0 = await page.evaluate(() => home.state.maps.length); await pic('i1-empty');
await drag(await X(700, 360), await X(600, 330), await X(420, 300)); ok('pan shows choices', await page.isVisible('text=Go back')); await pic('i2-pan');
await page.mouse.move(...await X(640, 360)); for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, -60); await wait(40); }
ok('wheel zooms', await until('S.free.deg<60')); await page.evaluate(() => app.setState({ free: { lon: 56, lat: 20, deg: 64 } })); await wait(200); await page.click('button:has-text("Start from here")'); ok('start view set', await until('!S.free&&S.shots.length===1'));

await page.click('nav >> text=Route'); for (const q of [[72.855, 19.019], [58, 13.8], [47, 12.1], [43.3, 12.6]]) { await click(await P(...q)); await wait(420); }
ok('snaps to Mumbai', await S('S.draft.names[0]') === 'Mumbai', await S('S.draft')); await page.mouse.move(...await P(39.2, 19.5)); await wait(200); await pic('i3-draft');
await page.click('text=Undo point'); ok('undo point', await until('S.draft.pts.length===3'));
for (const q of [[43.3, 12.6], [38.6, 20]]) { await click(await P(...q)); await wait(420); } await click(await P(34.2, 27.2), 2);
ok('double-click finishes', await until('!S.draft&&S.mark>0'), await S('S.draft')); await still(); await pic('i4-routed');
await page.click('button[aria-label="Ship"]'); await until('S.playing', 2000); await still(); ok('ship set', await S('app.cur().rider') === 'ship');

const n = await S('app.cur().pts.length'), was = await S('app.cur().pts'), q = await S('(t=>t[Math.round((t.length-1)/(app.cur().pts.length-1)*1.5)])(C.trace({width:1280,height:720},app.cam,app.cur()))'); /* the middle of its second stretch */ await drag(await X(q[0], q[1]), await X(q[0] + 10, q[1] + 20), await X(q[0] + 20, q[1] + 60)); ok('drag line adds bend', await S('app.cur().pts.length') === n + 1); ok('in the stretch that was grabbed', await S('JSON.stringify(app.cur().pts.filter((_,i)=>i!==2))') === JSON.stringify(was), await S('app.cur().pts'));
let e = await S('app.cur().pts.slice(-1)[0]'), a = await P(31.248, 30.05); await drag(await P(...e), [a[0] + 30, a[1] + 30], a); ok('drag end to Cairo', await S('app.cur().names.slice(-1)[0]') === 'Cairo', await S('app.cur().names')); await pic('i5-cairo');
e = await S('app.cur().pts[3]'); await click(await P(...e)); const k = page.locator('input[placeholder="Name this stop"]'); ok('click dot offers name', await k.waitFor({ timeout: 2000 }).then(() => true, () => false) && await k.count() === 1); await k.fill('Oman'); await pic('i6-stops');
await page.fill('input[aria-label="Where it ends"]', 'Istanbul'); ok('type end moves it', await until('Math.abs(app.cur().pts.slice(-1)[0][1]-41)<.2', 3000), await S('app.cur().pts.slice(-1)')); await pic('i7-typed');

await page.click('nav >> text=Marker'); await page.click('button[aria-label="Battle"]'); await click(await P(44.4, 33.3)); await until('document.activeElement&&document.activeElement.maxLength===32'); await page.keyboard.type('Baghdad 1258');
ok('marker placed, typed', await until('app.cur()&&app.cur().text==="Baghdad 1258"&&app.cur().icon==="battle"'), await S('app.cur()')); await still(); await pic('i8-marker');
await page.click('button:has-text("Large")'); await page.setInputFiles('input[type=file]', path.join(APP, 'assets', 'look-news.jpg')); ok('own image', await until('!!app.cur().img&&app.cur().size>1')); await pic('i9-image');

const hls = 'S.shots[S.sel].marks.filter(m=>m.kind==="hl").length'; await page.click('nav >> text=Highlight'); await click(await P(45, 24)); await still(); await click(await P(54, 32.5)); await still(); ok('two highlights', await S(hls) === 2, await S(hls)); await click(await P(54, 32.5)); ok('click again removes', await until(hls + '===1')); await pic('i10-highlight');

await page.keyboard.press('Escape'); const nS = await S('S.shots.length'); await drag(await X(900, 600), await X(700, 500), await X(420, 330)); await pic('i11-pan'); await page.click('button:has-text("Pan to here")'); ok('pan becomes shot', await until('S.shots.length===' + (nS + 1))); await still(); await pic('i12-shots');
await click(await X(640, 420)); await pic('i13-menu'); await page.click('[role=menuitem]:has-text("Start a route here")'); ok('menu starts route', await until('S.draft&&S.draft.pts.length===1')); await page.keyboard.press('Escape'); ok('escape cancels', await until('!S.draft&&S.tool==="move"'));
await page.keyboard.press('Control+z'); ok('ctrl z', await until('S.shots.length===' + nS));
await page.click('button.play'); ok('plays', await until('S.playing', 2000)); ok('ends', await until('!S.playing', 60000));
await page.click('button:has-text("My maps")'); await wait(300); ok('saved', await page.evaluate(() => home.state.maps.length) === maps0 + 1); await wait(1500); await pic('i14-home');
ok('everything fits without scrolling the page', await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight));
await ok.done(T);
