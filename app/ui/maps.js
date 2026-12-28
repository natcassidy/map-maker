/* What a map is made of, the three sentences on the first screen, and the examples. The format is written down in AGENTS.md. */
import { cityAt, country, nearLon } from './places.js';
const C = () => window.MapCore;

let last = 0;
/* ids only have to be different within one map; these stay different after saving and opening again too */
export const newId = () => (last = Math.max(last + 1, Date.now() * 8));
export const newMapId = () => 'map-' + new Date().toISOString().slice(0, 10) + '-' + Math.random().toString(36).slice(2, 10);
export const copyShots = (s) => s.map((x) => ({ ...x, cam: { ...x.cam }, marks: x.marks.map((m) => ({ ...m })) }));
export const alter = (shots, id, f) => shots.map((s) => (s.marks.some((m) => m.id === id) ? { ...s, marks: s.marks.map((m) => { if (m.id !== id) return m; const x = { ...m }; f(x); return x; }) } : s));
export const routeName = (m) => { const n = m.names || [], a = n[0], b = n[n.length - 1]; return b ? 'Route to ' + b : a ? 'Route from ' + a : 'Route'; };
export const hlName = (keys) => (keys.length > 1 ? 'Highlight ' + keys.length + (keys.every((k) => (C().places[k] || {}).state) ? ' states' : keys.some((k) => (C().places[k] || {}).state) ? ' places' : ' countries') : 'Highlight ' + (C().names[keys[0]] || ''));
export const STYLES = { label: 'Label', circle: 'Circle', arrow: 'Arrow' };

/* the shortest a shot can be and still look good */
export const shortest = (s, i) => { const f = s.marks.some((m) => m.follow); return Math.max(i ? 1.5 : .8, (i ? (f ? 2.4 : 1.5) : .2) + s.marks.reduce((a, m) => a + (m.when === 'moving' ? .3 : { hl: 1, line: 1.6, point: .8, icon: .6 }[m.kind]), 0) + (i ? .4 : 0)); };

const shot = (name, secs, cam, marks = []) => ({ id: newId(), name, secs, names: [], cam, marks }), wide = (cam, deg) => shot('Wide', 1.5, { ...cam, deg: Math.min(130, deg) });

export const empty = () => ({ name: 'New map', look: 'field', shots: [shot('First shot', 4, { lon: 30, lat: 30, deg: 120 })] });
/* "Zoom in on ..." */
export function zoomIn(p) {
  if (p.kind === 'city') return { name: p.name, look: 'field', shots: [wide({ lon: p.lon, lat: p.lat * .9 }, 80), shot(p.name, 5, { lon: p.lon + .6, lat: p.lat, deg: 13 }, [{ id: newId(), kind: 'point', name: 'Circle: ' + p.name, style: 'circle', text: p.name, lon: p.lon, lat: p.lat, rx: 52, ry: 44, when: 'after' }])] };
  const c = C().fit([p.key]); return { name: p.name, look: 'field', shots: [wide({ lon: c.lon * (p.kind === 'state' ? 1 : .9), lat: c.lat * .88 }, Math.max(24, c.deg * 3)), shot(p.name, 5.5, c, [{ id: newId(), kind: 'hl', name: 'Highlight ' + p.name, keys: [p.key], when: 'after' }])] };
}
/* "Go from ... to ... by ..." */
export function goFrom(a, b, by) {
  const rider = by === 'none' ? undefined : by; if (a.name === 'Moscow' && b.name === 'Vladivostok') { const m = EXAMPLES()[1], shots = copyShots(m.shots); shots[1].marks[0].rider = rider; return { name: m.name, look: 'field', shots: fresh(shots) }; }
  const pts = [[a.lon, a.lat], [nearLon(b.lon, a.lon), b.lat]], cam = C().fitPts(pts); cam.deg = Math.min(150, Math.max(cam.deg, 6)); /* the short way round the world */
  return { name: a.name + ' to ' + b.name, look: 'field', shots: [shot(a.name, 1.5, { lon: a.lon, lat: a.lat, deg: Math.max(6, cam.deg * .45) }), shot(b.name, 5.5, cam, [{ id: newId(), kind: 'line', name: 'Route to ' + b.name, pts, names: [a.name, b.name], rider, follow: true, when: 'moving' }])] };
}
/* "Light up ... and ..." */
export function lightUp(a, b) {
  const keys = a.key === b.key ? [a.key] : [a.key, b.key], c = C().fit(keys), hl = C().looks.field.hl, name = keys.map((k) => country(k).name).join(' and ');
  return { name, look: 'field', shots: [wide({ lon: c.lon, lat: c.lat }, c.deg * 2.2), shot(name, 5.5, c, keys.map((k, i) => ({ id: newId(), kind: 'hl', name: 'Highlight ' + country(k).name, keys: [k], color: hl[i ? 3 : 1], when: 'after' })))] };
}
export const fresh = (shots) => copyShots(shots).map((s) => ({ ...s, id: newId(), marks: s.marks.map((m) => ({ ...m, id: newId() })) }));

