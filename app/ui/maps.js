/* What a map is made of, the three sentences on the first screen, and the examples. The format is written down in AGENTS.md. */
import { cityAt, country, frameOf, named, nearLon } from './places.js';
const C = () => window.MapCore;

let last = 0;
/* ids only have to be different within one map; these stay different after saving and opening again too */
export const newId = () => (last = Math.max(last + 1, Date.now() * 8));
export const newMapId = () => 'map-' + new Date().toISOString().slice(0, 10) + '-' + Math.random().toString(36).slice(2, 10);
export const copyShots = (s) => s.map((x) => ({ ...x, cam: { ...x.cam }, marks: x.marks.map((m) => ({ ...m })) }));
export const alter = (shots, id, f) => shots.map((s) => (s.marks.some((m) => m.id === id) ? { ...s, marks: s.marks.map((m) => { if (m.id !== id) return m; const x = { ...m }; f(x); return x; }) } : s));
export const routeName = (m) => { if (m.link) return m.names && m.names[m.pts.length - 1] ? 'Line to ' + m.names[m.pts.length - 1] : 'Line to a place'; const n = m.names || [], a = n[0], b = n[n.length - 1]; return b ? 'Route to ' + b : a ? 'Route from ' + a : 'Route'; };
/* The views the maker set at stops of a route: one place for each point, empty where the app chooses. Never changed in place, because Undo keeps the old one */
export const viewsOf = (m) => m.pts.map((_, i) => (m.views || [])[i] || null);
export const setViews = (m, v) => { if (v.some(Boolean)) m.views = v; else delete m.views; };
export const carryView = (m, i, from, to) => { if (m.views && m.views[i]) setViews(m, viewsOf(m).map((v, j) => (j === i ? { ...v, lon: v.lon + to[0] - from[0], lat: Math.max(-62, Math.min(76, v.lat + to[1] - from[1])) } : v))); }; /* a stop that moves takes its view along */
export const hlName = (keys) => (keys.length > 1 ? 'Highlight ' + keys.length + (keys.every((k) => (C().places[k] || {}).state) ? ' states' : keys.some((k) => (C().places[k] || {}).state) ? ' places' : ' countries') : 'Highlight ' + (C().names[keys[0]] || ''));
/* The colours the maker chose outside the look's own five, as they stand in the map: the last five, newest last */
export const ownColours = (shots, looks) => { const plain = new Set(Object.values(looks).flatMap((K) => [...K.hl, K.line, K.pen, K.text])), out = [], put = (c) => { if (c && !plain.has(c)) { const i = out.indexOf(c); if (i >= 0) out.splice(i, 1); out.push(c); } }; shots.forEach((s) => s.marks.forEach((m) => { put(m.color); (m.then || []).forEach((z) => put(z.color)); })); return out.slice(-5); };
/* Is the country this state or province belongs to lit up already, in this shot or one before it? */
export const litAround = (shots, i, key) => { const of = (C().places[key] || {}).of; return !!of && shots.slice(0, i + 1).some((s) => s.marks.some((m) => m.kind === 'hl' && m.keys.includes(of) && !(typeof m.until === 'number' && i >= m.until))); };
export const STYLES = { label: 'Label', circle: 'Circle', arrow: 'Arrow' };

