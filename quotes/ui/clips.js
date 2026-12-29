/* What a clip is made of, all the sums about time and about pages that move, and the examples. The format is written down in AGENTS.md. */
import { copyShots, newId, relength } from '../../app/ui/maps.js';
import { find, short } from './words.js';
import { linesOf, readyMade, typedPage } from './read.js';
import { typeset } from './typeset.js';
export { alter, clock, copyShots, followShots, newId, relength, seconds, share, whenWords } from '../../app/ui/maps.js';

const C = () => window.PageCore;
export const newClipId = () => 'clip-' + new Date().toISOString().slice(0, 10) + '-' + Math.random().toString(36).slice(2, 10);
export const timed = (m) => typeof m.at === 'number';
export const bare = (text) => text.replace(/^["“”„«‘'\s]+|["“”»’'\s]+$/g, '') || text; /* without quotation marks of its own */
export const quoteName = (text) => (text ? `“${short(bare(text), 60)}”` : 'Part of the page');
export const POINTS = { label: 'Words', circle: 'Circle', arrow: 'Arrow' };
export const LONGEST = 120;

/* page: { src, w, h, name, typed } from read.js. A mark for it, and the shot that shows all of it */
export const pageMark = (page, o) => ({ id: newId(), kind: 'page', x: 0, y: 0, turn: 0, how: 'there', ...page, ...o });
export const pageShot = (m) => ({ id: newId(), name: m.name, secs: 2.2, cam: C().fitPage(m), on: m.id, whole: m.id, marks: [m] });
export const newClip = (page) => { if (!page.cut) return { name: page.name, look: 'field', shots: [pageShot(pageMark(page))] }; const cam = { x: 0, y: 0, w: 1600 }, m = pageMark(page, { when: 'after' }); Object.assign(m, stand(m, cam, [], 0)); return { name: page.name, look: 'field', shots: retime([{ id: newId(), name: page.name, secs: 3, cam, marks: [m] }]) }; };

/* Every shot is as long as it needs to be, unless somebody typed a length: then only longer if something could not be shown at all. Changes the shots it is given */
export function retime(shots) { const secs = shots.map((s, i) => (s.set ? Math.max(s.secs, Math.ceil(C().needs(shots, i, true) * 10 - 1e-6) / 10) : C().needs(shots, i))); relength(shots, secs); return shots; }
export const least = (shots) => shots.map((s, i) => C().needs(shots, i, true));

export const allPages = (shots) => shots.flatMap((s) => s.marks.filter((m) => m.kind === 'page'));
export const papers = (shots) => allPages(shots).filter((m) => !m.cut); /* what words can be on. A cutout is a page too, but one without words */
export const pageOf = (shots, id) => allPages(shots).find((m) => m.id === id);
export const shotOf = (shots, id) => shots.findIndex((s) => s.marks.some((m) => m.id === id));

/* A page was moved, turned, trimmed or made larger. The camera goes along in every shot that looks at it. Changes the shots it is given */
export function changePage(shots, id, o) {
  const old = pageOf(shots, id); if (!old) return; const now = { ...old, ...o }, z = (now.size || 1) / (old.size || 1);
  if ('crop' in o) { const r = C().rect(now), c = C().onDesk(old, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2); now.x = c[0]; now.y = c[1]; } /* what is left of it stays where it was */
  shots.forEach((s) => { s.marks = s.marks.map((m) => (m.id === id ? now : m)); if (s.whole === id) s.cam = C().fitPage(now); else if (s.on === id) { const p = C().onPage(old, s.cam.x, s.cam.y), q = C().onDesk(now, p[0], p[1]); s.cam = { x: q[0], y: q[1], w: s.cam.w * z }; } });
}
/* where a new page goes: on top of the last one, a little askew, or beside it */
export function place(page, last, beside, seed = 1) {
  if (!last) return {}; const b = C().boxOf(last), a = C().rect(page), w = (a[2] - a[0]) * (page.size || 1), wob = ((seed * 7919) % 97) / 97 - .5; if (beside) return { x: b[2] + 110 + w / 2, y: last.y, turn: 0 };
  return { x: last.x + wob * 90, y: last.y + (((seed * 104729) % 89) / 89 - .5) * 60, turn: Math.round((wob > 0 ? 1.2 : -1.2) * 10 + wob * 22) / 10 };
}
/* where a new cutout goes, and how large: where there is room in the picture. Somebody cut off by the bottom of the photo stands at the bottom of the picture, so that the cut is out of sight */
export function stand(m, cam, shots, i) {
  const r = C().rect(m), rw = r[2] - r[0], rh = r[3] - r[1], w = cam.w, h = w * 9 / 16, low = r[3] > C().tall(m) * .985, seen = shots.slice(0, i + 1).flatMap((s) => s.marks), pages = seen.filter((q) => q.kind === 'page'), dark = (shots[i] || { marks: [] }).marks.filter((q) => q.kind === 'hl'), hard = pages.filter((q) => q.cut).map((q) => C().boxOf(q)).concat(dark.map((q) => { const P = pages.find((p) => p.id === q.page); return P && C().around(q.boxes.flatMap((b) => C().corners(b).map((c) => C().onDesk(P, c[0], c[1])))); }).filter(Boolean)), soft = pages.filter((q) => !q.cut).map((q) => { const l = linesOf(q.src); return l && l.length ? C().boxOf(q, l.reduce((a, r2) => [Math.min(a[0], r2.x0), Math.min(a[1], r2.y0), Math.max(a[2], r2.x1), Math.max(a[3], r2.y1)], [1e9, 1e9, 0, 0])) : C().boxOf(q); }), /* of a page, the part with words */ size = Math.min(h * (low ? .82 : .68) / rh, w * (hard.length || soft.length ? .34 : .6) / rw);
  const both = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])), view = [cam.x - w / 2, cam.y - h / 2, cam.x + w / 2, cam.y + h / 2]; let best = null;
  for (const z of [1, .88, .76, .64, .52]) for (let f = .14; f < .87; f += .03) { /* every place across the picture, also a little smaller: words that are marked and other cutouts stay free, and little of it is outside */
    const W = rw * size * z, H = rh * size * z, x = cam.x + (f - .5) * w, y = low ? cam.y + h * .5 - H * .46 : cam.y + h * .02, b = [x - W * .54, y - H * .54, x + W * .54, y + H * .54], out = Math.max(0, view[0] - b[0]) + Math.max(0, b[2] - view[2]), bad = (hard.reduce((q, r2) => q + both(b, r2) * 14, 0) + soft.reduce((q, r2) => q + both(b, r2) * .35, 0) + out * H * 5) / (w * h) + (1 - z) * .35 + Math.abs(f - .5) * .03; if (!best || bad < best.bad) best = { bad, x, y, z, f };
  } return { x: best.x, y: best.y, size: size * best.z, how: low ? 'slide' : best.f < .4 ? 'left' : best.f > .6 ? 'right' : 'drop' };
}
/* the last shot in which this page is not yet covered by another */
export function clearUntil(shots, id) {
  const p = pageOf(shots, id), own = shotOf(shots, id), b = C().boxOf(p); for (let i = own; i < shots.length; i++) for (const m of shots[i].marks) { if (m.kind !== 'page' || m.cut || m.id === id || (i === own && shots[i].marks.indexOf(m) < shots[i].marks.indexOf(p))) continue; const q = C().boxOf(m), w = Math.min(b[2], q[2]) - Math.max(b[0], q[0]), h = Math.min(b[3], q[3]) - Math.max(b[1], q[1]); if (w > 0 && h > 0 && w * h > .25 * (b[2] - b[0]) * (b[3] - b[1])) return Math.max(own, i - 1); }
  return shots.length - 1;
}