/* put into "My maps" the first time the app is opened */
const SEA = [[72.855, 19.019], [58, 13.8], [47, 12.1], [43.3, 12.6], [38.6, 20], [34.2, 27.2], [32.55, 29.9], [32.35, 31.6], [24, 34.1], [11.2, 37.7], [3, 37.6], [-5.6, 35.95], [-9.8, 37], [-10.2, 43.4], [-5.4, 48.9], [1.35, 50.95], [4.478, 51.93]];
const RAIL = [[37.614, 55.754], [60.6, 56.85], [82.96, 55.03], [92.9, 56], [104.25, 52.32], [113.5, 52], [128, 50.6], [135, 48.5], [131.9, 43.13]];
export const EXAMPLES = () => [
  { id: 'example-suez', example: true, name: 'Suez shortcut', look: 'field', shots: [
    { id: 1, name: 'Mumbai', secs: 1.5, cam: { lon: 63, lat: 15.5, deg: 58 }, names: ['IND'], marks: [] },
    { id: 2, name: 'Rotterdam', secs: 5, cam: { lon: 33, lat: 32, deg: 112 }, names: [], marks: [{ id: 21, kind: 'line', name: 'Route to Rotterdam', pts: SEA, names: SEA.map((_, i) => (i ? i === SEA.length - 1 ? 'Rotterdam' : '' : 'Mumbai')), rider: 'ship', follow: true, when: 'moving' }] },
    { id: 3, name: 'Egypt', secs: 6.5, cam: { lon: 32.6, lat: 26.4, deg: 33 }, names: ['LBY', 'SAU', 'SDN'], marks: [{ id: 31, kind: 'hl', name: 'Highlight Egypt', keys: ['EGY'], when: 'after' }, { id: 32, kind: 'point', name: 'Circle: Suez Canal', style: 'circle', text: 'Suez Canal', lon: 32.5, lat: 30.55, rx: 42, ry: 54, when: 'after' }, { id: 33, kind: 'icon', name: 'Marker: Jeddah', icon: 'port', text: 'Jeddah', lon: 39.2, lat: 21.5, when: 'after' }] }] },
  { id: 'example-train', example: true, name: 'Moscow to Vladivostok', look: 'field', shots: [
    { id: 1, name: 'Moscow', secs: 1.5, cam: { lon: 44, lat: 55, deg: 46 }, names: ['UKR'], marks: [] },
    { id: 2, name: 'Vladivostok', secs: 6.5, cam: { lon: 88, lat: 55.5, deg: 122 }, names: ['CHN', 'MNG', 'KAZ'], marks: [{ id: 21, kind: 'line', name: 'Route to Vladivostok', pts: RAIL, names: ['Moscow', 'Yekaterinburg', 'Novosibirsk', '', 'Irkutsk', '', '', '', 'Vladivostok'], rider: 'train', follow: true, when: 'moving' }] }] },
  { id: 'example-1494', example: true, name: 'The 1494 line', look: 'news', shots: [
    { id: 1, name: 'Spain and Portugal', secs: 4, cam: { lon: -2, lat: 40.5, deg: 26 }, names: ['FRA', 'MAR'], marks: [{ id: 11, kind: 'hl', name: 'Highlight Spain', keys: ['ESP'], when: 'after' }, { id: 12, kind: 'hl', name: 'Highlight Portugal', keys: ['PRT'], color: '#2A5E9E', when: 'after' }] },
    { id: 2, name: 'Atlantic', secs: 5, still: true, cam: { lon: -36, lat: 8, deg: 108 }, names: ['BRA'], marks: [{ id: 21, kind: 'line', name: 'Line', pts: [[-46.6, 55], [-46.6, -38]], straight: true, when: 'after' }, { id: 22, kind: 'point', name: 'Label: 1494', style: 'label', text: '1494', lon: -46.6, lat: 24, when: 'after' }] }] },
  { id: 'example-nile', example: true, name: 'Countries of the Nile', look: 'night', shots: [
    { id: 1, name: 'North Africa', secs: 2, cam: { lon: 26, lat: 18, deg: 92 }, names: ['DZA', 'TCD'], marks: [] },
    { id: 2, name: 'Along the Nile', secs: 5, cam: { lon: 35, lat: 17, deg: 58 }, names: ['SAU', 'LBY'], marks: [{ id: 21, kind: 'hl', name: 'Highlight 3 countries', keys: ['EGY', 'SDN', 'ETH'], when: 'after' }] }] },
];