/* ---- time ---- */
/* `at`: the maker typed when this appears. Kept in seconds from the start of its shot, shown as seconds of the clip */
export const timed = (m) => typeof m.at === 'number' && !m.follow;
export const clock = (t) => { const x = Math.round(t * 100) / 100; return Math.abs(x * 10 - Math.round(x * 10)) < 1e-6 ? x.toFixed(1) : x.toFixed(2); };
/* ---- what a thing does after it has appeared: `then`, a list of steps with one time each. The list is replaced and never changed in place, or Undo would lose it ---- */
export const LASTS = { move: 1.2, color: .6, pulse: 1.6, away: .5 }; /* as in the engine */
export const lasts = (m, z) => (z.do === 'away' && m.kind === 'area' && m.how === 'grow' ? 1.2 : LASTS[z.do]); /* that one shrinks back */
export const areaName = (m) => (m.text ? 'Area: ' + m.text : 'Area');
export const DOES = { move: 'moves', color: 'changes colour', pulse: 'pulses', away: 'goes away' };
const stepsIn = (all, shot) => all.flatMap((s) => s.marks).flatMap((m) => (m.then || []).filter((z) => z.shot === shot.id));
/* does anything in this shot have a time that must not shift? */
export const pinned = (all, i) => all[i].marks.some(timed) || stepsIn(all, all[i]).length > 0;
/* what to call a thing in a sentence */
export const called = (m) => (m.kind === 'hl' ? (m.keys.length > 1 ? hlName(m.keys).replace('Highlight ', '') : C().names[m.keys[0]] || 'Highlight') : m.text || String(m.name || '').replace(/^[A-Z][a-z]+: /, ''));
/* After any change: steps of a shot that is gone go too, and so does a line whose marker is gone. Changes the shots it is given */
export function tidy(shots) {
  shots.forEach((s, i) => { if (s.stay === undefined) return; const o = shots[i - 1]; if (!o || o.id !== s.stay || s.cut || (o.angle || '') !== (s.angle || '') || !o.still !== !s.still) { delete s.stay; return; } const c = C().ends(shots, i - 1); if (Math.abs(c.deg - s.cam.deg) + Math.abs(c.lon - s.cam.lon) + Math.abs(c.lat - s.cam.lat) > 1e-9) s.cam = c; }); /* "Stay here": it begins exactly where the shot before it ends */
  const ids = new Set(shots.map((s) => s.id)), marks = shots.flatMap((s) => s.marks), by = new Map(marks.map((m) => [m.id, m]));
  shots.forEach((s) => { if (s.marks.some((m) => m.link && !by.has(m.link))) s.marks = s.marks.filter((m) => !m.link || by.has(m.link)); s.marks.forEach((m) => {
    if (m.then) { const left = m.then.filter((z) => ids.has(z.shot)); if (!left.length) delete m.then; else if (left.length < m.then.length) m.then = left; }
    if (m.src !== undefined && !by.has(m.src)) { delete m.src; delete m.how; }
    if (m.link) { const o = by.get(m.link), x = nearLon(o.lon, m.pts[1][0]); if (m.pts[0][0] !== x || m.pts[0][1] !== o.lat) m.pts = [[x, o.lat], ...m.pts.slice(1)]; }
  }); }); return shots;
}
export const seconds = (text) => Math.round(parseFloat(String(text).replace(',', '.')) * 100) / 100;

/* the shortest a shot can be and still look good */
export const shortest = (s, i, all) => {
  const lead = i && !s.stay && !(s.cut && !s.marks.some((m) => m.follow)) ? (s.marks.some((m) => m.follow) ? 2.4 + s.marks.reduce((a, m) => a + (m.follow && m.views ? m.views.filter(Boolean).length : 0), 0) : 1.5) : .2, tail = i ? .4 : 0; let t = lead, most = Math.max(i ? 1.5 : .8, lead + tail);
  s.marks.forEach((m) => { if (timed(m)) { most = Math.max(most, m.at + .5); t = Math.max(lead, m.at + .5); } else { t += m.when === 'moving' ? .3 : { hl: 1, line: 1.6, point: .8, icon: .6, area: 1 }[m.kind]; most = Math.max(most, t + tail); } }); if (all) stepsIn(all, s).forEach((z) => { most = Math.max(most, z.at + LASTS[z.do] + .1); }); return Math.round(most * 100) / 100;
};
/* Gives the shots new lengths. A thing with a typed time stays at that moment of the clip, as long as its shot is still on then; if not, it moves along with its shot. Changes the shots it is given */
export function relength(shots, secs) {
  let was = 0, now = 0; const by = {}; shots.forEach((s, i) => { const d = was - now, n = secs[i]; by[s.id] = { d, n }; was += s.secs; now += n; s.secs = n; if (Math.abs(d) > 1e-6) s.marks.forEach((m) => { if (!timed(m)) return; const at = Math.round((m.at + d) * 100) / 100; if (at >= 0 && at <= n - .3) m.at = at; }); });
  shots.forEach((s) => s.marks.forEach((m) => { if (m.then) m.then = m.then.map((z) => { const b = by[z.shot], at = b && Math.round((z.at + b.d) * 100) / 100; return b && Math.abs(b.d) > 1e-6 && at >= 0 && at <= b.n - .1 ? { ...z, at } : z; }); })); /* steps too */
}
/* New lengths that add up to v seconds: { secs }, or { words, use } if that cannot be done.
   Shots before the last typed time stay as they are, or that time would be wrong. So do shots whose length was typed, if the others can take it. The rest share: longer, all stretch alike; shorter, it comes out of what each can spare. */
