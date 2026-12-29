/* What the owner does every day: bring in a page, mark words, change them, and find the clip again after closing the app. */
import fs from 'node:fs';
import path from 'node:path';
import { APP, open } from './open.mjs';

let T = await open(), bad = 0; const { page } = T, is = (what, ok, more) => { console.log((ok ? 'ok    ' : 'FAIL  ') + what + (ok || more === undefined ? '' : ': ' + more)); if (!ok) bad++; };
const give = async (f) => { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => window.home.choose())]); await c.setFiles(f); }, marks = (i) => T.S(`S.shots[${i}].marks.map((m) => m.text || m.name)`), ready = () => T.until('S&&S.shots');
is('four examples on the first screen', (await page.locator('.map').count()) === 4);

/* typed words, and marking them by hand */
await page.click('text=Type or paste words'); await page.fill('textarea', 'The commission found no evidence that the ministry had been told. It did find that three officials knew about the leak in March, and that none of them wrote it down. A second inquiry will report in the autumn.'); await page.fill('input[maxlength="120"]', 'What the inquiry found'); await page.click('text=Make the page'); await ready(); await T.wait(300);
await T.over('three officials knew about the leak'); await T.still(); is('dragging over words marks them, in a shot of its own', (await marks(1))[0] === 'three officials knew about the leak', await marks(1)); await T.pic('marked');
await page.click('.styles >> text=Circle'); await T.wait(200); await T.still(); is('another style', (await T.S('S.shots[1].marks[0].style')) === 'ring'); await page.click('text=Undo'); is('undo', (await T.S('S.shots[1].marks[0].style')) !== 'ring');
await page.click('.next'); await T.wait(900); await page.mouse.click(...await T.word('second inquiry')); await T.wait(200); await T.still(); is('a click takes the sentence', (await marks(2))[0] === 'A second inquiry will report in the autumn.', await marks(2));
await page.fill('.length input', '14'); await page.keyboard.press('Enter'); await T.wait(200); is('a typed length', Math.abs((await T.S('E.total()')) - 14) < .01, await T.S('E.total()'));

/* a picture: its words are read on this computer */
const png = path.join(T.home, 'a screenshot.png'); fs.copyFileSync(path.join(T.home, 'Excerpt', 'Pages', await T.S('S.shots[0].marks[0].src')), png); await give(png); await T.until('S.shots.length===4'); is('a picture is added to the clip', (await T.S('S.shots.length')) === 4);
is('its words are read', await T.until('window.findWords(E.current().src,"none of them wrote it down").length', 60000)); await page.fill('.find input', 'none of them wrote it down'); await T.wait(300); await page.keyboard.press('Enter'); await T.wait(300); await T.still(); is('a pasted quote is found and marked', /none of them wrote it down/.test((await marks(4)).join()), await T.S('S.shots.length'));

/* a PDF with two pages, written here by hand */
const text = ['Nothing to see on this page.', 'The harbour authority signed eleven contracts with one supplier in 2009.'], parts = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R 4 0 R]/Count 2>>', ...[5, 6].map((n) => `<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F 7 0 R>>>>/Contents ${n} 0 R>>`), ...text.map((t) => { const s = `BT /F 16 Tf 40 600 Td (${t}) Tj ET`; return `<</Length ${s.length}>>stream\n${s}\nendstream`; }), '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
let pdf = '%PDF-1.4\n'; const where = parts.map((p, i) => { const at = pdf.length; pdf += `${i + 1} 0 obj${p}endobj\n`; return at; }), x = pdf.length; pdf += `xref\n0 8\n0000000000 65535 f \n${where.map((w) => String(w).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size 8/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`; fs.writeFileSync(path.join(T.home, 'report.pdf'), pdf);
await page.click('text=My clips'); await give(path.join(T.home, 'report.pdf')); await page.waitForSelector('.leaf'); await page.fill('.looking', 'eleven'); await T.until('document.querySelectorAll(".leaf").length===1'); await page.click('.leaf'); await page.click('text=Use this page'); await ready(); is('a page of a PDF, found by its words', (await T.S('S.name')) === 'report, page 2', await T.S('S.name')); await T.wait(300); await T.over('eleven contracts'); await T.still(); is('and marked', /^eleven contracts/.test((await marks(1))[0]), await marks(1));

/* a cutout: beside the words of the page, and another lifted out of the photo itself */
await page.click('.tools >> text=Cut out'); const [chosen] = await Promise.all([page.waitForEvent('filechooser'), page.click('text=Choose a photo')]); await chosen.setFiles(path.join(APP, 'assets', 'example', 'coffee.jpg')); await page.waitForSelector('.cutter'); is('the app finds the thing in a photo', await T.until('window.cutting&&window.cutting.state.any&&!window.cutting.state.busy', 60000));
await page.click('.cutrow >> text=Use it'); await T.until('!H.state.cut'); await T.wait(300); await T.still(); is('and it stands on the desk', await T.S('S.shots.flatMap((s)=>s.marks).some((m)=>m.cut&&m.kind==="page")')); await T.pic('cutout');

/* closing and opening */
await T.wait(400); is('no errors', !T.errors.length, T.errors.join('\n')); await T.app.close(); T = await open(T.home); is('both clips are still there', (await T.page.locator('.map').count()) === 6); await T.page.click('.map .called >> text=What the inquiry found'); await T.until('S&&S.shots'); await T.wait(300); is('and open as they were', (await T.S('S.shots.length')) === 5 && !T.errors.length, T.errors.join('\n')); await T.app.close(); process.exit(bad ? 1 : 0);