/* "Just now", "Today", "Yesterday", "12 December" */
export function whenWords(iso, now = new Date()) {
  const d = new Date(iso); if (isNaN(d)) return ''; const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), ago = Math.round((day(now) - day(d)) / 864e5);
  if (now - d < 12e4 && now >= d) return 'Just now'; if (ago <= 0) return 'Today'; if (ago === 1) return 'Yesterday'; return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}

/* ---- Change place ---- */
/* the countries, states and cities a map is about, in the order someone would name them */
export function placesIn(map) {
  const out = [], add = (p) => { if (!out.some((q) => q.id === p.id)) out.push(p); }, all = map.shots.flatMap((s) => s.marks);
  all.forEach((m) => { if (m.kind === 'hl') m.keys.forEach((key) => { if (C().places[key]) add({ id: key, kind: 'land', key, name: C().names[key] }); }); });
  const town = (name, q) => { if (name && cityAt(name, q)) add({ id: 'city:' + name, kind: 'city', name, lon: q[0], lat: q[1] }); };
  all.forEach((m) => { if (m.kind === 'line') m.pts.forEach((q, i) => town((m.names || [])[i], q)); }); all.forEach((m) => { if (m.kind === 'point' || m.kind === 'icon') town(m.text, [m.lon, m.lat]); }); return out;
}

const D = Math.PI / 180, up = (lat) => Math.log(Math.tan(Math.PI / 4 + lat * D / 2)) / D, down = (y) => (2 * Math.atan(Math.exp(y * D)) - Math.PI / 2) / D, limit = (v, a, b) => Math.max(a, Math.min(b, v)); /* up and down: degrees of latitude to flat map units, and back */

/* `from`: one of placesIn(map). `to`: a place from places.js. The new map has the same shots, moves, lengths and colours.
   Answers { map, came }: came lists words that were moved along with the picture and are probably wrong now. */