export function share(shots, v, longest, min = shots.map(shortest)) { /* min: the shortest each shot can be. The quotes app has its own idea of that */
  const sum = (a) => a.reduce((p, q) => p + q, 0), from = shots.reduce((a, s, i) => (pinned(shots, i) ? i : a), -1), all = shots.map((_, i) => i >= from), some = all.map((f, i) => f && shots[i].set !== 'shot');
  const kept = (who) => sum(shots.map((s, i) => (who[i] ? 0 : s.secs))), least = (who) => kept(who) + sum(min.filter((_, i) => who[i])), low = Math.ceil(least(all) * 10 - 1e-6) / 10;
  if (v < low) return { words: (from < 0 ? 'Shortest that looks good: ' : 'Shortest that keeps your times: ') + low.toFixed(1), use: low }; if (v > longest) return { words: 'Longest it can be: ' + longest, use: longest };
  const who = some.includes(true) && v >= least(some) ? some : all, want = v - kept(who), mine = shots.map((s, i) => (who[i] ? s.secs : 0)), now = sum(mine), spare = shots.map((s, i) => (who[i] ? Math.max(0, s.secs - min[i]) : 0)), room = sum(spare), need = sum(min.filter((_, i) => who[i])), last = who.lastIndexOf(true); let left = Math.round(v * 10) - sum(shots.map((s, i) => (who[i] ? 0 : Math.round(s.secs * 10))));
  return { secs: shots.map((s, i) => { if (!who[i]) return s.secs; const n = i === last ? left : Math.round((want >= now || !room ? s.secs * want / now : min[i] + spare[i] * Math.max(0, want - need) / room) * 10); left -= n; return n / 10; }) };
}
/* "Goes away when shot n starts" is kept as a number. After shots were added, moved or deleted it has to follow the same shot; if that one is gone, the one that came after it.
   ids: the shots as they were, in order. Changes the shots it is given */
export function followShots(ids, shots) {
  shots.forEach((s, i) => s.marks.forEach((m) => {
    if (typeof m.until !== 'number') return; let to = -1; for (let j = m.until; j < ids.length && to < 0; j++) to = shots.findIndex((x) => x.id === ids[j]);
    if (to >= 0 && to <= i) to = i + 1; if (to < 0 || to >= shots.length) delete m.until; else m.until = to;
  }));
}

const shot = (name, secs, cam, marks = []) => ({ id: newId(), name, secs, names: 'auto', cam, marks }), wide = (cam, deg) => shot('Wide', 1.5, { ...cam, deg: Math.min(130, deg) });

