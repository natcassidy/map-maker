/* Which words are where on a page, and everything done with them: picking a passage by dragging, whole sentences, and finding a quote that was typed or pasted.
   Words of a page: a list of lines in reading order, { x0, y0, x1, y1, b, w: [[x0, x1, 'word'], ...] }. b: which paragraph. Measures of the page: 1000 across. */

/* Lines that belong together: the same size, close under each other, and side by side in no column of their own */
export function paragraphs(lines) {
  let b = 0; lines.forEach((l, i) => {
    const p = lines[i - 1]; if (p) { const h = l.y1 - l.y0, q = p.y1 - p.y0, gap = l.y0 - p.y1, over = Math.min(l.x1, p.x1) - Math.max(l.x0, p.x0); if (Math.max(h, q) / Math.min(h, q) > 1.3 || gap > .85 * Math.max(h, q) || gap < -.7 * h || over < 0) b++; } l.b = b;
  }); return lines;
}

const flat = (lines) => lines.flatMap((l, i) => l.w.map((w, j) => ({ l: i, j, t: w[2], x0: w[0], x1: w[1], b: l.b })));
const gapTo = (l, w, x, y) => { const dx = Math.max(w[0] - x, 0, x - w[1]), dy = Math.max(l.y0 - y, 0, y - l.y1); return Math.hypot(dx, dy * 1.6); };

/* the word nearest to a spot: { l, j, far }. far: how many line heights away it is */
export function nearest(lines, x, y) {
  let best = null, bd = 1e9; lines.forEach((l, i) => { if (Math.max(l.y0 - y, y - l.y1) * 1.6 > bd) return; l.w.forEach((w, j) => { const d = gapTo(l, w, x, y); if (d < bd) { bd = d; best = { l: i, j, far: d / (l.y1 - l.y0) }; } }); }); return best;
}

const first = (a, b) => (a.l < b.l || (a.l === b.l && a.j <= b.j) ? [a, b] : [b, a]);
/* the passage from one word to another: a box for each line, and the words themselves */
export function passage(lines, a, b) {
  if (!a || !b) return null; [a, b] = first(a, b); const boxes = [], text = [];
  for (let i = a.l; i <= b.l; i++) { const l = lines[i], from = i === a.l ? a.j : 0, to = i === b.l ? b.j : l.w.length - 1; if (!l.w[from] || !l.w[to]) continue; boxes.push([l.w[from][0], l.y0, l.w[to][1], l.y1].map((v) => Math.round(v * 10) / 10)); for (let j = from; j <= to; j++) text.push(l.w[j][2]); }
  return boxes.length ? { boxes, text: tidy(text), from: [a.l, a.j], to: [b.l, b.j] } : null;
}
const tidy = (t) => t.join(' ').replace(/(\p{L})- (?=\p{Ll})/gu, '$1').replace(/\s+/g, ' ').trim(); /* a word broken at the end of a line */

/* the sentence a word is in. Never past the end of its paragraph */
const ENDS = /[.!?…]["”’'»)\]]*$/, SHORT = /^(mr|mrs|ms|dr|st|no|vs|gen|sen|rep|gov|prof|jr|sr|u\.s|u\.k|u\.n|e\.g|i\.e|[a-z])\.$/i;
export function sentence(lines, at) {
  const all = flat(lines), i = all.findIndex((w) => w.l === at.l && w.j === at.j); if (i < 0) return null; const ends = (w) => ENDS.test(w.t) && !SHORT.test(w.t); let a = i, b = i;
  while (a > 0 && all[a - 1].b === all[i].b && !ends(all[a - 1])) a--; while (b < all.length - 1 && all[b + 1].b === all[i].b && !ends(all[b])) b++; return passage(lines, all[a], all[b]);
}

/* ---- finding a quote ---- */
const plain = (t) => t.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
function alike(a, b) { /* the same word, or one letter off: a scan is never read perfectly */
  if (a === b) return 1; if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return 0; let i = 0, j = 0, off = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++off > 1) return 0; if (a.length >= b.length) i++; if (b.length >= a.length) j++; } return .8;
}
/* passages that say this, best first. A short text has to be there word for word, though the last word may be half typed; of a long one a few words may differ */
export function find(lines, text, most = 8) {
  const want = String(text).split(/\s+/).map(plain).filter(Boolean), all = flat(lines).map((w) => ({ ...w, p: plain(w.t) })).filter((w) => w.p), out = []; if (!want.length) return out;
  for (let i = 0; i < all.length; i++) {
    let k = i, hit = 0, end = i - 1; for (let n = 0; n < want.length && k < all.length; n++) {
      const last = n === want.length - 1, is = (q) => all[q] && (alike(all[q].p, want[n]) || (last && all[q].p.startsWith(want[n]) ? 1 : 0)); let s = is(k), at = k; if (!s && want.length > 3) { if ((s = is(k + 1) * .7)) at = k + 1; else if (all[k + 1] && all[k].p + all[k + 1].p === want[n]) { s = .9; at = k + 1; } } /* a word too many on the page, or one that was broken in two */
      if (s) { hit += s; end = at; k = at + 1; } else if (want.length <= 3 || n === 0) { hit = 0; break; } else if (all[k + 1] && want[n + 1] && alike(all[k + 1].p, want[n + 1])) k++;
    }
    const score = hit / want.length; if (score >= (want.length > 3 ? .72 : .75) && end >= i) out.push({ score, ...passage(lines, all[i], all[end]) });
  }
  return out.sort((a, b) => b.score - a.score || a.from[0] - b.from[0]).slice(0, most);
}

/* the words round a passage, for the list of what was found */
export function context(lines, p) { const all = flat(lines), i = all.findIndex((w) => w.l === p.from[0] && w.j === p.from[1]); return all.slice(Math.max(0, i - 5), i).map((w) => w.t).join(' '); }
export const short = (t, n = 44) => (t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '…' : t);
