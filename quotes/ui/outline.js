/* From "how much does each dot belong to the thing" (a mask: numbers from 0 to 1) to a cutout: the picture without its background, and the lines a pair of scissors would follow. */
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });

/* ---- sums on masks ---- */
export function boxOf(m, w, h, least = .5) { let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x] > least) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; } return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1]; }
function smooth(a, w, h, r) { /* every dot becomes the average of its neighbours up to r away */
  const pass = (src, n, m, step, next) => { const o = new Float32Array(src.length); for (let j = 0; j < m; j++) { let s = 0, c = 0; const at = (i) => j * next + i * step; for (let i = 0; i < Math.min(r, n); i++) { s += src[at(i)]; c++; } for (let i = 0; i < n; i++) { if (i + r < n) { s += src[at(i + r)]; c++; } if (i - r - 1 >= 0) { s -= src[at(i - r - 1)]; c--; } o[at(i)] = s / c; } } return o; }; return pass(pass(a, w, h, 1, w), h, w, w, 1);
}
export function toEdges(m, light, w, h, r = 6, e = .0009) { /* moves a rough edge to where the photo itself has one (a "guided filter"). light: the photo in grey, 0 to 1 */
  const S = (a) => smooth(a, w, h, r), n = m.length, mul = (a, b) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = a[i] * b[i]; return o; }, mI = S(light), mP = S(m), cIP = S(mul(light, m)), cII = S(mul(light, light)), a = new Float32Array(n), b = new Float32Array(n); for (let i = 0; i < n; i++) { a[i] = (cIP[i] - mI[i] * mP[i]) / (cII[i] - mI[i] * mI[i] + e); b[i] = mP[i] - a[i] * mI[i]; }
  const A = S(a), B = S(b), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = crisp(A[i] * light[i] + B[i]); return o;
}
export const crisp = (v, a = .2, b = .8) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export function near(m, w, h, r) { /* 1 inside and close by, 0 further away than about r */ const s = smooth(m, w, h, Math.max(1, Math.round(r))), o = new Float32Array(m.length); for (let i = 0; i < o.length; i++) o[i] = Math.min(1, s[i] * 12); return o; }
export function alike(a, b) { let both = 0, any = 0; for (let i = 0; i < a.length; i++) { both += Math.min(a[i], b[i]); any += Math.max(a[i], b[i]); } return any ? both / any : 0; }
export function resize(m, w, h, W, H, [x0, y0, x1, y1] = [0, 0, w, h]) { /* part of a mask at another size. Outside it there is nothing */
  const o = new Float32Array(W * H), at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : m[y * w + x]); for (let j = 0; j < H; j++) { const y = y0 + (j + .5) / H * (y1 - y0) - .5, a = Math.floor(y), v = y - a; for (let i = 0; i < W; i++) { const x = x0 + (i + .5) / W * (x1 - x0) - .5, b = Math.floor(x), u = x - b; o[j * W + i] = (at(b, a) * (1 - u) + at(b + 1, a) * u) * (1 - v) + (at(b, a + 1) * (1 - u) + at(b + 1, a + 1) * u) * v; } } return o;
}
export function tidy(m, w, h) { /* crumbs go, and pinholes are closed */
  const mark = new Int32Array(w * h), size = [0], sort = [0], stack = []; for (let s = 0; s < mark.length; s++) { if (mark[s]) continue; const on = m[s] > .5, n = size.length; let c = 0; mark[s] = n; stack.push(s); while (stack.length) { const i = stack.pop(), x = i % w; c++; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < mark.length && !mark[j] && (m[j] > .5) === on) { mark[j] = n; stack.push(j); } } size.push(c); sort.push(on); }
  let big = 0; size.forEach((c, i) => { if (sort[i]) big = Math.max(big, c); }); const o = m.slice(); for (let i = 0; i < o.length; i++) { const n = mark[i]; if (sort[n] && size[n] < big * .004) o[i] = 0; else if (!sort[n] && size[n] < big * .0006) o[i] = 1; } const close = near(o.map((v) => (v > .5 ? 1 : 0)), w, h, 6); for (let i = 0; i < o.length; i++) o[i] *= close[i]; return o;
}
function away(on, w, h) { /* for every dot, how far it is to the nearest dot that is on */
  const FAR = 1e12, f = new Float64Array(w * h), n = Math.max(w, h), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), q = new Float64Array(n); for (let i = 0; i < f.length; i++) f[i] = on(i) ? 0 : FAR;
  const run = (at, step, len) => { for (let i = 0; i < len; i++) q[i] = f[at + i * step]; let k = 0; v[0] = 0; z[0] = -FAR; z[1] = FAR; for (let i = 1; i < len; i++) { let s; do { const r = v[k]; s = (q[i] + i * i - q[r] - r * r) / (2 * i - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = i; z[k] = s; z[k + 1] = FAR; } k = 0; for (let i = 0; i < len; i++) { while (z[k + 1] < i) k++; d[i] = (i - v[k]) ** 2 + q[v[k]]; } for (let i = 0; i < len; i++) f[at + i * step] = d[i]; };
  for (let x = 0; x < w; x++) run(x, w, h); for (let y = 0; y < h; y++) run(y * w, 1, w); const o = new Float32Array(f.length); for (let i = 0; i < o.length; i++) o[i] = Math.sqrt(Math.min(f[i], 1e10)); return o;
}

/* ---- lines ---- */
function rings(f, w, h) { /* the closed lines where a field of numbers passes zero */
  const next = new Map(), where = new Map(), at = (x, y) => f[y * w + x], H = (x, y) => { const a = at(x, y), b = at(x + 1, y), k = 2 * (y * w + x); where.set(k, [x + a / (a - b), y]); return k; }, V = (x, y) => { const a = at(x, y), b = at(x, y + 1), k = 2 * (y * w + x) + 1; where.set(k, [x, y + a / (a - b)]); return k; };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const c = (at(x, y) > 0 ? 1 : 0) + (at(x + 1, y) > 0 ? 2 : 0) + (at(x + 1, y + 1) > 0 ? 4 : 0) + (at(x, y + 1) > 0 ? 8 : 0); if (!c || c === 15) continue; const T = () => H(x, y), B = () => H(x, y + 1), L = () => V(x, y), R = () => V(x + 1, y), go = (a, b) => next.set(a, b);
    if (c === 1) go(L(), T()); else if (c === 2) go(T(), R()); else if (c === 3) go(L(), R()); else if (c === 4) go(R(), B()); else if (c === 5) { go(L(), T()); go(R(), B()); } else if (c === 6) go(T(), B()); else if (c === 7) go(L(), B()); else if (c === 8) go(B(), L()); else if (c === 9) go(B(), T()); else if (c === 10) { go(T(), R()); go(B(), L()); } else if (c === 11) go(B(), R()); else if (c === 12) go(R(), L()); else if (c === 13) go(R(), T()); else go(T(), L());
  }
  const out = []; while (next.size) { const s = next.keys().next().value, ring = []; let k = s; while (next.has(k)) { ring.push(where.get(k)); const n = next.get(k); next.delete(k); k = n; } if (ring.length > 3) out.push(ring); } return out;
}
const area = (r) => { let a = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; }); return a / 2; };
function straighter(ring, off) { /* leaves out every point that lies less than `off` from the line without it: short straight snips, as scissors make */
  const n = ring.length; if (n < 8) return ring; let far = 0, best = 0; ring.forEach((p, i) => { const d = Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]); if (d > best) { best = d; far = i; } }); const keep = new Uint8Array(n + 1); keep[0] = keep[far] = keep[n] = 1; const P = (i) => ring[i % n], todo = [[0, far], [far, n]];
  while (todo.length) { const [a, b] = todo.pop(), A = P(a), B = P(b), dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1; let k = -1, m = off; for (let i = a + 1; i < b; i++) { const p = P(i), d = Math.abs((p[0] - A[0]) * dy - (p[1] - A[1]) * dx) / l; if (d > m) { m = d; k = i; } } if (k > 0) { keep[k] = 1; todo.push([a, k], [k, b]); } } return ring.filter((_, i) => keep[i]);
}
function tornRing(ring, step, much, seed, wider = 0) { /* the same line, but ripped by hand */
  let k = seed; const rnd = () => { k = (k * 16807) % 2147483647; return k / 2147483647; }, out = []; let low = 0, left = 0; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; for (let t = left; t < l; t += step) { low = low * .86 + (rnd() - .5) * .8; const d = (low + (rnd() - .5) * (rnd() < .25 ? 1.1 : .35)) * much - wider; out.push([a[0] + (b[0] - a[0]) * t / l + nx * d, a[1] + (b[1] - a[1]) * t / l + ny * d]); left = t + step - l; } if (left < 0) left = 0; }); return out;
}

