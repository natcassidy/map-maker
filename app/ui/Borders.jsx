/* Land that more than one country claims. Which pieces can change hands is in the map data; here is what to say about them, and where the maker chooses.
   Without a choice the map shows who holds the land today. The words must stay short, plain and fair to both sides. */
const C = () => window.MapCore, D = Math.PI / 180;

/* name, what to know, and the choices: '' is who holds it today */
const CLAIMS = {
  crimea: ['Crimea', 'Russia has controlled it since 2014. Most countries count it as part of Ukraine.', { '': 'Part of Russia', UKR: 'Part of Ukraine' }],
  kashmir: ['Kashmir', 'India, Pakistan and China each hold a part. India and Pakistan both claim more than they hold.', { '': 'As it is today', IND: 'As India claims it', PAK: 'As Pakistan claims it' }],
  taiwan: ['Taiwan', 'It governs itself. China claims it.', { '': 'Separate', CHN: 'Part of China' }],
  sahara: ['Western Sahara', 'Morocco holds most of it. An independence movement holds the rest.', { '': 'As it is today', ESH: 'Separate', MAR: 'Part of Morocco' }],
  golan: ['Golan Heights', 'Israel has held it since 1967. Most countries count it as part of Syria.', { '': 'Part of Israel', SYR: 'Part of Syria' }],
  kosovo: ['Kosovo', 'It declared independence in 2008. Many countries recognise it. Serbia and many others do not.', { '': 'Separate', SRB: 'Part of Serbia' }],
  cyprus: ['Northern Cyprus', 'Turkey is the only country that recognises it.', { '': 'Separate', CYP: 'Part of Cyprus' }],
  somaliland: ['Somaliland', 'It has run itself since 1991. Few countries recognise it.', { '': 'Separate', SOM: 'Part of Somalia' }],
  arunachal: ['Arunachal Pradesh', 'India runs it as a state. China claims most of it.', { '': 'Part of India', CHN: 'Part of China' }],
  halaib: ['Halaib Triangle', 'Egypt runs it. Sudan claims it.', { '': 'Part of Egypt', SDN: 'Part of Sudan' }],
  kurils: ['Southern Kuril Islands', 'Russia has held them since 1945. Japan claims them.', { '': 'Part of Russia', JPN: 'Part of Japan' }],
};
/* no choice here, but good to know before the comments come in: the countries it is about, a box, a name, and how the map shows it */
const NOTES = [
  [['UKR', 'RUS'], [33, 46, 40, 50], 'Eastern Ukraine', 'Russian forces hold parts of it. The map shows all of it as Ukraine.'],
  [['ISR', 'PSE'], [34.2, 31.2, 35.6, 32.6], 'West Bank and Gaza', 'The map shows them as Palestine, and East Jerusalem as Israel. Most countries count East Jerusalem as occupied.'],
  [['GEO'], [40, 42, 44.9, 43.6], 'Abkhazia and South Ossetia', 'They run themselves, with Russian support. The map shows them as Georgia.'],
  [['MDA'], [28.8, 46.6, 29.9, 48], 'Transnistria', 'It runs itself. The map shows it as Moldova.'],
  [['GUY', 'VEN'], [-61.4, 1.2, -57.5, 8.5], 'Essequibo', 'Venezuela claims it. The map shows it as Guyana, which runs it.'],
  [['IRN', 'ARE'], [54.9, 25.8, 55.5, 26.4], 'Abu Musa and the Tunb islands', 'Iran holds these small islands. The United Arab Emirates claim them.'],
  [['ARG', 'FLK'], [-61.4, -52.5, -57.7, -51], 'Falkland Islands', 'The United Kingdom runs them. Argentina claims them.'],
];

const up = (lat) => -Math.log(Math.tan(Math.PI / 4 + lat * D / 2)), units = (b) => [b[0] * D, up(b[3]), b[2] * D, up(b[1])];
/* how big a box is in a shot, along its longer side, on a 1280 x 720 frame. 0 when it is outside */
function size(shot, b) {
  const k = 1280 / (shot.cam.deg * D), y = up(shot.cam.lat); let x = (b[0] + b[2]) / 2 - shot.cam.lon * D; x -= 2 * Math.PI * Math.round(x / 2 / Math.PI);
  const w = (b[2] - b[0]) * k, h = (b[3] - b[1]) * k; return Math.abs(x) * k < 640 + w * .3 && Math.abs((b[1] + b[3]) / 2 - y) * k < 360 + h * .3 ? Math.max(w, h) : 0;
}
/* what is disputed in these shots. `keys`: only what is about these countries. Lit countries come first */
export function disputed(shots, borders, keys) {
  const lit = keys || shots.flatMap((s) => s.marks.flatMap((m) => (m.kind === 'hl' ? m.keys : []))), out = [], most = (boxes) => Math.max(...shots.map((s) => Math.max(...boxes.map((b) => size(s, b)))));
  C().disputes(keys, borders).forEach((d) => { if (!CLAIMS[d.id]) return; const about = d.lands.some((k) => lit.includes(k)), big = most(d.pieces.map(C().reach)); if (big < (about ? 7 : 45)) return; const [name, words, ways] = CLAIMS[d.id]; out.push({ id: d.id, name, words, ways, now: d.now, about, big }); });
  NOTES.forEach(([lands, b, name, words]) => { if (!lands.some((k) => lit.includes(k))) return; const big = most([units(b)]); if (big >= 12) out.push({ id: name, name, words, about: true, big }); });
  return out.sort((a, b) => b.about - a.about || !a.ways - !b.ways || b.big - a.big);
}

const Ways = ({ ed, d }) => <select aria-label={'Show ' + d.name + ' as'} value={d.now} onChange={(e) => ed.setBorder(d.id, e.target.value)}>{['', ...Object.keys(d.ways).filter(Boolean)].map((w) => <option key={w} value={w}>{d.ways[w]}</option>)}</select>;

/* beside a highlighted country, with what to know about it */
export function Claims({ ed, keys }) {
  const S = ed.state, own = ed.own(), list = disputed(S.shots.slice(Math.max(0, own)), S.borders, keys); if (!list.length) return null;
  return (<div className="claims" role="group" aria-label="Disputed borders"><span className="head">Disputed {list.length > 1 ? 'borders' : 'border'}</span>
    {list.map((d) => <div className="claim" key={d.id}><b>{d.name}</b><p className="note">{d.words}</p>{d.ways && <Ways ed={ed} d={d} />}</div>)}</div>);
}
/* before a video is made: everything in the whole map, as short as it can be, so that the button stays in sight */
export function AllClaims({ ed }) {
  const S = ed.state, list = disputed(S.shots, S.borders), main = list.filter((d) => d.about), more = list.filter((d) => !d.about); if (!list.length) return null;
  const rows = (l) => l.map((d) => (d.ways ? <label className="way" title={d.words} key={d.id}><span>{d.name}</span><Ways ed={ed} d={d} /></label> : <p className="note" key={d.id}>{d.name}: {d.words}</p>));
  return (<div className="claims" role="group" aria-label="Disputed borders">
    {main.length > 0 && <><span className="head">Disputed borders in this map</span>{rows(main)}</>}
    {more.length > 0 && <details><summary>{main.length ? 'Also in view' : 'Disputed borders in view'}: {more.length}</summary>{rows(more)}</details>}</div>);
}
