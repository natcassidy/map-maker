/* Turns whatever was dropped, chosen or pasted into a page: a picture, and where every word on it is.
   A PDF says itself where its words are. Of a picture, or a scanned PDF, the words are read with Tesseract, on this computer. */
import * as pdfjs from 'pdfjs-dist/build/pdf.min.mjs';
import Tesseract from 'tesseract.js/dist/tesseract.esm.min.js';
import { paragraphs } from './words.js';

const at = (p) => new URL(p, location.href).href, plainly = (words) => Object.assign(new Error(words), { plain: words }), canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
pdfjs.GlobalWorkerOptions.workerSrc = at('/lib/pdf.worker.min.mjs');
const SHARP = 3600, MOST = 42e6, LONG = 15000; /* how wide a page of a PDF is drawn, and the most dots and the longest side of any page */
const png = (c) => new Promise((done, no) => c.toBlob((b) => (b ? b.arrayBuffer().then(done) : no(new Error('no picture'))), 'image/png'));
export const isPdf = (f) => /\.pdf$/i.test(f.name || '') || f.type === 'application/pdf';
export const pageName = (n) => String(n || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').trim().slice(0, 60) || 'Page';

/* ---- where words are: kept beside each picture, and in memory while the app is open ---- */
const known = new Map(), waiting = new Set();
export const linesOf = (src) => { const k = known.get(src); return k && k.lines; };
export const reading = (src) => { const k = known.get(src); return !!k && k.busy; };
export const onWords = (f) => { waiting.add(f); return () => waiting.delete(f); };
const learn = (src, k) => { known.set(src, k); waiting.forEach((f) => f(src)); };
export async function recall(src) { /* the words of a page saved before. If the app was closed before they were read, they are read now */
  if (known.has(src)) return; known.set(src, { busy: true, lines: null }); const w = await window.computer.page.words(src); if (w && Array.isArray(w.lines)) { learn(src, { lines: w.lines }); return; }
  const im = new Image(); im.src = '/pages/' + src; try { await im.decode(); } catch { learn(src, { lines: [] }); return; } readLater(src, im, im.naturalWidth, im.naturalHeight);
}
async function keep(bytes, ext, lines) { const r = await window.computer.page.save({ bytes, ext }); if (r.wrong) throw plainly('That page could not be kept. ' + r.wrong); if (lines) { known.set(r.src, { lines }); window.computer.page.keepWords({ src: r.src, words: { lines } }); } return r.src; }
function readLater(src, picture, w, h) { known.set(src, { busy: true, lines: null }); readPicture(picture, w, h).catch((e) => { console.warn('The words could not be read', e); return []; }).then((lines) => { learn(src, { lines }); window.computer.page.keepWords({ src, words: { lines } }); }); }

/* ---- pictures ---- */
let reader = null; /* mode 3 looks for columns first; without it, two columns are read as one */ const starting = () => reader || (reader = Tesseract.createWorker('eng', 1, { workerPath: at('/lib/read/worker.min.js'), corePath: at('/lib/read'), langPath: at('/lib/read'), workerBlobURL: false, cacheMethod: 'none', gzip: true }).then(async (w) => { await w.setParameters({ tessedit_pageseg_mode: '3' }); return w; }).catch((e) => { reader = null; throw e; }));
async function readPicture(im, w, h) {
  const z = Math.min(w < 1300 ? 2 : 1, 2800 / w, Math.sqrt(16e6 / (w * h))), c = canvas(Math.round(w * z), Math.round(h * z)), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
  const worker = await starting(), { data } = await worker.recognize(c, {}, { blocks: true, text: false }), k = 1000 / c.width, lines = [], part = (a, p) => a.slice().sort((m, n) => m - n)[Math.min(a.length - 1, Math.floor(a.length * p))];
  (data.blocks || []).forEach((b) => b.paragraphs.forEach((p) => p.lines.forEach((l) => {
    const words = l.words.filter((q) => q.confidence > 30 && q.text.trim() && (/[\p{L}\p{N}]/u.test(q.text) || q.confidence > 70)); if (!words.length || !words.some((q) => /[\p{L}\p{N}]/u.test(q.text))) return; const y0 = part(words.map((q) => q.bbox.y0), .2), y1 = part(words.map((q) => q.bbox.y1), .8), t = (y1 - y0) * .08; if (y1 - y0 < 5) return;
    lines.push({ x0: words[0].bbox.x0 * k, x1: words[words.length - 1].bbox.x1 * k, y0: (y0 - t) * k, y1: (y1 + t) * k, w: words.map((q) => [q.bbox.x0 * k, q.bbox.x1 * k, q.text.trim()]) });
  }))); return round(paragraphs(lines));
}
const round = (lines) => { const r = (v) => Math.round(v * 10) / 10; return lines.map((l) => ({ x0: r(l.x0), y0: r(l.y0), x1: r(l.x1), y1: r(l.y1), b: l.b, w: l.w.map((q) => [r(q[0]), r(q[1]), q[2]]) })); };

const viaPage = (src) => new Promise((done, no) => { const im = new Image(); im.onload = () => (im.naturalWidth ? done(im) : no(new Error('no size'))); im.onerror = () => no(new Error('not a picture')); im.src = src; });
async function openPicture(file) {
  const url = URL.createObjectURL(file); try { return await viaPage(url); } catch { try { return await viaPage(await window.computer.picture(file.from || file)); } catch { throw plainly('That file could not be opened. Try a PDF, a screenshot, a JPG or a PNG.'); } } finally { setTimeout(() => URL.revokeObjectURL(url), 60000); } /* iPhone photos and the like are opened by the Mac itself */
}
export async function pictureFile(file, photo) { /* photo: something will be cut out of it, so nobody needs the words on it */
  const im = await openPicture(file), w = im.naturalWidth, h = im.naturalHeight, z = Math.min(1, LONG / Math.max(w, h), Math.sqrt(MOST / (w * h))), plain = z === 1 && /^image\/(png|jpeg)$/.test(file.type); let bytes, W = w, H = h;
  if (plain) bytes = await file.arrayBuffer(); else { W = Math.round(w * z); H = Math.round(h * z); const c = canvas(W, H), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, W, H); bytes = await png(c); }
  const src = await keep(bytes, plain && file.type === 'image/jpeg' ? 'jpg' : 'png'); if (!photo) readLater(src, im, w, h); return { src, w: W, h: H, name: pageName(file.name) };
}

