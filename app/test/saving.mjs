/* Maps are files; every change is saved; force-quitting loses nothing that was finished; a damaged file does not lose the map. */
import fs from 'node:fs';
import path from 'node:path';
import { checker, newHome, open, wait } from './open.mjs';
const home = newHome(), dir = path.join(home, 'Meridian', 'Maps'), ok = checker('saving'), soon = async (f) => { for (let i = 0; i < 60; i++) { if (f()) return true; await wait(100); } return false; }, files = () => fs.readdirSync(dir).sort(), read = (id) => { try { return JSON.parse(fs.readFileSync(path.join(dir, id + '.json'), 'utf8')); } catch { return {}; } }, kill = async (T) => { const gone = new Promise((r) => T.app.process().once('exit', r)); T.app.process().kill('SIGKILL'); await gone; await wait(300); };

let T = await open(home); ok('the four examples are there the first time', files().filter((f) => f.startsWith('example-')).length === 4, files());
await T.page.click('text=Or start with an empty map'); await wait(500); ok('an empty map nobody touched is not kept', files().length === 4, files());
await T.page.click('nav >> text=Marker'); await T.click(await T.P(31.248, 30.05)); await T.until('app.cur()&&app.cur().text==="Cairo"'); await T.still(); await T.page.fill('label:has-text("Words") input', 'Start here'); await wait(400);
const id = await T.page.evaluate(() => app.props.map.id); ok('the map has its own file', await soon(() => read(id).shots?.[0].marks[0].text === 'Start here') && files().includes(id + '.json'), files()); ok('the file holds the change', read(id).shots[0].marks[0].text === 'Start here', read(id)); ok('the version before is kept beside it', read(id + '.previous').shots[0].marks[0].text === 'Cairo');
await T.page.click('button:has-text("Large")'); await T.until('app.cur().size===1.45'); await wait(400); await kill(T);
T = await open(home); let m = await T.page.evaluate((i) => home.state.maps.find((x) => x.id === i), id); ok('force-quit: the last change is still there', m && m.shots[0].marks[0].size === 1.45 && m.shots[0].marks[0].text === 'Start here', m); ok('the newest map comes first', await T.page.evaluate(() => home.state.maps[0].id) === id); ok('the examples are not put in twice', files().filter((f) => f.startsWith('example-')).length === 4);

/* close the window straight after a change */
await T.page.click('[aria-label="Open New map"]'); await T.until('S'); await T.page.fill('[aria-label="Map name"]', 'Cairo / start?'); await T.app.close(); ok('closing at once still saves', read(id).name === 'Cairo / start?', read(id).name);
let lost = 0; for (const [n, ms] of [['A', 0], ['B', 145], ['C', 152], ['D', 160]]) { T = await open(home); await T.page.click('.map >> nth=0 >> [aria-label^=Open]'); await T.until('S'); await T.page.fill('[aria-label="Map name"]', 'Quit ' + n); await wait(ms); await T.app.close(); if (read(id).name !== 'Quit ' + n) lost++; } ok('nor does quitting in the middle of a save lose anything', !lost, lost);

/* a file cut in half, as after a full disk */
fs.writeFileSync(path.join(dir, id + '.json'), fs.readFileSync(path.join(dir, id + '.json'), 'utf8').slice(0, 90)); fs.writeFileSync(path.join(dir, 'broken-map.json'), '{'); T = await open(home);
m = await T.page.evaluate((i) => home.state.maps.find((x) => x.id === i), id); ok('a damaged file falls back to the version before', m && m.shots[0].marks[0].text === 'Start here', m); ok('and a hopeless one does not stop the app', await T.page.evaluate(() => home.state.maps.length) === 5);

/* copy and delete */
await T.page.locator('.map', { hasText: 'Suez shortcut' }).locator('text=Make a copy').click(); ok('Make a copy makes a file', await soon(() => files().some((f) => f.startsWith('map-') && read(f.slice(0, -5)).name === 'Suez shortcut copy')), files()); ok('the copy is on screen', await T.page.isVisible('[aria-label="Open Suez shortcut copy"]'));
const card = T.page.locator('.map', { hasText: 'Countries of the Nile' }); await card.locator('text=Delete').click(); await card.locator('text=No, keep it').click(); ok('Delete asks first', files().includes('example-nile.json')); await card.locator('text=Delete').click(); await card.locator('text=Yes').click(); ok('Delete removes it', await soon(() => !files().some((f) => f.startsWith('example-nile'))) && await T.page.locator('[aria-label="Open Countries of the Nile"]').waitFor({ state: 'detached', timeout: 5000 }).then(() => true, () => false));

/* many quick changes, then quit: the last one wins */
await T.page.click('[aria-label="Open Suez shortcut copy"]'); await T.until('S'); const cid = await T.page.evaluate(() => app.props.map.id); await T.page.click('[aria-label="Map name"]'); await T.page.keyboard.press('End'); await T.page.keyboard.type(' number two', { delay: 25 }); ok('typing is saved', await soon(() => read(cid).name === 'Suez shortcut copy number two'), read(cid).name);
await T.page.evaluate(() => { for (let i = 0; i < 40; i++) setTimeout(() => app.setState({ name: 'Quick ' + i }), i * 12); }); await T.until('S.name==="Quick 39"'); await wait(400); await kill(T); ok('forty changes in half a second: the last is on disk', read(cid).name === 'Quick 39', read(cid).name);
fs.rmSync(home, { recursive: true, force: true }); T = await open(); await ok.done(T);
