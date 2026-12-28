/* Every place the app knows by name: countries, states and provinces, and cities. Searching them, and snapping to them. */
const C = () => window.MapCore;
export const FRAME = { width: 1280, height: 720 }; /* the map is always measured as if it were this many units across, whatever size it is on screen */

/* letters only, no accents: "Sao Paulo" finds São Paulo, "washington dc" finds Washington, D.C. */
export const plain = (t) => String(t).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[ıł]/g, (c) => ({ ı: 'i', ł: 'l' })[c]).replace(/[’'.,]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/* other names people type */
const ALSO = { USA: 'usa|us|america|united states of america', GBR: 'uk|britain|great britain|england|scotland|wales', NLD: 'holland', CZE: 'czech republic', MMR: 'burma', CIV: "cote d'ivoire", SWZ: 'swaziland', TLS: 'timor leste', CPV: 'cabo verde', COD: 'democratic republic of the congo|zaire|drc|congo kinshasa', COG: 'republic of the congo|congo brazzaville',
  ARE: 'uae|emirates', IRN: 'persia', THA: 'siam', LKA: 'ceylon', TUR: 'turkiye', MKD: 'macedonia', BIH: 'bosnia', VAT: 'holy see', PRK: 'dprk', KOR: 'korea', RUS: 'russian federation|soviet union|ussr', CHN: "people's republic of china|prc", TWN: 'formosa', GMB: 'gambia' };
const CITIES = { Mumbai: 'bombay', Kolkata: 'calcutta', Chennai: 'madras', Beijing: 'peking', 'Ho Chi Minh City': 'saigon', Istanbul: 'constantinople', Kyiv: 'kiev', Odesa: 'odessa', 'Saint Petersburg': 'leningrad|petrograd', Volgograd: 'stalingrad', Guangzhou: 'canton', Tallinn: 'reval', 'Washington, D.C.': 'washington dc', Yangon: 'rangoon', Jakarta: 'batavia', Izmir: 'smyrna', Gdansk: 'danzig', Lviv: 'lvov' };

let list = [], cities = [];

/* rows from engine/data/cities.json. Call again once the states are in. */
export function setPlaces(rows) {
  const P = C().places, seen = {}, add = (o, also) => { o.keys = [plain(o.name), ...String(also || '').split('|').map(plain)].filter(Boolean); return o; };
  const lands = Object.keys(P).filter((k) => !P[k].state).map((k) => add({ kind: 'country', key: k, name: P[k].name, where: 'Country', much: Math.max(5, 8.6 - .45 * (P[k].rank || 5)) }, ALSO[k]));
  const parts = Object.keys(P).filter((k) => P[k].state && P[k].name).map((k) => add({ kind: 'state', key: k, name: P[k].name, where: (P[k].kind || 'Region').split('|')[0] + ' in ' + ((P[P[k].of] || {}).name || ''), much: 5.8 }));
  rows.forEach((r) => { const id = plain(r[0]) + r[3]; seen[id] = (seen[id] || 0) + 1; });
  cities = rows.map((r) => { const land = (P[r[3]] || {}).name || '', twin = (r[3] === 'USA' || seen[plain(r[0]) + r[3]] > 1) && r[4] && !r[4].includes('?') && r[4] !== r[0];
    return add({ kind: 'city', name: r[0], lon: r[1], lat: r[2], where: r[7] ? 'Capital of ' + land : 'City in ' + (twin ? r[4] : land), much: Math.log10(Math.max(1000, r[5])), rank: r[6] - (r[7] ? 1.5 : 0) }, [r[8], CITIES[r[0]] && r[5] > 3e5 ? CITIES[r[0]] : ''].join('|')); });
  /* which city gets a dot when there is no room for both */
  cities.sort((a, b) => a.rank - b.rank || b.much - a.much); list = lands.concat(parts, cities);
}

/* best matches first. kinds: 'country state city' in any mix */
export function search(text, kinds = 'country state city', most = 7, starts = false) { /* starts: only names with a word that starts this way */
  const q = plain(text); if (!q) return []; const out = [];
  for (const p of list) {
    if (!kinds.includes(p.kind)) continue; let best = 9;
    for (let i = 0; i < p.keys.length; i++) { const k = p.keys[i], at = k.indexOf(q); if (at < 0) continue; const s = (k === q ? 0 : at === 0 ? 1.2 : k[at - 1] === ' ' ? 2.4 : q.length > 2 && !starts ? 3.6 : 9) + (i ? .3 : 0); if (s < best) best = s; }
    if (best > 8) continue; const score = best - .35 * p.much; if (out.length === most && score >= out[most - 1][0]) continue; /* only the best few are kept in order: sorting thousands is what makes a search slow */
    let i = out.length; while (i && (out[i - 1][0] > score || (out[i - 1][0] === score && out[i - 1][1].name > p.name))) i--; out.splice(i, 0, [score, p]); if (out.length > most) out.pop();
  }
  return out.map((x) => x[1]);
}

/* the place someone means when they have typed a whole name. `sure`: only when it can mean nothing else and no longer name starts the same way */
export function named(text, kinds, sure) {
  const q = plain(text); if (!q) return null; const hit = search(text, kinds, 40), same = hit.filter((p) => p.keys.includes(q)); if (!same.length) return null;
  if (sure && (same.length > 1 || hit.some((p) => p !== same[0] && p.keys.some((k) => k.startsWith(q))))) return null; return same[0];
}
export const country = (key) => list.find((p) => p.key === key);
export const city = (name) => cities.find((c) => c.name === name);

/* is this the name of the city that is right there? */
export const cityAt = (name, q) => cities.some((c) => c.name === name && Math.abs(c.lat - q[1]) < .01 && Math.abs(nearLon(c.lon, q[0]) - q[0]) < .01);

/* the copy of a longitude nearest to where the camera is: the world repeats past the date line */
export const nearLon = (lon, to) => lon + 360 * Math.round((to - lon) / 360);

const APART = 54, MOST = 46;
/* The cities that show as dots: the best known ones, never closer together than the reach of a click, so the dot you click is always the city you get. Zoom in and more appear. */
let last = {};
export function dots(cam) {
  const id = [cam.lon, cam.lat, cam.deg, cam.tilt, cities.length].join(); if (last.id === id) return last.dots; const out = [], reach = cam.deg * .75, tall = cam.deg * .6;
  for (const c of cities) {
    const lon = nearLon(c.lon, cam.lon); if (Math.abs(lon - cam.lon) > reach || Math.abs(c.lat - cam.lat) > tall) continue;
    const p = C().project(FRAME, cam, lon, c.lat); if (p[0] < 10 || p[0] > 1270 || p[1] < 10 || p[1] > 710) continue;
    if (out.some((d) => Math.abs(d.x - p[0]) < APART && Math.abs(d.y - p[1]) < APART && Math.hypot(d.x - p[0], d.y - p[1]) < APART)) continue;
    out.push({ x: p[0], y: p[1], lon, lat: c.lat, name: c.name }); if (out.length >= MOST) break;
  }
  last = { id, dots: out }; return out;
}
export function near(cam, p, r = 18) { let b = null, bd = r; dots(cam).forEach((d) => { const z = Math.hypot(d.x - p[0], d.y - p[1]); if (z < bd) { bd = z; b = d; } }); return b; }