/* The four edges a cutout can have, as lines in the measures of the page (1000 across the photo).
   white, wide: paper left round it. torn: a strip of the photo left round it, and `rip`, the white fibres outside that. none: the thing itself */
export function outlines(mask, w, h) {
  const b = boxOf(mask, w, h); if (!b) return null; const S = Math.sqrt((b[2] - b[0]) * (b[3] - b[1])), room = S * .16 + 4, R = [b[0] - room, b[1] - room, b[2] + room, b[3] + room], z = Math.min(2, 760 / Math.max(R[2] - R[0], R[3] - R[1])), W = Math.round((R[2] - R[0]) * z), H = Math.round((R[3] - R[1]) * z), m = resize(mask, w, h, W, H, R), s = S * z, k = 1000 / w, out = away((i) => m[i] > .5, W, H);
  const page = (rs) => rs.map((r) => r.map((p) => [(p[0] + .5) / W * (R[2] - R[0]) + R[0], (p[1] + .5) / H * (R[3] - R[1]) + R[1]].map((v) => Math.round(v * k * 10) / 10))), big = (rs, hole) => rs.filter((r) => Math.abs(area(r)) > (area(r) * area(rs.reduce((a, q) => (Math.abs(area(q)) > Math.abs(area(a)) ? q : a), rs[0])) > 0 ? 30 : hole));
  const grown = (D, c) => { const lim = D + c, inn = away((i) => out[i] > lim, W, H), f = new Float32Array(inn.length); for (let i = 0; i < f.length; i++) f[i] = inn[i] - c; const g = smooth(f, W, H, 1); for (let x = 0; x < W; x++) g[x] = g[(H - 1) * W + x] = -1; for (let y = 0; y < H; y++) g[y * W] = g[y * W + W - 1] = -1; return big(rings(g, W, H), s * s * .004); }; /* wider by D, with narrow gaps (up to c) closed: nobody cuts between fingers */
  const bare = smooth(m, W, H, 1).map((v) => v - .5); for (let x = 0; x < W; x++) bare[x] = bare[(H - 1) * W + x] = -1; const torn = grown(s * .05, s * .07);
  return { white: page(grown(Math.max(2.2, s * .016), s * .02).map((r) => straighter(r, s * .0032))), wide: page(grown(s * .042, s * .045).map((r) => straighter(r, s * .006))), torn: page(torn.map((r) => tornRing(straighter(r, s * .004), s * .0105, s * .014, 77))), rip: page(torn.map((r) => tornRing(straighter(r, s * .004), s * .0105, s * .014, 77, s * .006 + 1).map((p, i) => [p[0] + Math.sin(i * 1.7) * s * .003, p[1] + Math.cos(i * 2.3) * s * .003]))), none: page(big(rings(bare, W, H), 6).map((r) => straighter(r, .35))) };
}