export const fresh = (shots) => { /* the same clip with ids of its own, for a copy */
  const ids = new Map(), id = (v) => { if (v === undefined) return v; if (!ids.has(v)) ids.set(v, newId()); return ids.get(v); };
  return copyShots(shots).map((s) => ({ ...s, id: newId(), ...(s.on !== undefined ? { on: id(s.on) } : {}), ...(s.whole !== undefined ? { whole: id(s.whole) } : {}), ...(s.by !== undefined ? { by: id(s.by) } : {}), marks: s.marks.map((m) => ({ ...m, id: id(m.id), ...(m.page !== undefined ? { page: id(m.page) } : {}) })) }));
};

/* ---- put into "My clips" the first time the app is opened. The first three are in the public domain, the words of the last are our own and its photo is CC0 ---- */
const TELEGRAM = { face: 'type', title: 'Telegram to Mexico', source: 'Arthur Zimmermann, January 1917. Decoded text.', words: 'We intend to begin on the first of February unrestricted submarine warfare. We shall endeavor in spite of this to keep the United States of America neutral. In the event of this not succeeding, we make Mexico a proposal of alliance on the following basis: make war together, make peace together, generous financial support and an understanding on our part that Mexico is to reconquer the lost territory in Texas, New Mexico, and Arizona. The settlement in detail is left to you.\nYou will inform the President of the above most secretly as soon as the outbreak of war with the United States of America is certain.' };
const MOON = { face: 'book', title: 'We choose to go to the moon', source: 'John F. Kennedy, Rice University, 12 September 1962', words: 'We choose to go to the moon in this decade and do the other things, not because they are easy, but because they are hard, because that goal will serve to organize and measure the best of our energies and skills, because that challenge is one that we are willing to accept, one we are unwilling to postpone, and one which we intend to win.' };
const FIRST = { face: 'book', title: 'Amendment I', source: 'Constitution of the United States, 1791', words: 'Congress shall make no law respecting an establishment of religion, or prohibiting the free exercise thereof; or abridging the freedom of speech, or of the press; or the right of the people peaceably to assemble, and to petition the Government for a redress of grievances.' };
const COFFEE = { face: 'book', title: 'Coffee in London', source: 'An example page', words: 'The first coffee house in London opened in 1652. Within a few decades there were hundreds of them. People came for the news as much as for the coffee. In December 1675 the king ordered every one of them to close. He took it back within two weeks.' };
export async function examples() {
  const make = async (id, name, look, words, quotes, o) => {
    const page = await typedPage(words, typeset), lines = linesOf(page.src), p = pageMark({ ...page, ...o }), shots = [pageShot(p)];
    quotes.forEach(([text, more, shot]) => { const q = find(lines, text)[0]; if (!q) return; const m = { id: newId(), kind: 'hl', page: p.id, style: 'marker', when: 'after', boxes: q.boxes, from: q.from, to: q.to, text: q.text, name: quoteName(q.text), ...more }; if (shot === null) shots[shots.length - 1].marks.push(m); else shots.push({ id: newId(), name: short(bare(q.text), 26), secs: 4, cam: C().fitWords(p, q.boxes), on: p.id, by: m.id, marks: [m], ...shot }); });
    return { id, example: true, name, look, shots: retime(shots) };
  };
  const cup = async () => { /* a cutout beside the words */
    const c = await make('example-coffee', 'Coffee in London', 'field', COFFEE, [['the king ordered every one of them to close', { dim: true }]], { turn: -.8 }), s = copyShots(c.shots), first = s[0], b = C().boxOf(first.marks[0]), m = pageMark(await readyMade(), { when: 'after' }); first.cam = { ...first.cam, x: b[2] - (b[2] - b[0]) * .28 }; delete first.whole; first.mine = true; Object.assign(m, stand(m, first.cam, s, 0)); first.marks.push(m); return { ...c, shots: retime(s) };
  };
  return [
    await make('example-telegram', 'The telegram', 'field', TELEGRAM, [['make war together, make peace together', { dim: true }], ['reconquer the lost territory in Texas, New Mexico, and Arizona', { dim: true }]], { turn: -1.4 }),
    await make('example-moon', 'Because they are hard', 'news', MOON, [['not because they are easy, but because they are hard', { style: 'under' }, { angle: 'left' }], ['because they are hard', { style: 'ring' }, null]], { turn: .8, edge: 'torn' }),
    await make('example-first', 'Freedom of speech', 'night', FIRST, [['abridging the freedom of speech, or of the press', { style: 'tear' }]]),
    await cup().catch((e) => { console.error(e); return null; }), /* the app opens without it, too */
  ].filter(Boolean);
}
