/* The map drawing engine. No dependencies. Grown from prototype/engine.js in stage 1.
   MapCore.load(folder) reads the map data once. frame() works out one moment, ready() fetches what that moment needs,
   render() draws it. The same clip and time always give the same picture: the exporter relies on that. */
(function () {
  var D = Math.PI / 180, F = 1.6; /* F: camera distance in frame widths */
  function mx(l) { return l * D; }
  function my(l) { return -Math.log(Math.tan(Math.PI / 4 + l * D / 2)); }
  function ilat(y) { return (2 * Math.atan(Math.exp(-y)) - Math.PI / 2) / D; }
  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function soft(t) { t = clamp(t); return t * t * (3 - 2 * t); }
  function push(t) { t = clamp(t); return 1 - Math.pow(1 - soft(Math.pow(t, .82)), 1.55); } /* quick start, long settle */
  function rnd(s) { return function () { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; }; }

  /* ---- geometry ---- */
  /* Shapes live as [x, y, x, y, ...] in map units, in full precision. Each frame turns the part in view into pixels itself,
     because letting the canvas scale map units loses precision when the camera is very close, and lines start to shiver. */
  var PLACE = {}, EN = {}, LINES = { coast: [], borders: [], disputed: [] }, RIVER = [], LAKE = [], ready = false, NATURE = [], SEAS = [];
  var COARSE = .01; /* degrees: how far the thinned outlines may stray. Used only where that is under a third of a pixel. */
  function unpack(a, q) { var o = new Float64Array(a.length), x = 0, y = 0; for (var i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o[i] = mx(x / q); o[i + 1] = my(y / q); } return o; }
  function box(a) { var b = [1e9, 1e9, -1e9, -1e9]; for (var i = 0; i < a.length; i += 2) { if (a[i] < b[0]) b[0] = a[i]; if (a[i] > b[2]) b[2] = a[i]; if (a[i + 1] < b[1]) b[1] = a[i + 1]; if (a[i + 1] > b[3]) b[3] = a[i + 1]; } return b; }
  function joined(ring, arcs) {
    var n = 0, i, j, o, w = 0; for (i = 0; i < ring.length; i++) { var a = arcs[ring[i] < 0 ? ~ring[i] : ring[i]]; if (!a.length) return null; n += a.length - 2; }
    o = new Float64Array(n + 2);
    ring.forEach(function (r) { var a = arcs[r < 0 ? ~r : r], m = a.length; if (r < 0) for (j = m - 2; j > 0; j -= 2) { o[w++] = a[j]; o[w++] = a[j + 1]; } else for (j = 0; j < m - 2; j++) o[w++] = a[j]; });
    o[w] = o[0]; o[w + 1] = o[1]; return o;
  }
  function shape(r, fine, coarse) { /* one ring, ready to draw */
    var a = joined(r, fine); if (!a) return null; var L = 0, cut = false, edge = Math.PI - 1e-9;
    for (var i = 2; i < a.length; i += 2) { L += Math.hypot(a[i] - a[i - 2], a[i + 1] - a[i - 1]); if (Math.abs(a[i]) > edge && a[i] === a[i - 2]) cut = true; }
    return { lod: [a, coarse ? joined(r, coarse) : a], b: box(a), len: L, cut: cut };
  }
  function shapes(rs, fine, coarse) { return rs.map(function (r) { return shape(r, fine, coarse); }).filter(Boolean); }
  function addPlaces(d, fine, coarse) {
    Object.keys(d.places).forEach(function (k) {
      var p = d.places[k], rings = shapes([].concat.apply([], p.polys), fine, coarse);
      PLACE[k] = { name: p.name, at: p.at, box: [mx(p.box[0]), my(p.box[3]), mx(p.box[2]), my(p.box[1])], tint: p.tint || 0, rank: p.rank, rings: rings, state: !!p.in, of: p.in, kind: p.kind, disputed: p.disputed }; EN[k] = p.name;
    });
  }
  function build(world, coarse, water) {
    var f = world.arcs.map(function (a) { return unpack(a, world.q); }), c = coarse.arcs.map(function (a) { return unpack(a, coarse.q); });
    addPlaces(world, f, c);
    Object.keys(LINES).forEach(function (n) { LINES[n] = world.lines[n].map(function (i) { return { i: i, lod: [f[i], c[i]], b: box(f[i]) }; }); });
    LAND = { f: f, c: c, polys: {}, own: {}, disputes: world.disputes || {}, sides: world.sides || {}, lines: { borders: LINES.borders, disputed: LINES.disputed }, laid: {} };
    Object.keys(world.places).forEach(function (k) { LAND.polys[k] = [].concat.apply([], world.places[k].polys); }); Object.keys(world.areas || {}).forEach(function (a) { LAND.polys[a] = [].concat.apply([], world.areas[a].polys); LAND.own[a] = world.areas[a].own; }); NOW = null; use();
    water.rivers.forEach(function (r) { r.lines.forEach(function (l) { var a = unpack(l, water.q); RIVER.push({ lod: [a, a], b: box(a), rank: r.rank }); }); });
    water.lakes.forEach(function (l) { l.polys.forEach(function (rs) { var g = rs.map(function (r) { return unpack(r, water.q); }); LAKE.push({ rings: g.map(function (a) { return { lod: [a, a], b: box(a) }; }), b: box(g[0]), rank: l.rank }); }); });
    ready = true; wake();
  }
  /* ---- land that more than one country claims ---- */
  /* `borders` is what the maker of a map chose, such as { crimea: 'UKR' }. Anything left out is drawn as part of whoever holds it.
     The disputed areas are pieces of their own that share their borders with their neighbours, so a country can be put together again with or without them. */
  var LAND = null, NOW = '';
  function use(borders) {
    var id = LAND ? Object.keys(borders || {}).filter(function (d) { return LAND.disputes[d] && LAND.disputes[d][borders[d]]; }).sort().map(function (d) { return d + ':' + borders[d]; }).join() : ''; if (!LAND || id === NOW) return id;
    var L = LAND.laid[id] || (LAND.laid[id] = settle(id)); NOW = id; LINES.borders = L.borders; LINES.disputed = L.disputed; Object.keys(L.places).forEach(function (k) { Object.assign(PLACE[k], L.places[k]); }); return id;
  }
  function settle(id) {
    var to = Object.assign({}, LAND.own), boxes = {}, moved = {}, out = { places: {} }; Object.keys(LAND.own).forEach(function (a) { moved[a] = 1; });
    Object.keys(LAND.disputes).forEach(function (d) { Object.keys(LAND.disputes[d]).forEach(function (c) { var D = LAND.disputes[d][c]; Object.keys(D.give).forEach(function (p) { moved[p] = 1; }); }); }); /* everything that could ever change, so that going back works too */
    if (id) id.split(',').forEach(function (q) { var D = LAND.disputes[q.split(':')[0]][q.split(':')[1]]; Object.assign(to, D.give); Object.assign(boxes, D.box); });
    function owner(p) { return to[p] || p; }
    var lands = {}; Object.keys(moved).forEach(function (p) { if (PLACE[p]) lands[p] = 1; if (LAND.own[p]) lands[LAND.own[p]] = 1; }); Object.keys(LAND.disputes).forEach(function (d) { Object.keys(LAND.disputes[d]).forEach(function (c) { var g = LAND.disputes[d][c].give; Object.keys(g).forEach(function (p) { lands[g[p]] = 1; }); }); });
    Object.keys(lands).forEach(function (k) {
      var all = [k].concat(Object.keys(moved).filter(function (p) { return p !== k && owner(p) === k; })), P = PLACE[k], b = boxes[k]; if (!P.first) P.first = P.box; /* a country that is part of another keeps its own outline, so it can still be lit up; it is just no country on the map */
      out.places[k] = { rings: shapes(join(all), LAND.f, LAND.c), gone: owner(k) !== k, box: b ? [mx(b[0]), my(b[3]), mx(b[2]), my(b[1])] : P.first };
    });
    function kept(o) { var z = LAND.sides[o.i]; return !z || owner(z[0]) !== owner(z[1]); } out.borders = LAND.lines.borders.filter(kept); out.disputed = LAND.lines.disputed.filter(kept); return out;
  }
  function join(parts) { /* the outline round several pieces: a border that two of them share goes away */
    var by = {}, whole = [], loose = [], out = []; parts.forEach(function (p) { var mine = {}; LAND.polys[p].forEach(function (r) { r.forEach(function (i) { i = i < 0 ? ~i : i; if (!mine[i]) { mine[i] = 1; by[i] = (by[i] || 0) + 1; } }); }); });
    function gone(i) { return by[i < 0 ? ~i : i] > 1; } parts.forEach(function (p) { LAND.polys[p].forEach(function (r) { if (r.some(gone)) loose = loose.concat(r.filter(function (i) { return !gone(i); })); else whole.push(r); }); });
    function end(i, last) { var a = LAND.f[i < 0 ? ~i : i], z = (i < 0) !== last ? a.length - 2 : 0; return a[z] + ' ' + a[z + 1]; }
    while (loose.length) { var r = [loose.shift()], go = end(r[0], true), start = end(r[0], false), n = 1; while (n && go !== start) { n = 0; for (var q = 0; q < loose.length; q++) { if (end(loose[q], false) === go) n = 1; else if (end(loose[q], true) === go) { loose[q] = ~loose[q]; n = 1; } if (n) { r.push(loose.splice(q, 1)[0]); go = end(r[r.length - 1], true); break; } } } if (go === start) out.push(r); }
    return whole.concat(out);
  }
  /* What a map says about land that more than one country claims: [{ id, now: 'UKR' or '', choices, lands: every country it is about }], for the countries given, or all of them */
  function disputes(keys, borders) {
    return Object.keys(LAND.disputes).map(function (d) {
      var D = LAND.disputes[d], lands = {}; Object.keys(D).forEach(function (c) { var g = D[c].give; Object.keys(g).forEach(function (p) { lands[g[p]] = 1; lands[LAND.own[p] || p] = 1; }); }); return { id: d, now: borders && D[borders[d]] ? borders[d] : '', choices: Object.keys(D), lands: Object.keys(lands), pieces: Object.keys(Object.assign.apply(null, [{}].concat(Object.keys(D).map(function (c) { return D[c].give; })))) };
    }).filter(function (d) { return !keys || d.lands.some(function (k) { return keys.indexOf(k) >= 0; }); });
  }
  function reach(piece) { var b = [1e9, 1e9, -1e9, -1e9]; LAND.polys[piece].forEach(function (r) { r.forEach(function (i) { var q = box(LAND.f[i < 0 ? ~i : i]); b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; }); }); return b; } /* the box round one piece, in map units */

  function json(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error('Could not read ' + u); return r.json(); }); }
  function load(folder) {
    folder = folder.replace(/\/?$/, '/'); REL.folder = folder + 'relief/'; SEABED.folder = folder + 'floor/';
    return Promise.all(['world.json', 'world-coarse.json', 'water.json', 'nature.json'].map(function (n) { return json(folder + n); }).concat(json(REL.folder + 'index.json').then(function (d) { reliefIndex(d, REL); }, function () {}), json(SEABED.folder + 'index.json').then(function (d) { reliefIndex(d, SEABED); }, function () {}))).then(function (d) { NATURE = d[3].rows; SEAS = NATURE.filter(function (r) { return r[2] === 'sea' || r[2] === 'spot'; }); /* a spot: one more place to write the name of a big sea */ build(d[0], d[1], d[2]); });
  }
  function loadStates(folder) { return json(folder.replace(/\/?$/, '/') + 'states.json').then(function (d) { addPlaces(d, d.arcs.map(function (a) { return unpack(a, d.q); })); LINES.states = d.lines.borders.map(function (i) { var a = unpack(d.arcs[i], d.q); return { lod: [a, a], b: box(a) }; }); var lands = {}; disputes().forEach(function (q) { q.lands.concat(q.pieces).forEach(function (k) { lands[k] = 1; }); }); Object.keys(PLACE).forEach(function (k) { if (PLACE[k].state && lands[PLACE[k].of]) PLACE[k].doubt = true; }); }); } /* doubt: it may be on the map as part of another country */

  /* a window onto the flat map, w x h pixels, k pixels per map unit */
  function pane(w, h, k, cx, cy, pad, thin) { /* thin: skip points closer together than this many pixels. Preview only: in a finished video it could make lines shiver */
    var ex = (w / 2 + pad) / k, ey = (h / 2 + pad) / k, T = { w: w, h: h, k: k, x0: cx - ex, x1: cx + ex, y0: cy - ey, y1: cy + ey, ox: w / 2 - cx * k, oy: h / 2 - cy * k, turns: [], thin: thin ? thin * thin / k / k : 0 };
    for (var s = -1; s <= 1; s++) if (cx - ex < Math.PI + s * 2 * Math.PI && cx + ex > -Math.PI + s * 2 * Math.PI) T.turns.push(s * 2 * Math.PI); /* the world repeats past the date line */
    T.lod = COARSE * D * k < .35 ? 1 : 0; return T;
  }
  function seen(l, T) { return l.filter(function (o) { return o.b[3] > T.y0 && o.b[1] < T.y1 && T.turns.some(function (s) { return o.b[2] + s > T.x0 && o.b[0] + s < T.x1; }); }); }
  /* add one line to a path. Stretches that stay off one side of the view collapse to their two ends, which changes nothing you can see. */
  function put(path, o, T, lod, whole) {
    var a = o.lod[lod === undefined ? T.lod : lod]; if (!a || a.length < 4) return;
    T.turns.forEach(function (s) {
      if (o.b[2] + s < T.x0 || o.b[0] + s > T.x1) return; var k = T.k, ox = T.ox + s * k, oy = T.oy, side = 0, held = -1, px = a[0], py = a[1], thin = T.thin, dx, dy;
      for (var i = 0; i < a.length; i += 2) {
        var x = a[i] + s, y = a[i + 1], c = whole ? 0 : (x < T.x0 ? 1 : x > T.x1 ? 2 : 0) | (y < T.y0 ? 4 : y > T.y1 ? 8 : 0);
        if (!i) { path.moveTo(a[0] * k + ox, y * k + oy); side = c; continue; }
        if (side & c) { side &= c; held = i; continue; }
        if (held > 0) path.lineTo(a[held] * k + ox, a[held + 1] * k + oy); else if (thin && i < a.length - 2 && (dx = a[i] - px) * dx + (dy = y - py) * dy < thin) { side = 0; continue; }
        path.lineTo(a[i] * k + ox, y * k + oy); side = c; held = -1; px = a[i]; py = y;
      }
      if (held > 0) path.lineTo(a[held] * k + ox, a[held + 1] * k + oy);
    });
  }
  /* the outline of a ring without the artificial edge where the flat file cuts the world at the date line */
  function open(o) {
    if (!o.cut) return [o]; if (o.open) return o.open; var a = o.lod[0], out = [], q = [], e = Math.PI - 1e-9;
    for (var i = 0; i < a.length; i += 2) { if (i && Math.abs(a[i]) > e && a[i] === a[i - 2]) { if (q.length > 2) out.push(q); q = []; } q.push(a[i], a[i + 1]); } if (q.length > 2) out.push(q);
    return (o.open = out.map(function (z) { z = Float64Array.from(z); return { lod: [z, z], b: box(z), len: o.len }; }));
  }
  function path(l, T, lod) { var p = new Path2D(); l.forEach(function (o) { put(p, o, T, lod); }); return p; }
  function inRing(a, x, y) { var c = false; for (var i = 0, j = a.length - 2; i < a.length; j = i, i += 2) if ((a[i + 1] > y) !== (a[j + 1] > y) && x < (a[j] - a[i]) * (y - a[i + 1]) / (a[j + 1] - a[i + 1]) + a[i]) c = !c; return c; }
  function inside(key, x, y) { var c = false; x -= 2 * Math.PI * Math.round(x / 2 / Math.PI); PLACE[key].rings.forEach(function (r) { var b = r.b; if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inRing(r.lod[0], x, y)) c = !c; }); return c; }
  function center(key) { return PLACE[key] ? PLACE[key].at : [0, 0]; }
  /* How wide a frame suits something w by h degrees. Never closer than 3 degrees, except for small countries such as San Marino. The very smallest are a dot at any distance, so they stay at 3, with some coast round them. */
  function wide(w, h) { var small = 12 * Math.max(w, h * 16 / 9); return Math.max(w * 1.9, h * 16 / 9 * 1.75, small < .35 ? 3 : Math.min(3, small)); }
  function widest(w) { return Math.max(120, Math.min(150, w * 1.04)); } /* only Russia needs more than 120 */
  function fit(keys) {
    var b = [1e9, 1e9, -1e9, -1e9]; keys.forEach(function (k) { var c = PLACE[k] && PLACE[k].box; if (c) b = [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[2]), Math.max(b[3], c[3])]; });
    var w = (b[2] - b[0]) / D, h = (b[3] - b[1]) / D, deg = Math.min(widest(w), wide(w, h)), tall = h > deg * 9 / 16 * .95 && keys.length === 1; /* does not fit, such as Canada: then the part where its name goes matters most */
    return { lon: (b[0] + b[2]) / 2 / D + Math.max(0, Math.min(deg * .08, (deg - w) / 2)), lat: tall ? PLACE[keys[0]].at[1] : ilat((b[1] + b[3]) / 2), deg: deg };
  }
  /* where to write a country's name: its usual spot if the shot shows it, otherwise the roomiest part of it in the frame.
     Worked out from the shot's resting camera, so the name stays put on the map while the camera moves. */
  var SPOT = {};
  function spot(key, cam) {
    if (!PLACE[key]) return null; var id = [NOW, key, cam.lon.toFixed(5), cam.lat.toFixed(5), cam.deg.toFixed(5)].join(); if (id in SPOT) return SPOT[id];
    var k = 1 / (cam.deg * D), cx = mx(cam.lon), cy = my(cam.lat), at = PLACE[key].at, X = (mx(at[0]) - cx) * k, Y = (my(at[1]) - cy) * k;
    if (Math.abs(X) < .43 && Math.abs(Y) < .235) return (SPOT[id] = { lon: at[0], lat: at[1] });
    var nx = 48, ny = 27, on = [], best = null, i, j;
    for (j = 0; j < ny; j++) { /* row by row: where the outline crosses the row, inside turns to outside */
      var y = cy + ((j + .5) / ny - .5) * 9 / 16 / k, cut = [], n = 0;
      PLACE[key].rings.forEach(function (r) { if (y < r.b[1] || y > r.b[3]) return; var a = r.lod[0]; for (var q = 2; q < a.length; q += 2) if ((a[q + 1] > y) !== (a[q - 1] > y)) cut.push(a[q - 2] + (a[q] - a[q - 2]) * (y - a[q - 1]) / (a[q + 1] - a[q - 1])); });
      cut.sort(function (a, b) { return a - b; });
      for (i = 0; i < nx; i++) { var x = cx + ((i + .5) / nx - .5) / k; x -= 2 * Math.PI * Math.round(x / 2 / Math.PI); if (!i || x < cut[n - 1]) n = 0; while (n < cut.length && cut[n] < x) n++; on.push(n % 2 === 1); }
    }
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) { if (!on[j * nx + i]) continue; var r = Math.min(i + .5, nx - i - .5, (j + .5) * 1.6, (ny - j - .5) * 1.6); for (var b = 0; b < ny; b++) for (var a = 0; a < nx; a++) if (!on[b * nx + a]) r = Math.min(r, Math.hypot(a - i, (b - j) * 1.6)); if (!best || r > best.r + .01) best = { r: r, i: i, j: j }; }
    return (SPOT[id] = best && best.r > 2.5 ? { lon: (cx + ((best.i + .5) / nx - .5) / k) / D, lat: ilat(cy + ((best.j + .5) / ny - .5) * 9 / 16 / k), room: best.r / nx } : null);
  }

  /* A better place than the usual one, if the shot is busy: inside the country, clear of routes, markers and their words, as big as fits
     and as near the usual spot as it can be. Measured on a 1280 x 720 frame from the shot's resting camera. */
  var CELL = 8, NX = 160, NY = 90, GRID = {}, SHOTS = new WeakMap(), RULER = null, COUNTRIES = null;
  function ruler(s, size) { RULER = RULER || document.createElement('canvas').getContext('2d'); RULER.font = '700 80px Montserrat, sans-serif'; return RULER.measureText(s).width * size / 80; }
  function sums(on) { var o = new Int32Array((NX + 1) * (NY + 1)); for (var j = 0; j < NY; j++) for (var i = 0, r = 0; i < NX; i++) { r += on[j * NX + i]; o[(j + 1) * (NX + 1) + i + 1] = o[j * (NX + 1) + i + 1] + r; } return o; }
  function within(o, i0, j0, i1, j1) { var n = NX + 1; return o[j1 * n + i1] - o[j0 * n + i1] - o[j1 * n + i0] + o[j0 * n + i0]; }
  /* `V`: how the ground is seen, for a shot that leans far back. In others the names are placed as on a flat map */
  function landOf(key, cam, V) { /* which cells of the frame are in this country. Without a key: which are land */
    var id = [NOW, key, cam.lon.toFixed(4), cam.lat.toFixed(4), cam.deg.toFixed(4), V ? 'low' : ''].join(); if (GRID[id]) return GRID[id]; if (Object.keys(GRID).length > 600) GRID = {};
    var k = 1280 / (cam.deg * D), ox = mx(cam.lon) - 640 / k, oy = my(cam.lat) - 360 / k, h = CELL / k, cut = [], on = new Uint8Array(NX * NY), j, i, row = null, wideAt, low = oy + 720 / k, far = 1280 / k;
    for (j = 0; j < NY; j++) cut.push([]);
    if (V) { row = []; wideAt = []; for (j = 0; j < NY; j++) { var e0 = V.back(0, (j + .5) * CELL), e1 = V.back(1280, (j + .5) * CELL); row.push(my(e0[1])); wideAt.push(mx(e1[0]) - mx(e0[0])); } oy = my(V.back(0, 0)[1]); low = my(V.back(0, 720)[1]); far = wideAt[0]; ox = mx(cam.lon) - far / 2; }
    var turns = [-1, 0, 1].filter(function (s) { return ox < Math.PI + s * 2 * Math.PI && ox + far > -Math.PI + s * 2 * Math.PI; }), rings = key ? PLACE[key].rings : [].concat.apply([], Object.keys(PLACE).filter(function (q) { return !PLACE[q].state && !PLACE[q].gone; }).map(function (q) { return PLACE[q].rings; }));
    rings.forEach(function (r) {
      if (r.b[3] < oy || r.b[1] > low || !turns.some(function (s) { return r.b[2] + s * 2 * Math.PI > ox && r.b[0] + s * 2 * Math.PI < ox + far; })) return; var a = r.lod[COARSE * D < h / 2 ? 1 : 0] || r.lod[0];
      if (row) for (var g = 2; g < a.length; g += 2) { var t0 = Math.min(a[g - 1], a[g + 1]), t1 = Math.max(a[g - 1], a[g + 1]); if (t1 <= row[0] || t0 > row[NY - 1]) continue; var f0 = 0, f1 = NY; while (f0 < f1) { var f = f0 + f1 >> 1; if (row[f] < t0) f0 = f + 1; else f1 = f; } for (; f0 < NY && row[f0] < t1; f0++) cut[f0].push(a[g - 2] + (a[g] - a[g - 2]) * (row[f0] - a[g - 1]) / (a[g + 1] - a[g - 1])); }
      else for (var q = 2; q < a.length; q += 2) { var y0 = a[q - 1], y1 = a[q + 1], lo = Math.max(0, Math.ceil((Math.min(y0, y1) - oy) / h - .5)), hi = Math.min(NY - 1, Math.ceil((Math.max(y0, y1) - oy) / h - .5) - 1); for (var w = lo; w <= hi; w++) cut[w].push(a[q - 2] + (a[q] - a[q - 2]) * (oy + (w + .5) * h - y0) / (y1 - y0)); }
      if (!key) fill(); /* all land: every ring by itself, because an enclave is land too */
    });
    function fill() { for (var j = 0; j < NY; j++) { if (!cut[j].length) continue; var c = cut[j].sort(function (a, b) { return a - b; }); cut[j] = []; if (row) { ox = mx(cam.lon) - wideAt[j] / 2; h = wideAt[j] / NX; } turns.forEach(function (s) { for (var n = 0; n + 1 < c.length; n += 2) { var a = Math.max(0, Math.ceil((c[n] + s * 2 * Math.PI - ox) / h - .5)), b = Math.min(NX - 1, Math.floor((c[n + 1] + s * 2 * Math.PI - ox) / h - .5)); for (var i = a; i <= b; i++) on[j * NX + i] = 1; } }); } }
    fill();
    var o = sums(on), r = [NX, NY, 0, 0]; for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) if (on[j * NX + i]) { if (i < r[0]) r[0] = i; if (i >= r[2]) r[2] = i + 1; if (j < r[1]) r[1] = j; r[3] = j + 1; } o.around = r; return (GRID[id] = o); /* around: the box of cells it is in, to look no further */
  }
  function taken(marks, cam, V) { /* which cells routes, markers, labels and their words cover */
    var k = 1280 / (cam.deg * D), on = new Uint8Array(NX * NY);
    function fill(x0, y0, x1, y1) { for (var j = Math.max(0, Math.floor(y0 / CELL)); j <= Math.min(NY - 1, Math.floor(y1 / CELL)); j++) for (var i = Math.max(0, Math.floor(x0 / CELL)); i <= Math.min(NX - 1, Math.floor(x1 / CELL)); i++) on[j * NX + i] = 1; }
    function px(x, y) { return V ? V.proj(x, y) : [640 + (x - mx(cam.lon)) * k, 360 + (y - my(cam.lat)) * k]; }
    marks.forEach(function (m) {
      if (m.kind === 'hl' || (m.kind === 'area' && !m.text)) return; m = byCamera(m, cam.lon);
      if (m.kind === 'area') { var c = middle(m), e = px(mx(c[0]), my(c[1])), hw = ruler(m.text.toUpperCase(), 24) * .56 + 6; fill(e[0] - hw, e[1] - 16, e[0] + hw, e[1] + 16); return; }
      if (m.kind === 'line') { var C = curve(m), n = Math.min(4000, Math.ceil(C.len * k / 6)); for (var i = 0; i <= n; i++) { var q = along(C, i / n), z = px(q.x, q.y); fill(z[0] - 5, z[1] - 5, z[0] + 5, z[1] + 5); } stopsOf(m, ruler).forEach(function (s, i, all) { var z = px(mx(s.lon), my(s.lat)), r = m.rider && i === all.length - 1 ? 24 : 11, w = ruler(s.name, 20), x = z[0] + s.dx - w * s.from; fill(z[0] - r, z[1] - r, z[0] + r, z[1] + r); if (s.name) fill(x, z[1] + s.dy - 11, x + w, z[1] + s.dy + 11); }); return; }
      var p = px(mx(m.lon), my(m.lat)), b = m.size || 1, t = m.text || ''; function words(x, y, size) { if (t) fill(p[0] + x, p[1] + y - size * .55, p[0] + x + ruler(t, size), p[1] + y + size * .55); }
      if (m.kind === 'icon' && m.shape === 'octagon') { var h = ruler(t.toUpperCase(), 17) * .5 + 14; fill(p[0] - 26 * b, p[1] - 26 * b, p[0] + 26 * b, p[1] + 26 * b); if (t) fill(p[0] - h, p[1] + 20 * b, p[0] + h, p[1] + 22 * b + 28); }
      else if (m.kind === 'icon') { if (m.icon === 'pin' && !m.img) { fill(p[0] - 15 * b, p[1] - 46 * b, p[0] + 15 * b, p[1] + 4); words(19 * b, -25 * b, 24); } else { fill(p[0] - 24 * b, p[1] - 24 * b, p[0] + 24 * b, p[1] + 24 * b); words(32 * b, 0, 24); } }
      else if (m.style === 'circle') { var rx = m.rx || 46, ry = m.ry || 38; fill(p[0] - rx - 6, p[1] - ry - 6, p[0] + rx + 6, p[1] + ry + 6); words(rx + 18, -ry * .55, 30); }
      else if (m.style === 'arrow') { fill(p[0] - 6, p[1] - 92, p[0] + 124, p[1]); words(134, -84, 30); }
      else { fill(p[0] - 12, p[1] - 12, p[0] + 12, p[1] + 12); words(20, -2, 30); }
    }); return sums(on);
  }
  function plotted(shots, i) { var memo = SHOTS.get(shots), id = NOW + '/' + i; if (!memo) SHOTS.set(shots, memo = {}); return memo[id] || (memo[id] = plot(shots, i)); }
  function placeName(shots, i, key, faint) { /* faint: one of the quiet names in the background. Those are left out if there is no free spot */
    var M = plotted(shots, i), id = key + (faint ? '-' : ''); return id in M.at ? M.at[id] : (M.at[id] = nameIn(M, key, faint));
  }
  /* In which shot the name of a lit country found the place it has in shot i. It stays where it was first written for as long as it can be read there; once the camera has left it behind, or it has become too small for what there is room for, it moves to the best place in the new shot */
  function stands(shots, key, from, i) {
    var at = from; for (var j = from + 1; j <= i; j++) { var p = placeName(shots, at, key, 0), c = shots[j].cam, k = 1280 / (c.deg * D), x = p && p.lon - c.lon, q = placeName(shots, j, key, 0), s = p ? p.z * p.deg / c.deg : 0, J = p && (steep(shots[j]) || shots[j].stay) && plotted(shots, j), e = J && flat(J, mx(nearest(p.lon, c.lon)), my(p.lat)), hw = J && (p.rot ? s * .6 : ruler(EN[key].toUpperCase(), s) * (p.two ? .36 : .62)); if (J && shots[j].stay && s >= 11 && Math.abs(e[0] - 640) + hw < 634) continue; if (J && J.V) { if (s >= 12.5 && Math.abs(e[0] - 640) + hw < 628 && Math.abs(e[1] - 360) < 335 && !steep(shots[at]) === !steep(shots[j])) continue; } else if (s >= 12.5 && (!q || s > .55 * q.z) && Math.abs(x - 360 * Math.round(x / 360)) * D * k < 600 && Math.abs(my(p.lat) - my(c.lat)) * k < 335) continue; if (q) at = j; } return at;
  }
  /* The quiet names of a shot, as keys: countries, and seas as '~' with their number. `names` is a list made by hand, or 'auto': as many as fit. `seas` puts names on the water. */
  var MOST = 14;
  function quiet(shots, i) {
    var s = shots[i], M, list; if (!s.seas && s.names !== 'auto') return (s.names || []).filter(function (n) { return PLACE[n]; }); M = plotted(shots, i); if (M.quiet) return M.quiet;
    var cam = s.cam, k = M.k, ox = mx(cam.lon) - 640 / k, oy = my(cam.lat) - 360 / k; list = s.names === 'auto' ? [] : (s.names || []).filter(function (n) { return PLACE[n]; });
    if (s.names === 'auto') {
      var some = []; Object.keys(PLACE).forEach(function (q) {
        var P = PLACE[q], big = 0, w = ruler(EN[q].toUpperCase(), 15); if (P.state || P.gone || M.lit[q] || M.said[EN[q].toLowerCase()]) return; P.rings.forEach(function (r) { var t = 2 * Math.PI * Math.round((mx(cam.lon) - (r.b[0] + r.b[2]) / 2) / 2 / Math.PI), a = Math.min(ox + 1280 / k, r.b[2] + t) - Math.max(ox, r.b[0] + t), b = Math.min(oy + 720 / k, r.b[3]) - Math.max(oy, r.b[1]); if (a * k > w && b * k > 12) big = Math.max(big, a * b * k * k); }); if (big) some.push([q, big]);
      });
      some.sort(function (a, b) { return b[1] - a[1] || (a[0] < b[0] ? -1 : 1); }).slice(0, 40).forEach(function (q) { if (list.length < MOST && (M.at[q[0] + '-'] = nameIn(M, q[0], 2))) list.push(q[0]); });
    }
    if (s.seas) list = list.concat(water(M));
    if (i && plan(shots)[i].stay) { var was = quiet(shots, i - 1), W = plotted(shots, i - 1); list.forEach(function (n) { var p = was.indexOf(n) >= 0 && W.at[n + '-'], e, hw; if (!p) return; e = flat(M, mx(nearest(p.lon, cam.lon)), my(p.lat)); hw = (p.lines ? Math.max.apply(null, p.lines.map(function (t) { return ruler(t, p.z); })) : ruler(EN[n].toUpperCase(), 15) * 1.24) / 2; if (!within(M.now, Math.max(0, Math.floor((e[0] - hw) / CELL)), Math.max(0, Math.floor((e[1] - 9) / CELL)), Math.min(NX, Math.ceil((e[0] + hw) / CELL)), Math.min(NY, Math.ceil((e[1] + 9) / CELL)))) M.at[n + '-'] = p; }); } /* the same view goes on: names stay where they are, if nothing new lies there */
    return (M.quiet = list);
  }
  function water(M) { /* names on the sea: only where they fit on open water, big seas first */
    var cam = M.cam, k = M.k, side = Math.ceil(44 / CELL), land = landOf('', cam, M.V), got = [], full = []; SEAS.forEach(function (r, n) {
      if (r[1] === 'Canal' || got.length >= 9 || M.said[r[0].toLowerCase()] || /* somebody wrote it there already */ got.some(function (g) { return SEAS[+g.slice(1)][0] === r[0]; })) return; var turn = 360 * Math.round((cam.lon - r[3]) / 360), at = flat(M, mx(r[3] + turn), my(r[4])), x = at[0], y = at[1], near = M.V ? at[2] : 1, W = mx(r[5][2] - r[5][0]) * k * near, H = (my(r[5][1]) - my(r[5][3])) * k * (M.V ? near * near * Math.cos(LOW * D) : 1), two = halves(r[0]), best = null;
      if (x < -200 || x > 1480 || y < -150 || y > 870 || W < 60) return;
      [[r[0]], two].forEach(function (l, way) {
        if (!l) return; var one = Math.max.apply(null, l.map(function (t) { return ruler(t, 1) + .1 * (t.length - 1); })), z = Math.min(23, .8 * W / one, H / (way ? 2.6 : 1.3)); if (z < 12.5) return; z = Math.floor(z); if (best && best.z >= z - 3) return; /* one line, unless two can be a good deal bigger */
        for (; z >= 12 && (!best || best.way !== way); z -= 2) { var a = Math.ceil((one * z + 14) / CELL), b = Math.ceil((z * (way ? 2.3 : 1.1) + 8) / CELL), far = Math.min(170, .32 * Math.max(W, H)), spot = null;
          for (var j = Math.max(side, Math.floor((y - far) / CELL - b / 2)); j + b <= Math.min(NY - side, (y + far) / CELL + b / 2); j++) for (var i = Math.max(side, Math.floor((x - far) / CELL - a / 2)); i + a <= Math.min(NX - side, (x + far) / CELL + a / 2); i++) {
            var X = (i + a / 2) * CELL, Y = (j + b / 2) * CELL, d = Math.hypot(X - x, Y - y); if (d > far || (spot && d >= spot.d) || within(land, i, j, i + a, j + b) || within(M.now, i, j, i + a, j + b) || M.beside.concat(full).some(function (q) { return q[0] < i + a + 1 && q[2] > i - 1 && q[1] < j + b + 1 && q[3] > j - 1; })) continue;
            spot = { d: d, x: X, y: Y, z: z, way: way, c: [i, j, i + a, j + b] };
          } if (spot) best = spot; }
      });
      if (!best) return; full.push(best.c); if (best.d < CELL) { best.x = x; best.y = y; } M.at['~' + n + '-'] = toMap(M, best.x, best.y, { z: best.z, lines: best.way ? two : [r[0]] }); got.push('~' + n);
    }); return got;
  }
  /* All names of highlighted countries in a shot are placed at once, always in the same order, so that every frame agrees on where they are. */
  function plot(shots, i) {
    var cam = shots[i].cam, P = shots.some(function (z) { return z.marks.some(function (m) { return m.then || m.link; }); }) && plan(shots);
    function list(on) { return [].concat.apply([], shots.map(function (z, a) { return on || a <= i ? [].concat.apply([], z.marks.map(function (m) { return typeof m.until === 'number' && i >= m.until ? [] : (P ? everywhere(shots, P, m, a, i, on) : [m]).map(function (q) { return Object.assign({}, q, { home: z.cam, shot: a }); }); })) : []; })); }
    var all = list(true), marks = list(false);
    /* A highlighted country keeps its name in the shots after this one, so it also makes room for what comes later. The quiet names belong to one shot. */
    var V = steep(shots[i]) ? view({ width: 1280, height: 720 }, { lon: cam.lon, lat: cam.lat, deg: cam.deg, tilt: LOW }) : null;
    var M = { cam: cam, V: V, k: 1280 / (cam.deg * D), now: taken(marks, cam, V), full: taken(all, cam, V), at: {}, beside: [], lit: {}, said: {} }, keys = []; marks.forEach(function (m) { if (m.text) M.said[m.text.toLowerCase()] = 1; }); marks.forEach(function (m) { if (m.kind === 'hl') m.keys.forEach(function (q) { if (m.noname) M.lit[q] = 1; /* nor as a faint name, before it lights up */ else if (PLACE[q] && keys.indexOf(q) < 0) keys.push(q); }); });
    keys.forEach(function (q) { M.lit[q] = 1; M.at[q] = nameIn(M, q, 0); }); keys.forEach(function (q) { if (!M.at[q]) M.at[q] = beside(M, q, keys); }); return M;
  }
  /* Every place where a thing is during shot i, and with `on` in the shots after it too. Names keep clear of all of them, or they would jump when it moves */
  function everywhere(shots, P, m, a, i, on) {
    var L = steps(shots, P, m, a), at; if (L.some(function (s) { return s.do === 'away' && s.in < i; })) return [];
    if (m.link) { var o = whose(shots, m.link); return o ? everywhere(shots, P, o.m, o.a, i, on).map(function (q) { return Object.assign({}, m, { pts: [[nearest(q.lon, m.pts[1][0]), q.lat]].concat(m.pts.slice(1)) }); }) : [m]; }
    if (m.kind === 'hl' || m.kind === 'line' || m.kind === 'area' || !L.length) return [m]; at = [[m.lon, m.lat]]; L.forEach(function (s) { if (s.do !== 'move') return; if (s.in < i) at = [[s.lon, s.lat]]; else if (on || s.in === i) at.push([s.lon, s.lat]); }); return at.map(function (q) { return Object.assign({}, m, { lon: q[0], lat: q[1] }); });
  }
  function halves(t) { /* where to break a long name: 'BOSNIA AND' 'HERZEGOVINA' */
    var best = null, i = -1; while ((i = t.indexOf(' ', i + 1)) > 0) { var d = Math.abs(t.length - 1 - 2 * i); if (!best || d < best.d) best = { d: d, i: i }; } return best && [t.slice(0, best.i), t.slice(best.i + 1)];
  }
  function onLand(x, y) { COUNTRIES = COUNTRIES || Object.keys(PLACE).filter(function (q) { return !PLACE[q].state; }); return COUNTRIES.some(function (q) { if (PLACE[q].gone) return false; var b = PLACE[q].box; return y >= b[1] && y <= b[3] && inside(q, x, y); }); }
  function flat(M, x, y) { return M.V ? M.V.proj(x, y) : [640 + (x - mx(M.cam.lon)) * M.k, 360 + (y - my(M.cam.lat)) * M.k]; }
  function toMap(M, x, y, o) { if (M.V) { var q = M.V.back(x, y); o.lon = q[0]; o.lat = q[1]; o.deg = M.cam.deg; return o; } o.lon = (mx(M.cam.lon) + (x - 640) / M.k) / D; o.lat = ilat(my(M.cam.lat) + (y - 360) / M.k); o.deg = M.cam.deg; return o; }
  function nameIn(M, key, faint) {
    var cam = M.cam, k = M.k, at = M.V ? { lon: PLACE[key].at[0], lat: PLACE[key].at[1] } : spot(key, cam), full = faint ? M.now : M.full; if (!at) return null;
    var land = landOf(key, cam, M.V), u = flat(M, mx(M.V ? nearest(at.lon, cam.lon) : at.lon), my(at.lat)); if (M.V && (Math.abs(u[0] - 640) > 550 || Math.abs(u[1] - 360) > 300)) { var ar = land.around; if (ar[2] <= ar[0]) return null; u = [(ar[0] + ar[2]) * CELL / 2, (ar[1] + ar[3]) * CELL / 2]; at = null; } var t = EN[key].toUpperCase(), best = null, two = !faint && halves(t), size = function (x) { return ruler(x, 1) + .24 * (x.length - 1); }, wide = size(t), wide2 = two && Math.max(size(two[0]), size(two[1]));
    (faint ? [0] : two ? [0, 2, 1] : [0, 1]).forEach(function (way) { var rot = way === 1, less = [0, 16, 5][way]; /* one line, upright; in two lines; or on its side */ for (var z = faint ? 15 : 34; z >= (faint ? 15 : 12); z -= 2) {
      var w = Math.ceil(((way === 2 ? wide2 : wide) * z + (faint ? 4 : 26)) / CELL), h = Math.ceil((z * (way === 2 ? 2.1 : .9) + (faint ? 0 : 8)) / CELL), a = rot ? h : w, b = rot ? w : h, all = a * b; if (best && best.s > 1.1 * z - less) break;
      var r = land.around, slack = faint ? 2 : 0, side = faint === 2 ? 5 : 2, j1 = Math.min(NY - side, r[3] + slack), q1 = Math.min(NX - side, r[2] + slack * 4); for (var j = Math.max(side, r[1] - slack); j + b <= j1; j++) for (var q = Math.max(side, r[0] - slack * 4); q + a <= q1; q++) {
        var x = (q + a / 2) * CELL, y = (j + b / 2) * CELL, s = 1.1 * z - less - .045 * Math.hypot(x - u[0], y - u[1]); if (best && s <= best.s) continue; if (within(land, q, j, q + a, j + b) < all * (faint ? .8 : .99)) continue;
        if (faint && M.beside.some(function (r) { return r[0] < q + a && r[2] > q && r[1] < j + b && r[3] > j; })) continue;
        var hit = within(full, q, j, q + a, j + b); if (hit) { if (faint) continue; s -= 10 + Math.min(14, hit * .6); if (best && s <= best.s) continue; } best = { s: s, x: x, y: y, z: z, way: way };
      }
    } });
    if (!best) return faint && faint !== 2 && !within(full, Math.max(0, Math.floor(u[0] / CELL - wide)), Math.max(0, Math.floor(u[1] / CELL - 1)), Math.min(NX, Math.ceil(u[0] / CELL + wide)), Math.min(NY, Math.ceil(u[1] / CELL + 1))) && at ? at : null;
    if (Math.hypot(best.x - u[0], best.y - u[1]) < CELL) { best.x = u[0]; best.y = u[1]; } return toMap(M, best.x, best.y, { z: faint ? 0 : best.z, rot: best.way === 1, two: best.way === 2 && two });
  }
  function beside(M, key, keys) { /* the name does not fit inside: next to its largest part, clear of everything else */
    var cam = M.cam, k = M.k, big = null, cx = mx(cam.lon), cy = my(cam.lat), z = 19, t = EN[key].toUpperCase(), w = ruler(t, z) + .14 * z * (t.length - 1), best = null;
    var own = landOf(key, cam, M.V); if (M.V && within(own, 0, 0, NX, NY) < 8) return null; /* it only peeps in at the far edge */ PLACE[key].rings.forEach(function (r) {
      var s = 2 * Math.PI * Math.round((cx - (r.b[0] + r.b[2]) / 2) / 2 / Math.PI), tl = flat(M, r.b[0] + s, r.b[1]), br = flat(M, r.b[2] + s, r.b[3]), b = [Math.max(0, tl[0]), Math.max(0, tl[1]), Math.min(1280, br[0]), Math.min(720, br[1])]; if (b[2] < b[0] || b[3] < b[1]) return;
      b.a = (b[2] - b[0]) * (b[3] - b[1]); b.seen = b.a / Math.max(1e-9, (r.b[2] - r.b[0]) * (r.b[3] - r.b[1]) * k * k); if (!big || b.a > big.a) big = b;
    });
    if (!big) return null; var mX = (big[0] + big[2]) / 2, mY = (big[1] + big[3]) / 2, rx = Math.max(9, (big[2] - big[0]) / 2) + 12, ry = Math.max(9, (big[3] - big[1]) / 2) + 10;
    [[1, 0], [-1, 0], [0, -1], [0, 1], [.8, -.8], [.8, .8], [-.8, -.8], [-.8, .8]].forEach(function (q, n) {
      var x = mX + q[0] * (rx + w / 2), y = mY + q[1] * (ry + z / 2);
      if (!q[1]) { var j0 = Math.floor((y - z / 2) / CELL), j1 = Math.ceil((y + z / 2) / CELL), a = Math.floor(big[0] / CELL), b = Math.min(NX, Math.ceil(big[2] / CELL)); while (a < b - 1 && !within(own, a, j0, a + 1, j1)) a++; while (b > a + 1 && !within(own, b - 1, j0, b, j1)) b--; if (b - a > 1) x = q[0] > 0 ? b * CELL + 12 + w / 2 : a * CELL - 12 - w / 2; } /* close to the border at that height, not to the widest part */
      if (x - w / 2 < 24 || x + w / 2 > 1256 || y - z / 2 < 24 || y + z / 2 > 696) return;
      var c = [Math.floor((x - w / 2) / CELL), Math.floor((y - z / 2) / CELL), Math.ceil((x + w / 2) / CELL), Math.ceil((y + z / 2) / CELL)], all = (c[2] - c[0]) * (c[3] - c[1]), bad = within(M.full, c[0], c[1], c[2], c[3]);
      keys.forEach(function (o) { bad += within(landOf(o, cam, M.V), c[0], c[1], c[2], c[3]) * (o === key ? .5 : 1); }); M.beside.forEach(function (r) { if (r[0] < c[2] && r[2] > c[0] && r[1] < c[3] && r[3] > c[1]) bad += all; });
      var on = 0; if (bad / all < .4) [-.45, -.2, .1, .45].forEach(function (f) { var g = M.V && M.V.back(x + f * w, y); if (g ? onLand(mx(g[0]), my(g[1])) : onLand(cx + (x + f * w - 640) / k, cy + (y - 360) / k)) on++; }); /* rather over the sea than over a neighbour, or it seems to be the neighbour's name */
      if (on && big.seen < .35) return; /* and never over a neighbour when only a corner of the country is in the picture */
      bad = bad / all + n * .02 + on * .04; if (bad < .5 && (!best || bad < best.bad)) best = { bad: bad, x: x, y: y, c: c };
    });
    if (!best) return null; M.beside.push(best.c); return toMap(M, best.x, best.y, { z: z, beside: true });
  }

  /* ---- looks ---- */
  var LOOKS = {
    doc: { name: 'Documentary', floor: .8, haze: '#CFE0E8', water: '#6C9FC0', ring: ['#76A8C7', '#86B4CF', '#A0C6DA'], tint: ['#DCCBA0', '#D8C698', '#E1D1A9', '#DAC99D'], coast: '#2E2A20', border: 'rgba(60,45,28,.38)', river: '#6C9FC0', sea: ['#E6F1F7', 'rgba(70,118,150,0)'], text: '#2B2418', halo: 'rgba(238,226,196,.8)', hl: ['#7A2E27', '#2F5E4C', '#5E3460', '#33427E', '#94801F'], line: '#D8342A', pen: '#A3200F', edge: 'rgba(24,18,10,.8)', edgeW: [1.5, .8], isles: 1, relief: 1, paper: .26, vig: .5, dim: ['#3A2810', 0], hla: .74 },
    field: { name: 'Field notes', haze: '#DCE3D8', water: '#8DA9A4', ring: ['#97B1AB', '#A3BAB3', '#B3C7BE'], tint: ['#EADDC1', '#E6D7B8', '#EEE3CB', '#E8DBC0'], coast: '#4C4A3C', border: 'rgba(90,72,48,.42)', river: '#7D9A95', sea: ['#48696A', 'rgba(150,178,172,.75)'], text: '#352C20', halo: 'rgba(242,231,208,.85)', hl: ['#D9902A', '#B5402A', '#2F6F66', '#33548C', '#75456F'], line: '#A92B1B', pen: '#A3200F', edge: '#FFFAEE', relief: .85, paper: .42, fold: 1, vig: .4, dim: ['#3A2810', .17], hla: .84 },
    night: { name: 'After dark', haze: '#1D3340', water: '#0B1218', ring: ['#0D171F', '#111E27', '#152833'], tint: ['#24323C', '#273842', '#212E37', '#25353F'], coast: '#6C8A99', border: 'rgba(150,180,195,.26)', river: '#111D26', sea: ['#6F98AC', 'rgba(11,18,24,.7)'], text: '#D5E0E5', halo: 'rgba(12,20,27,.8)', hl: ['#EFA137', '#D9533B', '#3FA595', '#5B8FE0', '#B277C4'], line: '#8FDCF2', pen: '#FFF1D2', edge: '#FFE9C4', relief: .8, paper: .1, vig: .62, glow: 1, dim: ['#04080b', .4], hla: .86 },
    news: { name: 'Newsprint', haze: '#EFECE4', water: '#D9D5CB', ring: ['#D1CDC3', '#C8C4B9', '#BBB7AB'], tint: ['#F4F2EC', '#EFEDE6', '#F7F5F0', '#F1EFE8'], coast: '#1B1B1B', border: 'rgba(20,20,20,.36)', river: '#BDB9AF', sea: ['#7B776C', 'rgba(217,213,203,.8)'], text: '#191919', halo: 'rgba(246,244,238,.88)', hl: ['#D02A1E', '#2A5E9E', '#2E2E2E', '#C98A1B', '#4B7F5E'], line: '#191919', pen: '#C4180E', edge: '#FFFFFF', relief: .75, paper: .2, vig: .24, dim: ['#3B352A', .15], hla: .84 },
    clean: { name: 'Clean', haze: '#F1F6FA', water: '#D5E1E9', ring: null, tint: ['#FBFCFC', '#F7F9FA'], coast: '#A9BAC6', border: 'rgba(110,132,148,.45)', river: '#C3D4DF', sea: ['#6787A0', 'rgba(222,233,240,.85)'], text: '#33424C', halo: 'rgba(255,255,255,.92)', hl: ['#2563C9', '#D9512C', '#1E8A74', '#E0A21B', '#7A4FB0'], line: '#17232D', pen: '#D9512C', edge: '#FFFFFF', relief: .5, paper: 0, vig: 0, dim: ['#8296a5', .22], hla: .84 }
  };

  /* ---- mountain shading: a pyramid of small grey pictures, 128 = flat ground ---- */
  /* Level z has 3.75 * 2^z pixels per degree. Two neighbouring levels are always blended, so nothing pops as the camera zooms. */
  var REL = { folder: '', have: {}, tile: {}, top: -1, world: 4, dull: [], size: 450, use: 0 }, waiting = [];
  var SEABED = { folder: '', have: {}, tile: {}, top: -1, world: 4, dull: [], size: 450, use: 0, cold: 1 }; /* the sea floor: a set of its own, because only looks with `floor` show it */
  var waking = 0;
  function wake() { if (!waking) waking = setTimeout(function () { waking = 0; waiting.forEach(function (f) { f(); }); }, 150); } /* pictures arrive in bursts: redraw once per burst, not once per picture */
  function reliefIndex(d, R) { R.size = d.size; R.world = d.world; R.dull = d.dull.map(function (c) { return [mx(c[0]), my(Math.min(85, c[1] + 15)), mx(c[0] + 15), my(Math.max(-85, c[1]))]; }); d.tiles.forEach(function (row) { var z = row[0], y = row[1]; for (var i = 2; i < row.length; i += 2) for (var x = row[i]; x <= row[i + 1]; x++) R.have[z + '/' + x + '/' + y] = 1; R.top = Math.max(R.top, z); }); }
  function tile(id, R) { /* loads a picture and warms its shadows and lights to match the paper */
    var t = R.tile[id]; if (t) { t.used = ++R.use; return t; }
    t = R.tile[id] = { used: ++R.use, c: null }; var im = new Image(); im.crossOrigin = 'anonymous';
    t.wait = new Promise(function (done) {
      im.onload = function () {
        var c = document.createElement('canvas'), n = c.width = c.height = im.naturalWidth, x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); var d = x.getImageData(0, 0, n, n), p = d.data;
        for (var i = 0; i < p.length; i += 4) { var g = p[i], a; if (R.cold) continue; if (g < 128) { a = 128 - g; p[i] = g + a * .2; p[i + 1] = g + a * .15; p[i + 2] = g + a * .09; } else { a = g - 128; p[i + 1] = g - a * .04; p[i + 2] = g - a * .14; } }
        x.putImageData(d, 0, 0); t.c = c; done(); wake();
      }; im.onerror = function () { t.bad = true; done(); }; im.src = R.folder + id + '.webp';
    });
    var ids = Object.keys(R.tile); if (ids.length > 700) ids.sort(function (a, b) { return R.tile[a].used - R.tile[b].used; }).slice(0, 200).forEach(function (q) { delete R.tile[q]; });
    return t;
  }
  /* Only some places have the finest levels. Round the edge of those places the sharp mountains melt into the soft ones over a few
     degrees, so there is no seam on the map and no moment when a whole frame snaps from soft to sharp. */
  var MELT = 2.5 * D, EDGE = {};
  function melt(k, cx, cy, w, h) { /* how much of the sharp levels to show across the view: 1 all, 0 none, or a small see-through picture to stretch over it */
    var T = pane(w, h, k, cx, cy, 0), near = [], n = 128, m = Math.round(n * h / w), i, j; if (REL.top <= REL.world) return 0;
    REL.dull.forEach(function (c) { T.turns.forEach(function (s) { if (c[0] + s < T.x1 + MELT && c[2] + s > T.x0 - MELT && c[1] < T.y1 + MELT && c[3] > T.y0 - MELT) near.push([c[0] + s, c[1], c[2] + s, c[3]]); }); });
    if (!near.length) return 1; if (!EDGE.c || EDGE.c.width !== n || EDGE.c.height !== m) { EDGE.c = document.createElement('canvas'); EDGE.c.width = n; EDGE.c.height = m; }
    var ctx = EDGE.c.getContext('2d'), im = ctx.createImageData(n, m), most = 0;
    for (j = 0; j < m; j++) for (i = 0; i < n; i++) {
      var x = cx + ((i + .5) / n - .5) * w / k, y = cy + ((j + .5) / m - .5) * h / k, gap = MELT * MELT;
      for (var q = 0; q < near.length && gap; q++) { var c = near[q], dx = Math.max(0, c[0] - x, x - c[2]), dy = Math.max(0, c[1] - y, y - c[3]); gap = Math.min(gap, dx * dx + dy * dy); }
      var a = Math.round(255 * soft(Math.sqrt(gap) / MELT)); im.data[(j * n + i) * 4 + 3] = a; if (a > most) most = a;
    }
    ctx.putImageData(im, 0, 0); return most ? EDGE.c : 0;
  }
  function levels(k, cx, cy, w, h) { /* which levels to draw, over each other: { soft: [[level, strength]], sharp: the same, mask } */
    var want = Math.min(REL.top, Math.max(0, Math.log(k * D / 3.75) / Math.LN2)), W = REL.world, mask = want > W ? melt(k, cx, cy, w, h) : 0;
    function pair(v) { var lo = Math.floor(v); return [[lo, 1], [lo + 1, soft(v - lo)]].filter(function (l) { return l[1] > 0; }); }
    if (!mask) return { soft: pair(Math.min(want, W)), sharp: [], mask: 0 };
    if (want < W + 1) return { soft: [[W, 1]], sharp: [[W + 1, 1]], mask: mask, all: soft(want - W) };
    return { soft: mask === 1 ? [] : [[W, 1]], sharp: pair(want), mask: mask, all: 1 };
  }
  function tilesFor(z, T, R) { /* every picture that touches the view at this level; where a level has none, its parent stands in */
    var n = 3 * Math.pow(2, z), s = 2 * Math.PI / n, out = {}, x0 = Math.floor((T.x0 + Math.PI) / s), x1 = Math.floor((T.x1 + Math.PI) / s), y0 = Math.max(0, Math.floor((T.y0 + Math.PI) / s)), y1 = Math.min(n - 1, Math.floor((T.y1 + Math.PI) / s));
    if (R.top < 0) return []; if (z > R.top) return tilesFor(R.top, T, R);
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) { var a = z, X = x, Y = y; for (;;) { var N = 3 * Math.pow(2, a), id = a + '/' + ((X % N + N) % N) + '/' + Y; if (R.have[id]) { out[a + '/' + X + '/' + Y] = [a, X, Y, id]; break; } if (!a) break; a--; X = Math.floor(X / 2); Y = Math.floor(Y / 2); } }
    return Object.keys(out).map(function (q) { return out[q]; }).sort(function (a, b) { return a[0] - b[0]; });
  }
  function need(k, cx, cy, w, h) { var T = pane(w, h, k, cx, cy, 2), o = [], L = levels(k, cx, cy, w, h); L.soft.concat(L.sharp).forEach(function (l) { o = o.concat(tilesFor(l[0], T, REL)); }); return o; }
  /* the sea floor: two neighbouring levels blended, as with the mountains, but nothing sharper than the whole world has */
  function bed(k) { var v = Math.min(SEABED.top, Math.max(0, Math.log(k * D / 3.75) / Math.LN2)), lo = Math.floor(v), up = soft(v - lo); return up > 0 ? [[lo, 1], [lo + 1, up]] : [[lo, 1]]; }
  function needBed(k, cx, cy, w, h) { var T = pane(w, h, k, cx, cy, 2), o = []; if (SEABED.top >= 0) bed(k).forEach(function (l) { o = o.concat(tilesFor(l[0], T, SEABED)); }); return o; }
  function seabed(ctx, k, cx, cy, w, h, much) { /* answers whether every picture was there */
    var far = Math.log(k * D / 3.75) / Math.LN2 - SEABED.top, a = much * clamp((4.6 - far) / 2.6), full = true, T = pane(w, h, k, cx, cy, 2), m = SEABED.size; if (SEABED.top < 0 || !a) return true;
    ['a', 'b'].forEach(function (n) { n = 'bed' + n; if (!SH[n]) SH[n] = document.createElement('canvas'); if (SH[n].width !== w || SH[n].height !== h) { SH[n].width = w; SH[n].height = h; } });
    bed(k).forEach(function (l, i) {
      var cv = SH[i ? 'bedb' : 'beda'], c = cv.getContext('2d'); c.globalAlpha = 1; c.fillStyle = 'rgb(128,128,128)'; c.fillRect(0, 0, w, h); c.imageSmoothingQuality = 'high';
      tilesFor(l[0], T, SEABED).forEach(function (q) { var t = tile(q[3], SEABED); if (!t.c) { full = full && t.bad; return; } var s = 2 * Math.PI / (3 * Math.pow(2, q[0])) * k, g = s / m; c.drawImage(t.c, -Math.PI * k + q[1] * s + T.ox - g, -Math.PI * k + q[2] * s + T.oy - g, s + 2 * g, s + 2 * g); });
      if (i) { c = SH.beda.getContext('2d'); c.globalAlpha = l[1]; c.drawImage(cv, 0, 0); c.globalAlpha = 1; }
    });
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a; ctx.globalCompositeOperation = 'hard-light'; ctx.drawImage(SH.beda, 0, 0); ctx.restore(); return !!full;
  }
  var SH = {};
  function shading(k, cx, cy, w, h) { /* the shading for this view as one opaque grey layer, reused by the land and by highlights */
    var id = [k, cx, cy, w, h, REL.top].join(), full = true; if (SH.id === id) return SH.a;
    ['a', 'b', 'c'].forEach(function (n) { if (!SH[n]) SH[n] = document.createElement('canvas'); if (SH[n].width !== w || SH[n].height !== h) { SH[n].width = w; SH[n].height = h; } });
    var T = pane(w, h, k, cx, cy, 2), m = REL.size, L = levels(k, cx, cy, w, h);
    function lay1(cv, z) {
      var c = cv.getContext('2d'); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgb(128,128,128)'; c.fillRect(0, 0, w, h); c.imageSmoothingQuality = 'high';
      tilesFor(z, T, REL).forEach(function (q) { var t = tile(q[3], REL); if (!t.c) { full = full && t.bad; return; } var s = 2 * Math.PI / (3 * Math.pow(2, q[0])) * k, g = s / m; c.drawImage(t.c, -Math.PI * k + q[1] * s + T.ox - g, -Math.PI * k + q[2] * s + T.oy - g, s + 2 * g, s + 2 * g); });
    }
    function over(to, from, a) { var c = to.getContext('2d'); c.globalAlpha = a; c.drawImage(from, 0, 0); c.globalAlpha = 1; }
    function stack(cv, l) { l.forEach(function (q, i) { if (!i) lay1(cv, q[0]); else { lay1(SH.c, q[0]); over(cv, SH.c, q[1]); } }); }
    if (!L.soft.length) stack(SH.a, L.sharp);
    else {
      stack(SH.a, L.soft);
      if (L.sharp.length) {
        stack(SH.b, L.sharp); if (L.mask !== 1) { var x = SH.b.getContext('2d'); x.globalCompositeOperation = 'destination-in'; x.imageSmoothingQuality = 'medium'; x.drawImage(L.mask, 0, 0, w, h); x.globalCompositeOperation = 'source-over'; }
        over(SH.a, SH.b, L.all);
      }
    }
    SH.id = full ? id : null; return SH.a;
  }
  function shade(ctx, k, cx, cy, w, h, K) { var far = Math.log(k * D / 3.75) / Math.LN2 - REL.top, a = K.relief * clamp((3.6 - far) / 2.2); if (REL.top < 0 || !a) return; /* fades out once stretched past what the data holds */ var l = shading(k, cx, cy, w, h); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a; ctx.globalCompositeOperation = 'hard-light'; ctx.drawImage(l, 0, 0); ctx.restore(); }

  /* ---- paper ---- */
  var GRAIN = {};
  function getGrain(res) { /* a repeating sheet, 512 units across, drawn with `res` pixels per unit so it stays crisp at 4K */
    if (GRAIN[res]) return GRAIN[res];
    var n = 512 * res, c = document.createElement('canvas'); c.width = c.height = n; var x = c.getContext('2d'), im = x.createImageData(n, n), v = new Float32Array(n * n).fill(1), r = rnd(7), i, j;
    [[8, .26], [32, .19], [128, .16], [512, .3], [1024, .16], [2048, .12]].forEach(function (o) {
      var m = o[0], a = new Float32Array(m * m), s = m / n; if (m > n) return; for (i = 0; i < a.length; i++) a[i] = (110 + r() * 145) / 255;
      var ia = new Int32Array(n), ib = new Int32Array(n), f = new Float32Array(n); for (i = 0; i < n; i++) { var t = (i + .5) * s - .5, q = Math.floor(t); f[i] = t - q; f[i] = f[i] * f[i] * (3 - 2 * f[i]); ia[i] = (q + m) % m; ib[i] = (q + 1) % m; }
      for (j = 0; j < n; j++) { var A = ia[j] * m, B = ib[j] * m, g = f[j], w = j * n; for (i = 0; i < n; i++) { var p = a[A + ia[i]] * (1 - f[i]) + a[A + ib[i]] * f[i], z = a[B + ia[i]] * (1 - f[i]) + a[B + ib[i]] * f[i]; v[w + i] *= 1 - o[1] * (1 - (p * (1 - g) + z * g)); } }
    });
    for (i = 0, j = 0; i < v.length; i++, j += 4) { im.data[j] = im.data[j + 1] = im.data[j + 2] = v[i] * 255; im.data[j + 3] = 255; } x.putImageData(im, 0, 0);
    x.globalAlpha = .1; x.strokeStyle = '#6b5a3c'; x.lineWidth = .7 * res; x.lineCap = 'round'; /* fibres, repeated across the edges so the sheet tiles */
    for (i = 0; i < 260; i++) { var a = r() * 512, b = r() * 512, e = [r() * 16 - 8, r() * 16 - 8, r() * 30 - 15, r() * 30 - 15]; [-512, 0, 512].forEach(function (dx) { [-512, 0, 512].forEach(function (dy) { var X = a + dx, Y = b + dy; if (X < -20 || X > 532 || Y < -20 || Y > 532) return; x.beginPath(); x.moveTo(X * res, Y * res); x.quadraticCurveTo((X + e[0]) * res, (Y + e[1]) * res, (X + e[2]) * res, (Y + e[3]) * res); x.stroke(); }); }); }
    return (GRAIN[res] = c);
  }
  function paperGrain(ctx, k, cx, cy, w, h, u, amt) {
    var oct = Math.log(k / 900 / u) / Math.LN2, o = Math.floor(oct), f = oct - o, res = u > 2.1 ? 4 : u > 1.05 ? 2 : 1; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'multiply'; ctx.imageSmoothingQuality = 'high';
    [[o, 1 - f], [o + 1, f]].forEach(function (q) {
      if (q[1] < .002) return; var unit = k / 900 / u / Math.pow(2, q[0]) * u * 1.5, wrap = unit * 512, pt = ctx.createPattern(getGrain(res), 'repeat');
      pt.setTransform(new DOMMatrix([unit / res, 0, 0, unit / res, (w / 2 - cx * k) % wrap, (h / 2 - cy * k) % wrap])); ctx.globalAlpha = amt * q[1]; ctx.fillStyle = pt; ctx.fillRect(0, 0, w, h);
    });
    ctx.restore();
  }

  /* ---- the flat map, kept and reused in live preview while the camera barely moves ---- */
  var MW = 1.24, MH = 1.34; /* drawn a little larger than the frame: the tilt needs the extra */
  /* `low`: some shot of this clip looks along the ground, which needs a much larger map. One size for the whole clip, or it would be drawn afresh in every frame of a move */
  function room(W, H, exact, low) { return [2 * Math.ceil(W * (low ? exact ? 1.23 : 1.36 : exact ? 1.12 : MW) / 2), 2 * Math.ceil(H * (low ? exact ? 1.76 : 1.92 : exact ? 1.18 : MH) / 2)]; } /* even, so the middle falls between pixels */
  function riverRank(deg) { return 3 + 2 * Math.log(120 / deg) / Math.LN2; }
  function drawRivers(ctx, T, deg, u, col, alpha, only) {
    var top = riverRank(deg), by = {}; seen(RIVER, T).forEach(function (o) { if (o.rank < top + 1 && (!only || only(o))) (by[o.rank] = by[o.rank] || []).push(o); });
    ctx.strokeStyle = col; Object.keys(by).forEach(function (r) { ctx.globalAlpha = alpha * clamp(top + 1 - r); ctx.lineWidth = u * (1 + .8 * soft((80 - deg) / 40)) * (1.08 - .04 * r); ctx.stroke(path(by[r], T)); }); ctx.globalAlpha = 1;
  }
  function lakesIn(T, deg, u, only) { var top = riverRank(deg) + 1; return seen(LAKE, T).filter(function (o) { return o.rank < top + 1 && (!only || only(o)) && Math.max(o.b[2] - o.b[0], o.b[3] - o.b[1]) * T.k > 2.5 * u; }).map(function (o) { return { p: path(o.rings, T), a: clamp(top + 1 - o.rank) * soft((Math.max(o.b[2] - o.b[0], o.b[3] - o.b[1]) * T.k / u - 2.5) / 4) }; }); }
  /* A look with `isles` draws less round small islands: the pale rings and the dark coast shrink with them, or a reef a few pixels wide turns into a big blurry dot */
  function islands(sea, T, u) {
    var out = { small: [], rest: [] }; sea.forEach(function (o) { var a = o.lod[0], z = a.length, d = Math.max(o.b[2] - o.b[0], o.b[3] - o.b[1]) * T.k / u; if (d > 90 || a[0] !== a[z - 2] || a[1] !== a[z - 1]) { out.rest.push(o); return; } var t = soft((d - 3) / 87); out.small.push({ p: path([o], T), ring: .2 + .8 * t, line: soft((d - 1) / 26), glint: 1 - soft((d - 3) / 9) }); }); return out;
  }
  var BED = true; /* false if some of the sea floor was still being read */
  function base(cv, cam, K, look, W, H, exact, same, low) {
    var old = cv.__b, q = room(W, H, exact, low), w = q[0], h = q[1], want = [look, W, H, w, REL.top, SEABED.top, NOW].join();
    if (old && same) return old; if (old && !exact && old.sig === want) {
      var z = old.cam.deg / cam.deg, dx = Math.abs(mx(cam.lon) - mx(old.cam.lon)) * old.k, dy = Math.abs(my(cam.lat) - my(old.cam.lat)) * old.k;
      if (z > .985 && z < 1.07 && dx < W * .045 && dy < H * .06) return old;
    }
    var c = old ? old.c : document.createElement('canvas'); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    var ctx = c.getContext('2d'), u = W / 1280, k = W / (cam.deg * D), cx = mx(cam.lon), cy = my(cam.lat), T = pane(w, h, k, cx, cy, 60 * u, exact ? 0 : .8);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.lineJoin = ctx.lineCap = 'round'; ctx.fillStyle = K.water; ctx.fillRect(0, 0, w, h);
    var lands = [], all = new Path2D(); Object.keys(PLACE).forEach(function (n) { var P = PLACE[n], l; if (P.state || P.gone) return; l = seen(P.rings, T); if (l.length) { var p = path(l, T); lands.push({ p: p, c: K.tint[P.tint % K.tint.length] }); all.addPath(p); } });
    var sea = seen(LINES.coast, T), coast = path(sea, T), wide = COARSE * D * k < 2 * u ? path(sea, T, 1) : coast, land = path(seen(LINES.borders, T), T), doubt = path(seen(LINES.disputed, T), T);
    var isles = K.isles ? islands(sea, T, u) : null, main = isles ? path(isles.rest, T) : coast; if (isles) wide = COARSE * D * k < 2 * u ? path(isles.rest, T, 1) : main;
    if (K.ring) K.ring.forEach(function (q, j) { ctx.strokeStyle = q; ctx.lineWidth = u * [44, 27, 12][j]; ctx.stroke(wide); if (isles) isles.small.forEach(function (o) { ctx.lineWidth = u * [44, 27, 12][j] * o.ring; ctx.stroke(o.p); }); });
    BED = true; if (K.floor) BED = seabed(ctx, k, cx, cy, w, h, K.floor);
    ctx.save(); ctx.translate(2.5 * u, 4 * u); ctx.strokeStyle = K.glow ? 'rgb(20,44,58)' : 'rgba(20,24,20,.28)'; ctx.lineWidth = (K.glow ? 8 : 4) * u; ctx.stroke(main); ctx.restore();
    ctx.strokeStyle = K.coast; ctx.lineWidth = 2.4 * u; ctx.stroke(main); if (isles) isles.small.forEach(function (o) { ctx.lineWidth = 2.4 * u * o.line; ctx.stroke(o.p); });
    ctx.fillStyle = K.tint[0]; ctx.fill(all, 'evenodd'); ctx.strokeStyle = K.tint[0]; ctx.lineWidth = 1.5; ctx.stroke(land); ctx.stroke(doubt); /* under the tints, so no water shows through the joins */
    lands.forEach(function (o) { ctx.fillStyle = o.c; ctx.fill(o.p, 'evenodd'); });
    ctx.save(); ctx.clip(all, 'evenodd'); shade(ctx, k, cx, cy, w, h, K); ctx.restore();
    ctx.strokeStyle = K.border; ctx.lineWidth = 1.1 * u; ctx.stroke(land); ctx.stroke(coast); ctx.setLineDash([5 * u, 4 * u]); ctx.stroke(doubt); ctx.setLineDash([]); if (isles) { ctx.strokeStyle = '#F3ECD2'; ctx.lineWidth = 2 * u; isles.small.forEach(function (o) { if (o.glint) { ctx.globalAlpha = o.glint; ctx.stroke(o.p); } }); ctx.globalAlpha = 1; } /* a reef is a small bright speck */
    drawRivers(ctx, T, cam.deg, u, K.river, 1);
    lakesIn(T, cam.deg, u).forEach(function (o) { ctx.globalAlpha = o.a; ctx.fillStyle = K.water; ctx.fill(o.p, 'evenodd'); ctx.strokeStyle = K.coast; ctx.lineWidth = (.4 + .4 * soft((80 - cam.deg) / 40)) * u; ctx.stroke(o.p); }); ctx.globalAlpha = 1;
    if (K.fold) paperFolds(ctx, k, cx, cy, w, h, u, 1);
    if (K.paper) paperGrain(ctx, k, cx, cy, w, h, u, K.paper);
    if (SH.id === null || !BED) want = ''; /* some pictures are still being read: draw it again next time */
    return (cv.__b = { c: c, cam: { lon: cam.lon, lat: cam.lat, deg: cam.deg }, k: k, w: w, h: h, sig: want });
  }

  function inkOn(h) { var v = parseInt(h.slice(1), 16); return .299 * (v >> 16) + .587 * (v >> 8 & 255) + .114 * (v & 255) > 135; }
  function paperFolds(ctx, k, cx, cy, w, h, u, much) {
    function crease(p, vert, a) {
      var s = 24 * u, g = vert ? ctx.createLinearGradient(p - s, 0, p + s, 0) : ctx.createLinearGradient(0, p - s, 0, p + s);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.47, 'rgba(40,28,10,' + .15 * a + ')'); g.addColorStop(.5, 'rgba(255,250,235,' + .4 * a + ')'); g.addColorStop(.56, 'rgba(255,250,235,' + .1 * a + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; if (vert) ctx.fillRect(p - s, 0, 2 * s, h); else ctx.fillRect(0, p - s, w, 2 * s);
    }
    var x, y; for (x = -200; x <= 200; x += 26) { var q = (mx(x + 1.5) - cx) * k + w / 2; if (q > -40 && q < w + 40) crease(q, 1, much); }
    for (y = -2.4; y <= 2.4; y += .46) { q = (y - .03 - cy) * k + h / 2; if (q > -40 && q < h + 40) crease(q, 0, much); }
  }
  /* ---- hand-drawn pen ---- */
  function pen(ctx, pts, p, width, color, seed) {
    var r = rnd(seed), n = pts.length, m = Math.max(2, Math.floor(n * clamp(p))), wob = [], i; for (i = 0; i < 9; i++) wob.push(r() * 6.28);
    ctx.fillStyle = color; var L = [], R = [];
    for (i = 0; i < m; i++) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, t = i / n;
      var hw = width * (.5 + .2 * Math.sin(t * 9 + wob[0]) + .12 * Math.sin(t * 31 + wob[1])) * Math.min(1, .35 + i / 5) * Math.min(1, .45 + (n - i) / 9), j = width * .3 * Math.sin(t * 11 + wob[2]) + width * .08 * Math.sin(t * 37 + wob[3]);
      var x = pts[i][0] - dy / l * j, y = pts[i][1] + dx / l * j; L.push([x - dy / l * hw, y + dx / l * hw]); R.push([x + dy / l * hw, y - dx / l * hw]);
    }
    ctx.beginPath(); L.concat(R.reverse()).forEach(function (q, i) { if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.closePath(); ctx.fill();
  }
  function loop(x, y, rx, ry, seed) { var r = rnd(seed), a0 = -2.3 + r() * .2, o = [], i, k1 = r() * 6; for (i = 0; i <= 160; i++) { var t = i / 160, a = a0 + t * 6.95, g = 1 + .05 * Math.sin(a * 2 + k1) + .1 * (t - .5); o.push([x + Math.cos(a) * rx * g, y + Math.sin(a) * ry * g]); } return o; }

  /* ---- marker icons: original glyphs on a 24 grid, f = filled, s = stroked ---- */
  var ICONS = {
    pin: { n: 'Pin', f: 'M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 4.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z' },
    city: { n: 'City', f: 'M3 21V10h5v11zM9.500 21V4h6v17zM17 21v-8h4.500v8z' },
    capital: { n: 'Capital', f: 'M12 2.500l2.800 6.200 6.700.7-5 4.500 1.400 6.600-5.900-3.400-5.900 3.400 1.400-6.600-5-4.500 6.700-.7z' },
    port: { n: 'Port', f: 'M12 2a2.800 2.800 0 1 0 0 5.600A2.800 2.800 0 0 0 12 2z', s: 'M12 8v13M8 11.500h8M4.500 14c.5 4.500 4 7 7.500 7s7-2.500 7.500-7' },
    battle: { n: 'Battle', s: 'M4 4l13 13M20 4L7 17M14.500 19.500l5-5M9.500 19.500l-5-5M18 18l2.500 2.500M6 18l-2.500 2.500' },
    fort: { n: 'Fort', f: 'M3 4h3.500v2.500H10V4h4v2.500h3.500V4H21v6l-2 1.500V21h-4.500v-4a2.500 2.500 0 0 0-5 0v4H5v-9.500L3 10z' },
    flag: { n: 'Flag', f: 'M6 3c4-2 7 2 13 0v10c-6 2-9-2-13 0v9H4V2h2z' },
    factory: { n: 'Factory', f: 'M3 21V11l5 3v-3l5 3v-3l2 1.200V3h4l1.500 18z' },
    oil: { n: 'Oil', f: 'M17.200 2.600c2.900.6 4.700 3 4.900 6.500l-3.100.8-3-5.400zM5 11.300a2.700 2.700 0 1 0 0 5.400 2.700 2.700 0 0 0 0-5.400zM2 19.700h20V22H2z', s: 'M4.500 10.200L18 5.600M12 8.500L8.300 20M12 8.500l3.700 11.500' },
    mountain: { n: 'Mountain', f: 'M1.500 20L9 6l4 7 2.500-3.500L22.500 20z' },
    ship: { n: 'Ship', f: 'M2.500 14h19L19 20H5zM6 8.500h9.500V13H6zM8 4h3v3.500H8z' },
    plane: { n: 'Plane', turn: 1, f: 'M12 1.500c1 0 1.700 1.200 1.700 3v4.700l8.300 5v2.300l-8.300-2.600v4.600l2.500 1.900V22L12 20.900 7.800 22v-1.600l2.500-1.900v-4.600L2 16.500v-2.300l8.300-5V4.500c0-1.800.7-3 1.700-3z' },
    train: { n: 'Train', f: 'M6 3h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm.5 3v5h11V6zM8 13.200A1.400 1.400 0 1 0 8 16a1.400 1.400 0 0 0 0-2.800zm8 0a1.400 1.400 0 1 0 0 2.800 1.400 1.400 0 0 0 0-2.800z', s: 'M7.500 19l-2 3M16.500 19l2 3' },
    car: { n: 'Car', f: 'M5.500 6h13l2.500 6v7h-3v-2H6v2H3v-7zM7 8l-1.400 3.500h12.800L17 8zM6.500 13a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600zm11 0a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600z' },
    person: { n: 'Person', f: 'M12 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', s: 'M12 9.500V16M12 11l-4 3.500M12 11l4 3M12 16l-3 5.500M12 16l3.500 5.500' }
  };
  var IP = {}, IMG = {};
  function glyph(ctx, id, x, y, size, color, rot) {
    var g = ICONS[id] || ICONS.pin; if (!IP[id]) IP[id] = { f: g.f && new Path2D(g.f), s: g.s && new Path2D(g.s) };
    ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(size / 24, size / 24); ctx.translate(-12, -12); ctx.fillStyle = ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.lineCap = ctx.lineJoin = 'round'; if (IP[id].f) ctx.fill(IP[id].f, 'evenodd'); if (IP[id].s) ctx.stroke(IP[id].s); ctx.restore();
  }
  function picture(src) { var im = IMG[src]; if (!im) { im = IMG[src] = new Image(); im.wait = new Promise(function (done) { im.onload = function () { done(); wake(); }; im.onerror = done; }); im.src = src; } return im; }
  function shaped(ctx, x, y, r, shape) { ctx.beginPath(); if (shape !== 'octagon') { ctx.arc(x, y, r, 0, 7); return; } for (var j = 0; j < 8; j++) { var a = (j + .5) * Math.PI / 4; ctx[j ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 1.1); } ctx.closePath(); }
  function badge(ctx, K, id, x, y, rad, col, rot, img, clear, shape) {
    ctx.save(); if (K.glow) { ctx.shadowColor = col; ctx.shadowBlur = rad * .9; } else if (!clear) { ctx.shadowColor = 'rgba(12,10,4,.45)'; ctx.shadowBlur = rad * .45; ctx.shadowOffsetY = rad * .22; }
    ctx.fillStyle = col; shaped(ctx, x, y, rad, shape); ctx.fill(); ctx.restore();
    if (img) { var im = picture(img);
      if (im.complete && im.naturalWidth) { ctx.save(); shaped(ctx, x, y, rad * .96, shape); ctx.clip(); var s = 2 * rad * (shape === 'octagon' ? 1.04 : 1) / Math.min(im.naturalWidth, im.naturalHeight); ctx.drawImage(im, x - im.naturalWidth * s / 2, y - im.naturalHeight * s / 2, im.naturalWidth * s, im.naturalHeight * s); ctx.restore(); } }
    else glyph(ctx, id, x, y, rad * 1.32, inkOn(col) ? '#2B2114' : '#FFFCF3', rot);
    if (shape === 'octagon') { ctx.save(); ctx.lineJoin = 'miter'; if (K.glow) { shaped(ctx, x, y, rad, shape); ctx.strokeStyle = '#FFF1D2'; ctx.lineWidth = rad * .34; ctx.stroke(); } shaped(ctx, x, y, rad, shape); ctx.strokeStyle = '#14110C'; ctx.lineWidth = rad * .24; ctx.stroke(); ctx.restore(); return; }
    ctx.strokeStyle = K.glow ? '#FFF1D2' : '#FFFCF3'; ctx.lineWidth = rad * .13; ctx.beginPath(); ctx.arc(x, y, rad, 0, 7); ctx.stroke();
  }
  /* The named stops of a line, and which side of its dot each name goes: the side with the least line and fewest other names under it.
     Worked out once from the shot's resting camera, so names never jump about. */
  var STOPS = {};
  function stopsOf(m, width) {
    if (!m.names) return []; if (m.rest) m = Object.assign({}, m, { pts: m.rest }); /* a link that moves with its marker keeps its words on one side */ var cam = m.home || fitPts(m.pts), id = [cam.lon, cam.lat, cam.deg, m.names.join('|'), !!m.rider, !!m.straight, m.pts.join()].join('/'); if (STOPS[id]) return STOPS[id].map(function (s) { return Object.assign({}, s); }); if (Object.keys(STOPS).length > 200) STOPS = {};
    var k = 1280 / (cam.deg * D), z = m.pts.length - 1, px = function (x, y) { return [640 + (x - mx(cam.lon)) * k, 360 + (y - my(cam.lat)) * k]; }, C = curve(m), line = [], taken = [];
    for (var i = 0; i <= 600; i++) { var q = along(C, i / 600); line.push(px(q.x, q.y)); }
    var out = m.pts.map(function (q, i) { return { name: m.names[i] || '', lon: q[0], lat: q[1], end: i === 0 || i === z }; }).filter(function (s) { return (s.end && !m.straight) || s.name; }); /* a straight line has no dots of its own */
    out.forEach(function (s, n) { var p = px(mx(s.lon), my(s.lat)), r = m.rider && n === out.length - 1 ? 24 : 11; taken.push([p[0] - r, p[1] - r, p[0] + r, p[1] + r, n]); });
    out.forEach(function (s, n) {
      var p = px(mx(s.lon), my(s.lat)), w = width(s.name, 20), far = m.rider && n === out.length - 1 ? 31 : 16, best = null;
      [[0, -far - 9, .5], [0, far + 10, .5], [far, 0, 0], [-far, 0, 1], [far * .7, -far * .8 - 4, 0], [far * .7, far * .8 + 5, 0], [-far * .7, -far * .8 - 4, 1], [-far * .7, far * .8 + 5, 1]].forEach(function (c, j) {
        var x = p[0] + c[0] - w * c[2], y = p[1] + c[1], b = [x - 4, y - 12, x + w + 4, y + 12], bad = j * 1.5;
        line.forEach(function (q) { if (q[0] > b[0] && q[0] < b[2] && q[1] > b[1] && q[1] < b[3]) bad += 3; }); taken.forEach(function (t) { if (t[4] !== n && t[0] < b[2] && t[2] > b[0] && t[1] < b[3] && t[3] > b[1]) bad += 60; });
        if (b[0] < 16 || b[2] > 1264) bad += 80; if (!best || bad < best.bad) best = { bad: bad, c: c, b: b };
      });
      if (s.name) taken.push(best.b.concat(-1)); s.dx = best.c[0]; s.dy = best.c[1]; s.from = best.c[2];
    });
    return (STOPS[id] = out).map(function (s) { return Object.assign({}, s); });
  }

  /* ---- lines: smooth curve through points ---- */
  var FINE = 128; /* pieces between two points. With 16, a long route seen from close by had corners, and the camera that follows it turned at each one */
  function curve(m) {
    var ps = m.pts, straight = m.straight;
    if (ps.__c && ps.__c.straight === !!straight) return ps.__c;
    var p = ps.map(function (q) { return [mx(q[0]), my(q[1])]; }), o = [], L = [0], i, n = p.length;
    if (m.kind === 'area') { /* the same smooth curve, but closed */
      for (i = 0; i < n; i++) for (var g = 0; g < 24; g++) { var A = p[(i + n - 1) % n], B = p[i], C = p[(i + 1) % n], E = p[(i + 2) % n], t0 = g / 24, t1 = t0 * t0, t2 = t1 * t0; o.push([0, 1].map(function (j) { return .5 * (2 * B[j] + (C[j] - A[j]) * t0 + (2 * A[j] - 5 * B[j] + 4 * C[j] - E[j]) * t1 + (3 * B[j] - A[j] - 3 * C[j] + E[j]) * t2); })); }
      p.push(p[0]); n++;
    } else if (m.elbow) { /* a thin line from a marker to a place, with one bend: slanting first, then level or upright */
      if (n === 2) { var ex = p[1][0] - p[0][0], ey = p[1][1] - p[0][1], c0 = Math.min(Math.abs(ex), Math.abs(ey)); p = [p[0], Math.abs(ex) > Math.abs(ey) ? [p[0][0] + Math.sign(ex) * c0, p[1][1]] : [p[1][0], p[0][1] + Math.sign(ey) * c0], p[1]]; n = 3; }
      for (i = 0; i < n - 1; i++) for (var h = 0; h < FINE; h++) o.push([lerp(p[i][0], p[i + 1][0], h / FINE), lerp(p[i][1], p[i + 1][1], h / FINE)]);
    } else if (straight && n > 2) { /* from point to point with a ruler */
      for (i = 0; i < n - 1; i++) for (var f = 0; f < FINE; f++) o.push([lerp(p[i][0], p[i + 1][0], f / FINE), lerp(p[i][1], p[i + 1][1], f / FINE)]);
    } else {
    if (n === 2) { var dx = p[1][0] - p[0][0], dy = p[1][1] - p[0][1], b = straight ? 0 : .14; p = [p[0], [(p[0][0] + p[1][0]) / 2 + dy * b * (dx > 0 ? 1 : -1), (p[0][1] + p[1][1]) / 2 - Math.abs(dx) * b], p[1]]; n = 3; }
    for (i = 0; i < n - 1; i++) { var a = p[Math.max(0, i - 1)], q = p[i], c = p[i + 1], d = p[Math.min(n - 1, i + 2)]; for (var k = 0; k < FINE; k++) { var t = k / FINE, u = t * t, v = u * t; o.push([0, 1].map(function (j) { return .5 * (2 * q[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * q[j] + 4 * c[j] - d[j]) * u + (3 * q[j] - a[j] - 3 * c[j] + d[j]) * v); })); } }
    }
    o.push(p[n - 1]); for (i = 1; i < o.length; i++) L.push(L[i - 1] + Math.hypot(o[i][0] - o[i - 1][0], o[i][1] - o[i - 1][1]));
    var r = { p: o, L: L, len: L[L.length - 1] }; r.straight = !!straight; Object.defineProperty(ps, '__c', { value: r, enumerable: false, configurable: true }); return r;
  }
  function along(C, f) { var T = clamp(f) * C.len, i = 1, z = C.L.length - 1; while (i < z) { var h = (i + z) >> 1; if (C.L[h] < T) i = h + 1; else z = h; } var g = (T - C.L[i - 1]) / (C.L[i] - C.L[i - 1] || 1), a = C.p[i - 1], b = C.p[i]; return { x: lerp(a[0], b[0], g), y: lerp(a[1], b[1], g), i: i }; }
  /* ---- tilt: lay the flat picture back ---- */
  /* Every pixel looks up its own spot on the flat picture, with a sharp filter. The prototype drew the picture in rows, which showed as faint lines. */
  var GL = null;
  function gl() {
    if (GL && GL.g.isContextLost()) GL = null; if (GL !== null) return GL; var c = document.createElement('canvas'), g = c.getContext('webgl', { premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: true }); if (g && g.isContextLost()) return null; if (!g || !g.getShaderPrecisionFormat(g.FRAGMENT_SHADER, g.HIGH_FLOAT).precision) return (GL = false);
    function sh(t, s) { var o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(o)); return o; }
    var p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
    g.attachShader(p, sh(g.FRAGMENT_SHADER, 'precision highp float;uniform sampler2D t;uniform vec2 S,G;uniform float f,s,c;' +
      'vec4 cubic(vec2 q){vec2 m=floor(q-.5)+.5,r=q-m,w0=r*(-.5+r*(1.-.5*r)),w1=1.+r*r*(-2.5+1.5*r),w2=r*(.5+r*(2.-1.5*r)),w3=r*r*(-.5+.5*r),w=w1+w2,a=(m-1.)/G,b=(m+w2/w)/G,d=(m+2.)/G;' +
      'return texture2D(t,vec2(a.x,a.y))*w0.x*w0.y+texture2D(t,vec2(b.x,a.y))*w.x*w0.y+texture2D(t,vec2(d.x,a.y))*w3.x*w0.y+texture2D(t,vec2(a.x,b.y))*w0.x*w.y+texture2D(t,b)*w.x*w.y+texture2D(t,vec2(d.x,b.y))*w3.x*w.y+texture2D(t,vec2(a.x,d.y))*w0.x*w3.y+texture2D(t,vec2(b.x,d.y))*w.x*w3.y+texture2D(t,d)*w3.x*w3.y;}' +
      'void main(){float Y=S.y*.5-gl_FragCoord.y,b=Y*f/(f*c+Y*s),a=(gl_FragCoord.x-S.x*.5)*(f-b*s)/f;vec4 o=clamp(cubic(vec2(a,b)+G*.5),0.,1.);gl_FragColor=vec4(min(o.rgb,o.a),o.a);}')); g.linkProgram(p); g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.bindAttribLocation(p, 0, 'a'); g.vertexAttribPointer(g.getAttribLocation(p, 'a'), 2, g.FLOAT, false, 0, 0);
    g.bindTexture(g.TEXTURE_2D, g.createTexture()); [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]].forEach(function (q) { g.texParameteri(g.TEXTURE_2D, q[0], q[1]); }); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    c.addEventListener('webglcontextlost', function () { GL = null; }); return (GL = { c: c, g: g, at: function (n) { return g.getUniformLocation(p, n); }, max: g.getParameter(g.MAX_TEXTURE_SIZE) });
  }
  function lay(ctx, G, W, H, tilt, clear) {
    var w = G.width, h = G.height, th = tilt * D, s = Math.sin(th), co = Math.cos(th), f = F * W, L = gl();
    if (L && Math.max(w, h) <= L.max) {
      var g = L.g; if (L.c.width !== W || L.c.height !== H) { L.c.width = W; L.c.height = H; } g.viewport(0, 0, W, H); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, G);
      g.uniform2f(L.at('S'), W, H); g.uniform2f(L.at('G'), w, h); g.uniform1f(L.at('f'), f); g.uniform1f(L.at('s'), s); g.uniform1f(L.at('c'), co); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLES, 0, 3); ctx.drawImage(L.c, 0, 0); return;
    }
    var st = 2; ctx.imageSmoothingQuality = 'medium'; function v(y) { y -= H / 2; return y * f / (f * co + y * s); } /* no graphics chip: the old way, in rows */
    for (var y = 0; y < H; y += st) { var v0 = v(y), v1 = v(y + st), sw = W * (f - (v0 + v1) / 2 * s) / f, sy = Math.max(0, v0 + h / 2), sh = Math.max(.5, v1 - v0); ctx.drawImage(G, Math.max(0, (w - sw) / 2), sy, Math.min(w, sw), sh, 0, y, W, st + (clear ? 0 : .6)); }
  }

  /* ---- areas: a shape clicked round its edge, that lies on the ground ---- */
  var SPAN = { spread: 2, grow: 1.5, sweep: 2.5 }, SHRINK = 1.2, SEEN = .62; /* SEEN: how much of the map its colour covers. Plain colour, so that it looks the same in the see-through video */
  /* the roomiest spot inside: where its words go, and where it grows from unless told otherwise */
  function middle(m) {
    var ps = m.pts; if (ps.__m) return ps.__m; if (ps.length < 3) return ps[0]; var c = curve(m).p, b = [1e9, 1e9, -1e9, -1e9], best = null, flat = []; c.forEach(function (q) { b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])]; flat.push(q[0], q[1]); });
    for (var i = 1; i < 24; i++) for (var j = 1; j < 24; j++) { var x = lerp(b[0], b[2], i / 24), y = lerp(b[1], b[3], j / 24), d = 1e9; if (!inRing(flat, x, y)) continue; c.forEach(function (q) { d = Math.min(d, Math.hypot(q[0] - x, (q[1] - y) * 1.6)); }); d -= .06 * Math.hypot(x - (b[0] + b[2]) / 2, y - (b[1] + b[3]) / 2); if (!best || d > best.d) best = { d: d, x: x, y: y }; }
    var o = best ? [best.x / D, ilat(best.y)] : ps[0]; Object.defineProperty(ps, '__m', { value: o, enumerable: false }); return o;
  }
  function sheet(cv, name, w, h) { var c = cv[name] || (cv[name] = document.createElement('canvas')); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } var x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.filter = 'none'; x.clearRect(0, 0, w, h); return x; }
  function drawAreas(g, cv, marks, K, T, cam, k, w, h, u) {
    var land = null, cx = mx(cam.lon), cy = my(cam.lat), less = Math.max(1, Math.round(2.2 * u)); /* soft edges are worked out on a smaller sheet: nobody can see it, and it is much quicker */
    marks.forEach(function (m) {
      if (m.kind !== 'area' || m.p <= 0 || m.pts.length < 3) return; var col = m.color || K.hl[0], p = new Path2D(), b = [1e9, 1e9, -1e9, -1e9], line = m.edge === 'line';
      curve(m).p.forEach(function (q, i) { var x = (q[0] - cx) * k + w / 2, y = (q[1] - cy) * k + h / 2; p[i ? 'lineTo' : 'moveTo'](x, y); b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; }); p.closePath(); if (b[2] < 0 || b[3] < 0 || b[0] > w || b[1] > h) return;
      var wide = b[2] - b[0], tall = b[3] - b[1], blur = Math.min(20 * u, .12 * Math.min(wide, tall));
      function veil(x) { /* how much of it shows at this moment */
        if (!m.how || (m.p >= 1 && m.how !== 'sweep')) return; var t = glide(m.p), grad, stops = 10, i, a, from = m.from; x.globalCompositeOperation = 'destination-in';
        if (m.how === 'grow') {
          var c = Array.isArray(from) ? from : middle(m), X = (mx(c[0]) - cx) * k + w / 2, Y = (my(c[1]) - cy) * k + h / 2, far = 0; curve(m).p.forEach(function (q) { far = Math.max(far, Math.hypot((q[0] - cx) * k + w / 2 - X, (q[1] - cy) * k + h / 2 - Y)); }); far = Math.max(1, (far + 2 * blur) * 1.5 * t); grad = x.createRadialGradient(X, Y, 0, X, Y, far); for (i = 0; i <= stops; i++) grad.addColorStop(i / stops, 'rgba(0,0,0,' + (1 - soft((i / stops - .62) / .38)) + ')');
        } else {
          var side = Array.isArray(from) || !from ? 'n' : from, up = side === 'n' || side === 's', back = side === 's' || side === 'e', e0 = (up ? b[1] : b[0]) - 2 * blur, e1 = (up ? b[3] : b[2]) + 2 * blur, size = e1 - e0, band = size * (m.how === 'sweep' ? .62 : .6), lead = (size + band) * t, z0 = lead - band, z1 = lead; if (back) { z0 = e1 - z0; z1 = e1 - z1; } else { z0 += e0; z1 += e0; }
          grad = up ? x.createLinearGradient(0, z0, 0, z1) : x.createLinearGradient(z0, 0, z1, 0); for (i = 0; i <= stops; i++) { a = i / stops; grad.addColorStop(a, 'rgba(0,0,0,' + (m.how === 'sweep' ? Math.pow(Math.sin(a * Math.PI), 2) : 1 - soft(a)) + ')'); }
        }
        x.fillStyle = grad; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over';
      }
      var L = sheet(cv, '__l', w, h); L.lineJoin = 'round';
      if (line) { L.globalAlpha = SEEN * .8; L.fillStyle = col; L.fill(p); L.globalAlpha = 1; L.strokeStyle = col; L.lineWidth = 3.4 * u; if (m.dash) L.setLineDash([13 * u, 11 * u]); L.stroke(p); L.setLineDash([]); veil(L); }
      else { var M = sheet(cv, '__m', Math.ceil(w / less), Math.ceil(h / less)); M.setTransform(1 / less, 0, 0, 1 / less, 0, 0); M.filter = 'blur(' + Math.max(.3, blur / less) + 'px)'; M.fillStyle = col; M.fill(p); M.filter = 'none'; veil(M); L.imageSmoothingEnabled = true; L.imageSmoothingQuality = 'medium'; L.drawImage(M.canvas, 0, 0, M.canvas.width * less, M.canvas.height * less); }
      if (m.over) {
        if (!land) { land = sheet(cv, '__n', w, h); land.lineJoin = 'round'; Object.keys(PLACE).forEach(function (n) { var P = PLACE[n], l; if (P.state || P.gone) return; l = seen(P.rings, T); if (l.length) land.fill(path(l, T), 'evenodd'); }); land.lineWidth = 1.5; land.stroke(path(seen(LINES.borders, T), T)); land.stroke(path(seen(LINES.disputed, T), T)); land.lineWidth = 1.2 * u; land.stroke(path(seen(LINES.coast, T), T)); }
        L.globalCompositeOperation = m.over === 'sea' ? 'destination-out' : 'destination-in'; L.drawImage(land.canvas, 0, 0); L.globalCompositeOperation = 'source-over';
      }
      g.save(); g.globalAlpha = (line ? 1 : SEEN) * (m.how ? 1 : soft(m.p)); g.drawImage(L.canvas, 0, 0); g.restore();
    });
  }

  /* ---- render one frame ---- */
  function view(cv, cam) {
    var W = cv.width, H = cv.height, k = W / (cam.deg * D), cx = mx(cam.lon), cy = my(cam.lat), th = cam.tilt * D, s = Math.sin(th), c = Math.cos(th), f = F * W;
    return {
      proj: function (X, Y) { var a = (X - cx) * k, b = (Y - cy) * k, d = f - b * s; return [W / 2 + f * a / d, H / 2 + f * b * c / d, f / d]; },
      back: function (x, y) { var Y = y - H / 2, b = Y * f / (f * c + Y * s), a = (x - W / 2) * (f - b * s) / f; return [(a / k + cx) / D, ilat(b / k + cy)]; }
    };
  }
  function tiltFor(deg) { return 20 * soft((60 - deg) / 44); }
  var LOW = 45;
  function tiltOf(s, cam) { return s.still ? 0 : s.angle === 'low' ? LOW : tiltFor((cam || s.cam).deg); } /* how far a shot leans back, in degrees */
  function steep(s) { return !s.still && s.angle === 'low'; }
  /* The world repeats past the date line. Moves a mark by whole turns so it sits by the camera: a flight from Tokyo to Los Angeles ends at 242 degrees east, which is also 118 west. */
  function byCamera(m, lon) {
    if (m.kind === 'hl') return m; var a = m.kind === 'line' ? (m.pts[0][0] + m.pts[m.pts.length - 1][0]) / 2 : m.kind === 'area' ? middle(m)[0] : m.lon, s = 360 * Math.round((lon - a) / 360), o; if (!s) return m; o = Object.assign({}, m);
    if (m.kind === 'area') { if (Array.isArray(m.from)) o.from = [m.from[0] + s, m.from[1]]; } else if (m.kind !== 'line') { o.lon += s; return o; }
    var T = m.pts.__t; if (!T) { T = {}; Object.defineProperty(m.pts, '__t', { value: T, enumerable: false }); }
    o.pts = T[s] || (T[s] = m.pts.map(function (q) { return [q[0] + s, q[1]]; })); if (m.rest) o.rest = m.rest.map(function (q) { return [q[0] + s, q[1]]; }); if (m.home) o.home = Object.assign({}, m.home, { lon: m.home.lon + 360 * Math.round((a + s - m.home.lon) / 360) }); return o;
  }
  /* resolves when everything this moment needs has been read from disk. The exporter waits for it before each frame. */
  function readyFor(cv, sc) {
    var W = cv.width, H = cv.height, k = W / (sc.cam.deg * D), q = room(W, H, sc.exact, sc.low);
    var l = sc.clear ? [] : need(k, mx(sc.cam.lon), my(sc.cam.lat), q[0], q[1]).map(function (t) { return tile(t[3], REL).wait; }); if (!sc.clear && (LOOKS[sc.look] || LOOKS.field).floor) l = l.concat(needBed(k, mx(sc.cam.lon), my(sc.cam.lat), q[0], q[1]).map(function (t) { return tile(t[3], SEABED).wait; })); (sc.marks || []).forEach(function (m) { if (m.img) l.push(picture(m.img).wait); }); return Promise.all(l);
  }
  function render(cv, sc) {
    if (!ready) return false; use(sc.borders); var all = sc.marks || [], out = []; all.forEach(function (m) { if (m.fade !== undefined && out.indexOf(m.fade) < 0) out.push(m.fade); }); if (!out.length) return paint(cv, sc);
    /* Something is going away. The picture with it melts into the picture without it, so that everything about it fades together: colour, words and the darker map around it. Things that left at different moments do so one after another. */
    var W = cv.width, H = cv.height, ctx = cv.getContext('2d'), F = cv.__f || (cv.__f = document.createElement('canvas')), x; if (F.width !== W || F.height !== H) { F.width = W; F.height = H; } x = F.getContext('2d'); out.sort(function (a, b) { return b - a; }); paint(cv, sc);
    for (var n = out.length - 1; n >= 0; n--) {
      var a = n ? out[n] / out[n - 1] : out[n]; x.globalCompositeOperation = 'copy'; x.drawImage(cv, 0, 0); paint(cv, Object.assign({}, sc, { marks: all.filter(function (m) { return m.fade === undefined || m.fade > out[n]; }), same: true })); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (sc.clear) { ctx.globalCompositeOperation = 'destination-in'; ctx.globalAlpha = 1 - a; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter'; } ctx.globalAlpha = a; ctx.drawImage(F, 0, 0); ctx.restore();
    } return true;
  }
  function paint(cv, sc) {
    var ctx = cv.getContext('2d'), W = cv.width, H = cv.height, u = W / 1280, K = LOOKS[sc.look] || LOOKS.field, cam = sc.cam, V = view(cv, cam), k = W / (cam.deg * D), cx = mx(cam.lon), cy = my(cam.lat), i;
    var q = room(W, H, sc.exact, sc.low), w = q[0], h = q[1], G = cv.__g || (cv.__g = document.createElement('canvas')); if (G.width !== w || G.height !== h) { G.width = w; G.height = h; }
    var g = G.getContext('2d'), marks = (sc.marks || []).map(function (m) { return byCamera(m, cam.lon); }), flick = Math.floor((sc.t || 0) * 12 + 1e-6) % 3, T = pane(w, h, k, cx, cy, 60 * u, sc.exact ? 0 : .8);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.lineJoin = g.lineCap = 'round'; g.clearRect(0, 0, w, h);
    if (!sc.clear) {
      var B = base(cv, cam, K, sc.look, W, H, sc.exact, sc.same, sc.low), z = k / B.k, X = w / 2 + (mx(B.cam.lon) - cx) * k, Y = h / 2 + (my(B.cam.lat) - cy) * k;
      g.fillStyle = K.water; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'low'; /* 'high' takes half a second here without a graphics chip */ if (z === 1 && X === w / 2 && Y === h / 2) g.drawImage(B.c, 0, 0); else g.drawImage(B.c, X - B.w * z / 2, Y - B.h * z / 2, B.w * z, B.h * z);
      var dim = 0; marks.forEach(function (m) { if (m.kind === 'hl') dim = Math.max(dim, soft((m.p - .45) / .5)); });
      if (dim) { g.globalAlpha = dim * K.dim[1]; g.fillStyle = K.dim[0]; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
    }
    function dot(P, col, ln, fill) { /* countries smaller than a few pixels, such as Vatican City, are lit up as a dot */
      if (!P) return; var a = 1 - soft((Math.max(P.box[2] - P.box[0], P.box[3] - P.box[1]) * k / u - 10) / 8), X = mx(P.at[0]), Y = my(P.at[1]); if (!a) return;
      T.turns.forEach(function (s) { var x = T.ox + (X + s) * k, y = T.oy + Y * k; if (x < 0 || y < 0 || x > w || y > h) return; g.save(); g.beginPath(); g.arc(x, y, 7 * u * (.4 + .6 * ln), 0, 7); if (K.glow) { g.shadowColor = col; g.shadowBlur = 20 * u * fill; } g.fillStyle = col; g.globalAlpha = a * fill; g.fill(); g.shadowBlur = 0; g.globalAlpha = a * ln; g.strokeStyle = K.edge; g.lineWidth = 2.6 * u; g.stroke(); g.restore(); });
    }
    function lights(pass) { marks.forEach(function (m) { /* pass 1: the colours, 2: the outlines, 3: both, one country after another */
      if (m.kind !== 'hl' || m.p <= 0) return;
      var col = m.color || K.hl[0], ln = soft(m.p / .5), fill = soft((m.p - .42) / .5);
      m.keys.forEach(function (key) {
        if (pass & 2) dot(PLACE[key], col, ln, fill); var P = PLACE[key], ps = P ? seen(P.rings, T) : [], all, edge; if (!ps.length) return; all = path(ps, T); edge = [].concat.apply([], ps.map(open));
        function near(o) { return ps.some(function (r) { return o.b[2] > r.b[0] && o.b[0] < r.b[2] && o.b[3] > r.b[1] && o.b[1] < r.b[3]; }); }
        if (fill && pass & 1) {
          if (K.glow) { g.save(); g.shadowColor = col; g.shadowBlur = 34 * u * fill; g.globalAlpha = fill * .8; g.fillStyle = col; g.fill(all, 'evenodd'); g.restore(); }
          g.save(); g.clip(all, 'evenodd'); g.globalAlpha = fill * K.hla; g.fillStyle = col; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
          if (!sc.clear) { shade(g, k, cx, cy, w, h, { relief: K.relief * fill * .9 }); if (K.paper) paperGrain(g, k, cx, cy, w, h, u, K.paper * fill); if (K.fold) paperFolds(g, k, cx, cy, w, h, u, fill); }
          drawRivers(g, T, cam.deg, u, 'rgba(255,255,255,.8)', fill * .5, near);
          g.globalAlpha = fill * .5; g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 9 * u; g.stroke(path(edge, T)); g.restore();
        }
        if (pass & 2) {
        g.strokeStyle = K.edge; var fine = [], main = []; /* thinner round small islands, or they turn into white blobs */
        edge.forEach(function (o) { (Math.max(o.b[2] - o.b[0], o.b[3] - o.b[1]) * k < 26 * u ? fine : main).push(o); }); g.lineWidth = (K.edgeW ? K.edgeW[1] : 1.5) * u; g.globalAlpha = ln * .9; g.stroke(path(fine, T)); g.globalAlpha = 1; g.lineWidth = (K.edgeW ? K.edgeW[0] : 3.4) * u; edge = main;
        if (ln >= 1) g.stroke(path(edge, T));
        else { /* the outline draws itself. Outlines far bigger than the frame fade in instead. */
          var plain = []; edge.forEach(function (o) { var big = Math.max(o.b[2] - o.b[0], o.b[3] - o.b[1]) * k; if (big > 2.5 * W) { plain.push(o); return; } var p = new Path2D(); put(p, o, T, 0, true); g.setLineDash([o.len * k * 1.35 * ln, o.len * k * 3]); g.stroke(p); g.setLineDash([]); });
          g.globalAlpha = ln; g.stroke(path(plain, T)); g.globalAlpha = 1;
        }
        }
        if (fill && !sc.clear && pass & 1) { g.fillStyle = K.water; g.strokeStyle = K.coast; g.lineWidth = .8 * u; lakesIn(T, cam.deg, u, near).forEach(function (o) { g.globalAlpha = o.a; g.fill(o.p, 'evenodd'); g.globalAlpha = o.a * .7; g.stroke(o.p); }); g.globalAlpha = 1; }
      });
    }); }
    if (marks.some(function (m) { return m.kind === 'area' && m.p > 0; })) { lights(1); drawAreas(g, cv, marks, K, T, cam, k, w, h, u); lights(2); } else lights(3); /* areas lie over the land and under the outlines */
    marks.forEach(function (m) { /* a highlight that pulses: its outline widens and pales, on the outside only */
      if (m.kind !== 'hl' || m.p <= 0 || m.ring === undefined) return; var ps = [].concat.apply([], m.keys.map(function (q) { return PLACE[q] ? seen(PLACE[q].rings, T) : []; })), out = new Path2D(), r = 1 - (1 - m.ring) * (1 - m.ring); g.save(); g.strokeStyle = PALE(K); g.globalAlpha = (1 - m.ring) * .13; out.rect(0, 0, w, h); out.addPath(path(ps, T)); g.clip(out, 'evenodd'); out = path([].concat.apply([], ps.map(open)), T); for (var q = 1; q <= 9; q++) { g.lineWidth = (5 + 88 * r * Math.pow(q / 9, 1.3)) * u; g.stroke(out); } g.restore();
    });
    marks.forEach(function (m) {
      if (m.kind !== 'line' || m.p <= 0) return;
      var C = curve(m), tip = along(C, m.p), p = new Path2D(); C.p.slice(0, tip.i).forEach(function (q, j) { p[j ? 'lineTo' : 'moveTo']((q[0] - cx) * k + w / 2, (q[1] - cy) * k + h / 2); }); p.lineTo((tip.x - cx) * k + w / 2, (tip.y - cy) * k + h / 2);
      if (m.link) { if (!sc.clear) { g.strokeStyle = K.halo; g.lineWidth = K.glow ? .01 : 6 * u; g.stroke(p); } g.strokeStyle = m.color || K.line; g.lineWidth = 2.8 * u; if (m.dash) g.setLineDash([9 * u, 8 * u]); g.stroke(p); g.setLineDash([]); return; }
      if (m.glow) { /* a bright core in a soft halo, as the trade routes of a night map */
        g.save(); g.strokeStyle = m.color || K.line; [[46, .05], [35, .07], [26, .1], [18, .14], [11.5, .24]].forEach(function (q) { g.lineWidth = q[0] * u; g.globalAlpha = q[1]; g.stroke(p); }); g.globalAlpha = 1; if (m.dash) g.setLineDash([13 * u, 11 * u]); g.lineWidth = 5.4 * u; g.stroke(p); g.strokeStyle = blend(m.color || K.line, '#FFFFFF', .72); g.lineWidth = 2.4 * u; g.stroke(p); g.restore(); return;
      }
      if (!sc.clear) { g.strokeStyle = K.glow ? 'rgba(143,220,242,.18)' : 'rgba(0,0,0,.2)'; g.save(); g.translate(K.glow ? 0 : 2 * u, K.glow ? 0 : 4 * u); g.lineWidth = (K.glow ? 17 : 6) * u; g.stroke(p); g.restore(); g.strokeStyle = K.halo; g.lineWidth = K.glow ? 0.01 : 9 * u; g.stroke(p); }
      g.strokeStyle = m.color || K.line; g.lineWidth = 5 * u; if (m.dash) g.setLineDash([13 * u, 11 * u]); g.stroke(p); g.setLineDash([]);
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, W, H);
    if (cam.tilt < .05) ctx.drawImage(G, (W - w) / 2, (H - h) / 2); else lay(ctx, G, W, H, cam.tilt, sc.clear);
    if (cam.tilt > 20 && !sc.clear) { var hz = ctx.createLinearGradient(0, 0, 0, H * .5), much = .5 * soft((cam.tilt - 20) / 25), c3 = [1, 3, 5].map(function (n) { return parseInt(K.haze.slice(n, n + 2), 16); }).join(); [0, .3, .6, 1].forEach(function (p) { hz.addColorStop(p, 'rgba(' + c3 + ',' + (much * Math.pow(1 - p, 2)).toFixed(3) + ')'); }); ctx.fillStyle = hz; ctx.fillRect(0, 0, W, H * .5); } /* the far edge of the ground melts into haze */
    if (K.vig && !sc.clear) { var vg = ctx.createRadialGradient(W * .47, H * .45, H * .42, W / 2, H / 2, W * .64); vg.addColorStop(0, 'rgba(12,10,4,0)'); vg.addColorStop(1, 'rgba(12,10,4,' + K.vig + ')'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H); var lg = ctx.createRadialGradient(W * .3, H * .16, 0, W * .3, H * .16, W * .55); lg.addColorStop(0, 'rgba(255,248,226,' + (K.glow ? .05 : .16) + ')'); lg.addColorStop(1, 'rgba(255,248,226,0)'); ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);  } /* the darker edge lies under names and marks, so they stay easy to read near it */
    /* upright names and marks */
    ctx.textBaseline = 'middle'; ctx.lineJoin = ctx.lineCap = 'round';
    function pt(lo, la) { return V.proj(mx(lo), my(la)); }
    function words(s, x, y, size, a, o) {
      o = o || {}; if (a <= 0) return; ctx.save(); ctx.globalAlpha = a; ctx.font = (o.w || 600) + ' ' + size + 'px Montserrat, sans-serif'; ctx.textAlign = 'left'; ctx.textRendering = 'geometricPrecision'; ctx.letterSpacing = (o.gap || 0) + 'px';
      var tw = ctx.measureText(s).width - (o.gap || 0); if (o.rot) { ctx.translate(x, y); ctx.rotate(-Math.PI / 2); x = y = 0; } if (o.lean) { ctx.transform(1, 0, -.21, 1, x, y); x = y = 0; } if (!o.left) x -= tw / 2;
      if (!o.nohalo) { ctx.strokeStyle = o.halo || K.halo; ctx.lineWidth = size * .26; ctx.strokeText(s, x, y); } ctx.fillStyle = o.color || K.text; ctx.fillText(s, x, y); ctx.restore();
    }
    words.width = function (s, size) { ctx.save(); ctx.textRendering = 'geometricPrecision'; ctx.letterSpacing = '0px'; ctx.font = '700 ' + size * 4 + 'px Montserrat, sans-serif'; var w = ctx.measureText(s).width / 4; ctx.restore(); return w; };
    if (sc.small !== true) {
      var lit = {}; marks.forEach(function (m) { if (m.kind === 'hl') m.keys.forEach(function (n) { lit[n] = Math.max(lit[n] || 0, soft((m.p - .2) / .3)); }); }); /* a quiet name makes way for the big one */
      if (!sc.clear) (sc.names || []).forEach(function (n) {
        var c0 = sc.at(n[0], n[3], 1), a = n[1] * (1 - (lit[n[0]] || 0)); if (!c0 || a <= 0) return; var p = pt(c0.lon + 360 * Math.round((cam.lon - c0.lon) / 360), c0.lat);
        if (c0.lines) c0.lines.forEach(function (t, i, l) { words(t, p[0], p[1] + (i - (l.length - 1) / 2) * 1.16 * c0.z * u, c0.z * u, a, { gap: c0.z * .1 * u, lean: 1, color: K.sea[0], halo: K.sea[1] }); }); else words(EN[n[0]].toUpperCase(), p[0], p[1], 15 * u, a * .72, { gap: 4 * u });
      });
      marks.forEach(function (m) {
        if (m.kind === 'hl' && m.p > .8 && !m.noname) m.keys.forEach(function (key) {
          sc.where(key, m.shot).forEach(function (w) { var c0 = sc.at(key, w[0], 0); if (!c0 || w[1] <= 0) return; var q = pt(c0.lon, c0.lat), s = c0.z * c0.deg / cam.deg, z = Math.max(12, Math.min(c0.beside ? 24 : 34, s)) * u, a = w[1] * soft((m.p - .8) / .2) * clamp((s - 6) / 4);
          var how = c0.beside ? { gap: z * .14, w: 700 } : { gap: z * .24, color: inkOn(m.tone || m.color || K.hl[0]) ? '#2B2114' : '#FFFCF3', nohalo: 1, w: 700, rot: c0.rot };
          if (c0.two) c0.two.forEach(function (t, i) { words(t, q[0], q[1] + (i - .5) * 1.2 * z, z, a, how); }); else words(EN[key].toUpperCase(), q[0], q[1], z, a, how); });
        });
      });
    }
    if (sc.small !== true) marks.forEach(function (m) { if (m.kind !== 'area' || !m.text || m.how === 'sweep' || m.pts.length < 3) return; var c = middle(m), q = pt(c[0], c[1]), col = m.tone || m.color || K.hl[0]; words(m.text.toUpperCase(), q[0], q[1], 24 * u, m.how ? soft((m.p - .6) / .35) : soft(m.p), { w: 700, gap: 2.4 * u, color: inkOn(col) ? '#2B2114' : '#FFFCF3', halo: 'rgba(' + [1, 3, 5].map(function (i) { return parseInt(col.slice(i, i + 2), 16); }).join() + ',.6)' }); });
    marks.forEach(function (m) {
      if (m.kind !== 'line' || m.p <= 0) return; var C = curve(m), col = m.color || K.line, tip = along(C, m.p), q = V.proj(tip.x, tip.y);
      if (m.p < 1 && m.p > .001 && !m.rider) { ctx.fillStyle = col; ctx.strokeStyle = K.glow ? '#fff' : '#FFFAEE'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.arc(q[0], q[1], (m.link ? 4 : 8) * u, 0, 7); ctx.fill(); if (!m.link) ctx.stroke(); }
      var tr = !!m.rider; stopsOf(m, words.width).forEach(function (s, si) {
        if (m.link && !si) return; /* the marker sits there */
        if (s.at === undefined) { var bd = 1e9; C.p.forEach(function (z, j) { var d = Math.hypot(z[0] - mx(s.lon), z[1] - my(s.lat)); if (d < bd) { bd = d; s.at = C.L[j] / C.len; } }); if (si && s.at > .98) s.at = m.rider ? 1 : .97; }
        var a = si === 0 && m.pre !== undefined ? m.pre : soft(s.at >= 1 ? (m.p - .965) / .035 : (m.p - s.at + .004) / .03); if (a <= 0) return; var p = pt(s.lon, s.lat), rr = (m.link ? 5 : 7.5) * u * (1 + .5 * Math.sin(a * 3.14)); ctx.globalAlpha = a; ctx.fillStyle = '#FFFDF6'; ctx.strokeStyle = col; ctx.lineWidth = (m.link ? 2.8 : 4) * u; ctx.beginPath(); ctx.arc(p[0], p[1], rr, 0, 7); ctx.fill(); ctx.stroke(); ctx.globalAlpha = 1;
        ctx.textRendering = 'geometricPrecision'; ctx.letterSpacing = '0px'; ctx.font = '700 ' + 20 * u + 'px Montserrat, sans-serif'; var nw = ctx.measureText(s.name).width, x0 = p[0] + s.dx * u - nw * s.from; a *= clamp((W - 14 * u - x0 - nw) / (40 * u)) * clamp((x0 - 14 * u) / (40 * u) + 1);
        if (sc.small !== true) words(s.name, x0, p[1] + s.dy * u, 20 * u, a, { left: 1, w: 700 });
      });
    });
    function ring(x, y, r, a) { ctx.save(); ctx.globalAlpha = (1 - a) * .9; ctx.strokeStyle = PALE(K); ctx.lineWidth = (7 - 4 * a) * u; ctx.beginPath(); ctx.arc(x, y, r * (1 + 1.7 * (1 - (1 - a) * (1 - a))), 0, 7); ctx.stroke(); ctx.restore(); } /* a: how far this wave has got */
    function strip(s, x, y, a) { /* white capitals on a black strip that opens from the middle */
      if (a <= 0) return; ctx.save(); ctx.font = '700 ' + 17 * u + 'px Montserrat, sans-serif'; ctx.textAlign = 'left'; ctx.textRendering = 'geometricPrecision'; ctx.letterSpacing = 1.4 * u + 'px'; var tw = ctx.measureText(s).width - 1.4 * u, w = (tw + 20 * u) * a; ctx.beginPath(); ctx.rect(x - w / 2, y, w, 27 * u); ctx.fillStyle = '#14110C'; ctx.fill(); if (K.glow) { ctx.strokeStyle = 'rgba(255,241,210,.55)'; ctx.lineWidth = 1.5 * u; ctx.stroke(); } ctx.clip(); ctx.fillStyle = '#FFFCF3'; ctx.fillText(s, x - tw / 2, y + 14 * u); ctx.restore();
    }
    marks.forEach(function (m) { /* whatever travels along a route, above its stops */
      if (m.kind !== 'line' || !m.rider || m.p <= 0) return; var C = curve(m), a = along(C, m.p), b = along(C, Math.max(0, m.p - .012)), f = along(C, Math.min(1, m.p + .012)), q = V.proj(a.x, a.y), q0 = V.proj(b.x, b.y), q1 = V.proj(f.x, f.y), an = Math.atan2(q1[1] - q0[1], q1[0] - q0[0]) + Math.PI / 2, rad = 21 * u * (sc.small ? 1.9 : 1) * (m.p < .001 && m.pre !== undefined ? .2 + .8 * m.pre : 1);
      badge(ctx, K, m.rider, q[0], q[1], rad, m.color || K.line, (ICONS[m.rider] || {}).turn ? an : 0, null, sc.clear);
    });
    marks.forEach(function (m) {
      if (m.kind !== 'icon' || m.p <= 0) return; var p = pt(m.lon, m.lat), col = m.color || K.pen, big = (m.size || 1) * (sc.small ? 1.8 : 1), t = m.whole ? 1 : clamp(m.p / .6), oct = m.shape === 'octagon', pop = t < 1 ? 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2) : 1, tx, ty = p[1]; pop = Math.max(.01, pop); if (m.shift) { p[0] += m.shift[0] * u; p[1] += m.shift[1] * u; ty = p[1]; } if (m.ring !== undefined) ring(p[0], p[1] - (m.icon === 'pin' && !m.img && !oct ? 25 * u * big : 0), 22 * u * big, m.ring);
      if (m.icon === 'pin' && !m.img && !oct) { var s = 46 * u * big, up = (1 - soft(t)) * 40 * u; ctx.save(); ctx.globalAlpha = soft(t * 2); if (!sc.clear) { ctx.fillStyle = 'rgba(12,10,4,.35)'; ctx.beginPath(); ctx.ellipse(p[0], p[1], 9 * u * big, 4 * u * big, 0, 0, 7); ctx.fill(); } glyph(ctx, 'pin', p[0], p[1] - s * .417 - up, s * 1.14, K.glow ? '#FFF1D2' : '#FFFCF3'); glyph(ctx, 'pin', p[0], p[1] - s * .417 - up, s, col); ctx.restore(); tx = p[0] + s * .42; ty = p[1] - s * .55; }
      else { var rad = 22 * u * big * pop; badge(ctx, K, m.icon, p[0], p[1], rad, col, 0, m.img, sc.clear, m.shape); tx = p[0] + 32 * u * big; }
      if (oct) { if (sc.small !== true && m.text) strip(m.text.toUpperCase(), p[0], p[1] + 21 * u * big, soft((m.p - .45) / .4)); return; }
      if (sc.small !== true && m.text) words(m.text, tx, ty, 24 * u, soft((m.p - .45) / .4), { left: 1, w: 700, color: K.glow ? '#FFF1D2' : K.text });
    });
    marks.forEach(function (m) {
      if (m.kind !== 'point' || m.p <= 0) return; var p = pt(m.lon, m.lat), col = m.color || K.pen, dr = soft(m.p / .55), ta = soft((m.p - .5) / .4), big = sc.small ? 1.7 : 1, tx, ty, rx = (m.rx || 46) * u * big, ry = (m.ry || 38) * u * big; if (m.ring !== undefined) ring(p[0], p[1], m.style === 'circle' ? Math.max(rx, ry) : 14 * u * big, m.ring);
      if (m.style === 'circle') { if (!K.glow && !sc.clear) { ctx.globalAlpha = .35; pen(ctx, loop(p[0] + 1.5 * u, p[1] + 3 * u, rx, ry, 11 + flick), dr, 7 * u * big, '#1b120a', 5 + flick); ctx.globalAlpha = 1; } pen(ctx, loop(p[0], p[1], rx, ry, 11 + flick), dr, 7 * u * big, col, 5 + flick); tx = p[0] + rx + 18 * u; ty = p[1] - ry * .55; }
      else if (m.style === 'arrow') {
        var q = u * big, jx = (flick - 1) * 2 * u, A = [p[0] + 120 * q, p[1] - 84 * q], M = [p[0] + 20 * q + jx, p[1] - 90 * q], E = [p[0] + 10 * q, p[1] - 10 * q], sh = clamp(dr / .9), hd = clamp((dr - .9) / .1), an = Math.atan2(E[1] - M[1], E[0] - M[0]), j, passes = [];
        if (sc.clear) passes.push(['#12303C', 12]); else if (!K.glow) passes.push(['rgba(20,12,6,.28)', 7, 2, 4]); passes.push([col, 6.5]);
        passes.forEach(function (ps) {
          ctx.save(); ctx.translate((ps[2] || 0) * u, (ps[3] || 0) * u); ctx.strokeStyle = ps[0]; ctx.lineWidth = ps[1] * q; ctx.beginPath();
          for (j = 0; j <= 40 * sh; j++) { var t = j / 40, x = (1 - t) * (1 - t) * A[0] + 2 * t * (1 - t) * M[0] + t * t * E[0], y = (1 - t) * (1 - t) * A[1] + 2 * t * (1 - t) * M[1] + t * t * E[1]; if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
          if (hd) [-1, 1].forEach(function (s) { ctx.moveTo(E[0], E[1]); ctx.lineTo(E[0] - Math.cos(an + s * .55) * 27 * q * hd, E[1] - Math.sin(an + s * .55) * 27 * q * hd); });
          ctx.stroke(); ctx.restore();
        }); tx = A[0] + 14 * u; ty = A[1];
      }
      else { ctx.globalAlpha = dr; ctx.fillStyle = '#FFFDF6'; ctx.strokeStyle = col; ctx.lineWidth = 4.5 * u; ctx.beginPath(); ctx.arc(p[0], p[1], 8 * u * big, 0, 7); ctx.fill(); ctx.stroke(); ctx.globalAlpha = 1; tx = p[0] + 20 * u; ty = p[1] - 2 * u; }
      if (sc.small !== true && m.text) words(m.text, tx, ty, 30 * u, ta, { left: 1, w: 700, color: K.glow ? '#FFF1D2' : K.text });
    });
    return true;
  }
  /* ---- time: turn shots into a frame ---- */
  var GAP = .3, FADE = .5, MOVE = 3.2; /* the longest a camera move takes, except a long pan, which glides for as long as the shot allows */
  function motion(a, b) { if (!a) return ''; if (b.cut) return 'Cuts'; if (b.marks.some(function (m) { return m.kind === 'line' && m.follow; })) return 'Follows route'; var z = b.cam.deg / a.cam.deg, d = Math.hypot(mx(b.cam.lon) - mx(a.cam.lon), my(b.cam.lat) - my(a.cam.lat)) / D / Math.max(a.cam.deg, b.cam.deg); return z < .72 ? 'Zooms in' : z > 1.4 ? 'Zooms out' : d > .02 ? 'Pans' : 'Stays'; }
  /* What a shot starts from: where the camera had got to in the one before. A cut starts from its own view, or at the start of the route it follows */
  function origin(shots, i, o, before) {
    var s = shots[i], prev = shots[i - 1], m; if (!prev) return; if (!s.cut) { o.from = drift(prev.cam, before.secs - before.travel, prev.still, before.pace); o.lean = tiltOf(prev); }
    else if (o.follow) { m = followed(s); o.from = m.views && m.views[0] || { lon: m.pts[0][0], lat: m.pts[0][1], deg: s.cam.deg }; o.lean = tiltOf(s, o.from); }
    o.stay = !s.cut && !o.follow && !s.still === !prev.still && !steep(s) === !steep(prev) && Math.abs(s.cam.deg / o.from.deg - 1) < .002 && Math.hypot(mx(s.cam.lon) - mx(o.from.lon), my(s.cam.lat) - my(o.from.lat)) / D < .002 * s.cam.deg; if (o.stay) o.pace = Math.exp(-(before.secs - before.travel) / 4.2) * (before.pace || 1); /* the same view: the camera just goes on drifting, as fast as it was */
  }
  function plan(shots) {
    var T = 0, all = []; shots.forEach(function (s, i) {
      var need = 0, prev = i ? shots[i - 1] : null, how = motion(prev, s), follow = !!(prev && followed(s)); s.marks.forEach(function (m) { if (m.when !== 'moving') need += dur(m) + .12; });
      var o = { t0: T, secs: s.secs, follow: follow, m: [], cut: !!(i && s.cut) }; origin(shots, i, o, all[i - 1]); var first = i === 0 || o.stay || (o.cut && !follow); /* no move to wait for */
      var tr = first ? 0 : follow ? s.secs * .82 : Math.min(MOVE, s.secs * .46); if (!first && how === 'Pans' && s.secs > 7) tr = Math.max(tr, Math.min(s.secs * .86, s.secs - need - .65, MOVE + (s.secs - 7) * 3));
      var t = first ? .25 : tr - GAP; o.travel = tr;
      /* Things appear one after another. One with a time of its own (`at`, in seconds from the start of the shot) appears exactly then, and what comes after it in the list follows on from it. If the shot is too short, whatever has no time of its own hurries. */
      var q = 1, met = [], late = false; function hurry(b) { var n = 0; for (; b < s.marks.length && !timed(s.marks[b]); b++) if (s.marks[b].when !== 'moving') n += dur(s.marks[b]) + .12; q = Math.min(1, Math.max(.3, s.secs - t - .35) / (n || 1)); } hurry(0);
      s.marks.forEach(function (m, b) {
        if (timed(m)) { var on = Math.max(0, Math.min(m.at, s.secs - .3)); o.m.push([on, dur(m)]); t = Math.max(first ? .25 : tr - GAP, on + dur(m) + .12); late = true; hurry(b + 1); return; }
        if (m.when !== 'moving') { o.m.push([late ? Math.min(t, s.secs - .45) : t, dur(m) * q]); t += (dur(m) + .12) * q; return; }
        var st = first ? .2 : .1, span = Math.max(.4, (first ? s.secs * .8 : tr) - st); if (m.kind === 'line') { o.m.push([st, span]); return; } if (m.kind === 'hl' || m.kind === 'area') { o.m.push([st, Math.min(span, 2 * dur(m))]); return; }
        if (!first) for (var j = 0; j <= 80; j++) { var a = travel(s, o, tr * j / 80), k = 1 / (a.deg * D), x = (mx(m.lon) - mx(a.lon)) * k, y = (my(m.lat) - my(a.lat)) * k; if (Math.abs(x) < .4 && Math.abs(y) < .2) { st = tr * j / 80; break; } if (j === 80) st = tr * .6; } /* appears as the camera reaches it */
        var w = [st, dur(m)]; o.m.push(w); met.push(w);
      });
      met.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (w, j) { if (j && w[0] < met[j - 1][0] + .35) w[0] = met[j - 1][0] + .35; });
      T += s.secs; all.push(o);
    }); return all;
  }
  /* ---- things that act: how a marker arrives (`how`), and what it does later (`then`) ---- */
  var HOW = { fly: 1.2, from: .7 }, LASTS = { move: 1.2, color: .6, pulse: 1.6, away: FADE }, NONE = [];
  function PALE(K) { return K.glow ? '#FFF1D2' : '#FFFCF3'; }
  function blend(a, b, t) { function n(c, i) { return parseInt(c.slice(1 + i * 2, 3 + i * 2), 16); } return '#' + [0, 1, 2].map(function (i) { return ('0' + Math.round(lerp(n(a, i), n(b, i), clamp(t))).toString(16)).slice(-2); }).join(''); }
  function nearest(lon, to) { return lon + 360 * Math.round((to - lon) / 360); }
  function whose(shots, id) { for (var a = 0; a < shots.length; a++) for (var b = 0; b < shots[a].marks.length; b++) if (shots[a].marks[b].id === id) return { m: shots[a].marks[b], a: a }; return null; }
  /* The steps of a thing in order, with `t` in seconds of the clip and `in`, the shot they belong to. One in a shot before its own, or in a shot that is gone, does nothing. None happens before the thing is there */
  function steps(shots, P, m, a) {
    if (!m.then || !m.then.length) return NONE; var on = P[a].t0 + P[a].m[shots[a].marks.indexOf(m)][0]; return m.then.map(function (s) { var i = -1; shots.forEach(function (z, j) { if (z.id === s.shot) i = j; }); return i < a ? null : Object.assign({}, s, { in: i, t: Math.max(on, P[i].t0 + Math.max(0, Math.min(s.at, P[i].secs - .05))) }); }).filter(Boolean).sort(function (x, y) { return x.t - y.t; });
  }
  function placeAt(m, L, t) { var x = m.lon, y = m.lat; L.forEach(function (s) { if (s.do !== 'move' || t < s.t) return; var g = soft((t - s.t) / LASTS.move); x = lerp(x, nearest(s.lon, x), g); y = ilat(lerp(my(y), my(s.lat), g)); }); return [x, y]; }
  /* Puts the place, colour and ring of this moment into q, the copy that is drawn. Answers false if the thing has left */
  function act(q, shots, P, m, a, t, look) {
    var L = steps(shots, P, m, a), K = LOOKS[look] || LOOKS.field, on = true, c = m.color || (m.kind === 'hl' || m.kind === 'area' ? K.hl[0] : m.kind === 'line' ? K.line : K.pen), flash = 0, tone = c, put = false;
    if (m.kind === 'icon' || m.kind === 'point') { var p = placeAt(m, L, t); q.lon = p[0]; q.lat = p[1]; }
    L.forEach(function (s) {
      var d = t - s.t; if (d < 0) return; if (s.do === 'away' && m.kind === 'area' && m.how === 'grow') { q.p = Math.min(q.p, 1 - d / SHRINK); if (q.p <= 0) on = false; } else if (s.do === 'away') { q.fade = Math.min(q.fade === undefined ? 1 : q.fade, 1 - soft(d / FADE)); if (q.fade <= 0) on = false; }
      if (s.do === 'pulse' && d < LASTS.pulse) q.ring = d / (LASTS.pulse / 2) % 1; if (s.do === 'color' && s.color) { put = true; c = blend(c, s.color, soft(d / .2)); flash = d < .14 ? d / .14 : 1 - soft((d - .14) / .46); if (d > .14) tone = s.color; }
    });
    if (put) { q.color = blend(c, '#FFFFFF', flash * .72); q.tone = tone; } if (m.kind === 'area') return on && !(m.how === 'sweep' && q.p >= 1); /* a sweep leaves nothing behind */ if (m.kind !== 'icon' || !HOW[m.how]) return on;
    if (q.p >= 1) { q.whole = 1; return on; } var e = Math.pow(1 - q.p, 3), z = shots[a];
    if (m.how === 'fly') { /* from the edge of the frame that is nearest when the camera has come to rest */
      var v = view({ width: 1280, height: 720 }, { lon: z.cam.lon, lat: z.cam.lat, deg: z.cam.deg, tilt: tiltOf(z) }).proj(mx(nearest(m.lon, z.cam.lon)), my(m.lat)), d = [v[0], 1280 - v[0], v[1], 720 - v[1]], n = d.indexOf(Math.min.apply(null, d)), far = Math.max(0, d[n]) + 64 * (m.size || 1); q.whole = 1; q.shift = [[-far, 0], [far, 0], [0, -far], [0, far]][n].map(function (x) { return x * e; });
    } else { var o = whose(shots, m.src); if (o && o.m.lon !== undefined && o.a <= a) { var h = placeAt(o.m, steps(shots, P, o.m, o.a), t); q.whole = 1; q.size = (m.size || 1) * (1 - .4 * e); q.lon = lerp(q.lon, nearest(h[0], q.lon), e); q.lat = ilat(lerp(my(q.lat), my(h[1]), e)); } }
    return on;
  }
  function settled(marks, shots) { /* links hang on their markers, and what comes out of a marker lies under it */
    marks = marks.filter(function (q) { if (!q.link) return true; var o = marks.filter(function (x) { return x.id === q.link; })[0]; if (!o) return !whose(shots, q.link); q.rest = q.pts; q.pts = [[nearest(o.lon, q.pts[1][0]), o.lat]].concat(q.pts.slice(1)); if (o.fade !== undefined) q.fade = Math.min(q.fade === undefined ? 1 : q.fade, o.fade); return true; });
    marks.slice().forEach(function (q) { if (q.how !== 'from') return; var i = marks.indexOf(q), j = -1; marks.forEach(function (x, n) { if (x.id === q.src && x.kind === 'icon') j = n; }); if (j >= 0 && i > j) { marks.splice(i, 1); marks.splice(j, 0, q); } }); return marks;
  }
  function timed(m) { return typeof m.at === 'number' && !m.follow; } /* a route the camera follows starts with the camera */
  function dur(m) { if (m.link) return 1; if (m.kind === 'area') return SPAN[m.how] || .5; if (m.kind === 'icon' && HOW[m.how]) return HOW[m.how]; return m.kind === 'hl' ? 1.25 + .3 * (m.keys.length - 1) : m.kind === 'line' ? 2.6 : m.kind === 'icon' ? .6 : .75; }
  function total(shots) { return shots.reduce(function (a, s) { return a + s.secs; }, 0); }
  function mixCam(a, b, t) { var y0 = my(a.lat), y1 = my(b.lat), r = b.deg / a.deg, g = Math.abs(r - 1) < .02 ? t : (1 - Math.pow(r, t)) / (1 - r); return { lon: lerp(a.lon, b.lon, g), lat: ilat(lerp(y0, y1, g)), deg: a.deg * Math.pow(r, t) }; }
  function drift(cam, dt, still, pace) { if (pace) dt = Math.max(0, dt - (1 - pace) * (1 - Math.exp(-dt))); /* pace: how fast it was already drifting, next to a fresh start */ return still ? cam : { lon: cam.lon, lat: cam.lat, deg: cam.deg * (1 - .045 * (1 - Math.exp(-dt / 4.2))) }; }
  function glide(p) { var r = .16; p = clamp(p); return (p < r ? p * p / 2 / r : p > 1 - r ? 1 - r - (1 - p) * (1 - p) / 2 / r : p - r / 2) / (1 - r); } /* steady speed with soft ends */
  function travel(s, o, lt) {
    var from = o.from, p = lt / o.travel;
    if (!o.follow) return mixCam(from, s.cam, lerp(push(p), glide(p), clamp((o.travel - MOVE) / 2)));
    return ride(s, o).cam(p);
  }
  function followed(s) { return s.marks.filter(function (m) { return m.kind === 'line' && m.follow; })[0]; }
  function partway(C, m, i) { return i <= 0 ? 0 : i >= m.pts.length - 1 ? 1 : C.L[i * FINE] / C.len; } /* how much of the route lies before its stop i */
  /* The camera follows a route, and the maker may have set the view at some of its stops (`views`, one place for each point). Then it goes from view to view, and the front of the route arrives at each stop together with it.
     Without any that is a single leg. The view at the last stop is the view of the shot itself.
     Answers cam(p), run(p) = how much of the route is drawn, tilt(p), and at(i) = when it is at stop i. p goes from 0 to 1 over the whole move */
  function ride(s, o) {
    if (o.ride) return o.ride; var m = followed(s), C = curve(m), z = m.pts.length - 1, a = { cam: o.from, f: 0, tilt: o.lean }, legs = [], sum = 0;
    function to(cam, f, i) { var b = { cam: cam, f: f, tilt: tiltOf(s, cam) }, big = Math.max(a.cam.deg, cam.deg), w = .35 + .8 * (f - a.f) + .5 * Math.min(2.5, Math.abs(Math.log(cam.deg / a.cam.deg)) / 1.4 + Math.hypot(mx(cam.lon) - mx(a.cam.lon), my(cam.lat) - my(a.cam.lat)) / D / big * 1.5); legs.push({ a: a, b: b, i: i, w: w }); sum += w; a = b; }
    (m.views || []).forEach(function (v, i) { if (v && i < z) to(v, partway(C, m, i), i); }); to(s.cam, 1, z);
    var t = 0; legs.forEach(function (g) { g.from = t; t += g.w / sum; g.to = t; g.cam = chase(g.a.cam, g.b.cam, C, o.travel * g.w / sum, g.a.f, g.b.f); }); legs[legs.length - 1].to = 1;
    function on(p) { p = clamp(p); var j = 0; while (j < legs.length - 1 && p >= legs[j].to) j++; var g = legs[j]; return { g: g, u: clamp((p - g.from) / (g.to - g.from)) }; }
    var run = function (p) { var q = on(p); return lerp(q.g.a.f, q.g.b.f, soft(q.u)); };
    return o.ride = { legs: legs.length, calm: sum * 1.9, run: run, cam: function (p) { var q = on(p); return q.g.cam(q.u); }, tilt: function (p) { var q = on(p); return lerp(q.g.a.tilt, q.g.b.tilt, soft(q.u)); },
      at: function (i) { for (var j = 0; j < legs.length; j++) if (legs[j].i === i) return legs[j].to; var f = partway(C, m, i), x = 0, y = 1; if (!f) return 0; for (j = 0; j < 30; j++) { var h = (x + y) / 2; if (run(h) < f) x = h; else y = h; } return y; } };
  }
  function passes(shots, n) { /* for each point of the route that shot n follows: [seconds from the start of the shot, the view then]. `calm`: how long the shot should be for all its views, in seconds */
    var s = shots[n], prev = shots[n - 1], m = prev && followed(s); if (!m) return null; var o = plan(shots)[n], r = ride(s, o), w = o.m[s.marks.indexOf(m)], list = m.pts.map(function (_, i) { var p = r.at(i); if (r.legs === 1 && p > 0 && p < 1) p = (w[0] + p * w[1]) / o.travel; /* without views the line starts a moment after the camera */ return [p * o.travel, p >= 1 ? s.cam : r.cam(p)]; }); list.calm = r.calm; return list;
  }
  /* One leg of it: a single move from one view to the next, and it leans towards the front of the route only as far as it must to keep that in sight.
     It used to go to the start of the route first, wait, and then rush to the last view: three moves in one, which looked out of control in a short shot. */
  function off(cam, q) { var u = 1 / (cam.deg * D); return Math.max(Math.abs(q.x - mx(cam.lon)) * u / .36, Math.abs(q.y - my(cam.lat)) * u / .19); } /* over 1: too near the edge of the frame, or outside it */
  function chase(from, to, C, secs, f0, f1) {
    var front = function (p) { return along(C, lerp(f0, f1, soft(p))); }, dir = Math.sign(C.p[C.p.length - 1][0] - C.p[0][0]) || 1, r = to.deg / from.deg, near = off(from, front(0)) < 1, rise = near ? Math.min(.5, Math.max(.3, 1.6 / secs)) : .5;
    var ahead = function (p) { var x = 0, y = 0, n = 0; for (var i = -4; i <= 4; i++) { var g = 5 - Math.abs(i), q = front(p + i * .035); x += q.x * g; y += q.y * g; n += g; } return { x: x / n, y: y / n }; }; /* cuts the corners of a winding route, so that the picture does not swing about */
    var at = function (p, k) {
      var c = mixCam(from, to, soft(r > 1 ? Math.pow(p, 1.7) : p)), q = ahead(p), w = k * soft(p / rise) * (1 - soft((p - .5) / .5)); /* out: stays close for a while. In: as steady as any other zoom */
      return { lon: lerp(c.lon, q.x / D + dir * c.deg * .1, w), lat: ilat(lerp(my(c.lat), q.y, w)), deg: c.deg };
    };
    var k = .5 * (1 - soft(Math.abs(Math.log(r)) / Math.log(2))), j, n; /* a camera that hardly zooms still goes along a little */
    for (n = 0; n < 20 && k < 1; n++) { for (j = 1; j < 40; j++) if ((near || j > 14) && off(at(j / 40, k), front(j / 40)) > 1) break; if (j === 40) break; k += .05; }
    return function (p) { var a = at(p, Math.min(1, k)); return { lon: a.lon, lat: a.lat, deg: a.deg }; };
  }
  function frame(shots, t, look, opt) {
    var borders = opt && opt.borders; use(borders); var P = plan(shots), i = 0, tt = Math.max(0, t); while (i < shots.length - 1 && tt >= P[i].t0 + P[i].secs) i++;
    var s = shots[i], o = P[i], lt = tt - o.t0, cam, prev = i ? shots[i - 1] : null, tb = tiltOf(s), tl = tb;
    if (prev && lt < o.travel) { cam = travel(s, o, lt); tl = o.follow ? ride(s, o).tilt(lt / o.travel) : lerp(o.lean, tb, soft(lt / o.travel)); } else cam = drift(s.cam, lt - o.travel, s.still, o.pace);
    cam = { lon: cam.lon, lat: cam.lat, deg: opt && opt.small ? Math.min(150, cam.deg * 1.55) : cam.deg, tilt: tl };
    var acts = false, marks = []; shots.forEach(function (z, a) { if (a > i + 1) return; z.marks.forEach(function (m, b) { var fade, less = 1; if (typeof m.until === 'number' && i >= m.until && m.kind === 'area' && m.how === 'grow') { var gone = P[Math.min(m.until, P.length - 1)]; less = 1 - (tt - gone.t0) / SHRINK; if (less <= 0 || gone.cut) return; } else if (typeof m.until === 'number' && i >= m.until) { fade = i > m.until || o.cut ? 0 : 1 - soft((tt - P[i].t0) / FADE); if (fade <= 0) return; } var w = P[a].m[b], pr = Math.min(less, clamp((tt - P[a].t0 - w[0]) / w[1])); var pre; if (m.kind === 'line') { pr = soft(pr); if (P[a].follow && m.follow && ride(z, P[a]).legs > 1) pr = P[a].ride.run((tt - P[a].t0) / P[a].travel); pre = clamp((tt - P[a].t0 - w[0] + (timed(m) ? 0 : 1.1)) / .2); if (!pr && pre && !m.link && (m.stops || m.names)) pr = 1e-6; } if (pr > 0) { var q = Object.assign({}, m, { p: pr, pre: pre, home: z.cam, shot: a, fade: fade }); if (m.then || m.how) { if (!act(q, shots, P, m, a, tt, look)) return; } if (m.then || m.how || m.link) acts = true; marks.push(q); } }); }); if (acts) marks = settled(marks, shots);
    var mine = quiet(shots, i), names = mine.map(function (n) { return [n, i === 0 || o.cut || (o.stay && quiet(shots, i - 1).includes(n)) ? 1 : soft((lt - o.travel * .7) / (o.travel * .4 || 1)), s.cam, i]; });
    if (prev && lt < o.travel && !o.cut) quiet(shots, i - 1).forEach(function (n) { var a = placeName(shots, i - 1, n, 1), b = mine.includes(n) && placeName(shots, i, n, 1); if (a && b && a.lon === b.lon && a.lat === b.lat) names = names.map(function (q) { return q[0] === n ? [n, 1, s.cam, i] : q; }); else names.push([n, 1 - soft(lt / (o.travel * .3)), prev.cam, i - 1]); });
    return { look: look, borders: borders, cam: cam, marks: marks, names: names, t: t, shot: i, local: clamp(lt / o.secs), clear: opt && opt.clear, small: opt && opt.small, exact: opt && opt.exact, low: shots.some(steep), at: function (key, a, faint) { return placeName(shots, a, key, faint); },
      where: function (key, from) { /* [shot, how clearly] for each place a lit country's name is at now */ if (from >= i) return [[from, 1]]; if (o.cut) return [[stands(shots, key, from, i), 1]]; var now = stands(shots, key, from, i), was = stands(shots, key, from, i - 1); return was === now ? [[now, 1]] : [[was, 1 - soft(lt / (o.travel * .3 || 1))], [now, soft((lt - o.travel * .7) / (o.travel * .4 || 1))]]; } };
  }
  function hit(cv, cam, x, y, states) { /* what is under this point? With `states`, also which state or province */
    if (!ready) return null; var ll = view(cv, cam).back(x, y), X = mx(ll[0]), Y = my(ll[1]), found = null; X -= 2 * Math.PI * Math.round(X / 2 / Math.PI);
    for (var key in PLACE) if (!PLACE[key].state && !PLACE[key].gone && inside(key, X, Y)) { found = key; break; }
    var st = null; if (states && found) for (key in PLACE) if (PLACE[key].state && (PLACE[key].of === found || PLACE[key].doubt) && inside(key, X, Y)) { st = { key: key, name: EN[key] }; break; }
    return { key: found, name: found ? EN[found] : null, lon: ll[0], lat: ll[1], land: !!found, state: st };
  }
  function outline(cv, cam, key) { /* svg path of a country in canvas pixels, for hover */
    var V = view(cv, cam), d = ''; (PLACE[key] ? PLACE[key].rings : []).forEach(function (r) { var a = r.lod[1] || r.lod[0], lx = -1e9, ly = -1e9; for (var i = 0; i < a.length; i += 2) { var p = V.proj(a[i], a[i + 1]); if (i && Math.abs(p[0] - lx) + Math.abs(p[1] - ly) < 2.2) continue; lx = p[0]; ly = p[1]; d += (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); } d += 'Z'; }); return d;
  }
  function fitPts(ps) { var b = [1e9, 1e9, -1e9, -1e9]; ps.forEach(function (q) { b = [Math.min(b[0], q[0]), Math.min(b[1], my(q[1])), Math.max(b[2], q[0]), Math.max(b[3], my(q[1]))]; }); var deg = Math.max(10, Math.min(150, Math.max((b[2] - b[0]) * 1.42, (b[3] - b[1]) / D * 16 / 9 * 1.5))); return { lon: (b[0] + b[2]) / 2, lat: ilat((b[1] + b[3]) / 2), deg: deg }; }
  function fitBox(b) { var w = b[2] - b[0], h = (my(b[1]) - my(b[3])) / D; return { lon: (b[0] + b[2]) / 2, lat: Math.max(-62, Math.min(76, ilat((my(b[1]) + my(b[3])) / 2))), deg: Math.max(1.5, Math.min(150, Math.max(w * 1.5, h * 16 / 9 * 1.35))) }; } /* a box of [west, south, east, north] degrees */
  function trace(cv, cam, m) { var V = view(cv, cam); return curve(byCamera(m, cam.lon)).p.map(function (q) { return V.proj(q[0], q[1]); }); }
  /* load the letters a clip uses, before the first frame */
  function fonts(shots) { var t = 'EGYPT Suez ' + Object.keys(EN).map(function (k) { return EN[k]; }).join('') + JSON.stringify(shots || '', function (k, v) { return k === 'img' ? undefined : v; }); NATURE.forEach(function (r) { t += r[0]; }); return document.fonts ? Promise.all(['600', '700'].map(function (w) { return document.fonts.load(w + ' 20px Montserrat', t + t.toUpperCase()); })).then(function () { STOPS = {}; SHOTS = new WeakMap(); }) : Promise.resolve(); }
  window.MapCore = { steps: function (shots, m) { var o = whose(shots, m.id); return o ? steps(shots, plan(shots), o.m, o.a) : []; }, lasts: LASTS, placeAt: function (shots, m, t) { var o = whose(shots, m.id); return o ? placeAt(o.m, steps(shots, plan(shots), o.m, o.a), t) : [m.lon, m.lat]; }, load: load, loadStates: loadStates, ready: readyFor, icons: ICONS, motion: motion, wide: wide, widest: widest, fitPts: fitPts, trace: trace, render: render, frame: frame, plan: plan, passes: passes, total: total, hit: hit, outline: outline, fit: fit, fitBox: fitBox, center: center, use: use, disputes: disputes, reach: reach, quiet: quiet, looks: LOOKS, names: EN, places: PLACE, tiltOf: tiltOf, low: function (shots) { return shots.some(steep); }, ends: function (shots, i) { var o = plan(shots)[i], s = shots[i]; return drift(s.cam, o.secs - o.travel, s.still, o.pace); }, fonts: fonts, chip: function () { return GL && GL.g; },
    project: function (cv, cam, lo, la) { return view(cv, cam).proj(mx(lo), my(la)); }, back: function (cv, cam, x, y) { return view(cv, cam).back(x, y); },
    kit: { soft: soft, push: push, lerp: lerp, clamp: clamp, rnd: rnd, pen: pen, loop: loop, paperGrain: paperGrain, inkOn: inkOn }, /* shared with quotes/engine/page.js, so that both apps have the same paper and the same pen */
    get nature() { return NATURE; }, whenReady: function (f) { waiting.push(f); return function () { waiting = waiting.filter(function (g) { return g !== f; }); }; } };
})();