const LOOK = 'doc'; /* the look of every new map */
export const empty = () => ({ name: 'New map', look: LOOK, shots: [shot('First shot', 4, { lon: 30, lat: 30, deg: 120 })] });
/* "Zoom in on ..." */
export function zoomIn(p) {
  if (p.kind === 'city') return { name: p.name, look: LOOK, shots: [wide({ lon: p.lon, lat: p.lat * .9 }, 80), shot(p.name, 5, { lon: p.lon + .6, lat: p.lat, deg: 13 }, [{ id: newId(), kind: 'point', name: 'Circle: ' + p.name, style: 'circle', text: p.name, lon: p.lon, lat: p.lat, rx: 52, ry: 44, when: 'after' }])] };
  if (p.kind === 'nature') { /* a small place gets a circle round it, a big one just its name */
    const f = frameOf(p), small = f.deg < 9, cam = { ...f, deg: small ? Math.max(f.deg, 6) : f.deg }, mark = small ? { name: 'Circle: ' + p.name, style: 'circle', rx: 52, ry: 44 } : { name: 'Label: ' + p.name, style: 'label' };
    return { name: p.name, look: LOOK, shots: [wide({ lon: cam.lon, lat: cam.lat * .9 }, Math.max(small ? 60 : 24, cam.deg * 2.6)), shot(p.name, 5, cam, [{ id: newId(), kind: 'point', text: p.name, lon: p.lon, lat: p.lat, when: 'after', ...mark }])] };
  }
  const c = C().fit([p.key]); return { name: p.name, look: LOOK, shots: [wide({ lon: c.lon * (p.kind === 'state' ? 1 : .9), lat: c.lat * .88 }, Math.max(24, c.deg * 3)), shot(p.name, 5.5, c, [{ id: newId(), kind: 'hl', name: 'Highlight ' + p.name, keys: [p.key], when: 'after' }])] };
}
/* "Go from ... to ... by ..." */
export function goFrom(a, b, by) {
  const rider = by === 'none' ? undefined : by; if (a.name === 'Moscow' && b.name === 'Vladivostok') { const m = EXAMPLES()[1], shots = copyShots(m.shots); shots[1].marks[0].rider = rider; return { name: m.name, look: LOOK, shots: fresh(shots) }; }
  const pts = [[a.lon, a.lat], [nearLon(b.lon, a.lon), b.lat]], cam = C().fitPts(pts); cam.deg = Math.min(150, Math.max(cam.deg, 6)); /* the short way round the world */
  return { name: a.name + ' to ' + b.name, look: LOOK, shots: [shot(a.name, 1.5, { lon: a.lon, lat: a.lat, deg: Math.max(6, cam.deg * .45) }), shot(b.name, 5.5, cam, [{ id: newId(), kind: 'line', name: 'Route to ' + b.name, pts, names: [a.name, b.name], rider, follow: true, when: 'moving' }])] };
}
/* "Light up ... and ..." */
export function lightUp(a, b) {
  const keys = a.key === b.key ? [a.key] : [a.key, b.key], c = C().fit(keys), hl = C().looks[LOOK].hl, name = keys.map((k) => country(k).name).join(' and ');
  return { name, look: LOOK, shots: [wide({ lon: c.lon, lat: c.lat }, c.deg * 2.2), shot(name, 5.5, c, keys.map((k, i) => ({ id: newId(), kind: 'hl', name: 'Highlight ' + country(k).name, keys: [k], color: hl[i ? 3 : 1], when: 'after' })))] };
}
/* "... claims ...": the country lights up, its flag lands on it, a line goes from the flag to the place, and the camera moves in on it. `img` is the flag */
export function claims(a, p, img) {
  const isles = p.kind === 'state' && named(p.name, 'nature'); if (isles && isles.what === 'Island group') p = isles; /* a few specks are found more easily by their name than by their colour */
  const C0 = C(), K = C0.looks[LOOK], home = C0.center(a.key), c = C0.fit([a.key]), land = p.kind === 'country' || p.kind === 'state' ? p.key : null, spot = land ? C0.center(land) : [p.lon, p.lat], lon = nearLon(spot[0], home[0]), lat = spot[1], near = land ? C0.fit([land]) : p.kind === 'city' ? { lon, lat, deg: 13 } : frameOf(p), flag = newId(), red = K.hl[0];
  const both = C0.fitPts([home, [lon, lat]]), w = Math.abs(lon - home[0]); both.deg = Math.min(150, Math.max(both.deg * 1.12, near.deg * 1.5, w * 1.5)); near.deg = Math.max(near.deg * 1.3, land ? 6 : 22); /* with the coasts round it, or nobody knows where it is */ near.lon = nearLon(near.lon, lon);
  const marks = [{ id: newId(), kind: 'hl', name: 'Highlight ' + a.name, keys: [a.key], noname: true, color: red, when: 'after' }, { id: flag, kind: 'icon', name: 'Marker: ' + a.name, icon: 'flag', ...(img ? { img } : {}), shape: 'octagon', text: a.name, lon: home[0], lat: home[1], size: 1.25, when: 'after' }];
  const link = { id: newId(), kind: 'line', name: 'Line to ' + p.name, link: flag, elbow: true, pts: [home, [lon, lat]], names: ['', land ? '' : p.name], color: K.text, when: 'after' }, aim = land ? [{ id: newId(), kind: 'hl', name: 'Highlight ' + p.name, keys: [land], color: K.hl[4], when: 'after' }] : [];
  const shots = [shot(a.name, 3, { ...c, deg: Math.min(150, c.deg * 1.25) }, marks), shot('The claim', 4.5, both, [link, ...aim])]; shots.forEach((s) => { s.names = []; s.seas = true; });
  if (near.deg < both.deg * .6) shots.push({ ...shot(p.name, 4, near), names: 'auto', seas: true }); return { name: a.name + ' claims ' + p.name, look: LOOK, shots };
}
/* "Spread from ... to ...": the first lights up, then the others, the nearest first, a third of a second apart, all in one colour */
export function spread(from, to) {
  const C0 = C(), color = C0.looks[LOOK].hl[0], at = (k) => C0.center(k), far = (k) => { const a = at(from.key), b = at(k), x = nearLon(b[0], a[0]) - a[0]; return Math.hypot(x * Math.cos((a[1] + b[1]) / 2 * Math.PI / 180), b[1] - a[1]); };
  const list = [...new Set(to.map((p) => p.key))].filter((k) => k !== from.key).sort((a, b) => far(a) - far(b)), all = C0.fit([from.key, ...list]), boxes = [from.key, ...list].map((k) => C0.places[k].box), one = C0.fit([from.key]), hl = (k, more) => ({ id: newId(), kind: 'hl', name: 'Highlight ' + country(k).name, keys: [k], noname: true, color, when: 'after', ...more });
  all.lon = (Math.min(...boxes.map((b) => b[0])) + Math.max(...boxes.map((b) => b[2]))) / 2 * 180 / Math.PI; /* no names, so no room for them on the right */
  const first = shot(from.name, 2.5, { ...one, deg: Math.min(150, one.deg * 1.4) }, [hl(from.key)]), next = shot('Spreading', 5.5, all, list.map((k, i) => hl(k, { at: Math.round((1.6 + i / 3) * 10) / 10 }))); [first, next].forEach((s) => { s.names = []; s.seas = true; });
  return { name: 'Spread from ' + from.name, look: LOOK, shots: [first, next] };
}
/* a copy with ids of its own. Whatever points at a shot or at another thing points at the copy of it */
export const fresh = (shots) => {
  const to = new Map(); shots.forEach((s) => { to.set('s' + s.id, newId()); s.marks.forEach((m) => to.set('m' + m.id, newId())); });
  return copyShots(shots).map((s) => ({ ...s, id: to.get('s' + s.id), ...(s.stay !== undefined ? { stay: to.get('s' + s.stay) } : {}), marks: s.marks.map((m) => ({ ...m, id: to.get('m' + m.id), ...(m.link ? { link: to.get('m' + m.link) } : {}), ...(m.src ? { src: to.get('m' + m.src) } : {}), ...(m.then ? { then: m.then.map((z) => ({ ...z, id: newId(), shot: to.get('s' + z.shot) })) } : {}) })) }));
};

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
    const x = { ...m, pts: pts.map((q) => [q[0], down(q[1])]), names }; m.pts.forEach((q, i) => carryView(x, i, q, x.pts[i])); return { ...x, name: routeName(x) };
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
    const own = map.shots[j].marks, changed = own.some(about), names = Array.isArray(s.names) ? [...new Set(s.names.map((k) => (land && k === from.key ? to.key : k)))] : s.names, base = { ...s, name: changed ? said(s.name) : s.name, names }; if (!changed) return base;
    const key = own.filter((m) => about(m) || m.kind === 'hl' || m.kind === 'line'), a = framing(key), b = framing(key.map(change)), z = limit(a.wide && b.wide ? b.wide / a.wide * s.cam.deg : s.cam.deg, .35, Math.max(b.most, Math.min(150, s.cam.deg))) / s.cam.deg, go = (lon, lat) => [b.x + (nearLon(lon, a.x) - a.x) * z, limit(b.y + (up(lat) - a.y) * z, -170, 170)];
    const c = go(s.cam.lon, s.cam.lat), cam = { lon: c[0], lat: limit(down(c[1]), -62, 76), deg: s.cam.deg * z };
    return { ...base, cam, marks: s.marks.map((m) => {
      if (m.then && m.then.some((z) => z.do === 'move')) m = { ...m, then: m.then.map((z) => { if (z.do !== 'move') return z; const p = go(z.lon, z.lat); return { ...z, lon: p[0], lat: down(p[1]) }; }) }; /* where it goes moves along with the picture */
      if (about(m)) return change(m); if (m.link || m.kind === 'area') { const at = (p) => { const n = go(p[0], p[1]); return [n[0], down(n[1])]; }; if (m.text) came.push(m.text); return { ...m, pts: m.pts.map(at), ...(Array.isArray(m.from) ? { from: at(m.from) } : {}) }; } if (m.kind === 'hl' || m.kind === 'line' || inView(cam, m)) return m;
      const q = go(m.lon, m.lat); if (m.text) came.push(m.text); return { ...m, lon: q[0], lat: down(q[1]) }; /* out of sight now: it moves along, to be put right by hand */
    }) };
  });
  const name = said(map.name) !== map.name ? said(map.name) : map.name + ' (' + to.name + ')'; return { map: { name: name.slice(0, 80), look: map.look, borders: map.borders, shots: tidy(fresh(shots)) }, came };
}