/* The picture itself, cut down to the thing. What shines through at a soft edge is the colour of the thing, not of the old background */
export function cutPicture(im, mask, w, h) {
  const b = boxOf(mask, w, h, .02), box = [Math.max(0, b[0] - 2), Math.max(0, b[1] - 2), Math.min(w, b[2] + 2), Math.min(h, b[3] + 2)], z = Math.min(im.naturalWidth / w, 3200 / Math.max(box[2] - box[0], box[3] - box[1])), W = Math.round((box[2] - box[0]) * z), H = Math.round((box[3] - box[1]) * z);
  const stencil = (f) => { const c = canvas(box[2] - box[0], box[3] - box[1]), x = c.getContext('2d'), d = x.createImageData(c.width, c.height); for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) d.data[(j * c.width + i) * 4 + 3] = 255 * f(mask[(j + box[1]) * w + i + box[0]]); x.putImageData(d, 0, 0); return c; };
  const through = (s) => { const c = canvas(W, H), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; const q = im.naturalWidth / w; x.drawImage(im, box[0] * q, box[1] * q, (box[2] - box[0]) * q, (box[3] - box[1]) * q, 0, 0, W, H); x.globalCompositeOperation = 'destination-in'; x.drawImage(s, 0, 0, W, H); return c; };
  const inner = through(stencil((v) => crisp(v, .82, .99))), c = canvas(W, H), x = c.getContext('2d'); x.filter = `blur(${Math.max(2, 3 * z)}px)`; for (let i = 0; i < 6; i++) x.drawImage(inner, 0, 0); x.filter = 'none'; x.drawImage(inner, 0, 0); x.imageSmoothingQuality = 'high'; x.globalCompositeOperation = 'destination-in'; x.drawImage(stencil((v) => v), 0, 0, W, H);
  const k = 1000 / w; return { canvas: c, box: box.map((v) => Math.round(v * k * 100) / 100) };
}
