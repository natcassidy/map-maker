/* What things are made of: crumpled paper, worn ink, marker strokes and the old papers lying about on the desk.
   Everything is worked out from numbers, always the same ones, so every window that draws a video has the same paper. page.js uses it as window.PageStuff. */
(() => {
  const { rnd, clamp, lerp, soft } = window.MapCore.kit, KEPT = {}, once = (k, f) => KEPT[k] || (KEPT[k] = f());
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

  /* soft hills that repeat at the edges: a list of N x N numbers from 0 to 1 */
  function hills(N, cells, seed) {
    const n = rnd(seed), g = Float32Array.from({ length: cells * cells }, () => n()), o = new Float32Array(N * N), at = new Float32Array(N), i0 = new Int32Array(N); for (let i = 0; i < N; i++) { const v = i / N * cells; i0[i] = Math.floor(v); const f = v - i0[i]; at[i] = f * f * (3 - 2 * f); }
    for (let y = 0; y < N; y++) { const a = i0[y] * cells, b = ((i0[y] + 1) % cells) * cells, f = at[y]; for (let x = 0; x < N; x++) { const l = i0[x], r = (l + 1) % cells, q = at[x]; o[y * N + x] = (g[a + l] * (1 - q) + g[a + r] * q) * (1 - f) + (g[b + l] * (1 - q) + g[b + r] * q) * f; } } return o;
  }
  /* Paper that was once crumpled and smoothed out again. Each fold is a kink in the sheet that runs out at both ends; the light comes from the top left.
     -> two pictures that repeat: `shade`, to darken with, and `rub`, to lighten with, where the ink has come off along the folds */
  const crumpled = () => once('crumpled', () => {
    const N = 1024, n = rnd(4021), H = new Float32Array(N * N), rub = new Float32Array(N * N);
    for (let f = 0; f < 46; f++) {
      const big = f < 12, cx = n(), cy = n(), a = n() * Math.PI, nx = Math.cos(a), ny = Math.sin(a), long = big ? .3 + .2 * n() : .07 + .16 * n(), wide = long * (big ? .5 : .62), up = (n() < .5 ? -1 : 1) * (big ? .5 : .8) * (.5 + .7 * n()), bend = (n() - .5) * 1.1, R = Math.min(.499, Math.hypot(long, wide)), r = Math.ceil(R * N), X = Math.round(cx * N), Y = Math.round(cy * N);
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const u = i / N, v = j / N, al = -u * ny + v * nx, d = u * nx + v * ny + bend * al * al, p = al / long, q = d / wide, e = 1 - p * p - q * q; if (e <= 0) continue; const k = ((Y + j) & (N - 1)) * N + ((X + i) & (N - 1)); H[k] += up * Math.abs(d) * e * e; const c = Math.abs(d) * N; if (c < 1.7) rub[k] = Math.max(rub[k], (1 - c / 1.7) * e * (big ? .9 : .6)); }
    }
    const w1 = hills(N, 9, 7), w2 = hills(N, 40, 8), w3 = hills(N, 200, 9), blot = hills(N, 5, 10), shade = canvas(N, N), worn = canvas(N, N), a = shade.getContext('2d'), b = worn.getContext('2d'), A = a.createImageData(N, N), B = b.createImageData(N, N);
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      const l = y * N + ((x + N - 1) & (N - 1)), t = ((y + N - 1) & (N - 1)) * N + x, slope = ((H[i] - H[l]) * .72 + (H[i] - H[t]) * .92) * N, wave = ((w1[i] - w1[l]) + (w1[i] - w1[t])) * 9 + ((w2[i] - w2[l]) + (w2[i] - w2[t])) * 2.2, v = clamp(.9 + slope * .2 + wave * .16 - .07 * soft((blot[i] - .45) * 3) + (w3[i] - .5) * .035), j = i * 4;
      A.data[j] = 255 * Math.min(1, v * 1.01); A.data[j + 1] = 255 * v; A.data[j + 2] = 255 * v * (.985 - .03 * soft((blot[i] - .45) * 3)); A.data[j + 3] = 255; const q = 255 * clamp(rub[i] * (.35 + w3[i] * .9)); B.data[j] = B.data[j + 1] = B.data[j + 2] = q; B.data[j + 3] = 255;
    }
    a.putImageData(A, 0, 0); b.putImageData(B, 0, 0); return { shade, rub: worn, N };
  });
  /* ink that did not take everywhere: small light specks, thicker in some places than in others */
  const specks = () => once('specks', () => {
    const N = 1024, a = hills(N, 256, 21), b = hills(N, 128, 22), c = hills(N, 14, 23), d = hills(N, 340, 24), o = canvas(N, N), x = o.getContext('2d'), I = x.createImageData(N, N); for (let i = 0; i < N * N; i++) { const thin = .74 - .16 * c[i], v = clamp((a[i] * .5 + b[i] * .2 + d[i] * .3 - thin + .08) * 7) * .75 + .1 * d[i]; I.data[i * 4] = 255 * v; I.data[i * 4 + 1] = 250 * v; I.data[i * 4 + 2] = 236 * v; I.data[i * 4 + 3] = 255; } x.putImageData(I, 0, 0); return o;
  });
  /* fills what is there with one of them. `wide`: how many steps of the page one round of the picture covers */
  function fill(c, pic, wide, box, how, much, seed = 0) { c.save(); const p = c.createPattern(pic, 'repeat'), z = wide / pic.width; p.setTransform(new DOMMatrix([z, 0, 0, z, (seed * 37) % wide, (seed * 91) % wide])); c.globalCompositeOperation = how; c.globalAlpha *= much; c.imageSmoothingQuality = 'medium'; c.fillStyle = p; c.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]); c.restore(); }

  /* one sweep of a real marker: thin streaks along it, a darker rim where the ink collects, and a blot where the tip was put down */
  function ink(c, path, r, col, seed) {
    const n = rnd(seed * 31 + 5), h = r[3] - r[1], x0 = r[0] - h * .3, wide = r[2] - r[0] + h * .6; c.save(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = .9; c.fillStyle = col; c.fill(path); c.clip(path);
    for (let i = 0, y = r[1]; y < r[3]; i++) { const t = h * (.02 + .07 * n()); c.globalAlpha = .04 + .2 * n() * n(); if (n() < .3) { c.globalCompositeOperation = 'screen'; c.globalAlpha *= .8; c.fillStyle = '#FFF7D8'; } else { c.globalCompositeOperation = 'multiply'; c.fillStyle = col; } const s = n() < .35 ? n() * wide * .7 : 0; c.fillRect(x0 + s, y, wide - s, t); y += t * (.8 + n()); }
    c.globalCompositeOperation = 'multiply'; c.globalAlpha = .28; c.strokeStyle = col; c.lineWidth = h * .11; c.stroke(path); const g = c.createRadialGradient(r[0], (r[1] + r[3]) / 2, 0, r[0], (r[1] + r[3]) / 2, h * .7); g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)'); c.globalAlpha = .3; c.fillStyle = g; c.fillRect(x0, r[1] - h * .2, h * 1.2, h * 1.4); c.restore();
  }

  /* ---- old papers that lie about under the page. Nobody reads them ---- */
  const KINDS = {
    kraft: (c, w, h) => { c.fillStyle = '#A98556'; c.fillRect(0, 0, w, h); },
    news: (c, w, h, n) => { c.fillStyle = '#D8D0BC'; c.fillRect(0, 0, w, h); const cols = Math.max(2, Math.round(w / 210)), g = w / cols; for (let i = 0; i < cols; i++) { let y = 40 + n() * 30; const x = i * g + 18, W = g - 34; while (y < h - 30) { const what = n(); if (what < .1) { c.fillStyle = 'rgba(30,26,20,.82)'; for (let q = 0; q < 2; q++) { let a = x; while (a < x + W * (q ? .7 : .96)) { const l = 26 + n() * 46; c.fillRect(a, y, Math.min(l, x + W - a), 15); a += l + 9; } y += 25; } y += 8; } else if (what < .15) { const H = 90 + n() * 80; c.fillStyle = 'rgba(40,35,28,.55)'; c.fillRect(x, y, W, H); c.fillStyle = 'rgba(216,208,188,.35)'; c.beginPath(); c.arc(x + W * (.35 + .3 * n()), y + H * .5, H * .28, 0, 7); c.fill(); y += H + 14; } else { c.fillStyle = 'rgba(30,26,20,.62)'; const rows = 4 + Math.floor(n() * 9); for (let q = 0; q < rows && y < h - 24; q++) { let a = x; const end = x + W * (q === rows - 1 ? .3 + .5 * n() : 1); while (a < end - 4) { const l = Math.min(4 + n() * 21, end - a); c.fillRect(a, y, l, 4.4); a += l + 3.6; } y += 9.4; } y += 7; } } } },
    squares: (c, w, h) => { c.fillStyle = '#DDD9C8'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(70,110,130,.34)'; for (let i = 0; i * 22 < Math.max(w, h); i++) { c.lineWidth = i % 5 ? .8 : 1.8; c.beginPath(); c.moveTo(i * 22, 0); c.lineTo(i * 22, h); c.moveTo(0, i * 22); c.lineTo(w, i * 22); c.stroke(); } },
    card: (c, w, h) => { c.fillStyle = '#2A2723'; c.fillRect(0, 0, w, h); },
    red: (c, w, h) => { c.fillStyle = '#9E2B22'; c.fillRect(0, 0, w, h); },
  };
  const old = (kind, seed) => once('old' + kind + seed, () => { const c = canvas(900, 1200), x = c.getContext('2d'); KINDS[kind](x, 900, 1200, rnd(700 + seed)); fill(x, crumpled().shade, 760, [0, 0, 900, 1200], 'multiply', 1, seed); fill(x, crumpled().rub, 760, [0, 0, 900, 1200], 'screen', .4, seed); fill(x, specks(), 420, [0, 0, 900, 1200], 'screen', .3, seed); return c; });
  /* round a page of w x h: which papers, where, and how they are turned. Always the same ones round the same page */
  function pile(seed, w, h, look) {
    const n = rnd(seed % 99991 + 13), all = look === 'night' ? ['card', 'news', 'squares', 'kraft'] : look === 'news' ? ['news', 'card', 'news', 'red'] : ['news', 'kraft', 'squares', 'card'], spots = [[-.56, -.3, -9], [.58, .24, 7], [.42, -.52, 13], [-.44, .5, 5]], s = Math.sqrt(w * h);
    return all.map((kind, i) => { const [x, y, a] = spots[i], big = s * (.72 + .25 * n()) * (i === 3 ? .7 : 1); return { kind, seed: i, x: x * w + (n() - .5) * s * .12, y: y * h + (n() - .5) * s * .12, turn: a + (n() - .5) * 9, w: big * .86, h: big * 1.15, torn: 60 + i * 7 }; }).reverse();
  }
  window.PageStuff = { crumpled, specks, fill, ink, old, pile, lerp };
})();