/* a cutout: its picture, and beside it the lines round it, where page.js looks for them */
/* a photo and its cutout that come with the app, for an example. Made with the app itself, so that its first start need not wait for one */
export async function readyMade() {
  const get = async (f) => { const r = await fetch('/example/' + f); if (!r.ok) throw new Error('missing ' + f); return r; }, keep = async (f, ext) => { const r = await window.computer.page.save({ bytes: new Uint8Array(await (await get(f)).arrayBuffer()), ext }); if (r.wrong) throw plainly(r.wrong); return r.src; };
  const src = await keep('coffee.jpg', 'jpg'), cut = await keep('cup.png', 'png'), words = await (await get('cup.json')).json(); await window.computer.page.keepWords({ src: cut, words }); return { src, w: 600, h: 400, name: 'coffee', cut, crop: words.box };
}
export async function keepCut(c, lines) { const r = await window.computer.page.save({ bytes: await png(c), ext: 'png' }); if (r.wrong) throw plainly('That cutout could not be kept. ' + r.wrong); const wrong = await window.computer.page.keepWords({ src: r.src, words: lines }); if (wrong) throw plainly('That cutout could not be kept. ' + wrong); return r.src; }

/* ---- PDFs ---- */
export async function openPdf(file) {
  try { return await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), cMapUrl: at('/lib/cmaps/'), cMapPacked: true, standardFontDataUrl: at('/lib/standard_fonts/'), wasmUrl: at('/lib/wasm/'), iccUrl: at('/lib/iccs/') }).promise; } catch (e) { console.warn(e); throw plainly(e && e.name === 'PasswordException' ? 'That PDF is locked with a password. Open it in Preview, export it without the password, and try again.' : 'That PDF could not be opened.'); }
}
export async function pdfThumb(doc, n, c) { const p = await doc.getPage(n), one = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 320 / one.width }); c.width = Math.round(v.width); c.height = Math.round(v.height); await p.render({ canvas: c, viewport: v }).promise; }
export async function pdfText(doc, n) { const t = await (await doc.getPage(n)).getTextContent(); return t.items.map((i) => (i.str || '') + (i.hasEOL ? ' ' : '')).join(''); }
export async function pdfPage(doc, n, name) {
  const p = await doc.getPage(n), one = p.getViewport({ scale: 1 }), z = Math.min(SHARP / one.width, LONG / one.height, Math.sqrt(MOST / (one.width * one.height))), v = p.getViewport({ scale: z }), c = canvas(Math.round(v.width), Math.round(v.height)); await p.render({ canvas: c, viewport: v }).promise;
  const lines = pdfWords(await p.getTextContent(), v, c), count = lines.reduce((a, l) => a + l.w.length, 0), odd = lines.reduce((a, l) => a + l.w.filter((q) => /[\uE000-\uF8FF\uFFFD]/.test(q[2])).length, 0), good = count >= 8 && odd < count * .2, src = await keep(await png(c), 'png', good ? lines : null);
  if (!good) readLater(src, c, c.width, c.height); return { src, w: c.width, h: c.height, name: doc.numPages > 1 ? `${name}, page ${n}` : name };
}
/* A PDF tells where each piece of a line starts and how wide it is, not where each word in it is. That is worked out from the widths of the letters, and then set right by looking for the gaps in the picture. */
function pdfWords(content, v, c) {
  const Z = c.width / 1000, pen = canvas(8, 8).getContext('2d'), rows = []; let row = null;
  content.items.forEach((it) => {
    if (it.str === undefined) return; if (!it.str.trim()) { if (it.hasEOL) row = null; return; } const t = pdfjs.Util.transform(v.transform, it.transform), size = Math.hypot(t[2], t[3]) / Z, x = t[4] / Z, y = t[5] / Z, wide = it.width * v.scale / Z; if (Math.abs(t[1]) > Math.abs(t[0]) * .05 || t[0] <= 0 || size < 1) return; /* upright or slanted words are left out */
    if (!row || Math.abs(row.y - y) > size * .35 || x < row.end - size * .6 || x > row.end + size * 2.2) rows.push((row = { y, size: 0, end: x, w: [], open: false })); if (size > row.size) { row.size = size; row.y = y; }
    pen.font = `100px ${(content.styles[it.fontName] || {}).fontFamily || 'sans-serif'}`; const all = pen.measureText(it.str).width || 1, to = (i) => x + wide * pen.measureText(it.str.slice(0, i)).width / all;
    for (const m of it.str.matchAll(/\S+/g)) { const a = to(m.index), b = to(m.index + m[0].length), last = row.w[row.w.length - 1]; if (last && m.index === 0 && row.open && a - last[1] < size * .14) { last[1] = b; last[2] += m[0]; } else row.w.push([a, b, m[0]]); }
    row.open = !/\s$/.test(it.str); row.end = x + wide; if (it.hasEOL) row = null;
  });
  const lines = rows.filter((r) => r.w.length).map((r) => ({ y0: r.y - r.size * .78, y1: r.y + r.size * .24, w: r.w, s: r.size })); lines.forEach((l) => settle(l, c, Z)); return round(paragraphs(lines.map(({ s, ...l }) => ({ ...l, x0: l.w[0][0], x1: l.w[l.w.length - 1][1] })))); /* eslint-disable-line no-unused-vars */
}
function settle(l, c, Z) { /* moves the ends of the words to the real gaps between them */
  const em = l.s * Z, x0 = Math.max(0, Math.floor(l.w[0][0] * Z - em)), x1 = Math.min(c.width, Math.ceil(l.w[l.w.length - 1][1] * Z + em)), y0 = Math.max(0, Math.round(l.y0 * Z)), y1 = Math.min(c.height, Math.round(l.y1 * Z)), n = x1 - x0, h = y1 - y0; if (n < 4 || h < 4) return;
  const d = c.getContext('2d').getImageData(x0, y0, n, h).data, lum = (i) => d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11, back = [lum(0), lum(n - 1), lum((h - 1) * n), lum(h * n - 1)].sort((a, b) => a - b)[2], ink = new Uint8Array(n), step = Math.max(1, Math.floor(h / 60));
  for (let i = 0; i < n; i++) for (let j = 0; j < h; j += step) if (Math.abs(lum(j * n + i) - back) > 46) { ink[i] = 1; break; }
  const gaps = []; for (let i = 0; i < n; i++) if (!ink[i]) { let k = i; while (k < n && !ink[k]) k++; if (k - i > em * .09) gaps.push([i, k]); i = k; }
  const px = (v) => v * Z - x0, un = (v) => (v + x0) / Z; for (let q = 0; q < l.w.length - 1; q++) { const mid = (px(l.w[q][1]) + px(l.w[q + 1][0])) / 2; let best = null, s = -1e9; gaps.forEach((g) => { const off = Math.max(g[0] - mid, 0, mid - g[1]); if (off > em * .9) return; const v = Math.min(g[1] - g[0], em) - off * .8; if (v > s) { s = v; best = g; } }); if (best && un(best[0]) > l.w[q][0] && un(best[1]) < l.w[q + 1][1]) { l.w[q][1] = un(best[0]); l.w[q + 1][0] = un(best[1]); } }
  const a = l.w[0], z = l.w[l.w.length - 1]; let i = Math.round(px(a[0]) - em * .35); while (i < n && i < px(a[1]) && (i < 0 || !ink[i])) i++; if (i < px(a[1])) a[0] = un(i); i = Math.round(px(z[1]) + em * .35); while (i > px(z[0]) && (i >= n || !ink[i])) i--; if (i > px(z[0])) z[1] = un(i + 1);
}

/* ---- typed words ---- */
export async function typedPage(o, typeset) { const { canvas: c, lines } = await typeset(o), src = await keep(await png(c), 'png', round(lines)); return { src, w: c.width, h: c.height, name: (o.title || '').trim().slice(0, 60) || 'Typed words', typed: { title: o.title, words: o.words, source: o.source, face: o.face } }; }
