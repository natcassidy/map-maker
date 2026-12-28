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

  var EN = { egypte: 'Egypt', soudan: 'Sudan', libye: 'Libya', arabiesaoudite: 'Saudi Arabia', turquie1: 'Turkey', iran: 'Iran', irak: 'Iraq', syrie: 'Syria', jordanie: 'Jordan', inde: 'India', ethiopie: 'Ethiopia', algerie: 'Algeria', france: 'France', espagne: 'Spain', portugal: 'Portugal', pakistan: 'Pakistan', tchad: 'Chad', grece: 'Greece', yemen: 'Yemen', oman1: 'Oman', eritre: 'Eritrea', niger: 'Niger', ukraine: 'Ukraine', pologne: 'Poland', kazakhstan: 'Kazakhstan', israel: 'Israel', liban: 'Lebanon', koweit: 'Kuwait', quatar: 'Qatar', emirats: 'United Arab Emirates', tunisie: 'Tunisia', maroc: 'Morocco', mauritanie: 'Mauritania', mali: 'Mali', nigeria: 'Nigeria', cameroun: 'Cameroon', repcentreafrique: 'Central African Republic', zaire: 'DR Congo', congo: 'Congo', gabon: 'Gabon', angola: 'Angola', zambie: 'Zambia', zimbabwe: 'Zimbabwe', mozambique: 'Mozambique', malawi: 'Malawi', tanzanie: 'Tanzania', kenya: 'Kenya', ouganda: 'Uganda', rwanda: 'Rwanda', burundi: 'Burundi', somalie: 'Somalia', djibouti: 'Djibouti', namibie: 'Namibia', botswana: 'Botswana', afriquesud1: 'South Africa', senegal: 'Senegal', guinee: 'Guinea', liberia: 'Liberia', sierraleone: 'Sierra Leone', coteivoire: 'Ivory Coast', ghana: 'Ghana', togo: 'Togo', benin: 'Benin', burkinafaso: 'Burkina Faso', italie: 'Italy', suisse: 'Switzerland', autriche: 'Austria', allemagne1: 'Germany', belgique: 'Belgium', paysbas: 'Netherlands', luxembourg: 'Luxembourg', danemark: 'Denmark', norvege: 'Norway', suede: 'Sweden', finlande: 'Finland', estonie: 'Estonia', lettonie: 'Latvia', lithuanie1: 'Lithuania', belarussie: 'Belarus', tcheque: 'Czechia', slovaquie: 'Slovakia', hongrie: 'Hungary', roumanie: 'Romania', bulgarie: 'Bulgaria', moldavie: 'Moldova', slovenie: 'Slovenia', croatie: 'Croatia', bosnie1: 'Bosnia and Herzegovina', macedoine: 'North Macedonia', albanie: 'Albania', angleterre: 'England', ecosse: 'Scotland', paysdegalles: 'Wales', irelande: 'Ireland', irelandenord: 'Northern Ireland', georgie: 'Georgia', armenie: 'Armenia', azerbaijan1: 'Azerbaijan', turkmenistan: 'Turkmenistan', ouzbekistan: 'Uzbekistan', afganistan: 'Afghanistan', tajikistan: 'Tajikistan', kyrgyzstan: 'Kyrgyzstan', nepal: 'Nepal', bhutan: 'Bhutan', bangladesh: 'Bangladesh', chine: 'China', mongolie: 'Mongolia', russie1: 'Russia', birmanie: 'Myanmar', thailande: 'Thailand', laos: 'Laos', cambodge: 'Cambodia', vietnam: 'Vietnam', malaisie1: 'Malaysia', coreenord: 'North Korea', coreesud: 'South Korea', bresil: 'Brazil', argentine1: 'Argentina', chili2: 'Chile', perou: 'Peru', bolivie1: 'Bolivia', colombie: 'Colombia', venezuela: 'Venezuela', equateur: 'Ecuador', paraguay: 'Paraguay', uruguay: 'Uruguay', guyane: 'Guyana', surinam: 'Suriname', canada: 'Canada', usa1: 'United States', mexique: 'Mexico' };
  var WITH = { russie1: ['russie2', 'russie3'], turquie1: ['turquie2'], oman1: ['oman2'], allemagne1: ['allemagne2'], azerbaijan1: ['azerbaijan2'], lithuanie1: ['lithuanie2'], bosnie1: ['bosnie2'], argentine1: ['argentine2'], chili2: ['chili1'], afriquesud1: ['afriquesud2'], malaisie1: ['malaisie2'], bolivie1: ['bolivie2'] };
  var CENTER = { russie1: [96, 63], usa1: [-98, 39], egypte: [29.4, 26.6], portugal: [-8.1, 39.6], espagne: [-3.6, 40.2], soudan: [29.8, 16.4], ethiopie: [39.6, 8.4], norvege: [9, 61.5], chili2: [-70.5, -36], vietnam: [106, 16], croatie: [16.5, 45.4], italie: [12.6, 42.8] };

  /* ---- geometry ---- */
  var SETS = [{}, {}], BOX = {}, LEN = {}, ready = false, test;
  function thin(q, tol) {
    var keep = new Uint8Array(q.length), st = [[0, q.length - 1]]; keep[0] = keep[q.length - 1] = 1;
    while (st.length) {
      var s = st.pop(), a = q[s[0]], b = q[s[1]], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), m = 0, mi = -1;
      for (var i = s[0] + 1; i < s[1]; i++) { var d = L > 1e-9 ? Math.abs(dy * (q[i][0] - a[0]) - dx * (q[i][1] - a[1])) / L : Math.hypot(q[i][0] - a[0], q[i][1] - a[1]); if (d > m) { m = d; mi = i; } }
      if (m > tol) { keep[mi] = 1; st.push([s[0], mi], [mi, s[1]]); }
    }
    return q.filter(function (_, i) { return keep[i]; });
  }
  function build() {
    if (ready || !window.MAPGEO) return ready;
    Object.keys(window.MAPGEO).forEach(function (k) {
      window.MAPGEO[k].forEach(function (d) {
        var x = 0, y = 0, q = [], b = [1e9, 1e9, -1e9, -1e9], L = 0, i;
        for (i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; var X = mx(x / 100), Y = my(y / 100); if (q.length) L += Math.hypot(X - q[q.length - 1][0], Y - q[q.length - 1][1]); q.push([X, Y]); b = [Math.min(b[0], X), Math.min(b[1], Y), Math.max(b[2], X), Math.max(b[3], Y)]; }
        [q, thin(q, .055 * D)].forEach(function (pts, lod) {
          if (lod && k !== 'rivieres' && Math.max(b[2] - b[0], b[3] - b[1]) < .35 * D) return;
          var p = new Path2D(); pts.forEach(function (z, j) { if (j) p.lineTo(z[0], z[1]); else p.moveTo(z[0], z[1]); }); if (k !== 'rivieres') p.closePath();
          (SETS[lod][k] = SETS[lod][k] || []).push({ p: p, b: b, len: L });
        });
        if (!BOX[k] || (b[2] - b[0]) * (b[3] - b[1]) > (BOX[k][2] - BOX[k][0]) * (BOX[k][3] - BOX[k][1])) BOX[k] = b;
      });
    });
    test = document.createElement('canvas').getContext('2d');
    return (ready = true);
  }
  function parts(key, lod) { var o = []; [key].concat(WITH[key] || []).forEach(function (n) { o = o.concat(SETS[lod || 0][n] || SETS[0][n] || []); }); return o; }
  function center(key) { if (CENTER[key]) return CENTER[key]; var b = BOX[key]; return b ? [(b[0] + b[2]) / 2 / D, ilat((b[1] + b[3]) / 2)] : [0, 0]; }
  function fit(keys) {
    var b = [1e9, 1e9, -1e9, -1e9]; keys.forEach(function (k) { var c = BOX[k]; if (c) b = [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[2]), Math.max(b[3], c[3])]; });
    var w = (b[2] - b[0]) / D, h = (b[3] - b[1]) / D, deg = Math.max(9, Math.min(120, Math.max(w * 1.9, h * 16 / 9 * 1.75)));
    return { lon: (b[0] + b[2]) / 2 / D + deg * .08, lat: ilat((b[1] + b[3]) / 2), deg: deg };
  }

  /* ---- looks ---- */
  var LOOKS = {
    field: { name: 'Field notes', water: '#8DA9A4', ring: ['#97B1AB', '#A3BAB3', '#B3C7BE'], tint: ['#EADDC1', '#E6D7B8', '#EEE3CB', '#E8DBC0'], coast: '#4C4A3C', border: 'rgba(90,72,48,.42)', river: '#7D9A95', text: '#352C20', halo: 'rgba(242,231,208,.85)', hl: ['#D9902A', '#B5402A', '#2F6F66', '#33548C', '#75456F'], line: '#A92B1B', pen: '#A3200F', relief: .85, paper: .42, fold: 1, vig: .4, dim: ['#2b2a20', .2], hla: .84 },
    night: { name: 'After dark', water: '#0B1218', ring: ['#0D171F', '#111E27', '#152833'], tint: ['#24323C', '#273842', '#212E37', '#25353F'], coast: '#6C8A99', border: 'rgba(150,180,195,.26)', river: '#111D26', text: '#D5E0E5', halo: 'rgba(12,20,27,.8)', hl: ['#EFA137', '#D9533B', '#3FA595', '#5B8FE0', '#B277C4'], line: '#8FDCF2', pen: '#FFF1D2', relief: .8, paper: .1, vig: .62, glow: 1, dim: ['#04080b', .4], hla: .86 },
    news: { name: 'Newsprint', water: '#D9D5CB', ring: ['#D1CDC3', '#C8C4B9', '#BBB7AB'], tint: ['#F4F2EC', '#EFEDE6', '#F7F5F0', '#F1EFE8'], coast: '#1B1B1B', border: 'rgba(20,20,20,.36)', river: '#BDB9AF', text: '#191919', halo: 'rgba(246,244,238,.88)', hl: ['#D02A1E', '#2A5E9E', '#2E2E2E', '#C98A1B', '#4B7F5E'], line: '#191919', pen: '#C4180E', relief: .75, paper: .2, dots: 1, vig: .24, dim: ['#2a2926', .22], hla: .84 },
    clean: { name: 'Clean', water: '#D5E1E9', ring: null, tint: ['#FBFCFC', '#F7F9FA'], coast: '#A9BAC6', border: 'rgba(110,132,148,.45)', river: '#C3D4DF', text: '#33424C', halo: 'rgba(255,255,255,.92)', hl: ['#2563C9', '#D9512C', '#1E8A74', '#E0A21B', '#7A4FB0'], line: '#17232D', pen: '#D9512C', relief: .5, paper: 0, vig: 0, dim: ['#8296a5', .22], hla: .84 }
  };

  /* ---- textures ---- */
  var REL = {}, waiting = [];
  function relief(urls) {
    [['world', [-95, 180, -56, 76]], ['near', [6, 66, 4, 46]], ['euro', [-25, 44, 30, 64]]].forEach(function (r) {
      if (REL[r[0]] || !urls[r[0]]) return; var im = new Image(); REL[r[0]] = { im: im, b: r[1], ok: false };
      im.onload = function () { REL[r[0]].ok = true; waiting.forEach(function (f) { f(); }); }; im.src = urls[r[0]];
    });
  }
  var grain;
  function getGrain() {
    if (grain) return grain;
    var n = 512, c = document.createElement('canvas'); c.width = c.height = n; var x = c.getContext('2d'), r = rnd(7);
    x.fillStyle = '#fff'; x.fillRect(0, 0, n, n);
    [[8, .16], [32, .12], [128, .10], [512, .2]].forEach(function (o) {
      var t = document.createElement('canvas'); t.width = t.height = o[0]; var q = t.getContext('2d'), im = q.createImageData(o[0], o[0]);
      for (var i = 0; i < im.data.length; i += 4) { im.data[i] = im.data[i + 1] = im.data[i + 2] = 110 + r() * 145; im.data[i + 3] = 255; }
      q.putImageData(im, 0, 0); x.globalAlpha = o[1] * 1.6; x.globalCompositeOperation = 'multiply'; x.drawImage(t, 0, 0, n, n);
    });
    x.globalAlpha = .1; x.strokeStyle = '#6b5a3c'; x.lineWidth = .7;
    for (var i = 0; i < 260; i++) { var a = r() * n, b = r() * n; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + r() * 16 - 8, b + r() * 16 - 8, a + r() * 30 - 15, b + r() * 30 - 15); x.stroke(); }
    var g = document.createElement('canvas'); g.width = g.height = n * 2; var z = g.getContext('2d');
    [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(function (f) { z.setTransform(f[0], 0, 0, f[1], f[0] < 0 ? 2 * n : 0, f[1] < 0 ? 2 * n : 0); z.drawImage(c, 0, 0); });
    return (grain = g);
  }

  /* ---- the flat map, kept and reused while the camera barely moves ---- */
  var MW = 1.24, MH = 1.34;
  function base(cv, cam, K, look, W, H, tick) {
    var old = cv.__b, want = [look, W, H, REL.world && REL.world.ok, REL.near && REL.near.ok, REL.euro && REL.euro.ok].join();
    if (old && old.sig === want) {
      var z = old.cam.deg / cam.deg, dx = Math.abs(mx(cam.lon) - mx(old.cam.lon)) * old.k, dy = Math.abs(my(cam.lat) - my(old.cam.lat)) * old.k;
      if (z > .985 && z < 1.07 && dx < W * .045 && dy < H * .06) return old;
    }
    var c = old ? old.c : document.createElement('canvas'), w = Math.round(W * MW), h = Math.round(H * MH);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    var ctx = c.getContext('2d'), u = W / 1280, k = W / (cam.deg * D), cx = mx(cam.lon), cy = my(cam.lat), lod = cam.deg > 50 ? 1 : 0, S = SETS[lod], ex = (w / 2 + 50 * u) / k, ey = (h / 2 + 50 * u) / k;
    function flat() { ctx.setTransform(1, 0, 0, 1, 0, 0); } function map() { ctx.setTransform(k, 0, 0, k, w / 2 - cx * k, h / 2 - cy * k); }
    function seen(n) { return (S[n] || []).filter(function (o) { return o.b[2] > cx - ex && o.b[0] < cx + ex && o.b[3] > cy - ey && o.b[1] < cy + ey; }); }
    function each(l, v) { l.forEach(function (o) { ctx[v](o.p); }); }
    flat(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.lineJoin = ctx.lineCap = 'round'; ctx.fillStyle = K.water; ctx.fillRect(0, 0, w, h);
    var lands = [], i = 0; Object.keys(S).forEach(function (n) { i++; if (n === 'rivieres' || n === 'lacs') return; seen(n).forEach(function (o) { lands.push({ p: o.p, c: K.tint[(i * 7 + n.length) % K.tint.length] }); }); });
    map();
    if (K.ring) K.ring.forEach(function (q, j) { ctx.strokeStyle = q; ctx.lineWidth = u * [44, 27, 12][j] / k; each(lands, 'stroke'); });
    ctx.save(); ctx.translate(2.5 * u / k, 4 * u / k); ctx.strokeStyle = K.glow ? 'rgb(20,44,58)' : 'rgba(20,24,20,.28)'; ctx.lineWidth = (K.glow ? 8 : 4) * u / k; each(lands, 'stroke'); ctx.restore(); map();
    ctx.strokeStyle = K.coast; ctx.lineWidth = 2.4 * u / k; each(lands, 'stroke');
    lands.forEach(function (o) { ctx.fillStyle = o.c; ctx.fill(o.p); });
    flat(); shade(ctx, k, cx, cy, w, h, K, cam.deg); map();
    ctx.strokeStyle = K.border; ctx.lineWidth = 1.1 * u / k; each(lands, 'stroke');
    ctx.strokeStyle = K.river; ctx.lineWidth = (cam.deg > 60 ? 1 : 1.8) * u / k; each(seen('rivieres'), 'stroke');
    var lk = seen('lacs'); ctx.fillStyle = K.water; each(lk, 'fill'); ctx.strokeStyle = K.coast; ctx.lineWidth = (cam.deg > 60 ? .4 : .8) * u / k; each(lk, 'stroke');
    flat();
    if (K.fold) paperFolds(ctx, k, cx, cy, w, h, u, cam.deg);
    if (K.paper) paperGrain(ctx, k, cx, cy, w, h, u, K.paper);
    return (cv.__b = { c: c, cam: { lon: cam.lon, lat: cam.lat, deg: cam.deg }, k: k, w: w, h: h, sig: want });
  }
  function shade(ctx, k, cx, cy, w, h, K, deg) {
    /* a sharp texture is only used when it covers the whole frame, so no edge can show */
    function covers(n) { var r = REL[n]; if (!r || !r.ok) return 0; var W2 = w / MW / 2 / k * 1.12, H2 = h / MH / 2 / k * 1.12, m = Math.min(cx - W2 - mx(r.b[0]), mx(r.b[1]) - cx - W2, cy - H2 - my(r.b[3]), my(r.b[2]) - cy - H2) / D; return soft(m / 2.5) * soft((56 - deg) / 14); }
    var ne = covers('near'), eu = covers('euro') * (1 - ne);
    [['world', 1 - .92 * Math.max(ne, eu)], ['near', ne], ['euro', eu]].forEach(function (n) {
      var r = REL[n[0]]; if (!r || !r.ok || n[1] < .01) return; var a = K.relief * n[1];
      var x0 = (mx(r.b[0]) - cx) * k + w / 2, y0 = (my(r.b[3]) - cy) * k + h / 2, x1 = (mx(r.b[1]) - cx) * k + w / 2, y1 = (my(r.b[2]) - cy) * k + h / 2;
      var fx = r.im.naturalWidth / (x1 - x0), fy = r.im.naturalHeight / (y1 - y0), a0 = Math.max(0, x0), b0 = Math.max(0, y0), a1 = Math.min(w, x1), b1 = Math.min(h, y1); if (a1 <= a0 || b1 <= b0) return;
      ctx.globalAlpha = a; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(r.im, (a0 - x0) * fx, (b0 - y0) * fy, (a1 - a0) * fx, (b1 - b0) * fy, a0, b0, a1 - a0, b1 - b0); ctx.globalAlpha = 1;
    });
  }
  function paperGrain(ctx, k, cx, cy, w, h, u, amt) {
    var oct = Math.log(k / 900) / Math.LN2, f = oct - Math.floor(oct); ctx.globalCompositeOperation = 'multiply';
    [[Math.floor(oct), 1 - f], [Math.floor(oct) + 1, f]].forEach(function (o) {
      var sc = k / 900 / Math.pow(2, o[0]) * u * 1.5, pt = ctx.createPattern(getGrain(), 'repeat'); pt.setTransform(new DOMMatrix([sc, 0, 0, sc, w / 2 - cx * k, h / 2 - cy * k])); ctx.globalAlpha = amt * o[1]; ctx.fillStyle = pt; ctx.fillRect(0, 0, w, h);
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  function inkOn(h) { var v = parseInt(h.slice(1), 16); return .299 * (v >> 16) + .587 * (v >> 8 & 255) + .114 * (v & 255) > 135; }
  function paperFolds(ctx, k, cx, cy, w, h, u, deg) {
    function crease(p, vert, a) {
      var s = 24 * u, g = vert ? ctx.createLinearGradient(p - s, 0, p + s, 0) : ctx.createLinearGradient(0, p - s, 0, p + s);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.47, 'rgba(40,28,10,' + .15 * a + ')'); g.addColorStop(.5, 'rgba(255,250,235,' + .4 * a + ')'); g.addColorStop(.56, 'rgba(255,250,235,' + .1 * a + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; if (vert) ctx.fillRect(p - s, 0, 2 * s, h); else ctx.fillRect(0, p - s, w, 2 * s);
    }
    var x, y; for (x = -96; x <= 180; x += 26) { var q = (mx(x + 1.5) - cx) * k + w / 2; if (q > -40 && q < w + 40) crease(q, 1, 1); }
    for (y = -2.4; y <= 2.4; y += .46) { q = (y - .03 - cy) * k + h / 2; if (q > -40 && q < h + 40) crease(q, 0, 1); }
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
    oil: { n: 'Oil', s: 'M12 3L6 21M12 3l6 18M9.700 10h4.600M7.800 15.500h8.400M4 21h16M9.700 10l6.500 5.500M14.300 10l-6.500 5.500' },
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
  function badge(ctx, K, id, x, y, rad, col, rot, img, clear) {
    ctx.save(); if (!clear) { ctx.shadowColor = 'rgba(12,10,4,.45)'; ctx.shadowBlur = rad * .45; ctx.shadowOffsetY = rad * .22; }
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, rad, 0, 7); ctx.fill(); ctx.restore();
    if (img) { var im = IMG[img]; if (!im) { im = IMG[img] = new Image(); im.onload = function () { waiting.forEach(function (f) { f(); }); }; im.src = img; }
      if (im.complete && im.naturalWidth) { ctx.save(); ctx.beginPath(); ctx.arc(x, y, rad * .96, 0, 7); ctx.clip(); var s = 2 * rad / Math.min(im.naturalWidth, im.naturalHeight); ctx.drawImage(im, x - im.naturalWidth * s / 2, y - im.naturalHeight * s / 2, im.naturalWidth * s, im.naturalHeight * s); ctx.restore(); } }
    else glyph(ctx, id, x, y, rad * 1.18, inkOn(col) ? '#2B2114' : '#FFFCF3', rot);
    ctx.strokeStyle = K.glow ? '#FFF1D2' : '#FFFCF3'; ctx.lineWidth = rad * .13; ctx.beginPath(); ctx.arc(x, y, rad, 0, 7); ctx.stroke();
  }
  function stopsOf(m) { if (!m.names) return m.stops || []; var z = m.pts.length - 1; return m.pts.map(function (q, i) { return { name: m.names[i] || '', lon: q[0], lat: q[1], key: i === 0 || i === z || !!m.names[i], dx: m.above ? 0 : undefined, dy: m.above ? (m.rider && (i === 0 || i === z) ? -37 : -24) : undefined, pad: m.rider && (i === 0 || i === z) ? 31 : 17 }; }).filter(function (s) { return s.key; }); }

  /* ---- lines: smooth curve through points ---- */
  function curve(ps) {
    if (ps.__c) return ps.__c;
    var p = ps.map(function (q) { return [mx(q[0]), my(q[1])]; }), o = [], L = [0], i, n = p.length;
    if (n === 2) { var dx = p[1][0] - p[0][0], dy = p[1][1] - p[0][1], b = ps.straight ? 0 : .14; p = [p[0], [(p[0][0] + p[1][0]) / 2 + dy * b * (dx > 0 ? 1 : -1), (p[0][1] + p[1][1]) / 2 - Math.abs(dx) * b], p[1]]; n = 3; }
    for (i = 0; i < n - 1; i++) { var a = p[Math.max(0, i - 1)], q = p[i], c = p[i + 1], d = p[Math.min(n - 1, i + 2)]; for (var k = 0; k < 16; k++) { var t = k / 16, u = t * t, v = u * t; o.push([0, 1].map(function (j) { return .5 * (2 * q[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * q[j] + 4 * c[j] - d[j]) * u + (3 * q[j] - a[j] - 3 * c[j] + d[j]) * v); })); } }
    o.push(p[n - 1]); for (i = 1; i < o.length; i++) L.push(L[i - 1] + Math.hypot(o[i][0] - o[i - 1][0], o[i][1] - o[i - 1][1]));
    var r = { p: o, L: L, len: L[L.length - 1] }; Object.defineProperty(ps, '__c', { value: r, enumerable: false }); return r;
  }
  function along(C, f) { var T = clamp(f) * C.len, i = 1; while (i < C.L.length - 1 && C.L[i] < T) i++; var g = (T - C.L[i - 1]) / (C.L[i] - C.L[i - 1] || 1), a = C.p[i - 1], b = C.p[i]; return { x: lerp(a[0], b[0], g), y: lerp(a[1], b[1], g), i: i }; }

  /* ---- render one frame ---- */
  function view(cv, cam) {
    var W = cv.width, H = cv.height, k = W / (cam.deg * D), cx = mx(cam.lon), cy = my(cam.lat), th = cam.tilt * D, s = Math.sin(th), c = Math.cos(th), f = F * W;
    return {
      proj: function (X, Y) { var a = (X - cx) * k, b = (Y - cy) * k, d = f - b * s; return [W / 2 + f * a / d, H / 2 + f * b * c / d, f / d]; },
      back: function (x, y) { var Y = y - H / 2, b = Y * f / (f * c + Y * s), a = (x - W / 2) * (f - b * s) / f; return [(a / k + cx) / D, ilat(b / k + cy)]; }
    };
  }
  function tiltFor(deg) { return 20 * soft((60 - deg) / 44); }
  function render(cv, sc) {
    if (!build()) return false;
    var ctx = cv.getContext('2d'), W = cv.width, H = cv.height, u = W / 1280, K = LOOKS[sc.look] || LOOKS.field, cam = sc.cam, V = view(cv, cam), k = W / (cam.deg * D), cx = mx(cam.lon), cy = my(cam.lat), i;
    var w = Math.round(W * MW), h = Math.round(H * MH), G = cv.__g || (cv.__g = document.createElement('canvas')); if (G.width !== w || G.height !== h) { G.width = w; G.height = h; }
    var g = G.getContext('2d'), marks = sc.marks || [], flick = Math.floor((sc.t || 0) * 12) % 3;
    function map() { g.setTransform(k, 0, 0, k, w / 2 - cx * k, h / 2 - cy * k); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.lineJoin = g.lineCap = 'round'; g.clearRect(0, 0, w, h);
    if (!sc.clear) {
      var B = base(cv, cam, K, sc.look, W, H), z = k / B.k, X = w / 2 + (mx(B.cam.lon) - cx) * k, Y = h / 2 + (my(B.cam.lat) - cy) * k;
      g.fillStyle = K.water; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(B.c, X - B.w * z / 2, Y - B.h * z / 2, B.w * z, B.h * z);
      var dim = 0; marks.forEach(function (m) { if (m.kind === 'hl') dim = Math.max(dim, soft((m.p - .45) / .5)); });
      if (dim) { g.globalAlpha = dim * K.dim[1]; g.fillStyle = K.dim[0]; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
    }
    marks.forEach(function (m) {
      if (m.kind !== 'hl' || m.p <= 0) return;
      var col = m.color || K.hl[0], ln = soft(m.p / .5), fill = soft((m.p - .42) / .5);
      m.keys.forEach(function (key, ki) {
        var ps = parts(key, cam.deg > 50 ? 1 : 0), all; if (!ps.length) return; map();
        if (fill) {
          if (K.glow) { g.save(); g.shadowColor = col; g.shadowBlur = 34 * u * fill; g.globalAlpha = fill * .8; g.fillStyle = col; ps.forEach(function (o) { g.fill(o.p); }); g.restore(); map(); }
          g.save(); all = new Path2D(); ps.forEach(function (o) { all.addPath(o.p); }); g.clip(all); g.globalAlpha = fill * K.hla; g.fillStyle = col; g.fill(all);
          g.setTransform(1, 0, 0, 1, 0, 0); if (!sc.clear) { g.globalAlpha = fill; shade(g, k, cx, cy, w, h, { relief: K.relief * fill * .9 }, cam.deg); if (K.paper) paperGrain(g, k, cx, cy, w, h, u, K.paper * fill); g.globalAlpha = 1; if (K.fold && fill > .5) paperFolds(g, k, cx, cy, w, h, u, cam.deg); }
          map(); g.globalAlpha = fill * .5; g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.5 * u / k; (SETS[0].rivieres || []).forEach(function (o) { if (o.b[2] > BOX[key][0] && o.b[0] < BOX[key][2] && o.b[3] > BOX[key][1] && o.b[1] < BOX[key][3]) g.stroke(o.p); });
          g.globalAlpha = fill * .5; g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 9 * u / k; g.stroke(all); g.restore(); map();
        }
        g.strokeStyle = K.glow ? '#FFE9C4' : '#FFFAEE'; g.lineWidth = 3.4 * u / k;
        ps.forEach(function (o) { if (ln < 1) g.setLineDash([o.len * 1.35 * ln, o.len * 3]); g.stroke(o.p); g.setLineDash([]); });
        if (fill && !sc.clear) { var lk = (SETS[0].lacs || []).filter(function (o) { return o.b[2] > BOX[key][0] && o.b[0] < BOX[key][2] && o.b[3] > BOX[key][1] && o.b[1] < BOX[key][3]; }); g.save(); g.clip(all); g.globalAlpha = fill; g.strokeStyle = col; g.lineWidth = 7 * u / k; lk.forEach(function (o) { g.stroke(o.p); }); g.restore(); g.fillStyle = K.water; lk.forEach(function (o) { g.fill(o.p); }); }
      });
    });
    g.setTransform(1, 0, 0, 1, 0, 0);
    marks.forEach(function (m) {
      if (m.kind !== 'line' || m.p <= 0) return;
      var C = curve(m.pts), tip = along(C, m.p), path = new Path2D(); C.p.slice(0, tip.i).forEach(function (q, j) { path[j ? 'lineTo' : 'moveTo']((q[0] - cx) * k + w / 2, (q[1] - cy) * k + h / 2); }); path.lineTo((tip.x - cx) * k + w / 2, (tip.y - cy) * k + h / 2);
      if (!sc.clear) { g.strokeStyle = K.glow ? 'rgba(143,220,242,.18)' : 'rgba(0,0,0,.2)'; g.save(); g.translate(K.glow ? 0 : 2 * u, K.glow ? 0 : 4 * u); g.lineWidth = (K.glow ? 17 : 6) * u; g.stroke(path); g.restore(); g.strokeStyle = K.halo; g.lineWidth = K.glow ? 0.01 : 9 * u; g.stroke(path); }
      g.strokeStyle = m.color || K.line; g.lineWidth = 5 * u; if (m.dash) g.setLineDash([13 * u, 11 * u]); g.stroke(path); g.setLineDash([]);
    });
    /* tilt: lay the flat picture back, row by row */
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, W, H);
    if (cam.tilt < .05) ctx.drawImage(G, (W - w) / 2, (H - h) / 2);
    else {
      var th = cam.tilt * D, s = Math.sin(th), co = Math.cos(th), f = F * W, st = 2; ctx.imageSmoothingQuality = 'medium';
      function v(y) { y -= H / 2; return y * f / (f * co + y * s); }
      for (var y = 0; y < H; y += st) { var v0 = v(y), v1 = v(y + st), sw = W * (f - (v0 + v1) / 2 * s) / f, sy = Math.max(0, v0 + h / 2), sh = Math.max(.5, v1 - v0); ctx.drawImage(G, Math.max(0, (w - sw) / 2), sy, Math.min(w, sw), sh, 0, y, W, st + (sc.clear ? 0 : .6)); }
    }
    /* upright names and marks */
    ctx.textBaseline = 'middle'; ctx.lineJoin = ctx.lineCap = 'round';
    function pt(lo, la) { return V.proj(mx(lo), my(la)); }
    function words(s, x, y, size, a, o) {
      o = o || {}; if (a <= 0) return; ctx.save(); ctx.globalAlpha = a; ctx.font = (o.w || 600) + ' ' + size + 'px Montserrat, sans-serif'; ctx.textAlign = 'left'; var gap = o.gap || 0, tw = 0, i; for (i = 0; i < s.length; i++) tw += ctx.measureText(s[i]).width + gap; tw -= gap; if (o.rot) { ctx.translate(x, y); ctx.rotate(-Math.PI / 2); x = y = 0; } var X = o.left ? x : x - tw / 2;
      [0, 1].forEach(function (pass) { var q = X; if (!pass && o.nohalo) return; ctx.strokeStyle = o.halo || K.halo; ctx.lineWidth = size * .26; ctx.fillStyle = o.color || K.text; for (i = 0; i < s.length; i++) { if (pass) ctx.fillText(s[i], q, y); else ctx.strokeText(s[i], q, y); q += ctx.measureText(s[i]).width + gap; } }); ctx.restore();
    }
    if (sc.small !== true) {
      (sc.names || []).forEach(function (n) { var c0 = center(n[0]), p = pt(c0[0], c0[1]); words(EN[n[0]].toUpperCase(), p[0], p[1], 15 * u, n[1] * .72, { gap: 4 * u }); });
      marks.forEach(function (m) {
        if (m.kind === 'hl' && m.p > .8) m.keys.forEach(function (key) { var c0 = center(key), p = pt(c0[0], c0[1]), wide = Math.min((BOX[key][2] - BOX[key][0]) * k * .6, 420 * u), t = EN[key].toUpperCase(), tall = (BOX[key][3] - BOX[key][1]) * k * .62, rot = wide / t.length < 17 * u && tall > wide * 1.3, z = Math.max(12 * u, Math.min(34 * u, (rot ? Math.min(tall, wide * 3) : wide) / t.length / 1.02)); words(t, p[0], p[1], z, soft((m.p - .8) / .2), { gap: z * .24, color: inkOn(m.color || K.hl[0]) ? '#2B2114' : '#FFFCF3', nohalo: 1, w: 700, rot: rot }); });
      });
    }
    marks.forEach(function (m) {
      if (m.kind !== 'line' || m.p <= 0) return; var C = curve(m.pts), col = m.color || K.line, tip = along(C, m.p), q = V.proj(tip.x, tip.y);
      if (m.p < 1 && m.p > .001 && !m.rider) { ctx.fillStyle = col; ctx.strokeStyle = K.glow ? '#fff' : '#FFFAEE'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.arc(q[0], q[1], 8 * u, 0, 7); ctx.fill(); ctx.stroke(); }
      var tr = !!m.rider; stopsOf(m).forEach(function (s, si) {
        if (s.at === undefined) { var bd = 1e9; C.p.forEach(function (z, j) { var d = Math.hypot(z[0] - mx(s.lon), z[1] - my(s.lat)); if (d < bd) { bd = d; s.at = Math.min(.955, C.L[j] / C.len); } }); }
        var a = si === 0 && m.pre !== undefined ? m.pre : soft((m.p - s.at + .004) / .035); if (a <= 0) return; var p = pt(s.lon, s.lat), rr = 7.5 * u * (1 + .5 * Math.sin(a * 3.14)); ctx.globalAlpha = a; ctx.fillStyle = '#FFFDF6'; ctx.strokeStyle = col; ctx.lineWidth = 4 * u; ctx.beginPath(); ctx.arc(p[0], p[1], rr, 0, 7); ctx.fill(); ctx.stroke(); ctx.globalAlpha = 1;
        ctx.font = '700 ' + 20 * u + 'px Montserrat, sans-serif'; var nw = ctx.measureText(s.name).width, nr = p[0] + (s.dx === undefined ? (s.pad || 17) * u + nw : (s.dx || 0) * u + (s.dx > 0 ? nw : nw / 2)); a *= clamp((W - 24 * u - nr) / (60 * u));
        if (sc.small !== true) words(s.name, p[0] + (s.dx || 0) * u + (s.dx === undefined ? (s.pad || 17) * u : 0), p[1] + (s.dy || 0) * u, 20 * u, a, { left: s.dx === undefined || s.dx > 0, w: 700 });
      });
    });
    marks.forEach(function (m) { /* whatever travels along a route, above its stops */
      if (m.kind !== 'line' || !m.rider || m.p <= 0) return; var C = curve(m.pts), a = along(C, m.p), b = along(C, Math.max(0, m.p - .012)), f = along(C, Math.min(1, m.p + .012)), q = V.proj(a.x, a.y), q0 = V.proj(b.x, b.y), q1 = V.proj(f.x, f.y), an = Math.atan2(q1[1] - q0[1], q1[0] - q0[0]) + Math.PI / 2, rad = 21 * u * (sc.small ? 1.9 : 1) * (m.p < .001 && m.pre !== undefined ? .2 + .8 * m.pre : 1);
      badge(ctx, K, m.rider, q[0], q[1], rad, m.color || K.line, (ICONS[m.rider] || {}).turn ? an : 0, null, sc.clear);
    });
    marks.forEach(function (m) {
      if (m.kind !== 'icon' || m.p <= 0) return; var p = pt(m.lon, m.lat), col = m.color || K.pen, big = (m.size || 1) * (sc.small ? 1.8 : 1), t = clamp(m.p / .6), pop = t < 1 ? 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2) : 1, tx, ty = p[1]; pop = Math.max(.01, pop);
      if (m.icon === 'pin' && !m.img) { var s = 46 * u * big, up = (1 - soft(t)) * 40 * u; ctx.save(); ctx.globalAlpha = soft(t * 2); if (!sc.clear) { ctx.fillStyle = 'rgba(12,10,4,.35)'; ctx.beginPath(); ctx.ellipse(p[0], p[1], 9 * u * big, 4 * u * big, 0, 0, 7); ctx.fill(); } glyph(ctx, 'pin', p[0], p[1] - s * .417 - up, s * 1.14, K.glow ? '#FFF1D2' : '#FFFCF3'); glyph(ctx, 'pin', p[0], p[1] - s * .417 - up, s, col); ctx.restore(); tx = p[0] + s * .42; ty = p[1] - s * .55; }
      else { var rad = 22 * u * big * pop; badge(ctx, K, m.icon, p[0], p[1], rad, col, 0, m.img, sc.clear); tx = p[0] + 32 * u * big; }
      if (sc.small !== true && m.text) words(m.text, tx, ty, 24 * u, soft((m.p - .45) / .4), { left: 1, w: 700, color: K.glow ? '#FFF1D2' : K.text });
    });
    marks.forEach(function (m) {
      if (m.kind !== 'point' || m.p <= 0) return; var p = pt(m.lon, m.lat), col = m.color || K.pen, dr = soft(m.p / .55), ta = soft((m.p - .5) / .4), big = sc.small ? 1.7 : 1, tx, ty, rx = (m.rx || 46) * u * big, ry = (m.ry || 38) * u * big;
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
    if (!sc.clear) {
      if (K.vig) { var vg = ctx.createRadialGradient(W * .47, H * .45, H * .42, W / 2, H / 2, W * .64); vg.addColorStop(0, 'rgba(12,10,4,0)'); vg.addColorStop(1, 'rgba(12,10,4,' + K.vig + ')'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H); var lg = ctx.createRadialGradient(W * .3, H * .16, 0, W * .3, H * .16, W * .55); lg.addColorStop(0, 'rgba(255,248,226,' + (K.glow ? .05 : .16) + ')'); lg.addColorStop(1, 'rgba(255,248,226,0)'); ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H); }
    }
    return true;
  }

  /* ---- time: turn shots into a frame ---- */
  var GAP = .3;
  function plan(shots) {
    var T = 0; return shots.map(function (s, i) {
      var follow = s.marks.some(function (m) { return m.kind === 'line' && m.follow; }), tr = i === 0 ? 0 : follow ? s.secs * .82 : Math.min(3.2, s.secs * .46), t = i === 0 ? .25 : tr - GAP, need = 0, room;
      var o = { t0: T, secs: s.secs, travel: tr, follow: follow, m: [] };
      s.marks.forEach(function (m) { if (m.when !== 'moving') need += dur(m) + .12; }); room = Math.max(.3, s.secs - t - .35); var q = Math.min(1, room / (need || 1));
      s.marks.forEach(function (m) { if (m.when === 'moving') { var st = i === 0 ? .2 : .1; o.m.push([st, Math.max(.4, (i === 0 ? s.secs * .8 : tr) - st)]); } else { o.m.push([t, dur(m) * q]); t += (dur(m) + .12) * q; } });
      T += s.secs; return o;
    });
  }
  function dur(m) { return m.kind === 'hl' ? 1.25 + .3 * (m.keys.length - 1) : m.kind === 'line' ? 2.6 : m.kind === 'icon' ? .6 : .75; }
  function total(shots) { return shots.reduce(function (a, s) { return a + s.secs; }, 0); }
  function mixCam(a, b, t) { var y0 = my(a.lat), y1 = my(b.lat), r = b.deg / a.deg, g = Math.abs(r - 1) < .02 ? t : (1 - Math.pow(r, t)) / (1 - r); return { lon: lerp(a.lon, b.lon, g), lat: ilat(lerp(y0, y1, g)), deg: a.deg * Math.pow(r, t) }; }
  function drift(cam, dt, still) { return still ? cam : { lon: cam.lon, lat: cam.lat, deg: cam.deg * (1 - .045 * (1 - Math.exp(-dt / 4.2))) }; }
  function frame(shots, t, look, opt) {
    var P = plan(shots), end = total(shots), i = 0, tt = Math.max(0, t); while (i < shots.length - 1 && tt >= P[i].t0 + P[i].secs) i++;
    var s = shots[i], o = P[i], lt = tt - o.t0, cam, prev = i ? shots[i - 1] : null, tl;
    var tb = s.still ? 0 : tiltFor(s.cam.deg);
    if (prev && lt < o.travel) {
      var from = drift(prev.cam, prev.secs, prev.still), p = lt / o.travel; tl = lerp(prev.still ? 0 : tiltFor(prev.cam.deg), tb, soft(p));
      if (o.follow) {
        var ln = s.marks.filter(function (m) { return m.kind === 'line'; })[0], e = soft(p), C = curve(ln.pts), q = along(C, e), deg = from.deg * Math.pow(s.cam.deg / from.deg, soft(p * p)), dir = Math.sign(C.p[C.p.length - 1][0] - C.p[0][0]) || 1;
        var wIn = soft(p / .22), wOut = soft((p - .5) / .5), fx = q.x / D + dir * deg * .1, fy = q.y; cam = { lon: lerp(lerp(from.lon, fx, wIn), s.cam.lon, wOut), lat: ilat(lerp(lerp(my(from.lat), fy, wIn), my(s.cam.lat), wOut)), deg: deg };
      } else cam = mixCam(from, s.cam, push(p));
    } else { cam = drift(s.cam, lt - o.travel, s.still); tl = tb; }
    cam = { lon: cam.lon, lat: cam.lat, deg: opt && opt.small ? Math.min(150, cam.deg * 1.55) : cam.deg, tilt: tl };
    var marks = []; shots.forEach(function (z, a) { if (a > i + 1) return; z.marks.forEach(function (m, b) { if (m.until !== undefined && m.until !== 'end' && i >= m.until) return; var w = P[a].m[b], pr = clamp((tt - P[a].t0 - w[0]) / w[1]); var pre; if (m.kind === 'line') { pr = soft(pr); pre = clamp((tt - P[a].t0 - w[0] + 1.1) / .2); if (!pr && pre && (m.stops || m.names)) pr = 1e-6; } if (pr > 0) marks.push(Object.assign({}, m, { p: pr, pre: pre })); }); });
    var used = {}; marks.forEach(function (m) { if (m.kind === 'hl' && m.p > .5) m.keys.forEach(function (n) { used[n] = 1; }); });
    var names = (s.names || []).filter(function (n) { return !used[n]; }).map(function (n) { return [n, i === 0 ? 1 : soft((lt - o.travel * .7) / (o.travel * .4 || 1))]; });
    if (prev && lt < o.travel) (prev.names || []).forEach(function (n) { if (!(s.names || []).includes(n)) names.push([n, 1 - soft(lt / (o.travel * .3))]); else names = names.map(function (q) { return q[0] === n ? [n, 1] : q; }); });
    return { look: look, cam: cam, marks: marks, names: names, t: t, shot: i, local: clamp(lt / o.secs), clear: opt && opt.clear, small: opt && opt.small };
  }
  function hit(cv, cam, x, y) {
    if (!build()) return null; var ll = view(cv, cam).back(x, y), X = mx(ll[0]), Y = my(ll[1]), found = null, ks = Object.keys(EN);
    for (var i = 0; i < ks.length && !found; i++) { var ps = parts(ks[i]); for (var j = 0; j < ps.length; j++) { var o = ps[j]; if (X >= o.b[0] && X <= o.b[2] && Y >= o.b[1] && Y <= o.b[3] && test.isPointInPath(o.p, X, Y)) { found = ks[i]; break; } } }
    if (!found && (SETS[0].iles || []).some(function (o) { return X >= o.b[0] && X <= o.b[2] && Y >= o.b[1] && Y <= o.b[3] && test.isPointInPath(o.p, X, Y); })) return { key: null, name: 'this island', lon: ll[0], lat: ll[1], land: true };
    return { key: found, name: found ? EN[found] : null, lon: ll[0], lat: ll[1], land: !!found };
  }
  function outline(cv, cam, key) { /* svg path of a country in canvas pixels, for hover */
    var V = view(cv, cam), d = ''; (window.MAPGEO[key] ? [key].concat(WITH[key] || []) : []).forEach(function (n) { (window.MAPGEO[n] || []).forEach(function (a) { var x = 0, y = 0, lx = -1e9, ly = -1e9; for (var i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; var p = V.proj(mx(x / 100), my(y / 100)); if (i && Math.abs(p[0] - lx) + Math.abs(p[1] - ly) < 2.2) continue; lx = p[0]; ly = p[1]; d += (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); } d += 'Z'; }); }); return d;
  }
  function motion(a, b) { if (!a) return ''; if (b.marks.some(function (m) { return m.kind === 'line' && m.follow; })) return 'Follows route'; var z = b.cam.deg / a.cam.deg, d = Math.hypot(mx(b.cam.lon) - mx(a.cam.lon), my(b.cam.lat) - my(a.cam.lat)) / D / Math.max(a.cam.deg, b.cam.deg); return z < .72 ? 'Zooms in' : z > 1.4 ? 'Zooms out' : d > .02 ? 'Pans' : 'Stays'; }
  function fitPts(ps) { var b = [1e9, 1e9, -1e9, -1e9]; ps.forEach(function (q) { b = [Math.min(b[0], q[0]), Math.min(b[1], my(q[1])), Math.max(b[2], q[0]), Math.max(b[3], my(q[1]))]; }); var deg = Math.max(10, Math.min(150, Math.max((b[2] - b[0]) * 1.42, (b[3] - b[1]) / D * 16 / 9 * 1.5))); return { lon: (b[0] + b[2]) / 2, lat: ilat((b[1] + b[3]) / 2), deg: deg }; }
  function trace(cv, cam, m) { var V = view(cv, cam); return curve(m.pts).p.map(function (q) { return V.proj(q[0], q[1]); }); }
  window.MapCore = { icons: ICONS, motion: motion, fitPts: fitPts, trace: trace, render: render, frame: frame, plan: plan, total: total, hit: hit, outline: outline, fit: fit, center: center, looks: LOOKS, names: EN, relief: relief, tiltFor: tiltFor,
    project: function (cv, cam, lo, la) { return view(cv, cam).proj(mx(lo), my(la)); }, back: function (cv, cam, x, y) { return view(cv, cam).back(x, y); },
    whenReady: function (f) { waiting.push(f); return function () { waiting = waiting.filter(function (g) { return g !== f; }); }; },
    fonts: function () { return document.fonts ? Promise.all([document.fonts.load('600 20px Montserrat', 'EGYPT'), document.fonts.load('700 20px Montserrat', 'Suez')]).catch(function () {}) : Promise.resolve(); } };

  /* ---- sample maps ---- */
  function P(a) { return a; }
  var SEA = [[72.8, 18.9], [58, 13.8], [47, 12.1], [43.3, 12.6], [38.6, 20], [34.2, 27.2], [32.55, 29.9], [32.35, 31.6], [24, 34.1], [11.2, 37.7], [3, 37.6], [-5.6, 35.95], [-9.8, 37], [-10.2, 43.4], [-5.4, 48.9], [1.35, 50.95], [4, 52]];
  var SEAN = ['Mumbai', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'Rotterdam'];
  var RAIL = [[37.6, 55.75], [60.6, 56.8], [82.9, 55], [92.9, 56], [104.3, 52.3], [113.5, 52], [128, 50.6], [135, 48.5], [131.9, 43.1]];
  window.MAPS = {
    suez: { name: 'Suez shortcut', look: 'field', when: 'Today', shots: [
      { id: 1, name: 'Mumbai', secs: 1.5, cam: { lon: 63, lat: 15.5, deg: 58 }, names: ['inde'], marks: [] },
      { id: 2, name: 'Rotterdam', secs: 5, cam: { lon: 33, lat: 32, deg: 112 }, names: [], marks: [{ id: 21, kind: 'line', name: 'Route to Rotterdam', pts: SEA, names: SEAN, rider: 'ship', follow: true, when: 'moving' }] },
      { id: 3, name: 'Egypt', secs: 6.5, cam: { lon: 32.6, lat: 26.4, deg: 33 }, names: ['libye', 'arabiesaoudite', 'soudan'], marks: [{ id: 31, kind: 'hl', name: 'Highlight Egypt', keys: ['egypte'], when: 'after' }, { id: 32, kind: 'point', name: 'Circle: Suez Canal', style: 'circle', text: 'Suez Canal', lon: 32.5, lat: 30.55, rx: 42, ry: 54, when: 'after' }, { id: 33, kind: 'icon', name: 'Marker: Jeddah', icon: 'port', text: 'Jeddah', lon: 39.2, lat: 21.5, when: 'after' }] }] },
    train: { name: 'Moscow to Vladivostok', look: 'field', when: 'Yesterday', shots: [
      { id: 1, name: 'Moscow', secs: 1.5, cam: { lon: 44, lat: 55, deg: 46 }, names: ['ukraine'], marks: [] },
      { id: 2, name: 'Vladivostok', secs: 6.5, cam: { lon: 88, lat: 55.5, deg: 122 }, names: ['chine', 'mongolie', 'kazakhstan'], marks: [{ id: 21, kind: 'line', name: 'Route to Vladivostok', pts: RAIL, names: ['Moscow', 'Yekaterinburg', 'Novosibirsk', '', 'Irkutsk', '', '', '', 'Vladivostok'], above: true, rider: 'train', follow: true, when: 'moving' }] }] },
    line1494: { name: 'The 1494 line', look: 'news', when: '12 December', shots: [
      { id: 1, name: 'Spain and Portugal', secs: 4, cam: { lon: -2, lat: 40.5, deg: 26 }, names: ['france', 'maroc'], marks: [{ id: 11, kind: 'hl', name: 'Highlight Spain', keys: ['espagne'], when: 'after' }, { id: 12, kind: 'hl', name: 'Highlight Portugal', keys: ['portugal'], color: '#2A5E9E', when: 'after' }] },
      { id: 2, name: 'Atlantic', secs: 5, still: true, cam: { lon: -36, lat: 8, deg: 108 }, names: ['bresil'], marks: [{ id: 21, kind: 'line', name: 'Line', pts: (function (a) { a.straight = true; return a; })([[-46.6, 55], [-46.6, -38]]), when: 'after' }, { id: 22, kind: 'point', name: 'Label: 1494', style: 'label', text: '1494', lon: -46.6, lat: 24, when: 'after' }] }] },
    nile: { name: 'Countries of the Nile', look: 'night', when: '3 December', shots: [
      { id: 1, name: 'North Africa', secs: 2, cam: { lon: 26, lat: 18, deg: 92 }, names: ['algerie', 'tchad'], marks: [] },
      { id: 2, name: 'Along the Nile', secs: 5, cam: { lon: 35, lat: 17, deg: 58 }, names: ['arabiesaoudite', 'libye'], marks: [{ id: 21, kind: 'hl', name: 'Highlight 3 countries', keys: ['egypte', 'soudan', 'ethiopie'], when: 'after' }] }] }
  };
})();
