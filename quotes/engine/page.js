/* Draws pages lying on a desk, and what is marked on them. The sister of engine/engine.js, which it needs: the looks, the paper and the pen come from there.
   It answers the same calls (load, frame, ready, render, plan ...), so the exporter and the small pictures of the map app work for it unchanged.
   frame() works out one moment and depends only on what it is given: the same time always gives the same picture. */
(() => {
  const MAP = window.MapCore, STUFF = window.PageStuff, { soft, push, lerp, clamp, rnd, pen, loop, paperGrain } = MAP.kit;
  const SHEET = 1000, F = 1.6, RAD = Math.PI / 180; /* SHEET: every page is this wide on the desk. F: how far away the camera is, in frame widths */

  /* ---- looks: the names and the pens of the map app, and what a desk needs besides. film: as if it was shot with a camera, on paper that has been about. Clean has none of that ---- */
  const DESKS = {
    field: { desk: '#3B3024', wear: .5, sheet: '#F7F0E0', aged: '#D9BE8C', grain: .3, fold: 1, shade: .85, dim: ['#120C05', .62], marker: ['#FFEB1A', '#FF9A52', '#86E08F', '#7FC4F5', '#F59AD0'], film: { grain: 1, leak: 1, hard: .5, tint: [1.05, 1.02, .97], lift: [.03, .025, .018], vig: .55 } },
    night: { desk: '#11161B', wear: .3, sheet: '#D8D2C4', aged: '#8E8672', grain: .24, shade: .95, dim: ['#020406', .72], marker: ['#FFDC1E', '#FF8A4C', '#6FDCA8', '#74B4FF', '#EE93D6'], film: { grain: 1.15, leak: .8, hard: .62, tint: [.98, 1, 1.03], lift: [.012, .018, .026], vig: .74 } },
    news: { desk: '#8D887C', wear: .4, sheet: '#EFECE2', aged: '#B8B2A0', grain: .26, shade: .7, dim: ['#14120E', .56], marker: ['#FF5747', '#FFE01F', '#7CCBF2', '#8EDC98', '#CFC9BA'], film: { grain: 1.1, leak: .35, hard: .6, tint: [1.01, 1, .97], lift: [.03, .029, .026], vig: .5 } },
    clean: { desk: '#D5E1E9', wear: 0, sheet: '#FFFFFF', grain: 0, shade: .28, dim: ['#1B2A36', .5], marker: ['#FFE04A', '#FFB08F', '#A5E7BF', '#A8CDFC', '#E4B7F2'] },
  };
  const LOOKS = {}; Object.keys(DESKS).forEach((k) => { const M = MAP.looks[k]; LOOKS[k] = { ...M, ...DESKS[k], pens: [M.pen, ...M.hl.filter((c) => c !== M.pen).slice(0, 4)] }; });
  const inks = (look, m) => { const K = LOOKS[look] || LOOKS.field; return m.kind === 'hl' && (!m.style || m.style === 'marker' || m.style === 'tear') ? K.marker : K.pens; };
  const inkOf = (look, m) => { const l = inks(look, m); return l[m.ink || 0] || l[0]; };

  /* ---- the pictures of the pages: each one also at a half, a quarter ... of its size, so that small letters neither shimmer nor pop while the camera moves ---- */
  const SHEETS = new Map(); let folder = '/pages/', waiting = [], waking = 0;
  const wake = () => { if (!waking) waking = setTimeout(() => { waking = 0; waiting.forEach((f) => f()); }, 30); };
  function sheet(src, tone, cut) { /* tone: 'grey' or 'dots', as printed in a newspaper. cut: the picture of a cutout, see-through round the thing. Then `s.cut` holds the lines round it */
    const key = src + '|' + (tone || ''); let s = SHEETS.get(key); if (s) return s; s = { levels: null, bad: false }; SHEETS.set(key, s);
    s.wait = Promise.all([cut ? linesRound(src).then((c) => { s.cut = c; }) : 0, new Promise((done) => {
      const im = new Image(); im.onerror = () => { s.bad = true; done(); wake(); };
      im.onload = () => {
        const put = (from, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'low'; if (!cut) { x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, w, h); } x.drawImage(from, 0, 0, w, h); return c; };
        const l = [printed(put, im, tone, cut)]; while (Math.min(l[l.length - 1].width, l[l.length - 1].height) > 160) { const a = l[l.length - 1]; l.push(put(a, Math.round(a.width / 2), Math.round(a.height / 2))); }
        s.levels = l; done(); wake();
      }; im.src = /^(data|blob):/.test(src) ? src : folder + src;
    })]);
    return s;
  }
  function printed(put, im, tone, cut) { /* the picture at its own size, or in black and white, or made of dots */
    const w = im.naturalWidth, h = im.naturalHeight; if (!tone) return put(im, w, h); const cell = tone === 'dots' ? Math.sqrt(w * h) / (cut ? 135 : 190) : 0, z = cell ? Math.max(1, Math.min(4, 9 / cell, Math.sqrt(14e6 / (w * h)))) : 1, W = Math.round(w * z), H = Math.round(h * z), c = put(im, W, H), x = c.getContext('2d'), d = x.getImageData(0, 0, W, H), p = d.data, q = Math.PI * Math.SQRT2 / (cell * z || 1);
    const grey = new Uint32Array(256); let all = 0; for (let i = 0; i < p.length; i += 4) if (p[i + 3] > 128) { grey[(p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8]++; all++; } const part = (f) => { let n = 0; for (let v = 0; v < 256; v++) { n += grey[v]; if (n >= all * f) return v; } return 255; }, lo = part(.01), hi = Math.max(lo + 40, part(.99)); /* from its own darkest to its own lightest */
    for (let y = 0, i = 0; y < H; y++) for (let X = 0; X < W; X++, i += 4) { let v = clamp(((p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) / 256 - lo) / (hi - lo)); v = v * .65 + .35 * v * v * (3 - 2 * v); if (cell) { const a = (X + y) * q / 1.41421, b = (X - y) * q / 1.41421, t = .5 + .25 * (Math.cos(a) + Math.cos(b)); v = clamp((.06 + .92 * v - t) * cell * z * .32 + .5); v = .1 + .88 * v; } p[i] = 255 * (.055 + .935 * v); p[i + 1] = 255 * (.05 + .93 * v); p[i + 2] = 255 * (.05 + .9 * v); }
    x.putImageData(d, 0, 0); return c;
  }
  /* ---- cutouts: where scissors would go. Worked out once by ui/outline.js and kept beside the picture ---- */
  const EDGES = ['white', 'wide', 'torn', 'rip', 'none'];
  async function linesRound(src) { try { const r = await fetch(folder + src + '.json'), o = await r.json(), c = { box: o.box, rings: o }; EDGES.forEach((k) => { c[k] = new Path2D(); (o[k] || []).forEach((l) => { l.forEach((p, i) => (i ? c[k].lineTo(p[0], p[1]) : c[k].moveTo(p[0], p[1]))); c[k].closePath(); }); }); return c; } catch { return null; } }
  const edgeOf = (m) => (EDGES.includes(m.edge) ? m.edge : 'white'), cutOf = (m) => sheet(m.cut, m.tone, true);
  function within(m, x, y) { /* is this point of the page on it? Through a cutout one can click what lies behind */
    if (!m.cut) { const r = rect(m); return x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]; } const c = cutOf(m).cut; if (!c) return false; let on = false; (c.rings[edgeOf(m)] || []).forEach((l) => { for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > y) !== (l[j][1] > y) && x < (l[j][0] - l[i][0]) * (y - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) on = !on; }); return on;
  }

  /* ---- a page: its own measures. x goes from 0 to 1000 across it, y down it in the same steps ---- */
  const tall = (m) => SHEET * m.h / m.w;
  const rect = (m) => m.crop || [0, 0, SHEET, tall(m)];
  const sizeOf = (m) => m.size || 1;
  function onDesk(m, x, y) { /* a point of the page as a point of the desk. The page turns and lies about the middle of what is left after trimming */
    const r = rect(m), z = sizeOf(m), a = (m.turn || 0) * RAD, dx = (x - (r[0] + r[2]) / 2) * z * (m.flip ? -1 : 1), dy = (y - (r[1] + r[3]) / 2) * z; return [m.x + dx * Math.cos(a) - dy * Math.sin(a), m.y + dx * Math.sin(a) + dy * Math.cos(a)];
  }
  function onPage(m, X, Y) { const r = rect(m), z = sizeOf(m), a = -(m.turn || 0) * RAD, dx = X - m.x, dy = Y - m.y; return [(dx * Math.cos(a) - dy * Math.sin(a)) / z * (m.flip ? -1 : 1) + (r[0] + r[2]) / 2, (dx * Math.sin(a) + dy * Math.cos(a)) / z + (r[1] + r[3]) / 2]; }
  const around = (pts) => pts.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
  const corners = (r) => [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
  const boxOf = (m, r = rect(m)) => around(corners(r).map((p) => onDesk(m, p[0], p[1])));

  /* ---- the camera: { x, y, w }: the middle of the picture, and how much of the desk fits across it ---- */
  const ANGLES = { flat: [0, 0, 0], low: [27, 0, -1.1], left: [14, -26, 2.4], right: [14, 26, -2.4] }; /* how far it leans back, to the side, and turns */
  function angle(s) { if (s.still) return [0, 0, 0]; const a = ANGLES[s.angle || 'low'] || ANGLES.low, near = .3 + .7 * soft((2700 - s.cam.w) / 1500); return a.map((v) => v * near); } /* far away it looks almost straight down */
  function view(cv, cam) { /* a flat desk seen at an angle, as one 3 x 3 matrix and its opposite */
    const W = cv.width, H = cv.height, k = W / cam.w, f = F * W, [p, q, r] = (cam.angle || [0, 0, 0]).map((v) => v * RAD), s = Math.sin(p), c = Math.cos(p), S = Math.sin(q), C = Math.cos(q), n = Math.sin(r), o = Math.cos(r);
    const X = [C, 0, 0], Y = [s * S, c, 0], D = [c * S, -s, f], A = [0, 1, 2].map((i) => f * (o * X[i] - n * Y[i])), B = [0, 1, 2].map((i) => f * (n * X[i] + o * Y[i]));
    const m = [...A, ...B, ...D], det = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
    const inv = [m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4], m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5], m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3]].map((v) => v / det);
    const go = (M, x, y) => { const d = M[6] * x + M[7] * y + M[8]; return [(M[0] * x + M[1] * y + M[2]) / d, (M[3] * x + M[4] * y + M[5]) / d]; };
    return { k, f, inv, D, proj: (x, y) => { const v = go(m, (x - cam.x) * k, (y - cam.y) * k); return [v[0] + W / 2, v[1] + H / 2]; }, flat: (x, y) => go(inv, x - W / 2, y - H / 2), back: (x, y) => { const v = go(inv, x - W / 2, y - H / 2); return [v[0] / k + cam.x, v[1] / k + cam.y]; } };
  }
  /* A cutout can be held above the desk. Seen from the camera it then covers another part of the desk than the one it is over: larger, and further from the spot right below the camera. That is all there is to depth, and it is exact */
  const LIFT = { flat: 0, up: .13, high: .34 }, spread = (m) => { const r = rect(m); return Math.sqrt((r[2] - r[0]) * (r[3] - r[1])) * sizeOf(m); };
  const height = (m) => (m.kind === 'page' && m.cut ? (LIFT[m.lift || 'up'] || 0) * spread(m) * (m.rise || 1) : 0);
  function above(cam, h) { const [p, q] = (cam.angle || [0, 0, 0]).map((v) => v * RAD), f = F * cam.w, x = cam.x - f * Math.cos(p) * Math.sin(q), y = cam.y + f * Math.sin(p), up = f * Math.cos(p) * Math.cos(q), s = up / (up - Math.min(h, up * .5)); return { s, to: (d) => [x + (d[0] - x) * s, y + (d[1] - y) * s], from: (d) => [x + (d[0] - x) / s, y + (d[1] - y) / s] }; }
  const raise = (cam, m, d) => above(cam, height(m)).to(d), lower = (cam, m, d) => above(cam, height(m)).from(d);
  /* cameras for a whole page, and for a few lines of it */
  function fitPage(m) { const b = boxOf(m), w = b[2] - b[0], h = b[3] - b[1], cut = h > w * 1.9; return { x: (b[0] + b[2]) / 2, y: cut ? b[1] + w * .62 : (b[1] + b[3]) / 2, w: cut ? w * 2 : Math.max(w * 1.25, h * 16 / 9 * 1.12) }; } /* of a very long page, the top */
  function fitWords(page, boxes) { const b = around(boxes.flatMap((r) => corners(r).map((p) => onDesk(page, p[0], p[1])))), w = b[2] - b[0], h = b[3] - b[1], line = Math.min(60, boxes[0][3] - boxes[0][1]) * sizeOf(page); return { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, w: Math.max(w * 1.28, h * 16 / 9 * 1.7, line * 12, 150) }; }

  /* ---- time ---- */
  const GAP = .3, FADE = .5, HOLD = 1.3, timed = (m) => typeof m.at === 'number';
  const count = (m) => Math.max(1, String(m.text || '').split(/\s+/).filter(Boolean).length);
  const ARRIVE = { there: .01, drop: .75, slide: .95, left: .95, right: .95 }, waits = (m) => m.kind !== 'page' || (!!m.cut && !!m.how && m.how !== 'there'); /* waits: it takes its turn after what is before it. A page, or a cutout that is there from the start, does not */
  function dur(m) { /* how long something takes to appear */
    if (m.kind === 'page') return ARRIVE[m.how] || .01; if (m.kind !== 'hl') return m.style === 'label' ? (m.hand ? .9 : .5) : .8;
    if (m.secs) return m.secs; if (m.style === 'tear') return 1; if (m.style === 'lift') return 1.1; if (m.style === 'ring') return .9; if (m.pace === 'quick' || m.style === 'bar') return .35 + .22 * m.boxes.length; return Math.max(.6, count(m) / 2.9); /* about as fast as somebody reads it out */
  }
  function apart(a, b) { return Math.hypot(b.x - a.x, b.y - a.y) / Math.max(a.w, b.w); }
  function motion(a, b) { if (!a) return ''; const z = b.cam.w / a.cam.w; return z < .8 ? 'Zooms in' : z > 1.25 ? 'Zooms out' : apart(a.cam, b.cam) > .02 ? 'Moves' : 'Stays'; }
  function travels(a, b) { return motion(a, b) === 'Stays' && (a.angle || 'low') === (b.angle || 'low') && !a.still === !b.still ? .4 : Math.min(2.6, 1 + .4 * Math.abs(Math.log(b.cam.w / a.cam.w)) + .5 * Math.min(2, Math.hypot(b.cam.x - a.cam.x, b.cam.y - a.cam.y) / Math.min(a.cam.w, b.cam.w))); }
  function plan(shots) { /* for each shot: when it starts, how long the camera moves, and [start, length] of everything in it */
    let T = 0; return shots.map((s, i) => {
      const tr = i ? Math.min(travels(shots[i - 1], s), s.secs * .5) : 0, o = { t0: T, secs: s.secs, travel: tr, m: [] }, lands = s.marks.some((m) => m.kind === 'page' && !m.cut && m.how && m.how !== 'there' && !timed(m)); let t = Math.max(i ? tr - GAP : .35, lands ? .9 : 0), q = 1, late = false;
      const queues = (m) => waits(m) && m.when !== 'moving'; function hurry(b) { let n = 0; for (; b < s.marks.length && !timed(s.marks[b]); b++) if (queues(s.marks[b])) n += dur(s.marks[b]) + .12; q = Math.min(1, Math.max(.2, s.secs - t - .3) / (n || 1)); } hurry(0); /* too short a shot: whatever has no time of its own hurries */
      s.marks.forEach((m, b) => {
        if (timed(m)) { const on = Math.max(0, Math.min(m.at, s.secs - .3)); o.m.push([on, dur(m)]); if (waits(m)) { t = Math.max(t, on + dur(m) + .12); late = true; hurry(b + 1); } return; }
        if (!waits(m)) { o.m.push([m.how && m.how !== 'there' ? .1 : i ? 0 : -1, dur(m)]); return; } if (m.when === 'moving') { o.m.push([Math.max(.15, tr * .45), dur(m)]); return; }
        o.m.push([late ? Math.min(t, s.secs - .4) : t, dur(m) * q]); t += (dur(m) + .12) * q;
      });
      T += s.secs; return o;
    });
  }
  const total = (shots) => shots.reduce((a, s) => a + s.secs, 0);
  function needs(shots, i, least) { /* how long a shot wants to be. `least`: the shortest that still shows everything */
    const s = shots[i], tr = i ? travels(shots[i - 1], s) : 0, lands = s.marks.some((m) => m.kind === 'page' && !m.cut && m.how && m.how !== 'there'); let t = Math.max(i ? tr * (least ? .6 : 1) - GAP : .35, lands ? .9 : 0), most = 0;
    s.marks.forEach((m) => { if (timed(m)) { most = Math.max(most, m.at + (least ? .4 : dur(m))); t = Math.max(t, m.at + (least ? .4 : dur(m) + .12)); } else if (waits(m) && m.when !== 'moving') t += least ? Math.min(.5, dur(m)) : dur(m) + .12; });
    const marked = s.marks.some(waits); return least ? Math.max(.8, t + .3, most) : Math.ceil(Math.max(marked ? 0 : i ? 2.6 : 2.2, t + (marked ? HOLD : 1.2), most + (most ? HOLD : 0)) * 10) / 10;
  }

  function drift(cam, dt, still) { return still ? cam : { ...cam, w: cam.w * (1 - .085 * (1 - Math.exp(-Math.max(0, dt) / 6))) }; }
  const whip = (() => { const N = 200, o = new Float32Array(N + 1), b = (t, p, q) => 3 * (1 - t) * (1 - t) * t * p + 3 * (1 - t) * t * t * q + t * t * t; let k = 0; for (let i = 0; i <= N; i++) { while (k < 1 && b(k, .34, .12) < i / N) k += .0005; o[i] = b(k, 0, 1); } o[N] = 1; return (t) => { const v = clamp(t) * N, i = Math.min(N - 1, Math.floor(v)); return lerp(o[i], o[i + 1], v - i); }; })(); /* gets going, whips across and settles for a long time */
  const TWOS = (t) => Math.floor(t * 12 + 1e-4) / 12; /* paper is moved by hand, twelve times a second. The camera is not */
  const hand = (t, a) => (Math.sin(t * 1.13 + a) + .62 * Math.sin(t * 2.39 + a * 2.1) + .34 * Math.sin(t * 4.7 + a * 3.7) + .14 * Math.sin(t * 9.1 + a * 5.3)) / 1.4; /* nobody can hold a camera still */
  function between(a, b, p) { /* zooms towards a fixed spot, and lifts off a little on the way to one far off */
    const r = b.w / a.w, g = Math.abs(r - 1) < .02 ? p : (1 - Math.pow(r, p)) / (1 - r), far = clamp(Math.hypot(b.x - a.x, b.y - a.y) / Math.max(a.w, b.w) - .5), up = 1 + .45 * far * Math.sin(Math.PI * p) ** 2; return { x: lerp(a.x, b.x, g), y: lerp(a.y, b.y, g), w: a.w * Math.pow(r, p) * up };
  }
  function camera(shots, P, tt, film) { /* where the camera is at one moment. on: how far it has come on its way from the shot before */
    let i = 0; while (i < shots.length - 1 && tt >= P[i].t0 + P[i].secs) i++;
    const s = shots[i], o = P[i], lt = tt - o.t0, prev = i ? shots[i - 1] : null, A = angle(s), on = prev && lt < o.travel ? lt / o.travel : 1, e = film ? whip(on) : push(on); let cam, still = s.still ? 1 : 0;
    if (on < 1) { cam = between(drift(prev.cam, prev.secs - P[i - 1].travel, prev.still), s.cam, e); const B = angle(prev); cam.angle = A.map((v, j) => lerp(B[j], v, soft(on))); still = lerp(prev.still ? 1 : 0, still, soft(on)); } else { cam = { ...drift(s.cam, lt - o.travel, s.still) }; cam.angle = [...A]; }
    if (film) { const h = (1 - still) * cam.w * .0032; cam.x += h * hand(tt, .4); cam.y += h * hand(tt * .93, 2.2); cam.angle[2] += (1 - still) * .22 * hand(tt * .8, 4.1); } else { const sway = (1 - still) * cam.w * .0016; cam.x += sway * (Math.sin(tt * .9) + .6 * Math.sin(tt * 1.7 + 1)); cam.y += sway * (Math.sin(tt * .75 + 2) + .5 * Math.sin(tt * 1.45)); } /* as if somebody held it */
    return { cam, i, lt, on, still };
  }
  function frame(shots, t, look, opt = {}) {
    const P = plan(shots), tt = Math.max(0, t), film = (LOOKS[look] || LOOKS.field).film, { cam, i, lt, on, still } = camera(shots, P, tt, film), s = shots[i], o = P[i], was = film ? camera(shots, P, Math.max(0, tt - .02), film).cam : null; /* was: the shutter stays open for a moment, so what goes by fast is smeared */
    const marks = [], gone = (m) => { if (typeof m.until !== 'number' || i < m.until) return 1; return i > m.until ? 0 : 1 - soft((tt - P[i].t0) / FADE); }, pages = {};
    shots.forEach((z, a) => { if (a > i) return; z.marks.forEach((m, b) => { let a1 = gone(m); if (a1 <= 0) return; const w = P[a].m[b], p = clamp(((film && m.kind === 'page' ? TWOS(tt - P[a].t0 - w[0] + .08) : tt - P[a].t0 - w[0])) / w[1]); if (p <= 0) return; if (m.kind === 'page') pages[m.id] = a1; else if (m.page !== undefined) { if (pages[m.page] === undefined) return; a1 = Math.min(a1, pages[m.page]); } /* what is on a page goes with it */
      marks.push({ ...m, p, shot: a, fade: a1 < 1 ? a1 : undefined, lit: a === i ? 1 : a === i - 1 ? 1 - soft(lt / Math.max(.3, o.travel * .6)) : 0, ...(m.cut ? { rise: 1 + .45 * (1 - still) * (1 - Math.exp(-Math.max(0, tt - P[a].t0 - w[0]) / 6)) } : {}) }); }); }); /* rise: what is held up comes nearer very slowly, so there is depth even while the camera rests */ /* lit: the darkness round some words, and a strip that was lifted off, last only as long as their shot */
    const first = film && !opt.clear ? shots[0].marks.find((m) => m.kind === 'page') : null; return { look, cam, was, still, first, rush: on < 1 ? Math.sin(Math.PI * Math.sqrt(on)) : 0, marks, t, shot: i, local: clamp(lt / o.secs), clear: opt.clear, small: opt.small, exact: opt.exact };
  }

  /* ---- the last step: the flat picture seen from the camera, out of focus where it is nearer or further than the middle ---- */
  let GL = null;
  function gl() {
    if (GL && GL.g.isContextLost()) GL = null; if (GL !== null) return GL; const c = document.createElement('canvas'), g = c.getContext('webgl2', { premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: true }); if (g && g.isContextLost()) return null; if (!g) return (GL = false);
    const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(o)); return o; }, p = g.createProgram();
    g.attachShader(p, sh(g.VERTEX_SHADER, '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
    g.attachShader(p, sh(g.FRAGMENT_SHADER, `#version 300 es
      precision highp float; uniform sampler2D t, noise; uniform vec2 S, G, O, Q; uniform mat3 I, J; uniform vec3 D, tint, lift, E; uniform float f, z, blur, keep, film, grain, leak, hard, vig, now, clear, k, tick, rush; out vec4 color;
      vec4 cubic(vec2 q) { vec2 m = floor(q - .5) + .5, r = q - m, w0 = r * (-.5 + r * (1. - .5 * r)), w1 = 1. + r * r * (-2.5 + 1.5 * r), w2 = r * (.5 + r * (2. - 1.5 * r)), w3 = r * r * (-.5 + .5 * r), w = w1 + w2, a = (m - 1.) / G, b = (m + w2 / w) / G, d = (m + 2.) / G;
        return textureLod(t, vec2(a.x, a.y), 0.) * w0.x * w0.y + textureLod(t, vec2(b.x, a.y), 0.) * w.x * w0.y + textureLod(t, vec2(d.x, a.y), 0.) * w3.x * w0.y + textureLod(t, vec2(a.x, b.y), 0.) * w0.x * w.y + textureLod(t, b, 0.) * w.x * w.y + textureLod(t, vec2(d.x, b.y), 0.) * w3.x * w.y + textureLod(t, vec2(a.x, d.y), 0.) * w0.x * w3.y + textureLod(t, vec2(b.x, d.y), 0.) * w.x * w3.y + textureLod(t, d, 0.) * w3.x * w3.y; }
      float h1(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
      vec4 dots(vec2 p) { return textureLod(noise, p / 256., 0.); } /* four pictures of soft noise in one, that repeat */
      void main() { vec2 px = vec2(gl_FragCoord.x, S.y - gl_FragCoord.y), c0 = px - S * .5; vec3 v = I * vec3(c0, 1.); vec2 ab = v.xy / v.z, q = ab * z + O, go = vec2(0.); float d = dot(D, vec3(ab, 1.)), r = blur * z * max(0., abs(d - f) / d - keep), u = S.x / 1920.;
        if (film > 0.) { vec3 b = J * vec3(c0, 1.); go = (b.xy / b.z * E.x + E.yz) * z - ab * z; vec2 at = (ab / k + Q) * .62; if (r < 3.) q += (dots(at).xy - .5 + .6 * (dots(at * 2.7 + 9.).zw - .5)) * min(.75 * k, 1.9 * u) * z; } /* ink bleeds a little into the paper, so no letter has a perfect edge */
        float far = length(go), m = clamp(max((r - .4) / .8, (far - 1.6) / 1.6), 0., 1.); vec4 o = m < 1. ? clamp(cubic(q), 0., 1.) : vec4(0.);
        if (m > 0.) { int N = int(clamp(5. + max(r, far * .5) * .5, 6., film > 0. ? 13. : 22.)); vec4 sum = vec4(0.); float n1 = float(N), l = log2(max(1., max(r * 2. / sqrt(n1) * .9, far / n1))), j = film > 0. ? h1(vec3(px, tick)) : .5; for (int i = 0; i < N; i++) { float n = float(i) + .5, a = n * 2.39996 + j * 6.283; float w = fract(n * .618034 + j); w = w < .5 ? sqrt(w * .5) : 1. - sqrt((1. - w) * .5); sum += textureLod(t, (q + go * 1.35 * (w - .12) + vec2(cos(a), sin(a)) * r * sqrt(n / n1)) / G, l); } /* the shutter opens and closes softly, or thin letters are seen twice */ o = mix(o, sum / n1, m); }
        if (film > 0.) {
          vec2 uv = px / S, mid = uv - .5; float a = o.a, R = dot(mid * vec2(1., .72), mid * vec2(1., .72)) * 4.; vec2 off = mid * R * 4. * z * u; if (dot(off, off) > .3 * z && r < 9.) { float l0 = log2(max(1., r * .6)); vec4 e = textureLod(t, q / G, l0); o.r += textureLod(t, (q + off) / G, l0).r - e.r; o.b += textureLod(t, (q - off) / G, l0).b - e.b; } /* the glass bends red and blue differently towards the corners */
          vec3 c = a > .003 ? clamp(o.rgb / a, 0., 1.) : vec3(0.); vec3 halo = max(vec3(0.), textureLod(t, q / G, 6.2).rgb - .5); c += halo * vec3(.2, .11, .045) * (1. - c) * 1.5; /* what is bright glows a little into the dark beside it */
          c = mix(c, c * c * (3. - 2. * c), hard); c *= tint * (1. + .02 * (h1(vec3(floor(now * 12.), 3., 1.)) - .5)); if (clear < .5) c *= 1. - vig * smoothstep(.2, 1.3, length((uv - vec2(.47, .45)) * vec2(1.25, 1.05)) * 1.35);
          float s1 = sin(now * .37 + 1.) * .5 + .5, s2 = sin(now * .23 + 4.) * .5 + .5; vec2 p1 = (uv - vec2(mix(-.12, .1, s1), mix(.0, .9, s2))) * vec2(1.5, .8), p2 = (uv - vec2(1.08, mix(.15, 1.05, s1))) * vec2(1.7, .7); vec3 burn = vec3(1., .36, .08) * exp(-dot(p1, p1) * 7.) * (.1 + .42 * rush) + vec3(1., .62, .25) * exp(-dot(p2, p2) * 9.) * (.07 + .26 * rush); c = 1. - (1. - clamp(c, 0., 1.)) * (1. - clamp(burn * leak, 0., 1.)); /* light that gets into the camera */
          c = lift + c * (1. - lift); vec2 gp = px / (1.05 * max(.6, u)); vec4 g1 = dots(gp + vec2(h1(vec3(tick, 1., 2.)), h1(vec3(tick, 5., 3.))) * 251.); c += ((g1.x + g1.y - 1.) * .075 + (g1.z - .5) * .03) * grain * (.45 + .55 * (1. - dot(c, vec3(.3, .6, .1)))) * vec3(1., .97, .92);
          float s12 = floor(now * 12.); for (int i = 0; i < 3; i++) { float y = float(i); if (h1(vec3(s12, y, 8.)) < .16) { vec2 e = (px - vec2(h1(vec3(s12, y, 1.)), h1(vec3(s12, y, 2.))) * S) / u; float an = h1(vec3(s12, y, 3.)) * 6.28; e = mat2(cos(an), -sin(an), sin(an), cos(an)) * e; e.y += e.x * e.x * .012; c = mix(c, vec3(h1(vec3(s12, y, 5.)) < .6 ? .95 : .05), smoothstep(1.4, .3, abs(e.y)) * step(abs(e.x), 24. * h1(vec3(s12, y, 4.)) + 2.) * .45); } } /* a bit of dust */
          o = vec4(clamp(c, 0., 1.) * a, a);
        }
        color = vec4(min(o.rgb, o.a), o.a); }`));
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.bindAttribLocation(p, 0, 'a'); g.vertexAttribPointer(g.getAttribLocation(p, 'a'), 2, g.FLOAT, false, 0, 0);
    { const n = rnd(77), px = Uint8Array.from({ length: 256 * 256 * 4 }, () => n() * 256); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 256, 256, 0, g.RGBA, g.UNSIGNED_BYTE, px); [[g.TEXTURE_WRAP_S, g.REPEAT], [g.TEXTURE_WRAP_T, g.REPEAT], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]].forEach((q) => g.texParameteri(g.TEXTURE_2D, q[0], q[1])); g.uniform1i(g.getUniformLocation(p, 'noise'), 1); g.activeTexture(g.TEXTURE0); }
    g.bindTexture(g.TEXTURE_2D, g.createTexture()); [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]].forEach((q) => g.texParameteri(g.TEXTURE_2D, q[0], q[1])); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    c.addEventListener('webglcontextlost', () => { GL = null; }); return (GL = { c, g, at: (n) => g.getUniformLocation(p, n), max: g.getParameter(g.MAX_TEXTURE_SIZE) });
  }
  function lay(ctx, G, V, W, H, z, ox, oy, o) { /* o: { keep: how much nearer or further something may be and still be sharp, film, was: the camera a moment ago, sc } */
    const L = gl(); if (!L || Math.max(G.width, G.height) > L.max) { ctx.drawImage(G, W / 2 - ox / z, H / 2 - oy / z, G.width / z, G.height / z); return; } /* no graphics chip: seen from straight above */
    const g = L.g; if (L.c.width !== W || L.c.height !== H) { L.c.width = W; L.c.height = H; } g.viewport(0, 0, W, H); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, G); g.generateMipmap(g.TEXTURE_2D);
    g.uniform2f(L.at('S'), W, H); g.uniform2f(L.at('G'), G.width, G.height); g.uniform2f(L.at('O'), ox, oy); g.uniformMatrix3fv(L.at('I'), true, new Float32Array(V.inv)); g.uniform3f(L.at('D'), ...V.D); g.uniform1f(L.at('f'), V.f); g.uniform1f(L.at('z'), z); g.uniform1f(L.at('blur'), W * (o.film ? .13 : .085)); g.uniform1f(L.at('keep'), o.keep);
    const M = o.film, sc = o.sc, B = M ? view({ width: W, height: H }, sc.was) : V; g.uniform1f(L.at('film'), M ? 1 : 0); g.uniformMatrix3fv(L.at('J'), true, new Float32Array(B.inv)); if (M) { const c = sc.cam, w = sc.was, step = Math.floor((sc.t || 0) * 24 + 1e-3) % 977; g.uniform3f(L.at('E'), V.k / B.k, (w.x - c.x) * V.k, (w.y - c.y) * V.k); g.uniform2f(L.at('Q'), c.x, c.y); g.uniform1f(L.at('k'), V.k); g.uniform1f(L.at('tick'), step); g.uniform1f(L.at('now'), sc.t || 0); g.uniform1f(L.at('grain'), M.grain * (sc.small ? .5 : 1)); g.uniform1f(L.at('leak'), M.leak); g.uniform1f(L.at('hard'), M.hard); g.uniform1f(L.at('vig'), M.vig); g.uniform1f(L.at('clear'), sc.clear ? 1 : 0); g.uniform1f(L.at('rush'), sc.rush || 0); g.uniform3f(L.at('tint'), ...M.tint); g.uniform3f(L.at('lift'), ...(sc.clear ? [0, 0, 0] : M.lift)); }
    g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLES, 0, 3); ctx.drawImage(L.c, 0, 0);
  }

  /* ---- shapes ---- */
  function ragged(r, step, much, seed, straight = []) { /* a rectangle with torn edges. `straight`: sides that stay clean */
    const n = rnd(seed), out = [], c = corners(r); c.forEach((a, i) => { const b = c[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(2, Math.round(l / step)), nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; let low = n() - .5; for (let j = 0; j < k; j++) { low = low * .8 + (n() - .5) * .7; const d = straight.includes(i) ? 0 : (low + (n() - .5) * .7) * much, t = j / k; out.push([a[0] + (b[0] - a[0]) * t + nx * d, a[1] + (b[1] - a[1]) * t + ny * d]); } }); return out;
  }
  const trace = (pts) => { const p = new Path2D(); pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); return p; };
  function stroke(r, seed) { /* one sweep of a marker: not quite straight, and rounded where the tip was put down */
    const n = rnd(seed), h = r[3] - r[1], a = [], b = [], k = Math.max(4, Math.round((r[2] - r[0]) / h / .8)), s = [n() * 6, n() * 6], tip = h * .12; for (let i = 0; i <= k; i++) { const t = i / k, x = lerp(r[0], r[2], t), end = Math.min(1, Math.min(i, k - i) * .7 + .55); a.push([x, r[1] + h * (.5 - .5 * end) * .35 + h * .035 * Math.sin(t * 5 + s[0]) + h * .02 * (n() - .5)]); b.push([x, r[3] - h * (.5 - .5 * end) * .35 + h * .035 * Math.sin(t * 4 + s[1]) + h * .02 * (n() - .5)]); }
    a[0][0] -= tip * .3; b[0][0] -= tip; a[k][0] += tip; b[k][0] += tip * .3; return a.concat(b.reverse());
  }
  const swept = (m, f) => { /* line by line, each as long as it is wide: f(box, how much of it, which) */ const l = m.boxes.map((r) => r[2] - r[0]), all = l.reduce((a, b) => a + b, 0) || 1, p = m.p < 1 ? m.p * .94 + .06 * soft(m.p) : 1; let at = 0; m.boxes.forEach((r, i) => { const q = clamp((p * all - at) / l[i]); at += l[i]; if (q > 0) f(r, q, i); }); };
  const line = (x0, x1, y, h, seed) => { const n = rnd(seed), s = n() * 6, o = []; for (let i = 0; i <= 60; i++) { const t = i / 60; o.push([lerp(x0, x1, t), y + h * .05 * Math.sin(t * 6 + s) + h * .04 * t]); } return o; };

  /* ---- render one frame ---- */
  const page = (sc, m) => sc.marks.find((p) => p.id === m.page && p.kind === 'page');
  function readyFor(cv, sc) { return Promise.all(sc.marks.flatMap((m) => [m.cut && cutOf(m).wait, m.kind === 'page' && (!m.cut || m.edge === 'torn') && sheet(m.src, m.tone).wait, m.style === 'lift' && m.edge === 'torn' && page(sc, m) && sheet(page(sc, m).src, m.tone).wait])); }
  function render(cv, sc) {
    const all = sc.marks, stay = all.filter((m) => m.fade === undefined); if (stay.length === all.length) return paint(cv, sc);
    /* something is going away: the picture with it melts into the picture without it */
    const W = cv.width, H = cv.height, a = all.find((m) => m.fade !== undefined).fade, ctx = cv.getContext('2d'), Q = cv.__f || (cv.__f = document.createElement('canvas')); if (Q.width !== W || Q.height !== H) { Q.width = W; Q.height = H; } const x = Q.getContext('2d');
    paint(cv, sc); x.globalCompositeOperation = 'copy'; x.drawImage(cv, 0, 0); paint(cv, { ...sc, marks: stay }); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (sc.clear) { ctx.globalCompositeOperation = 'destination-in'; ctx.globalAlpha = 1 - a; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter'; } ctx.globalAlpha = a; ctx.drawImage(Q, 0, 0); ctx.restore(); return true;
  }
  function paint(cv, sc) {
    const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, u = W / 1280, K = LOOKS[sc.look] || LOOKS.field, cam = sc.cam, V = view(cv, cam), z = sc.exact && W < 2600 ? 1.5 : 1, k = V.k * z, flick = Math.floor((sc.t || 0) * 12 + 1e-6) % 3; /* z: an HD video is drawn larger first, so that the letters stay crisp at an angle */
    const FILM = K.film, all4 = [[0, 0], [W, 0], [W, H], [0, H]], b = around(all4.map((p) => V.flat(p[0], p[1])).concat(FILM && !sc.small ? ((B) => all4.map((p) => B.back(p[0], p[1])).map((d) => [(d[0] - cam.x) * V.k, (d[1] - cam.y) * V.k]))(view(cv, sc.was)) : [])), pad = 24 * u, ox = Math.ceil((pad - b[0]) * z), oy = Math.ceil((pad - b[1]) * z), up = (v) => Math.ceil(v / 64) * 64, w = up(ox + (b[2] + pad) * z), h = up(oy + (b[3] + pad) * z);
    const G = cv.__g || (cv.__g = document.createElement('canvas')); if (G.width < w || G.height < h || G.width > w * 1.6) { G.width = Math.max(w, G.width > w * 1.6 ? 0 : G.width); G.height = Math.max(h, G.height > h * 1.6 ? 0 : G.height); }
    const g = G.getContext('2d'), gw = G.width, gh = G.height, X = (x) => (x - cam.x) * k + ox, Y = (y) => (y - cam.y) * k + oy, mid = [cam.x + (gw / 2 - ox) / k, cam.y + (gh / 2 - oy) / k];
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.lineJoin = g.lineCap = 'round'; g.clearRect(0, 0, gw, gh);
    if (!sc.clear) { g.fillStyle = K.desk; g.fillRect(0, 0, gw, gh); if (K.wear) paperGrain(g, k * 420, mid[0] / 420, mid[1] / 420, gw, gh, u * z, K.wear);
      if (FILM) { const d0 = [cam.x - ox / k, cam.y - oy / k], box = [d0[0], d0[1], d0[0] + gw / k, d0[1] + gh / k], C = STUFF.crumpled(); g.save(); g.setTransform(k, 0, 0, k, X(0), Y(0)); STUFF.fill(g, C.shade, 2600, box, 'multiply', .9, 5); STUFF.fill(g, C.rub, 2600, box, 'screen', .1, 5); STUFF.fill(g, STUFF.specks(), 1500, box, 'screen', .07); g.restore(); if (sc.first) lying(sc.first); } }

    function lying(m) { /* old papers under the first page, half out of sight */
      const b0 = boxOf(m), one = m.cut ? 1.5 : 1, w0 = (b0[2] - b0[0]) * one, h0 = Math.min((b0[3] - b0[1]) * one, (b0[2] - b0[0]) * one * 1.5); STUFF.pile(m.id, w0, h0, sc.look).forEach((q) => {
        const cx = m.x + q.x, cy = (h0 < b0[3] - b0[1] ? b0[1] + h0 / 2 : m.y) + q.y, far = Math.hypot(q.w, q.h) / 2 + 60; if (X(cx + far) < 0 || Y(cy + far) < 0 || X(cx - far) > gw || Y(cy - far) > gh) return; const R = [-q.w / 2, -q.h / 2, q.w / 2, q.h / 2], key = 'old' + [m.id, q.seed, Math.round(q.w)].join(), path = SHAPES[key] || (SHAPES[key] = trace(ragged(R, 7, 8, q.torn))), rim = SHAPES[key + 'r'] || (SHAPES[key + 'r'] = trace(ragged([R[0] - 4, R[1] - 4, R[2] + 4, R[3] + 4], 7, 8, q.torn + 3)));
        g.save(); g.setTransform(k, 0, 0, k, X(cx), Y(cy)); g.rotate(q.turn * RAD); g.save(); g.shadowColor = `rgba(4,3,1,${K.shade * .75})`; g.shadowBlur = 26 * k; g.shadowOffsetX = 7 * k; g.shadowOffsetY = 13 * k; g.fillStyle = q.kind === 'card' ? '#4A463F' : '#EFE8D8'; g.fill(rim); g.restore(); g.save(); g.clip(path); g.imageSmoothingQuality = 'medium'; g.drawImage(STUFF.old(q.kind, q.seed), R[0] - 10, R[1] - 10, q.w + 20, q.h + 20); g.fillStyle = 'rgba(20,13,5,.3)'; g.fillRect(R[0] - 12, R[1] - 12, q.w + 24, q.h + 24); g.restore(); g.restore(); });
    }
    const pages = sc.marks.filter((m) => m.kind === 'page'), byId = Object.fromEntries(pages.map((m) => [m.id, m])), its = (id, kind) => sc.marks.filter((m) => m.page === id && m.kind === kind);
    const onto = (c, m, more) => { /* from here on, draw in the measures of the page */ const r = rect(m), s = sizeOf(m) * k * (more ? more.z : 1); c.setTransform(1, 0, 0, 1, X(m.x) + (more ? more.dx : 0), Y(m.y) + (more ? more.dy : 0)); c.rotate(((m.turn || 0) + (more ? more.turn : 0)) * RAD); c.scale(m.flip ? -s : s, s); c.translate(-(r[0] + r[2]) / 2, -(r[1] + r[3]) / 2); return s; };

    function image(c, m, s) { /* the picture of the page, from the size just above the one that is needed */
      const S = sheet(m.src, m.tone); if (!S.levels) { c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, SHEET, tall(m)); return false; } return pour(c, S, s, 0, 0, SHEET, tall(m));
    }
    function pour(c, S, s, x, y, wide, high) {
      const one = s * wide / S.levels[0].width; let l = 0; while (l < S.levels.length - 1 && one * 2 ** (l + 1) <= 1) l++; const q = one * 2 ** l, al = c.globalAlpha;
      c.imageSmoothingEnabled = true; c.imageSmoothingQuality = one > 1.05 ? 'high' : 'low'; c.drawImage(S.levels[l], x, y, wide, high); if (l < S.levels.length - 1 && q < .64) { c.globalAlpha = al * soft((.64 - q) / .13); c.drawImage(S.levels[l + 1], x, y, wide, high); c.globalAlpha = al; } return true;
    }
    function shape(m, out = 0) { const r = rect(m), q = [r[0] - out, r[1] - out, r[2] + out, r[3] + out], key = [m.id, q, m.edge].join(); if (m.edge !== 'torn') { const p = new Path2D(); p.rect(q[0], q[1], q[2] - q[0], q[3] - q[1]); return p; } return SHAPES[key] || (SHAPES[key] = trace(ragged(q, 5, 9, 31 + (m.id % 97) + (out ? 5 : 0)))); }
    function paper(c, m, s, high) { /* the sheet itself, with its shadow. high: how far above the desk it still is */
      const r = rect(m), path = shape(m), under = m.edge === 'torn' ? shape(m, 6) : path;
      for (const [blur, down, a] of FILM ? [[7 + 70 * high, 4 + 80 * high, .6], [38 + 130 * high, 22 + 130 * high, .7]] : [[10 + 90 * high, 5 + 70 * high, .5], [46 + 140 * high, 18 + 120 * high, .55]]) { c.save(); c.shadowColor = `rgba(8,6,2,${K.shade * a * (1 - .45 * high)})`; c.shadowBlur = blur * u * z; c.shadowOffsetX = down * (FILM ? .6 : .35) * u * z; c.shadowOffsetY = down * u * z; c.fillStyle = '#FBF8F0'; c.fill(under); c.restore(); }
      c.save(); c.clip(path); image(c, m, s); const box = [r[0] - 12, r[1] - 12, r[2] + 12, r[3] + 12], wide = r[2] - r[0], high2 = r[3] - r[1], all = (style, how) => { c.globalCompositeOperation = how; c.fillStyle = style; c.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]); c.globalCompositeOperation = 'source-over'; };
      if (FILM) aged(c, m, s, r, box); else { all(K.sheet, 'multiply'); const lg = c.createLinearGradient(r[0], r[1], r[0] + wide * .55, r[3]); lg.addColorStop(0, 'rgba(255,255,255,1)'); lg.addColorStop(1, 'rgba(226,224,218,1)'); if (K.grain) all(lg, 'multiply'); }
      if (K.fold && high2 > wide * .8) [1 / 3, 2 / 3].forEach((t, i) => { const y = r[1] + high2 * t, e = 22, f = c.createLinearGradient(0, y - e, 0, y + e); f.addColorStop(0, 'rgba(50,32,8,0)'); f.addColorStop(.46, `rgba(50,32,8,${i ? .26 : .2})`); f.addColorStop(.5, 'rgba(255,250,236,.7)'); f.addColorStop(.56, 'rgba(255,250,236,.2)'); f.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = f; c.fillRect(r[0] - 12, y - e, wide + 24, 2 * e); }); /* it was a letter once: folded in three */
      if (K.grain) { const q = onDesk(m, SHEET / 2, 0), t = c.getTransform(); c.setTransform(1, 0, 0, 1, 0, 0); paperGrain(c, k * 700, mid[0] / 700 - q[0] / 700, mid[1] / 700 - q[1] / 700, gw, gh, u * z, K.grain); c.setTransform(t); }
      c.restore(); if (m.edge !== 'torn') { c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.2 * u * z / s; c.stroke(path); }
    }
    function aged(c, m, s, r, box, photo) { /* years in a drawer: yellow at the edges, crumpled, and the ink has come off here and there */
      const C = STUFF.crumpled(), seed = m.id % 23, wide = r[2] - r[0], high = r[3] - r[1], e = Math.min(wide, high) * .2; if (!photo) { c.globalCompositeOperation = 'multiply'; c.fillStyle = K.sheet; c.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);
        for (const [x0, y0, x1, y1] of [[r[0], 0, r[0] + e, 0], [r[2], 0, r[2] - e, 0], [0, r[1], 0, r[1] + e], [0, r[3], 0, r[3] - e]]) { const f = c.createLinearGradient(x0, y0, x1, y1); f.addColorStop(0, K.aged); f.addColorStop(1, 'rgba(255,255,255,0)'); c.globalAlpha = .42; c.fillStyle = f; c.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]); } c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
      STUFF.fill(c, C.shade, 1150, box, 'multiply', .5, seed); STUFF.fill(c, C.rub, 1150, box, 'screen', photo ? .15 : .5, seed); STUFF.fill(c, STUFF.specks(), 300, box, 'screen', photo ? .18 : .5 * clamp(s * 1.2), seed);
    }
    function cutout(c, m, P, s, o) { /* a thing cut out of the photo P, in the measures of that photo. o: { h: how far it is held up, dx, dy: where its shadow falls, all in dots; shade: 0 for no shadow; paper: how much of the paper round it is there already } */
      const S = cutOf(m), L = S.cut; if (!S.levels || !L) return; const e = edgeOf(m), torn = e === 'torn', out = L[torn ? 'rip' : e], b = L.box, al = c.globalAlpha, has = o.paper === undefined ? 1 : o.paper, thing = () => pour(c, S, s, b[0], b[1], b[2] - b[0], b[3] - b[1]);
      if (o.shade !== 0 && has) for (const [blur, x, y, a] of [[5 * u * z, 1.2 * u * z, 2.4 * u * z, .42], [(FILM ? 5 : 9) * u * z + (FILM ? .24 : .42) * o.h, 4 * u * z + o.dx, 9 * u * z + o.dy, FILM ? .85 : .66]]) { c.save(); c.globalAlpha = al * has; c.shadowColor = `rgba(8,6,2,${K.shade * a})`; c.shadowBlur = blur; c.shadowOffsetX = x; c.shadowOffsetY = y; if (e === 'none') thing(); else { c.fillStyle = '#FDFBF5'; c.fill(out); } c.restore(); }
      if (e !== 'none' && has) { c.save(); c.globalAlpha = al * has; if (!torn) { c.translate(.9 * u * z / s, 1.3 * u * z / s); c.fillStyle = '#C9C0AE'; c.fill(out); c.translate(-.9 * u * z / s, -1.3 * u * z / s); } c.fillStyle = '#FDFBF5'; c.fill(out); c.restore(); }
      if (torn) { c.save(); c.globalAlpha = al * has; c.clip(L.torn); image(c, { ...P, tone: m.tone }, s); c.restore(); } else thing();
      c.save(); c.clip(out); c.globalAlpha = al * (torn ? has : 1); if (FILM && has) aged(c, m, s, b, [b[0] - 90, b[1] - 90, b[2] + 90, b[3] + 90], true); c.globalCompositeOperation = 'multiply'; c.fillStyle = K.sheet; c.fillRect(b[0] - 200, b[1] - 200, b[2] - b[0] + 400, b[3] - b[1] + 400); c.globalCompositeOperation = 'source-over'; if (K.grain) { const t = c.getTransform(); c.setTransform(1, 0, 0, 1, 0, 0); paperGrain(c, k * 700, mid[0] / 700 - m.x / 700 || 0, mid[1] / 700 - m.y / 700 || 0, gw, gh, u * z, K.grain * .6); c.setTransform(t); } c.restore();
    }
    const falls = (h) => (FILM ? { h, dx: .3 * h, dy: .46 * h } : { h, dx: .16 * h, dy: .42 * h }); /* the light comes from above, a little from the left */
    function mark(c, m) { /* words marked on a page */
      const col = inkOf(sc.look, m), style = m.style || 'marker', seed = 17 + (m.id % 89);
      if (style === 'marker') { c.save(); c.globalCompositeOperation = 'multiply'; swept(m, (r, q, i) => { const t = (r[3] - r[1]) * .1, R = [r[0] - t, r[1] - t * .6, lerp(r[0] - t, r[2] + t, q), r[3] + t * .6]; if (R[2] - R[0] < 1) return; const p = trace(stroke(R, seed + i * 7)); if (FILM) { STUFF.ink(c, p, R, col, seed + i * 7); return; } c.globalAlpha = .92; c.fillStyle = col; c.fill(p); c.globalAlpha = .16; c.save(); c.clip(p); c.fillRect(R[0] - t * 2, R[1] - t, R[2] - R[0] + t * 4, t * 2.2); c.fillRect(R[0] - t * 2, R[3] - t * 1.4, R[2] - R[0] + t * 4, t * 3); c.restore(); }); c.restore(); }
      else if (style === 'bar') swept(m, (r, q, i) => { const t = (r[3] - r[1]) * .1; c.fillStyle = '#12100D'; c.fill(trace(stroke([r[0] - t, r[1] - t, lerp(r[0] - t, r[2] + t, q), r[3] + t], seed + i * 7))); });
      else if (style === 'under' || style === 'strike') swept(m, (r, q, i) => { const t = r[3] - r[1], y = style === 'under' ? r[3] + t * .1 : (r[1] + r[3]) / 2 + t * .04; pen(c, line(r[0] - t * .12, r[2] + t * .12, y, t, seed + i * 5), q, t * .15, col, seed + i); });
      else if (style === 'ring') { const q = around(m.boxes.flatMap(corners)), t = m.boxes[0][3] - m.boxes[0][1], bw = q[2] - q[0], bh = q[3] - q[1]; pen(c, loop((q[0] + q[2]) / 2, (q[1] + q[3]) / 2, bw * .555 + t * .35, bh * .72 + t * .5, seed + flick), soft(m.p), t * .17, col, 5 + flick); }
    }

    /* ---- the pages, each with what is written on it: a page on top covers both ---- */
    function over(w1, h1) { const l = cv.__l || (cv.__l = document.createElement('canvas')); if (l.width !== w1 || l.height !== h1) { l.width = w1; l.height = h1; } const x = l.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, w1, h1); return l; }
    let layer = null; function putDown(m, lit) { /* lit: only the thing itself, once more, on top of the darkness */
      let more = null, high = 0, a = 1, up = height(m); const q = m.p, how = q < 1 ? m.how : '', e = 1 - Math.pow(1 - q, how === 'drop' ? 3 : 4), odd = m.id % 2 ? 1 : -1;
      if (how === 'drop') { high = 1 - e; a = clamp(q / .3); more = m.cut ? { z: 1, dx: 0, dy: 0, turn: 7 * high * odd } : { z: 1 + .42 * high, dx: 0, dy: -40 * u * z * high, turn: 5 * high * odd }; if (m.cut) up += high * .8 * spread(m); }
      else if (how === 'slide' || how === 'left' || how === 'right') { high = .25 * (1 - e); const bb = boxOf(m), side = how === 'left' ? -1 : how === 'right' ? 1 : 0; more = { z: 1, dx: side * (1 - e) * (W * z * .75 + (bb[2] - bb[0]) * k * .6), dy: side ? 0 : (1 - e) * H * 1.35 * z, turn: (side ? 11 * side : m.cut ? 5 * odd : 8) * (1 - e) }; if (m.cut) up *= 1 + 1.2 * (1 - e); }
      if (FILM && m.cut) { const n = rnd(1 + (m.id % 9973) + Math.floor((sc.t || 0) * 6 + 1e-3) * 131), a = 1 - (sc.still || 0); more = more || { z: 1, dx: 0, dy: 0, turn: 0 }; more = { ...more, turn: more.turn + (n() - .5) * .7 * a, dx: more.dx + (n() - .5) * 2.2 * u * z * a, dy: more.dy + (n() - .5) * 2.2 * u * z * a }; } /* paper that is moved by hand never lies quite still */
      if (m.cut) { const A = above(cam, up), d = A.to([m.x, m.y]); more = { z: A.s, dx: (more ? more.dx : 0) + X(d[0]) - X(m.x), dy: (more ? more.dy : 0) + Y(d[1]) - Y(m.y), turn: more ? more.turn : 0 }; }
      const bb = boxOf(m), far = 90 / V.k + up; if ((!more || (m.cut && q >= 1)) && (X(bb[2] + far) + Math.max(0, more ? more.dx : 0) < 0 || Y(bb[3] + far) + Math.max(0, more ? more.dy : 0) < 0 || X(bb[0] - far) + Math.min(0, more ? more.dx : 0) > gw || Y(bb[1] - far) + Math.min(0, more ? more.dy : 0) > gh)) return;
      if (lit !== undefined) a *= lit; let c = g; if (a < 1) { layer = over(gw, gh); c = layer.getContext('2d'); }
      c.save(); const s = onto(c, m, more); if (m.cut) cutout(c, m, m, s, { ...falls(up * k), ...(lit !== undefined ? { shade: 0 } : {}) }); else { paper(c, m, s, high); c.lineJoin = c.lineCap = 'round'; its(m.id, 'hl').forEach((x) => mark(c, x)); } c.restore();
      if (a < 1) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = a; g.drawImage(layer, 0, 0); g.globalAlpha = 1; }
    }
    pages.filter((m) => m.layer === 'back').concat(pages.filter((m) => m.layer !== 'back')).forEach((m) => putDown(m));

    /* ---- everything but the words goes dark ---- */
    const hls = sc.marks.filter((m) => m.kind === 'hl' && byId[m.page]), dark = hls.map((m) => [m, (m.dim || m.style === 'tear' ? 1 : 0) * soft(m.p / (m.style === 'tear' ? .6 : Math.min(1, .6 / Math.max(.6, dur(m))))) * m.lit]).filter((q) => q[1] > 0), dim = dark.reduce((a, q) => Math.max(a, q[1]), 0);
    if (dim) {
      const lit = (n, more, f = 1) => dark.forEach(([m]) => { if (m.style === 'tear' || m.style === 'lift') return; const P = byId[m.page]; joined(m.boxes).forEach((r) => { const t = (r[3] - r[1]) * .12; n.beginPath(); corners([r[0] - t * 1.5 * more, r[1] - t * more, r[2] + t * 1.5 * more, r[3] + t * more]).forEach((c, i) => { const d = onDesk(P, c[0], c[1]); n[i ? 'lineTo' : 'moveTo'](X(d[0]) * f, Y(d[1]) * f); }); n.closePath(); n.fill(); }); }); let soften = null;
      if (FILM) { const f = 1 / 24, M = cv.__m || (cv.__m = document.createElement('canvas')); M.width = Math.ceil(gw * f); M.height = Math.ceil(gh * f); const q = M.getContext('2d'), h = dark.reduce((a, [m]) => (m.boxes && byId[m.page] ? Math.max(a, (m.boxes[0][3] - m.boxes[0][1]) * sizeOf(byId[m.page]) * k) : a), 0); q.filter = `blur(${Math.min(9, Math.max(1, h * f * .75)).toFixed(2)}px)`; q.fillStyle = '#000'; lit(q, 6, f); lit(q, 4, f); soften = M; } /* like a lamp held over them: no hard edge */
      const l = over(gw, gh), n = l.getContext('2d'); n.fillStyle = K.dim[0]; n.fillRect(0, 0, gw, gh); n.globalCompositeOperation = 'destination-out'; if (soften) { n.imageSmoothingQuality = 'high'; n.drawImage(soften, 0, 0, soften.width * 24, soften.height * 24); } else lit(n, 1); n.globalCompositeOperation = 'source-over';
      g.setTransform(1, 0, 0, 1, 0, 0); g.save(); if (sc.clear) g.globalCompositeOperation = 'source-atop'; g.globalAlpha = dim * K.dim[1]; g.drawImage(l, 0, 0); g.restore();
    }
    /* ---- strips torn off the page and held up to the camera ---- */
    hls.filter((m) => m.style === 'tear' && m.lit > 0).forEach((m) => {
      const P = byId[m.page], e = push(m.p) * m.lit; if (!sheet(P.src).levels) return; const q = around(m.boxes.flatMap(corners)), c0 = onDesk(P, (q[0] + q[2]) / 2, (q[1] + q[3]) / 2), wide = (q[2] - q[0]) * sizeOf(P), high = (q[3] - q[1]) * sizeOf(P) * (1 + .14 * m.boxes.length), S = cam, grow = Math.max(1.05, Math.min(1.9, .8 * S.w / wide, .62 * S.w * 9 / 16 / high)), s = sizeOf(P) * k * lerp(1, grow, e), cx = X(lerp(c0[0], cam.x, e)), cy = Y(lerp(c0[1], cam.y, e));
      m.boxes.forEach((r, i) => {
        const t = r[3] - r[1], R = [r[0] - t * .34, r[1] - t * .2, r[2] + t * .34, r[3] + t * .2], n = rnd(41 + i * 13 + (m.id % 53)), lean = (n() - .5) * 2.4 * e, gap = (i - (m.boxes.length - 1) / 2) * t * .34 * e; g.save(); g.setTransform(1, 0, 0, 1, cx, cy); g.rotate(((P.turn || 0) * (1 - e) + lean) * RAD); g.scale(s, s); g.translate(-(q[0] + q[2]) / 2 + (n() - .5) * t * .5 * e, -(q[1] + q[3]) / 2 + gap);
        const out = trace(ragged([R[0] - t * .07, R[1] - t * .05, R[2] + t * .07, R[3] + t * .05], t * .12, t * .09, 7 + i)), path = trace(ragged(R, t * .12, t * .08, 91 + i)); g.save(); g.globalAlpha = clamp(e * 6); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 34 * u * z * e; g.shadowOffsetX = 6 * u * z * e; g.shadowOffsetY = 16 * u * z * e; g.fillStyle = '#FFFDF6'; g.fill(out); g.restore();
        g.globalAlpha = clamp(e * 6); g.clip(path); image(g, P, s); g.globalCompositeOperation = 'multiply'; g.fillStyle = K.sheet; g.fillRect(R[0] - t, R[1] - t, R[2] - R[0] + 2 * t, R[3] - R[1] + 2 * t); g.globalAlpha *= FILM ? .72 : .5; g.fillStyle = inkOf(sc.look, m); g.fillRect(R[0] - t, R[1] - t, R[2] - R[0] + 2 * t, R[3] - R[1] + 2 * t); g.globalAlpha = clamp(e * 6); g.globalCompositeOperation = 'source-over'; if (FILM) { const bx = [R[0] - t, R[1] - t, R[2] + t, R[3] + t]; STUFF.fill(g, STUFF.crumpled().shade, 520, bx, 'multiply', .75, i + 3); STUFF.fill(g, STUFF.specks(), 300, bx, 'screen', .4, i); } g.restore();
      });
    });

    /* ---- things lifted out of the photo they are in, and cutouts of this shot: neither is in the dark ---- */
    hls.filter((m) => m.style === 'lift' && m.lit > 0).forEach((m) => {
      const P = byId[m.page], e = push(m.p) * m.lit, b = m.boxes[0], c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], h = e * .17 * Math.sqrt((b[2] - b[0]) * (b[3] - b[1])) * sizeOf(P) * (m.rise || 1), A = above(cam, h), d = A.to(onDesk(P, c[0], c[1])), s = sizeOf(P) * k * A.s * (1 + .05 * e); if (!e) return;
      g.save(); g.setTransform(1, 0, 0, 1, X(d[0]), Y(d[1])); g.rotate((P.turn || 0) * RAD); g.scale(P.flip ? -s : s, s); g.translate(-c[0], -c[1]); cutout(g, m, P, s, { ...falls(h * k), paper: clamp(e * 5) }); g.restore();
    });
    if (dim) pages.filter((m) => m.cut && m.lit > 0 && m.layer !== 'back').forEach((m) => putDown(m, m.lit));

    /* ---- circles, arrows and words put anywhere. They are ink on the paper, so they grow and move with it ---- */
    sc.marks.forEach((m) => {
      if (m.kind !== 'point') return; const P = m.page === undefined ? null : byId[m.page]; if (m.page !== undefined && !P) return; const A = P && P.cut ? above(cam, height(P)) : null, d = A ? A.to(onDesk(P, m.x, m.y)) : P ? onDesk(P, m.x, m.y) : [m.x, m.y], v = k * (A ? A.s : 1) * (m.unit || 1) * (m.size || 1), col = inkOf(sc.look, m), dr = soft(m.p / .7), ta = soft((m.p - (m.style === 'label' ? 0 : .5)) / .5);
      g.save(); g.setTransform(1, 0, 0, 1, X(d[0]), Y(d[1])); g.rotate(((P && P.turn) || 0) * RAD); g.scale(v, v); let tx = 0, ty = 0, left = false; /* now one step is one pixel of a 1280 wide picture, as it was when this was put down */
      if (m.style === 'circle') { const rx = m.rx || 60, ry = m.ry || 44; pen(g, loop(0, 0, rx, ry, 11 + flick), dr, 7, col, 5 + flick); tx = rx + 18; ty = -ry * .5; left = true; }
      else if (m.style === 'arrow') { const A = [120, -84], M = [20 + (flick - 1) * 2, -90], E = [8, -8], sh = clamp(dr / .9), hd = clamp((dr - .9) / .1), an = Math.atan2(E[1] - M[1], E[0] - M[0]); g.strokeStyle = col; g.lineWidth = 6.5; g.beginPath(); for (let j = 0; j <= 40 * sh; j++) { const t = j / 40, x = (1 - t) ** 2 * A[0] + 2 * t * (1 - t) * M[0] + t * t * E[0], y = (1 - t) ** 2 * A[1] + 2 * t * (1 - t) * M[1] + t * t * E[1]; if (j) g.lineTo(x, y); else g.moveTo(x, y); } if (hd) [-1, 1].forEach((q) => { g.moveTo(E[0], E[1]); g.lineTo(E[0] - Math.cos(an + q * .55) * 27 * hd, E[1] - Math.sin(an + q * .55) * 27 * hd); }); g.stroke(); tx = A[0] + 14; ty = A[1]; left = true; }
      if (m.text && ta > 0) {
        g.textBaseline = 'middle'; g.textAlign = 'left'; g.textRendering = 'geometricPrecision'; g.font = m.hand ? '700 60px Caveat, cursive' : '700 32px Montserrat, sans-serif'; const lines = String(m.text).split('\n'), tw = Math.max(...lines.map((s) => g.measureText(s).width)), lh = m.hand ? 54 : 40; if (!left) tx -= tw / 2;
        if (m.hand) { g.beginPath(); g.rect(tx - 20, ty - lines.length * lh, (tw + 40) * ta, lines.length * lh * 2); g.clip(); } else g.globalAlpha = ta; lines.forEach((s, i) => { const y = ty + (i - (lines.length - 1) / 2) * lh; g.strokeStyle = 'rgba(255,253,246,.94)'; g.lineWidth = m.hand ? 11 : 9; g.strokeText(s, tx, y); }); lines.forEach((s, i) => { const y = ty + (i - (lines.length - 1) / 2) * lh; g.fillStyle = m.hand || m.ink ? col : '#231C12'; g.fillText(s, tx, y); });
      }
      g.restore();
    });

    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, W, H); g.setTransform(1, 0, 0, 1, 0, 0); let keep = .085; if (FILM) { keep = .022; hls.forEach((m) => { if (m.lit < .5) return; const P = byId[m.page]; m.boxes.forEach((r) => corners(r).forEach((c) => { const d = onDesk(P, c[0], c[1]), v = V.D[0] * (d[0] - cam.x) * V.k + V.D[1] * (d[1] - cam.y) * V.k + V.D[2]; keep = Math.max(keep, Math.min(.12, Math.abs(v - V.f) / v)); })); }); } /* the words that are marked are always sharp */
    lay(ctx, G, V, W, H, z, ox, oy, { keep, film: FILM, sc });
    if (K.vig && !sc.clear && !(FILM && GL)) { const vg = ctx.createRadialGradient(W * .48, H * .46, H * .44, W / 2, H / 2, W * .66); vg.addColorStop(0, 'rgba(12,10,4,0)'); vg.addColorStop(1, `rgba(12,10,4,${K.vig * 1.15})`); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H); const lg = ctx.createRadialGradient(W * .3, H * .16, 0, W * .3, H * .16, W * .55); lg.addColorStop(0, `rgba(255,248,226,${K.glow ? .07 : .16})`); lg.addColorStop(1, 'rgba(255,248,226,0)'); ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H); }
    return true;
  }
  const SHAPES = {};
  function joined(boxes) { return boxes.concat(boxes.slice(1).flatMap((n, i) => { const r = boxes[i], x0 = Math.max(r[0], n[0]), x1 = Math.min(r[2], n[2]); const y0 = (r[1] + r[3]) / 2, y1 = (n[1] + n[3]) / 2, d = Math.max(0, y1 - y0 - (r[3] - r[1])) * .18; return x1 - x0 > 2 * d && n[1] > r[1] && n[1] - r[3] < r[3] - r[1] ? [[x0 + d, y0, x1 - d, y1]] : []; })); } /* no dark slits between lines that lie under each other */

  function fonts() { return document.fonts ? Promise.all(['700 32px Montserrat', '700 52px Caveat'].map((f) => document.fonts.load(f, 'Aa'))) : Promise.resolve(); }
  window.PageCore = { load: async () => {}, loadStates: async () => {}, fonts, ready: readyFor, render, frame, plan, total, needs, motion, dur, timed, looks: LOOKS, inks, inkOf, fitPage, fitWords, onDesk, onPage, rect, tall, boxOf, around, corners, view, sheet, angle, above, raise, lower, within, places: {}, SHEET,
    project: (cv, cam, x, y) => view(cv, cam).proj(x, y), back: (cv, cam, x, y) => view(cv, cam).back(x, y), chip: () => GL && GL.g, from: (f) => { folder = f; },
    whenReady: (f) => { waiting.push(f); return () => { waiting = waiting.filter((g) => g !== f); }; } };
  window.MapCore = window.PageCore; /* what the exporter and the small pictures ask for */
})();