export function swap(map, from, to) {
  const land = from.kind === 'land', here = (q) => cityAt(from.name, q), about = (m) => (m.kind === 'hl' ? land && m.keys.includes(from.key) : !land && (m.kind === 'line' ? m.pts.some((q, i) => m.names && m.names[i] === from.name && here(q)) : m.text === from.name && here([m.lon, m.lat])));
  const word = new RegExp('(?<![\\p{L}\\p{N}])' + from.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'gu'), said = (t) => (t ? String(t).replace(word, () => to.name) : t), came = [];

  const change = (m) => {
    if (!about(m)) return m;
    if (m.kind === 'hl') { const keys = [...new Set(m.keys.map((k) => (k === from.key ? to.key : k)))]; return { ...m, keys, name: hlName(keys) }; }
    if (m.kind !== 'line') return { ...m, lon: nearLon(to.lon, m.lon), lat: to.lat, text: to.name, name: said(m.name) };
    const names = m.pts.map((_, i) => (m.names || [])[i] || ''), z = m.pts.length - 1, fixed = (i) => i === 0 || i === z || !!names[i]; let pts = m.pts.map((q) => [q[0], up(q[1])]);
    m.pts.forEach((q, i) => {
      if (names[i] !== from.name || !here(q)) return; const old = pts[i], now = [nearLon(to.lon, pts[i ? i - 1 : 1][0]), up(to.lat)], was = pts.slice(); pts[i] = now; names[i] = to.name;
      [-1, 1].forEach((step) => { /* the bends up to the next named stop turn and stretch with it */
        let j = i + step; while (j > 0 && j < z && !fixed(j)) j += step; if (j < 0 || j > z) return; const p = was[j], a = [old[0] - p[0], old[1] - p[1]], b = [now[0] - p[0], now[1] - p[1]], n = a[0] * a[0] + a[1] * a[1]; if (!n) return; const c = (b[0] * a[0] + b[1] * a[1]) / n, s = (b[1] * a[0] - b[0] * a[1]) / n;
        for (let q2 = i + step; q2 !== j; q2 += step) { const v = [was[q2][0] - p[0], was[q2][1] - p[1]]; pts[q2] = [p[0] + v[0] * c - v[1] * s, limit(p[1] + v[0] * s + v[1] * c, -170, 170)]; }
      });
    });
    const x = { ...m, pts: pts.map((q) => [q[0], down(q[1])]), names }; return { ...x, name: routeName(x) };
  };

  /* what a shot is framed on: { x, y, wide } in degrees. wide is 0 for a single spot */
  const framing = (marks) => {
    const b = [1e9, 1e9, -1e9, -1e9], put = (x, y) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); };
    marks.forEach((m) => { if (m.kind === 'hl') m.keys.forEach((k) => { const p = C().places[k]; if (p) { put(p.box[0] / D, -p.box[1] / D); put(p.box[2] / D, -p.box[3] / D); } }); else if (m.kind === 'line') m.pts.forEach((q) => put(q[0], up(q[1]))); else put(m.lon, up(m.lat)); });
    const w = b[2] - b[0], h = b[3] - b[1]; const all = marks.length && marks.every((m) => m.kind === 'hl'); return { x: (b[0] + b[2]) / 2, y: all ? up(C().fit(marks.flatMap((m) => m.keys)).lat) : (b[1] + b[3]) / 2, most: all ? C().widest(w) : 150, wide: w + h ? C().wide(w, h) : 0 };
  };
  const inView = (cam, m) => { const k = 1 / cam.deg; return Math.abs(nearLon(m.lon, cam.lon) - cam.lon) * k < .48 && Math.abs(up(m.lat) - up(cam.lat)) * k < .27; };

  const shots = map.shots.map((s, i) => {
    let j = i; while (j < map.shots.length && !map.shots[j].marks.length) j++; if (j === map.shots.length) { j = i; while (j > 0 && !map.shots[j].marks.length) j--; } /* a shot with nothing in it belongs to the one it leads up to */
    const own = map.shots[j].marks, changed = own.some(about), names = [...new Set((s.names || []).map((k) => (land && k === from.key ? to.key : k)))], base = { ...s, name: changed ? said(s.name) : s.name, names }; if (!changed) return base;
    const key = own.filter((m) => about(m) || m.kind === 'hl' || m.kind === 'line'), a = framing(key), b = framing(key.map(change)), z = limit(a.wide && b.wide ? b.wide / a.wide * s.cam.deg : s.cam.deg, .35, Math.max(b.most, Math.min(150, s.cam.deg))) / s.cam.deg, go = (lon, lat) => [b.x + (nearLon(lon, a.x) - a.x) * z, limit(b.y + (up(lat) - a.y) * z, -170, 170)];
    const c = go(s.cam.lon, s.cam.lat), cam = { lon: c[0], lat: limit(down(c[1]), -62, 76), deg: s.cam.deg * z };
    return { ...base, cam, marks: s.marks.map((m) => {
      if (about(m)) return change(m); if (m.kind === 'hl' || m.kind === 'line' || inView(cam, m)) return m;
      const q = go(m.lon, m.lat); if (m.text) came.push(m.text); return { ...m, lon: q[0], lat: down(q[1]) }; /* out of sight now: it moves along, to be put right by hand */
    }) };
  });
  const name = said(map.name) !== map.name ? said(map.name) : map.name + ' (' + to.name + ')'; return { map: { name: name.slice(0, 80), look: map.look, shots: fresh(shots) }, came };
}
