/* One open map. This class holds what the maker is doing and changes the map; the pieces of the screen are in Bar, Stage, Panel and Shots. */
import { Component } from 'react';
import { FRAME, cityAt, dots, frameOf, inBox, near, nearLon, seaAt } from './places.js';
import { alter, areaName, called, carryView, clock, copyShots, DOES, followShots, hlName, lasts, LASTS, litAround, newId, pinned, relength, routeName, seconds, setViews, share, shortest, STYLES, tidy, timed, viewsOf } from './maps.js';
import { picture, hold } from './pictures.js';
import { Bar } from './Bar.jsx';
import { Stage, Tools } from './Stage.jsx';
import { Panel } from './Panel.jsx';
import { Shots } from './Shots.jsx';
import { Guide } from './Guide.jsx';

const LONGEST = 120, UNDO = 60, CLOSEST = .35, WIDEST = 150;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const within = (v, a, b) => Math.max(a, Math.min(b, v));

export class Editor extends Component {
  constructor(props) {
    super(props); const m = props.map, sel = m.shots.length - 1;
    this.C = window.MapCore; this.C.use(m.borders); this.refs_ = {}; this.made = {};
    this.state = {
      name: m.name, look: m.look, borders: m.borders, shots: copyShots(m.shots), sel, /* borders: how to draw land that more than one country claims */ mark: props.how === 'edit' ? (m.shots[sel].marks[0] || {}).id || null : null, t: this.endOf(sel, m.shots),
      playing: false, solo: false, started: {}, past: [], future: [],
      tool: 'move', menu: null, free: null, draft: null, pt: null, step: null, aim: null, /* step: which of its later steps is picked. aim: the next click on the map says where it moves to, or what it is linked to */ asking: false, video: false, len: null, short: null,
      guide: props.guide ? 0 : null, /* which of the three first notes is shown */
      kind: 'map', icon: 'pin', pstyle: 'label', rider: '', straight: false, parts: false, /* parts: the Highlight tool picks states and provinces instead of countries */
    };
    this.told = props.how === 'fresh' ? null : this.state; /* what is already saved. A map made by one of the sentences is new, so it is saved at once */
    window.app = this; /* for tests */
  }
  r = (n) => this.made[n] || (this.made[n] = (el) => { this.refs_[n] = el; });

  componentDidMount() {
    this.off = this.C.whenReady(() => { if (!this.state.playing) this.draw(); });
    const c = this.refs_.stage; c.addEventListener('wheel', this.wheel, { passive: false }); this.fitStage(); this.watch = new ResizeObserver(() => this.fitStage()); this.watch.observe(c);
    window.addEventListener('keydown', this.keys); this.unmenu = window.computer.onMenu((n) => this.menuKey(n)); this.report(); this.paint();
    if (this.props.how === 'fresh' && !calm()) this.play(0);
  }
  componentWillUnmount() { this.dead = true; hold(false); cancelAnimationFrame(this.raf); clearTimeout(this.lazy); this.off(); this.unmenu(); this.watch.disconnect(); this.refs_.stage?.removeEventListener('wheel', this.wheel); window.removeEventListener('keydown', this.keys); if (window.app === this) window.app = null; }
  componentDidUpdate(_, was) {
    if (this.state.at && !this.state.free && !this.state.playing) this.setState({ at: null });
    this.report(); if (this.touched && document.activeElement === document.body) this.refs_.stage?.focus({ preventScroll: true });
    if (was.mark !== this.state.mark || was.playing !== this.state.playing) document.querySelector('.marks [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (!this.state.playing) this.paint(); if (was.playing !== this.state.playing) hold(this.state.playing);
  }
  report() { /* anything that changed the map is handed up, to be saved */
    const { shots, name, look, borders } = this.state, t = this.told; if (t && t.shots === shots && t.name === name && t.look === look && t.borders === borders) return;
    this.told = { shots, name, look, borders }; this.past = this.props.job; /* what Make video said last is about an older version now */ this.props.onChange({ id: this.props.map.id, name, look, borders, shots });
  }

  /* ---- drawing ---- */
  fitStage() { /* as sharp as the screen, but never so big that playing stutters */
    const c = this.refs_.stage; if (!c || !c.clientWidth) return; const w = this.slow ? 1280 : within(2 * Math.round(c.clientWidth * devicePixelRatio / 2), 960, 1920); if (c.width === w) return;
    c.width = w; c.height = Math.round(w * 9 / 16); this.draw();
  }
  paint() {
    this.draw(); clearTimeout(this.lazy); this.lazy = setTimeout(() => { const { shots, look, borders } = this.state; let id = look + JSON.stringify(borders), end = 0; shots.forEach((s) => { end += s.secs; id += JSON.stringify(s); picture(this.refs_['c' + s.id], id, shots, end - .01, look, borders, true); }); }, 60);
  }
  scene(t) {
    const S = this.state, f = this.C.frame(S.shots, t, S.look, { clear: this.clear(), borders: S.borders });
    if (S.free && !S.playing) { f.cam = { ...S.free, tilt: this.C.tiltOf(S.shots[S.sel], S.free) }; f.names = []; }
    if (S.draft && !S.playing) { const add = this.hp ? [this.hp] : [], pts = S.draft.pts.concat(add), names = S.draft.names.concat(add.map(() => '')); if (pts.length === 1) { pts.push([pts[0][0] + f.cam.deg / 1e4, pts[0][1]]); names.push(''); } f.marks = f.marks.concat([S.tool === 'area' && pts.length > 2 ? { id: -1, kind: 'area', edge: 'line', pts, p: 1, color: this.C.looks[S.look].hl[this.used() % 5] } : { id: -1, kind: 'line', pts, names, p: 1 }]); }
    if (S.tool === 'move' && !S.playing && !S.video) { const a = this.cur(); if (a && a.kind === 'area' && !f.marks.some((q) => q.id === a.id)) f.marks = f.marks.concat([{ ...a, then: undefined, how: undefined, text: '', p: 1, fade: .42, ghost: 1 }]); /* one that has swept through, or left: faintly, so that it can still be changed */ const m = a, at = m && this.places(m); if (at && at.length > 1) { const now = this.placeNow(m); at.forEach((p) => { if (p.step !== now.step) f.marks = f.marks.concat([{ ...m, then: undefined, text: '', p: 1, fade: .42, lon: p.lon, lat: p.lat, home: f.cam, ghost: 1 }]); }); } } /* a faint copy at each place the picked thing goes to */
    return f;
  }
  draw(t = this.state.t) {
    const c = this.refs_.stage; if (!c || this.dead) return null; const f = this.scene(t); this.cam = f.cam; this.shown = f.marks.filter((m) => m.id !== -1 && !m.ghost); this.C.render(c, f); this.extras();
    if (this.refs_.scrub) this.refs_.scrub.value = f.t; if (this.refs_.clock) this.refs_.clock.textContent = f.t.toFixed(1); this.state.shots.forEach((s, i) => { const b = this.refs_['b' + s.id]; if (b) b.style.width = (this.state.playing ? (i < f.shot ? 100 : i === f.shot ? f.local * 100 : 0) : 0) + '%'; }); return f;
  }
  clear() { return this.state.video && this.state.kind === 'clear' && this.props.job.state !== 'making'; } /* while the Make video sheet is open, the map shows what will be in the file */
  endOf(i, shots = this.state.shots) { return shots.slice(0, i + 1).reduce((a, s) => a + s.secs, 0) - .01; }
  total() { return this.C.total(this.state.shots); }

  /* ---- playing ---- */
  play(a, b) { /* all of it, or just from a to b to show a change */
    cancelAnimationFrame(this.raf); this.clean(); const S = this.state, solo = a !== undefined, end = this.total() + 2, from = solo ? a : S.t > end - 2.2 ? 0 : S.sel ? this.C.plan(S.shots)[S.sel].t0 : 0, to = b === undefined ? end : b, run = this.run = {}; this.kept = solo && S.free ? { free: S.free, ...(this.looking() ? { at: S.at, t: S.t } : {}) } : null; /* a view that was not used yet comes back after a short preview */ let T0, sig = '', before, n = 0, took = 0;
    this.setState({ playing: true, solo, menu: null, free: null, draft: null, pt: null, video: false, tool: S.tool === 'highlight' && solo ? 'highlight' : 'move', mark: solo ? S.mark : null }, () => { if (this.run !== run || !this.state.playing) return; T0 = before = performance.now(); this.raf = requestAnimationFrame(tick); }); /* not before the screen knows it is playing: the first step would stop at once, and Play would hang */
    const tick = () => {
      if (this.dead || this.run !== run || !this.state.playing) return; const now = performance.now(), t = Math.min(from + (now - T0) / 1000, to), f = this.draw(t); if (!f) return;
      if (n++) took += now - before; before = now; if (n === 40 && took / 39 > 34 && !this.slow) { this.slow = true; this.fitStage(); }
      const on = {}; f.marks.forEach((m) => { on[m.id] = 1; }); const s = f.shot + Object.keys(on).join(); if (s !== sig) { sig = s; this.setState({ sel: f.shot, started: on }); }
      if (t < to) this.raf = requestAnimationFrame(tick); else this.setState({ playing: false, t: Math.min(t, end - 2.01), ...this.restore() });
    };
  }
  stop() { cancelAnimationFrame(this.raf); this.setState({ playing: false, t: Math.min(+this.refs_.scrub.value, this.total() - .01), ...this.restore() }); }
  restore() { const k = this.kept; this.kept = null; return k || {}; }
  toggle = () => { if (this.state.playing) this.stop(); else if (this.unused()) this.ask('play'); else this.play(); };

  /* The map was moved, and nobody said yet what for. Play and Make video would leave that view out, so they ask first. */
  unused() { const { free: f, shots, sel, draft } = this.state; if (!f || draft) return false; const c = this.looking() ? this.looking().was : shots[sel].cam; return Math.abs(Math.log(f.deg / c.deg)) > .02 || Math.hypot(nearLon(f.lon, c.lon) - c.lon, f.lat - c.lat) > c.deg * .01; }
  ask(go) { this.clean(); this.setState((st) => ({ ask: { view: st.free, go }, tool: 'move', menu: null, video: false })); }
  asked() { const { ask, free } = this.state; return ask && free && ask.view === free ? ask.go : null; } /* moving the map again takes the question back */
  answer(how) { const go = this.asked(), then = go === 'video' ? () => this.setState({ video: true }) : () => this.play(); if (how === 'here') (this.looking() ? this.keepView(then) : this.useHere(then)); else if (how === 'new') this.panHere(go === 'video' ? then : undefined); else { this.placeName = null; this.setState({ free: null }, then); } }
  openVideo() { this.clean(); if (this.state.playing) this.stop(); if (!this.state.video && this.unused()) this.ask('video'); else this.setState((st) => ({ video: !st.video, menu: null, free: null, draft: null, tool: 'move' })); }

  scrub(v) { cancelAnimationFrame(this.raf); const { shots } = this.state; let i = 0, a = 0; while (i < shots.length - 1 && v >= a + shots[i].secs) { a += shots[i].secs; i++; } this.setState({ ...this.rest(), t: v, sel: i }); }
  rest() { return { playing: false, mark: null, pt: null, step: null, aim: null, free: null, menu: null, draft: null, tool: 'move', video: false }; }
  pickShot(i, mark = null, step = null) { cancelAnimationFrame(this.raf); this.clean(); this.setState({ ...this.rest(), sel: i, mark, step, t: this.endOf(i) }); }

  /* ---- changing the map, and undo ---- */
  memory() { const S = this.state; return { past: S.past.concat([{ shots: S.shots, look: S.look, borders: S.borders, sel: S.sel }]).slice(-UNDO), future: [] }; }
  edit(change, more) { /* `change` gets a copy of the shots to alter, and may answer with other things to set. `then` runs afterwards */
    const S = this.state, shots = copyShots(S.shots), { then, ...res } = change(shots) || {}, sel = res.sel === undefined ? S.sel : res.sel; tidy(shots); this.typing = null;
    this.setState({ shots, ...this.memory(), sel, t: this.endOf(sel, shots), len: null, short: null, ...more, ...res }, then);
  }
  type(field, change) { /* typing counts as one change for Undo, not one per letter */
    const more = this.typing === field ? {} : this.memory(); this.typing = field; this.setState((st) => ({ ...more, shots: tidy(copyShots(change(st.shots))) }));
  }
  step(back) {
    const S = this.state, [a, b] = back ? ['past', 'future'] : ['future', 'past']; if (!S[a].length) return; if (S.playing) cancelAnimationFrame(this.raf); this.typing = null; this.clean(); const x = S[a][S[a].length - 1], sel = Math.min(x.sel, x.shots.length - 1);
    this.setState({ [a]: S[a].slice(0, -1), [b]: S[b].concat([{ shots: S.shots, look: S.look, borders: S.borders, sel: S.sel }]), shots: x.shots, look: x.look, borders: x.borders, sel, playing: false, mark: null, pt: null, step: null, aim: null, draft: null, menu: null, free: null, len: null, short: null, t: this.endOf(sel, x.shots) });
  }
  cur() { for (const s of this.state.shots) for (const m of s.marks) if (m.id === this.state.mark) return m; return null; }
  own() { return this.state.shots.findIndex((s) => s.marks.some((m) => m.id === this.state.mark)); }
  tweak(o) { this.edit((shots) => shots.forEach((s) => s.marks.forEach((m) => { if (m.id === this.state.mark) Object.assign(m, o); }))); }
  slot(shots, i, s) { /* a new shot. It shows the same quiet names as the one before it */
    const ids = shots.map((q) => q.id), was = shots[i - 1] || {}; shots.splice(i, 0, { id: newId(), names: was.names && was.names.length ? 'auto' : [], ...(was.seas ? { seas: true } : {}), marks: [], secs: 4, ...s }); followShots(ids, shots);
  }
  newShot(cam, name, after) { this.edit((shots) => { const i = this.state.sel + 1; this.slot(shots, i, { name, cam }); return { sel: i, mark: null, free: null, menu: null, asking: false, then: after || (() => { if (!calm()) this.play(this.C.plan(this.state.shots)[i].t0, this.endOf(i)); }) }; }); }
  moveShot(d) { this.edit((x) => { const i = this.state.sel, ids = x.map((s) => s.id); [x[i], x[i + d]] = [x[i + d], x[i]]; followShots(ids, x); return { sel: i + d, mark: null }; }); }
  removeShot() { this.edit((x) => { const ids = x.map((s) => s.id); x.splice(this.state.sel, 1); followShots(ids, x); return { sel: Math.max(0, this.state.sel - 1), mark: null }; }); }
  setLook(look) { const K = this.C.looks[this.state.look], N = this.C.looks[look], to = (c) => (K.hl.includes(c) ? N.hl[K.hl.indexOf(c)] : c); this.edit((x) => { x.forEach((s) => s.marks.forEach((m) => { if (m.link && m.color === K.text) m.color = N.text; else if (m.color) m.color = to(m.color); if (m.then) m.then = m.then.map((z) => (z.color ? { ...z, color: to(z.color) } : z)); })); return { look }; }); }
  setBorder(id, who) { this.typing = null; const borders = { ...this.state.borders, [id]: who || undefined }; if (!who) delete borders[id]; this.C.use(borders); this.setState({ ...this.memory(), borders: Object.keys(borders).length ? borders : undefined }); }
  shotSet(o) { this.edit((x) => { Object.assign(x[this.state.sel], o); }); }

  /* ---- adding things ---- */
  add(m, stay) {
    const S = this.state, C = this.C; m.id = newId(); m.when = m.when || 'after'; let i = S.sel;
    const pts = m.link ? m.pts.slice(1) : m.pts ? m.pts : m.kind === 'hl' ? [C.center(m.keys[0])] : [[m.lon, m.lat]], inside = pts[m.kind === 'area' ? 'some' : 'every']((q) => this.sees(S.shots[i], q)), here = inside && this.unused(); /* put on the map while looking closer: stay there */
    this.edit((shots) => {
      if (m.kind === 'line' && !m.link && !inside) { /* longer than the shot: let the camera follow it */
        const cam = C.fitPts(m.pts), n = m.names || [], z = n[n.length - 1];
        if (!shots[i].marks.length && !this.sees(shots[i], m.pts[0])) { shots[i].cam = { lon: m.pts[0][0], lat: m.pts[0][1], deg: Math.max(6, cam.deg * .45) }; if (n[0]) shots[i].name = n[0]; }
        m.follow = true; m.when = 'moving'; i++; this.slot(shots, i, { name: z || 'Along the route', secs: 6.5, cam });
      } else if (!inside && S.free) {
        if (!shots[i].marks.length) shots[i].cam = { ...S.free }; else { i++; this.slot(shots, i, { name: m.kind === 'hl' ? C.names[m.keys[0]] : m.text || 'Shot ' + (shots.length + 1), cam: { ...S.free } }); }
      }
      const s = shots[i], need = m.link ? 1.2 : { hl: 1.4, line: 2.8, point: .9, icon: .7, area: .9 }[m.kind], held = s.set || shots.some((_, j) => j >= i && pinned(shots, j)); s.marks.push(m); let { secs } = s; /* a shot gets longer for what is put in it, unless somebody chose the time: then only if it does not fit */
      if (held) { if (!C.plan(shots)[i].m.every((w) => w[0] < s.secs - .44)) secs = Math.max(secs, Math.ceil(shortest(s, i, shots) * 2) / 2); } else if (!m.follow && (s.marks.length > 1 || secs < need + 1.5)) secs = Math.round((secs + need) * 2) / 2; if (secs !== s.secs) relength(shots, shots.map((q) => (q === s ? secs : q.secs)));
      return { sel: i, mark: m.id, pt: null, menu: null, draft: null, free: here ? S.free : null, tool: stay ? S.tool : 'move', then: () => {
        if (m.kind === 'point' || m.kind === 'icon') { const w = this.refs_.words; if (w) { w.focus(); w.select(); } } /* ready to type over */
        if (calm() || here) return; const P = C.plan(this.state.shots)[i], w = P.m[P.m.length - 1]; this.play(m.follow ? P.t0 : P.t0 + w[0], P.t0 + P.secs - .01); } };
    });
  }
  used() { return this.state.shots.reduce((a, s) => a + s.marks.filter((m) => m.kind === 'hl' || m.kind === 'area').length, 0); }
  addHl(key, stay) { this.add({ kind: 'hl', name: hlName([key]), keys: [key], color: this.C.looks[this.state.look].hl[this.used() % 5], ...(litAround(this.state.shots, this.state.sel, key) ? { noname: true } : {}) }, stay); } /* the name of a province would lie on top of its country's name */
  setColour(color) { const id = this.state.mark; this.type('colour' + id, (shots) => alter(shots, id, (m) => { m.color = color; })); } /* from the Mac's colour picker, which sends every colour on the way */
  colour(key) { /* the Highlight tool: a click puts the colour on, another takes it off */
    const has = this.state.shots[this.state.sel].marks.find((m) => m.kind === 'hl' && m.keys.includes(key)); if (!has) { this.addHl(key, true); return; }
    this.edit((x) => { const s = x[this.state.sel]; s.marks = s.marks.map((m) => (m.id === has.id ? { ...m, keys: m.keys.filter((k) => k !== key) } : m)).filter((m) => m.kind !== 'hl' || m.keys.length); s.marks.forEach((m) => { if (m.id === has.id) m.name = hlName(m.keys); }); return { mark: null }; });
  }
  alike(id, key) { this.edit((x) => { x.forEach((s) => { const here = s.marks.some((m) => m.id === id); s.marks = s.marks.map((m) => (m.kind !== 'hl' ? m : m.id === id ? { ...m, keys: m.keys.filter((k) => k !== key).concat([key]) } : here && m.keys.includes(key) ? { ...m, keys: m.keys.filter((k) => k !== key) } : m)).filter((m) => m.kind !== 'hl' || m.keys.length); s.marks.forEach((m) => { if (m.kind === 'hl') m.name = hlName(m.keys); }); }); return { mark: id, menu: null }; }); } /* it leaves the colour it had in this shot */
  isPart(m) { return !!(this.C.places[m.keys[0]] || {}).state; } /* a highlight of states or provinces, not of countries */
  joining() { const { aim } = this.state, m = aim && aim.what === 'join' && this.cur(); return m && m.id === aim.id && m.kind === 'hl' ? (this.isPart(m) ? 'part' : 'land') : null; } /* "Add more...": every click puts a place into the picked highlight, until Done */
  joinKey(h) { const j = this.joining(); return !j ? null : j === 'land' ? h.key : h.state && h.state.key; }
  join(p) { const key = this.joinKey(this.under(p)), m = this.cur(); this.clean(); if (!key) return; if (!m.keys.includes(key)) this.alike(m.id, key); else if (m.keys.length > 1) this.dropKey(key); }
  dropKey(key) { const m = this.cur(), keys = m.keys.filter((k) => k !== key); if (keys.length) this.tweak({ keys, name: hlName(keys) }); else this.removeMark(); }
  putIcon(ll, name) { const { icon } = this.state; this.add({ kind: 'icon', icon, text: name || '', name: 'Marker: ' + (name || this.C.icons[icon].n), lon: ll[0], lat: ll[1] }); }
  putLabel(ll, name) { const style = this.state.pstyle, text = name || 'Your words'; this.add({ kind: 'point', style, text, name: STYLES[style] + ': ' + text, lon: ll[0], lat: ll[1], rx: 52, ry: 44 }); }
  setWords(v) { this.type('words', (shots) => alter(shots, this.state.mark, (m) => { m.text = v; m.name = m.kind === 'area' ? areaName(m) : m.kind === 'icon' ? 'Marker: ' + (v || this.C.icons[m.icon].n) : STYLES[m.style] + ': ' + (v || 'no words'); })); }
  /* ---- what a thing does later: "Then..." ---- */
  placeNow(m) { const at = this.places(m), L = this.C.steps(this.state.shots, m).filter((z) => z.do === 'move' && z.t <= this.state.t), z = L[L.length - 1]; return at.find((p) => p.step === (z ? z.id : null)) || at[0]; } /* the place it has at the moment shown */
  places(m) { return m.kind !== 'icon' && m.kind !== 'point' ? [] : [{ step: null, lon: m.lon, lat: m.lat }, ...this.C.steps(this.state.shots, m).filter((z) => z.do === 'move').map((z) => ({ step: z.id, lon: z.lon, lat: z.lat }))]; }
  aim(what) { this.clean(); if (this.state.playing) this.stop(); const own = this.own(), sel = Math.max(own, this.state.sel); this.setState({ aim: { what, id: this.state.mark }, menu: null, video: false, draft: null, tool: 'move', pt: null, sel, ...(sel === this.state.sel ? {} : { t: this.endOf(sel) }) }); this.refs_.stage?.focus({ preventScroll: true }); }
  aimed(p) { /* the click that was asked for */
    const { aim, shots, look } = this.state, s = this.spot(p), h = this.under(p); this.clean(); this.setState({ aim: null }); if (!this.cur() || this.cur().id !== aim.id) return; const isle = (this.C.nature.find((r) => r[2] !== 'sea' && r[5] && inBox(r[5], s.ll) && r[5][2] - r[5][0] < 9) || [])[0]; /* a small island group, say */
    if (aim.what === 'from') { this.tweak({ from: this.back(p) }); this.showMoment(this.own(), aim.id, .2); } else if (aim.what === 'move') this.addStep('move', { lon: s.ll[0], lat: s.ll[1] });
    else { const m = shots.flatMap((q) => q.marks).find((q) => q.id === aim.id), name = s.name || isle || (h.land ? h.name : '') || ''; const line = { kind: 'line', link: m.id, elbow: true, pts: [[nearLon(m.lon, s.ll[0]), m.lat], s.ll], names: ['', name], color: this.C.looks[look].text }; line.name = routeName(line); this.add(line); }
  }
  addStep(what, more = {}) {
    const id = this.state.mark, S = this.state, own = this.own(), q = more.lon === undefined ? null : [more.lon, more.lat], step = newId(); let i = Math.max(own, S.sel);
    this.edit((shots) => {
      if (q && S.free && !this.sees(shots[i], q)) { i++; this.slot(shots, i, { name: 'Shot ' + (shots.length + 1), cam: { ...S.free } }); } /* clicked while looking elsewhere: the camera goes there too */
      const s = shots[i], P = this.C.plan(shots), o = P[i], done = [i ? o.travel : .3]; s.marks.forEach((m, j) => done.push(o.m[j][0] + o.m[j][1])); shots.forEach((z) => z.marks.forEach((m) => { if (m.then) this.C.steps(shots, m).forEach((e) => { if (e.in === i) done.push(e.t - o.t0 + LASTS[e.do]); }); })); /* after everything that happens in this shot already */
      let at = Math.round((Math.max(...done) + .2) * 10) / 10; const ends = at + LASTS[what] + .3; if (ends > s.secs) { if (s.set) { /* no room after everything: then after what this thing itself does here, or as late as it can be */ const j = s.marks.findIndex((m) => m.id === id), mine = Math.max(i ? o.travel : .3, j < 0 ? 0 : o.m[j][0] + o.m[j][1], ...this.C.steps(shots, this.cur()).filter((e) => e.in === i).map((e) => e.t - o.t0 + LASTS[e.do])), most = s.secs - LASTS[what] - .2; at = Math.max(0, Math.round(Math.min(mine + .2, most) * 10) / 10); } else relength(shots, shots.map((z) => (z === s ? Math.ceil(ends * 2) / 2 : z.secs))); }
      shots.forEach((z) => z.marks.forEach((m) => { if (m.id === id) m.then = [...(m.then || []), { id: step, do: what, shot: s.id, at, ...more }]; }));
      return { sel: i, mark: id, step, free: null, menu: null, then: () => this.showStep(id, step) };
    });
  }
  setStep(id, step, o, typing) { const put = (shots) => alter(shots, id, (m) => { m.then = (m.then || []).map((z) => (z.id === step ? { ...z, ...o } : z)); }); if (typing) this.type('step' + step + Object.keys(o)[0], put); else this.edit((x) => { const y = put(x); y.forEach((s, i) => { x[i] = s; }); }); }
  dropStep(id, step) { this.edit((x) => { x.forEach((s) => s.marks.forEach((m) => { if (m.id === id && m.then) { m.then = m.then.filter((z) => z.id !== step); if (!m.then.length) delete m.then; } })); return { step: null }; }); }
  showStep(id, step) { if (!calm()) setTimeout(() => { if (this.dead || this.state.playing) return; const m = this.state.shots.flatMap((s) => s.marks).find((q) => q.id === id), z = m && this.C.steps(this.state.shots, m).find((q) => q.id === step); if (z) this.play(Math.max(0, z.t - .6), Math.min(z.t + lasts(m, z) + .3, this.endOf(z.in))); }, 30); }
  setStepAt(id, step, t, drag) { /* as setAt: seconds of the clip, and it stays in its shot */
    const m = this.state.shots.flatMap((s) => s.marks).find((q) => q.id === id), z = m && this.C.steps(this.state.shots, m).find((q) => q.id === step); if (!z) return null; const P = this.C.plan(this.state.shots), o = P[z.in], own = this.state.shots.findIndex((s) => s.marks.includes(m)), born = own === z.in ? o.m[this.state.shots[own].marks.indexOf(m)][0] : 0, most = o.secs - .1, at = Math.round(within(t - o.t0, born, most) * 100) / 100;
    this.setStep(id, step, { at }, drag); if (drag) { if (this.state.step !== step || this.state.mark !== id || this.state.sel !== z.in) this.setState({ mark: id, step, sel: z.in, pt: null, free: null, t: this.endOf(z.in) }); } else this.showStep(id, step);
    return t < o.t0 + born - .005 ? (born ? 'It only appears at ' + clock(o.t0 + born) + ' seconds.' : 'This shot starts at ' + clock(o.t0) + ' seconds.') : t > o.t0 + most + .005 ? 'This shot ends at ' + clock(o.t0 + o.secs) + ' seconds.' : null;
  }
  setHow(v) { const id = this.state.mark, own = this.own(), others = this.others(); if (this.cur().kind === 'area') { this.tweak({ how: v || undefined, from: undefined }); this.showMoment(own, id, .2); return; } this.tweak(v === 'from' ? { how: v, src: (this.cur().src && others.find((m) => m.id === this.cur().src) ? this.cur() : { src: others[others.length - 1].id }).src } : { how: v || undefined, src: undefined }); this.showMoment(own, id, .3); }
  others() { const own = this.own(), id = this.state.mark; return this.state.shots.slice(0, own + 1).flatMap((s) => s.marks).filter((m) => m.kind === 'icon' && m.id !== id && m.src !== id); } /* markers this one can come out of */
  removeMark() { const id = this.state.mark; this.edit((x) => { x.forEach((s) => { s.marks = s.marks.filter((m) => m.id !== id); }); return { mark: null, pt: null }; }); }

  /* ---- routes ---- */
  line() { const m = this.cur(); return m && m.pts ? m : null; } /* an area is changed in the same way: by its points */
  startRoute(ll, name) { this.clean(); this.setState({ ...this.rest(), tool: 'route', draft: { pts: [ll], names: [name || ''] } }); }
  startArea(ll) { this.clean(); this.setState({ ...this.rest(), tool: 'area', draft: { pts: [ll], names: [''] } }); }
  addPoint(s) { const D = this.state.draft || { pts: [], names: [] }; this.hp = null; this.setState({ draft: { pts: D.pts.concat([s.ll]), names: D.names.concat([s.name]) } }); }
  backPoint() { const D = this.state.draft; this.hp = null; this.setState({ draft: D && D.pts.length > 1 ? { pts: D.pts.slice(0, -1), names: D.names.slice(0, -1) } : null }); }
  finish() { const D = this.state.draft; if (!D || D.pts.length < (this.state.tool === 'area' ? 3 : 2)) return; this.hp = null; if (this.state.tool === 'area') { this.add({ kind: 'area', name: 'Area', pts: D.pts, color: this.C.looks[this.state.look].hl[this.used() % 5], ...(this.wet(D.pts) ? { over: 'sea' } : {}) }); return; } const m = { kind: 'line', pts: D.pts, names: D.names, rider: this.state.rider || undefined, straight: this.state.straight || undefined }; m.name = routeName(m); this.add(m); }
  wet(pts) { /* is most of it water? Then it had better stay off the land */ const T = this.C.trace(FRAME, this.cam, { kind: 'area', pts }), x = T.map((q) => q[0]), y = T.map((q) => q[1]), b = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; let sea = 0, all = 0; for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const p = [b[0] + (b[2] - b[0]) * i / 12, b[1] + (b[3] - b[1]) * j / 12]; if (!this.within(T, p)) continue; all++; if (!this.C.hit(FRAME, this.cam, p[0], p[1]).land) sea++; } return sea > all * .55; }
  within(T, p) { let c = false; for (let i = 0, j = T.length - 1; i < T.length; j = i++) if ((T[i][1] > p[1]) !== (T[j][1] > p[1]) && p[0] < (T[j][0] - T[i][0]) * (p[1] - T[i][1]) / (T[j][1] - T[i][1]) + T[i][0]) c = !c; return c; }
  areaAt(p) { return this.state.shots.slice(0, this.state.sel + 1).flatMap((s) => s.marks).filter((m) => m.kind === 'area' && m.pts.length > 2 && this.within(this.C.trace(FRAME, this.cam, m), p)).pop() || null; }
  nameStop(i, text) { this.type('stop' + i, (shots) => alter(shots, this.state.mark, (m) => { m.names = m.pts.map((_, j) => (j === i ? text : (m.names || [])[j] || '')); m.name = routeName(m); })); }
  moveStop(i, p) { /* to a city that was typed or picked */
    const id = this.state.mark, own = this.own(); this.type('stop' + i, (shots) => { const whole = this.whole(shots, id);
      const x = alter(shots, id, (m) => { const by = m.pts[i ? i - 1 : 1][0], was = m.pts[i]; m.pts = m.pts.map((q, j) => (j === i ? [nearLon(p.lon, by), p.lat] : q)); carryView(m, i, was, m.pts[i]); m.names = m.pts.map((_, j) => (j === i ? p.name : (m.names || [])[j] || '')); m.name = routeName(m); });
      return whole ? this.keepInFrame(x, own, id, true) : x; });
  }
  whole(shots, id) { return shots.every((s) => s.marks.every((m) => m.id !== id || m.pts.every((q) => this.sees(s, q)))); } /* if not, somebody chose to be closer: leave the view alone */
  keepInFrame(shots, own, id, alone) { const m = shots[own].marks.find((y) => y.id === id); if (!m || !(m.follow || (alone && shots[own].marks.length === 1)) || m.pts.every((q) => this.sees(shots[own], q))) return shots; return shots.map((s, i) => (i === own ? { ...s, cam: this.C.fitPts(m.pts) } : s)); }
  dropPoint(i) { this.edit((x) => { x.forEach((s) => s.marks.forEach((m) => { if (m.id !== this.state.mark) return; if (m.kind === 'area') { m.pts = m.pts.filter((_, j) => j !== i); return; } const n = m.pts.map((_, j) => (m.names || [])[j] || ''); setViews(m, viewsOf(m).filter((_, j) => j !== i)); m.pts = m.pts.filter((_, j) => j !== i); m.names = n.filter((_, j) => j !== i); m.name = routeName(m); })); return { pt: null }; }); }
  removePart() { if (this.state.step) { this.dropStep(this.state.mark, this.state.step); return; } const m = this.line(); if (m && this.state.pt !== null && m.pts.length > (m.kind === 'area' ? 3 : 2)) this.dropPoint(this.state.pt); else this.removeMark(); }
  setRider(k) { const rider = k === 'none' ? '' : k, own = this.own(), id = this.state.mark; this.setState({ rider }); this.tweak({ rider: rider || undefined }); this.showMoment(own, id, 0); }
  setStraight(on) { this.setState({ straight: on }); this.tweak({ straight: on || undefined }); }
  showMoment(own, id, lead) { /* plays the moment something appears, to show what a change did */
    if (!calm()) setTimeout(() => { if (this.dead || this.state.playing) return; const P = this.C.plan(this.state.shots)[own], j = this.state.shots[own].marks.findIndex((x) => x.id === id); if (j >= 0) this.play(Math.max(0, P.t0 + P.m[j][0] - lead), P.t0 + P.m[j][0] + P.m[j][1] + .3); }, 30);
  }

  /* ---- length ---- */
  setTotal(v) {
    const n = share(this.state.shots, v, LONGEST); if (n.words) { this.setState({ short: n, len: String(v) }); return; }
    this.edit((x) => { relength(x, n.secs); x.forEach((s) => { s.set = s.set || 'total'; }); });
  }
  commitLen() { const { len } = this.state; if (len === null) return; const v = Math.round(parseFloat(String(len).replace(',', '.')) * 10) / 10; if (!(v > 0) || Math.abs(v - this.total()) < .04) { this.setState({ len: null, short: null }); return; } this.setTotal(v); }
  setSecs(i, v) { /* while a number is being typed, every letter starts again from how things were before the first */
    if (!(v >= .5)) return; const S = this.state, key = 'secs' + S.shots[i].id, more = this.typing === key ? {} : this.memory(); if (this.typing !== key) this.before = S.shots; this.typing = key;
    const shots = copyShots(this.before), n = Math.min(LONGEST, Math.round(v * 10) / 10); relength(shots, shots.map((s, j) => (j === i ? n : s.secs))); shots[i].set = 'shot'; this.setState({ ...more, shots, sel: i, t: this.endOf(i, shots), len: null, short: null });
  }
  nameShot(i, name) { this.edit((x) => { x[i].name = name; }); }
  halt() { if (this.state.playing) this.stop(); this.clean(); this.setState({ menu: null, video: false, draft: null, aim: null, tool: 'move' }); }
  inkOf(m) { const K = this.C.looks[this.state.look]; return m.color || (m.kind === 'hl' || m.kind === 'area' ? K.hl[0] : m.kind === 'line' ? K.line : K.pen); }
  /* Everything that happens in the clip, in order of shots: for the marks on the play bar and the lines on the cards.
     t: seconds of the clip. set: somebody typed or dragged it. fixed: starts with the camera, so it cannot be dragged */
  moments(P = this.C.plan(this.state.shots)) {
    const S = this.state, out = []; S.shots.forEach((s, i) => s.marks.forEach((m, j) => { const t = P[i].t0 + P[i].m[j][0], set = timed(m);
      out.push({ id: m.id, mark: m.id, shot: i, t, set, fixed: !!m.follow, words: set ? clock(t) : t.toFixed(1), name: m.name, color: this.inkOf(m), on: S.mark === m.id && !S.step && !S.playing, pick: () => this.pickShot(i, m.id), put: (v, step) => this.setAt(v, step, m.id), show: () => this.showMoment(i, m.id, .6) }); }));
    const later = []; S.shots.forEach((s) => s.marks.forEach((m) => { if (m.then) this.C.steps(S.shots, m).forEach((z) => later.push({ id: z.id, mark: m.id, step: z.id, shot: z.in, t: z.t, set: true, words: clock(z.t), name: called(m) + ' ' + DOES[z.do], color: z.color || this.inkOf(m), on: S.step === z.id && !S.playing, pick: () => this.pickShot(z.in, m.id, z.id), put: (v) => this.setStepAt(m.id, z.id, v, true), show: () => this.showStep(m.id, z.id) })); }));
    return out.concat(later.sort((a, b) => a.t - b.t));
  }
  setAt(t, step, id = this.state.mark) { /* when a thing appears, in seconds of the clip. Answers what to say if that was not possible */
    const own = this.state.shots.findIndex((s) => s.marks.some((m) => m.id === id)), P = this.C.plan(this.state.shots)[own], most = P.secs - .3, at = Math.round(within(t - P.t0, 0, most) * 100) / 100, put = (m) => { m.at = at; };
    if (step) { this.type('at' + id, (shots) => alter(shots, id, put)); if (this.state.mark !== id || this.state.sel !== own || this.state.step) this.setState({ mark: id, step: null, sel: own, pt: null, free: null, t: this.endOf(own) }); } else { this.edit((x) => { x[own].marks.forEach((m) => { if (m.id === id) put(m); }); }); this.showMoment(own, id, .6); }
    return t < P.t0 - .005 || t > P.t0 + most + .005 ? 'This shot runs from ' + clock(P.t0) + ' to ' + clock(P.t0 + P.secs) + ' seconds.' : null;
  }

  /* ---- where things are on the map. Everything is measured on a 1280 x 720 frame ---- */
  at(e) { const b = this.refs_.stage.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * 1280, (e.clientY - b.top) / b.height * 720]; }
  px(lon, lat) { return this.C.project(FRAME, this.cam, nearLon(lon, this.cam.lon), lat); }
  back(p, cam = this.cam) { return this.C.back(FRAME, cam, p[0], p[1]); }
  sees(s, q) { const cam = s.cam, p = this.C.project(FRAME, { ...cam, tilt: this.C.tiltOf(s) }, nearLon(q[0], cam.lon), q[1]); return p[0] > 16 && p[0] < 1264 && p[1] > 16 && p[1] < 704; }
  under(p) { return this.C.hit(FRAME, this.cam, p[0], p[1], this.state.parts || this.cam.deg < 45 || this.joining() === 'part'); }
  spot(p) { const c = near(this.cam, p); return c ? { ll: [c.lon, c.lat], name: c.name } : { ll: this.back(p), name: '' }; } /* a city if one is under the pointer, else that exact place */
  hitLine(m, p, r) {
    const T = this.C.trace(FRAME, this.cam, m); let b = null, bd = r;
    for (let j = 1; j < T.length; j++) { const a = T[j - 1], c = T[j], dx = c[0] - a[0], dy = c[1] - a[1], t = within(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), x = a[0] + dx * t, y = a[1] + dy * t, d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; b = { seg: m.pts.length === 2 ? 0 : Math.floor((j - 1) * (m.pts.length - (m.kind === 'area' ? 0 : 1)) / (T.length - 1)), x, y }; } }
    return b;
  }
  live(m) { return (m.link && (this.shown || []).find((x) => x.id === m.id)) || m; } /* a line that hangs on a marker, as it lies now */
  points(m) { const T = this.C.trace(FRAME, this.cam, this.live(m)), z = m.pts.length - (m.kind === 'area' ? 0 : 1); return m.pts.map((_, i) => T[Math.round(i * (T.length - 1) / z)]); } /* where a route's own points are on screen */
  hitPoint(m, p) { let b = -1, bd = 21; this.points(m).forEach((z, i) => { if (m.link && !i) return; const d = Math.hypot(z[0] - p[0], z[1] - p[1]); if (d < bd) { bd = d; b = i; } }); return b; }
  hitMark(p) { /* markers and labels by their picture or their words, then routes */
    const on = (this.shown || []).slice().reverse();
    for (const m of on) {
      if (m.kind !== 'icon' && m.kind !== 'point') continue; const q = this.px(m.lon, m.lat), x = p[0] - q[0], y = p[1] - q[1], z = m.size || 1, n = (m.text || '').length, words = (x0, y0, size) => n && x > x0 - 6 && x < x0 + n * size * .62 + 6 && Math.abs(y - y0) < size * .7;
      if (m.kind === 'icon') { if (m.shape === 'octagon') { if (Math.hypot(x, y) < 27 * z || (n && Math.abs(x) < n * 6.4 + 12 && y > 18 * z && y < 21 * z + 30)) return m; continue; } const pin = m.icon === 'pin' && !m.img; if (Math.hypot(x, y + (pin ? 20 * z : 0)) < 27 * z || words(pin ? 19 * z : 32 * z, pin ? -25 * z : 0, 24)) return m; }
      else if (m.style === 'circle') { if (Math.hypot(x / ((m.rx || 46) + 8), y / ((m.ry || 38) + 8)) < 1 || words((m.rx || 46) + 18, -(m.ry || 38) * .55, 30)) return m; }
      else if (m.style === 'arrow') { if ((x > -14 && x < 130 && y < 10 && y > -100 && Math.hypot(x - 110, y - 10) > 88) || words(134, -84, 30)) return m; }
      else if (Math.hypot(x, y) < 24 || words(20, -2, 30)) return m;
    }
    for (const m of on) if (m.kind === 'line' && this.hitLine(m, p, 11)) return m; return null;
  }

  /* ---- what is drawn over the map while working, and never in the video ---- */
  path(n, d) { this.refs_[n]?.setAttribute('d', d); }
  ring(x, y, r) { return `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`; }
  hitGhost(p) { const m = this.state.tool === 'move' && !this.state.playing && this.cur(), now = m && this.placeNow(m); if (!now) return null; return this.places(m).filter((q) => q.step !== now.step).reverse().find((q) => { const z = this.px(q.lon, q.lat); return Math.hypot(z[0] - p[0], z[1] - p[1]) < 27 * (m.size || 1); }) || null; }
  clean() { this.path('hover', ''); this.path('knob', ''); this.tip(''); this.hk = null; }
  tip(s, p) { const t = this.refs_.tip; if (!t) return; t.style.display = s ? 'block' : 'none'; if (!s) return; t.textContent = s; t.style.left = p[0] / 12.8 + '%'; t.style.top = p[1] / 7.2 + '%'; t.style.transform = p[0] > 1080 ? 'translate(-110%, 14px)' : 'translate(16px, 14px)'; }
  extras() {
    const S = this.state; let knobs = '', cities = '', frame = '', way = '';
    if (!S.playing && this.cam) {
      const m = S.tool === 'move' && this.line(), pulling = m && this.d && this.d.moved && this.d.id === m.id;
      const moves = S.tool === 'move' && this.cur() && this.places(this.cur()); if (moves && moves.length > 1) way = 'M' + moves.map((q) => this.px(q.lon, q.lat).slice(0, 2).map((v) => v.toFixed(1)).join(' ')).join('L');
      if (m && m.kind === 'area') { way = 'M' + this.C.trace(FRAME, this.cam, m).map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') + 'Z'; if (m.how === 'grow' && Array.isArray(m.from)) { const q = this.px(...m.from); way += this.ring(q[0], q[1], 14); } }
      if (m) this.points(m).forEach((p, i) => { if (m.link && !i) return; const end = m.rider && i === m.pts.length - 1; if (end && i !== S.pt) return; knobs += end ? this.ring(p[0], p[1], 27) + this.ring(p[0], p[1], 23) : this.ring(p[0], p[1], i === S.pt ? 13 : 9); });
      if ((pulling && m.kind !== 'area') || (S.tool !== 'move' && S.tool !== 'highlight' && S.tool !== 'area') || (S.aim && S.aim.what !== 'from' && S.aim.what !== 'join')) dots(this.cam).forEach((d) => { cities += this.ring(d.x, d.y, 5); });
      if (S.free && S.tool === 'move' && !this.looking()) { /* where the camera was, and an arrow to where it is now */
        const o = { ...S.shots[S.sel].cam, tilt: 0 }, q = [[2, 2], [1278, 2], [1278, 718], [2, 718]].map((z) => { const l = this.back(z, o); return this.px(l[0], l[1]); }), z = this.px(o.lon, o.lat); frame = 'M' + q.map((w) => w[0].toFixed(1) + ' ' + w[1].toFixed(1)).join('L') + 'Z';
        const dx = 640 - z[0], dy = 360 - z[1], L = Math.hypot(dx, dy); if (L > 70) { const ux = dx / L, uy = dy / L; frame += `M${z[0]} ${z[1]}L640 360M${640 - ux * 22 - uy * 14} ${360 - uy * 22 + ux * 14}L640 360L${640 - ux * 22 + uy * 14} ${360 - uy * 22 - ux * 14}`; }
      }
    }
    this.path('knobs', knobs); this.path('way', way); this.path('dots', cities); this.path('frame', frame); this.path('frameBack', frame);
  }

  /* ---- the pointer ---- */
  down = (e) => {
    if (e.button) return; if (this.state.playing) this.stop(); const S = this.state, p = this.at(e); this.touched = true; this.typing = null; e.currentTarget.focus({ preventScroll: true }); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine without */ }
    this.d = { p, cam: { lon: this.cam.lon, lat: this.cam.lat, deg: this.cam.deg }, had: !!S.menu || S.video }; if (S.tool !== 'move' || S.aim) return; const ghost = this.hitGhost(p); if (ghost) { const q = this.px(ghost.lon, ghost.lat); this.d.id = S.mark; this.d.step = ghost.step; this.d.off = [q[0] - p[0], q[1] - p[1]]; this.d.ghost = true; return; }
    const top = this.hitMark(p), L = !(top && top.kind === 'icon' && this.line() && this.line().link === top.id) && this.line(); if (L) { this.d.whole = this.whole(S.shots, L.id); const i = this.hitPoint(L, p); if (i >= 0) { this.d.pt = i; this.d.id = L.id; return; } const h = this.hitLine(this.live(L), p, 14); if (h) { if (L.link && L.pts.length > 2) this.d.pt = 1; else this.d.ins = h.seg; this.d.id = L.id; return; } } /* a link has one bend */
    const m = this.hitMark(p); if (m && m.kind !== 'line') { const q = this.px(m.lon, m.lat), own = S.shots.flatMap((s) => s.marks).find((x) => x.id === m.id); this.d.id = m.id; this.d.step = own && own.then ? this.placeNow(own).step : null; this.d.off = [q[0] - p[0], q[1] - p[1]]; } /* moving it changes the place it has at this moment */
  };
  move = (e) => {
    if (!this.cam || this.state.playing) return; const S = this.state, p = this.at(e), d = this.d;
    if (d) { this.drag(d, p); return; } if (S.menu) return;
    const tool = S.tool, joins = this.joining(), city = joins || (tool === 'move' && !(S.aim && S.aim.what !== 'from')) || tool === 'highlight' || tool === 'area' ? null : near(this.cam, p), mark = tool === 'move' && !S.aim && (this.hitGhost(p) || this.hitMark(p)), L = tool === 'move' && !S.aim && !(mark && mark.kind === 'icon' && this.line() && this.line().link === mark.id) && this.line(); let cur = tool === 'move' && !S.aim ? 'grab' : 'crosshair', knob = '';
    if (L) { const on = this.hitPoint(L, p) >= 0, h = !on && this.hitLine(this.live(L), p, 14); if (on || h) cur = 'move'; if (h) knob = this.ring(h.x, h.y, 8); } if (mark && cur === 'grab') cur = 'pointer'; this.path('knob', knob);
    const h = this.under(p), quiet = mark || knob || cur === 'move' || tool === 'route' || tool === 'area', part = joins ? joins === 'part' : tool === 'highlight' && S.parts, key = part ? h.state && h.state.key : h.key, name = part ? h.state && h.state.name : h.name;
    if (tool === 'highlight') cur = key ? 'pointer' : 'default';
    const k = (tool === 'highlight' || tool === 'move') && !quiet ? key : null; if (k !== this.hk) { this.hk = k; this.path('hover', k ? this.C.outline(FRAME, this.cam, k) : ''); }
    this.tip((city && city.name) || (quiet ? '' : name), p); this.refs_.stage.style.cursor = cur;
    if (S.draft) { this.hp = tool === 'area' ? this.back(p) : this.spot(p).ll; if (!this.hq) this.hq = requestAnimationFrame(() => { this.hq = 0; if (this.state.draft) this.draw(); }); }
  };
  drag(d, p) {
    if (!d.moved) { if (Math.hypot(p[0] - d.p[0], p[1] - d.p[1]) < 6) return; d.moved = true; this.clean(); this.setState({ menu: null, video: false, ...(d.id ? { ...this.memory(), mark: d.id, ...(d.off ? { step: d.step || null } : {}) } : {}) }); }
    if (d.id) {
      if (d.off) { const q = this.back([p[0] + d.off[0], p[1] + d.off[1]]); this.setState((st) => ({ shots: tidy(alter(copyShots(st.shots), d.id, (m) => { if (d.step) m.then = m.then.map((z) => (z.id === d.step ? { ...z, lon: q[0], lat: q[1] } : z)); else { m.lon = q[0]; m.lat = q[1]; } })) })); return; }
      const area = this.cur() && this.cur().kind === 'area', s = area ? { ll: this.back(p), name: '' } : this.spot(p), put = d.ins !== undefined; this.tip(s.name, p); if (put) { d.pt = d.ins + 1; delete d.ins; } /* pulling the line itself adds a point */
      if (area) { this.setState((st) => ({ pt: d.pt, shots: alter(st.shots, d.id, (m) => { const pts = m.pts.slice(); if (put) pts.splice(d.pt, 0, null); pts[d.pt] = [nearLon(s.ll[0], pts[d.pt ? d.pt - 1 : 1][0]), s.ll[1]]; m.pts = pts; }) })); return; }
      if (d.own === undefined) { const m = this.cur(), n = put ? '' : (m.names || [])[d.pt] || ''; d.own = n && !cityAt(n, m.pts[d.pt]) ? n : ''; } /* a name you typed yourself stays; the name of a city changes with the city */
      this.setState((st) => ({ pt: d.pt, shots: alter(st.shots, d.id, (m) => {
        const pts = m.pts.slice(), names = m.pts.map((_, j) => (m.names || [])[j] || ''); const was = pts[d.pt]; if (put) { const v = viewsOf(m); v.splice(d.pt, 0, null); pts.splice(d.pt, 0, null); names.splice(d.pt, 0, ''); setViews(m, v); }
        pts[d.pt] = [nearLon(s.ll[0], pts[d.pt ? d.pt - 1 : 1][0]), s.ll[1]]; names[d.pt] = d.own || s.name; m.pts = pts; if (!put) carryView(m, d.pt, was, pts[d.pt]); m.names = names; m.name = routeName(m); }) })); return;
    }
    const a = this.back(d.p, { ...d.cam, tilt: this.cam.tilt }), b = this.back(p, { ...d.cam, tilt: this.cam.tilt }); this.setState({ free: this.legal({ lon: d.cam.lon + a[0] - b[0], lat: d.cam.lat + a[1] - b[1], deg: d.cam.deg }) });
  }
  up = () => {
    const d = this.d; this.d = null; if (!d) return; const S = this.state, p = d.p;
    if (d.moved) { this.tip(''); if (d.pt !== undefined) { if (d.whole) this.setState((st) => { const own = st.shots.findIndex((s) => s.marks.some((m) => m.id === d.id)); return own < 0 ? {} : { shots: this.keepInFrame(st.shots, own, d.id) }; }); } else this.draw(); return; }
    if (d.had && S.tool === 'move') { this.clean(); this.setState({ menu: null, video: false }); return; }
    if (this.joining()) { this.join(p); return; } if (S.aim) { this.aimed(p); return; } if (d.ghost) { this.setState({ step: d.step, menu: null }); return; }
    if (S.tool === 'highlight') { const h = this.under(p), key = S.parts ? h.state && h.state.key : h.key; if (key) { this.clean(); this.colour(key); } return; }
    if (S.tool === 'route' || S.tool === 'area') { const now = performance.now(), twice = this.last && now - this.last.t < 380 && Math.hypot(this.last.p[0] - p[0], this.last.p[1] - p[1]) < 10; this.last = { t: now, p }; if (twice) this.finish(); else this.addPoint(S.tool === 'area' ? { ll: this.back(p), name: '' } : this.spot(p)); return; }
    if (S.tool === 'marker') { const s = this.spot(p); this.putIcon(s.ll, s.name); return; }
    if (S.tool === 'label') { const s = this.spot(p), h = this.under(p); this.putLabel(s.ll, this.wordsFor(s.ll, h, s.name)); return; }
    if (d.pt !== undefined) { this.pickPoint(d.pt); return; }
    const m = this.hitMark(p); if (m) { this.clean(); this.setState({ mark: m.id, pt: null, step: null, menu: null }); return; } this.showMenu(p);
  };
  leave = () => { if (this.d || this.state.menu) return; this.clean(); this.hp = null; if (this.state.draft) this.draw(); };
  pickPoint(pt) { this.setState({ pt }, () => setTimeout(() => this.refs_.stopIn?.focus(), 30)); }
  showMenu(p) { const h = this.under(p); this.tip(''); this.path('hover', h.key ? this.C.outline(FRAME, this.cam, h.key) : ''); this.setState({ menu: { x: p[0], y: p[1], h, city: near(this.cam, p), area: this.areaAt(p) }, video: false }); }
  wordsFor(ll, h, city) { const at = this.looked; return city || (at && inBox(at.box, ll) && at.name) || h.name || (seaAt(ll) || {}).name; } /* what a label here is probably about: a city, the sea or desert that was just looked up, the country, or the water */
  setTool(tool) { this.clean(); this.hp = null; if (this.state.playing) this.stop(); this.refs_.stage.style.cursor = tool === 'move' ? 'grab' : 'crosshair'; this.setState({ tool, draft: null, mark: null, pt: null, step: null, aim: null, menu: null, video: false }); }

  /* ---- the camera ---- */
  legal(c) { return { lon: within(c.lon, -330, 330), lat: within(c.lat, -62, 76), deg: within(c.deg, CLOSEST, WIDEST) }; }
  wheel = (e) => { e.preventDefault(); if (this.cam) this.zoom(Math.exp(within(e.deltaY, -60, 60) * (e.ctrlKey ? .012 : .0028)), this.at(e)); };
  zoom(f, p) {
    const c = this.state.free || this.cam, deg = within(c.deg * f, CLOSEST, WIDEST); if (this.state.playing) this.stop(); let { lon, lat } = c;
    if (p) { const a = this.back(p, { ...c, tilt: 0 }), b = this.back(p, { ...c, deg, tilt: 0 }); lon += a[0] - b[0]; lat += a[1] - b[1]; } /* keeps what is under the pointer under the pointer */
    this.clean(); this.setState({ menu: null, video: false, free: this.legal({ lon, lat, deg }) });
  }
  goTo(cam) {
    this.clean(); cancelAnimationFrame(this.fly); if (this.state.playing) this.stop(); const a = { ...(this.state.free || this.cam) }, to = { ...cam, lon: nearLon(cam.lon, a.lon) }, T0 = performance.now(); if (calm()) { this.setState({ menu: null, free: to }); return; }
    const f = () => { if (this.dead) return; const p = Math.min(1, (performance.now() - T0) / 700), e = 1 - Math.pow(1 - p, 3); this.setState({ menu: null, free: { lon: a.lon + (to.lon - a.lon) * e, lat: a.lat + (to.lat - a.lat) * e, deg: a.deg * Math.pow(to.deg / a.deg, e) } }); if (p < 1) this.fly = requestAnimationFrame(f); }; f();
  }
  visit(p) { /* a place from "Find a place" */
    const cam = p.kind === 'city' ? { lon: p.lon, lat: p.lat, deg: 14 } : p.kind === 'nature' ? frameOf(p) : this.C.fit([p.key]); this.placeName = p.name; this.looked = p.kind === 'nature' ? p : null;
    if (this.state.asking) { const from = this.state.shots[this.state.sel].cam; this.placeName = null; this.newShot({ ...cam, lon: nearLon(cam.lon, from.lon) }, p.name); } else this.goTo(cam);
  }
  how() { return this.state.free && this.C.motion(this.state.shots[this.state.sel], { cam: this.state.free, marks: [] }); }
  /* ---- the view at one stop of a route the camera follows ---- */
  passes() { const own = this.own(), m = this.line(); return m && m.follow && own > 0 ? this.C.passes(this.state.shots, own) : null; }
  looking() { const { at, free, mark } = this.state; return at && free && at.id === mark ? at : null; } /* the stop whose view is being set */
  lookAt(i) { /* goes to the moment the route is there */
    const P = this.passes(), own = this.own(); if (!P) return; if (this.state.playing) this.stop(); this.kept = null; this.clean(); const m = this.line(), cam = { lon: P[i][1].lon, lat: P[i][1].lat, deg: P[i][1].deg }, start = this.C.plan(this.state.shots)[own].t0;
    this.setState({ sel: own, t: Math.min(start + P[i][0] + .001, this.endOf(own)), free: cam, at: { id: m.id, i, was: cam, name: (m.names || [])[i] || (i ? (i === m.pts.length - 1 ? 'the end' : 'this stop') : 'the start') }, ask: null, menu: null, draft: null, tool: 'move', pt: null, playing: false, video: false });
  }
  keepView(then) {
    const { i, id } = this.looking(), own = this.own(), f = this.state.free; this.edit((shots) => { const s = shots[own], m = s.marks.find((x) => x.id === id), v = { ...f, lon: nearLon(f.lon, m.pts[i][0]) }; if (i === m.pts.length - 1) { s.cam = v; delete s.stay; } else setViews(m, viewsOf(m).map((x, j) => (j === i ? v : x)));
      this.giveTime(shots, own); return { sel: own, free: null, at: null, then: then || (() => { if (!calm()) this.play(this.C.plan(this.state.shots)[own].t0, this.endOf(own)); }) }; });
  }
  dropView(i) { const own = this.own(); this.edit((shots) => { const m = shots[own].marks.find((x) => x.id === this.state.mark); setViews(m, viewsOf(m).map((x, j) => (j === i ? null : x))); return { sel: own, free: null, at: null }; }); }
  giveTime(shots, own) { /* a shot gets longer for its views, unless somebody chose the time */
    const s = shots[own], want = Math.ceil(this.C.passes(shots, own).calm * 2) / 2, held = s.set || shots.some((_, j) => j >= own && pinned(shots, j)); if (!held && s.marks.some((m) => m.views) && want > s.secs && this.C.total(shots) + want - s.secs <= LONGEST) relength(shots, shots.map((q) => (q === s ? want : q.secs)));
  }

  useHere(then) { this.edit((x) => { const s = x[this.state.sel]; s.cam = { ...this.state.free }; delete s.stay; if (this.placeName && !s.marks.length) s.name = this.placeName; this.placeName = null; return { free: null, then }; }); }
  panHere(after) { const c = { ...this.state.free }; let n = this.placeName; if (!n) { const h = this.C.hit(FRAME, { ...c, tilt: 0 }, 640, 360); n = h.name || (seaAt([c.lon, c.lat]) || {}).name || 'Shot ' + (this.state.shots.length + 1); } this.placeName = null; this.newShot(c, n, after); }
  goBack() { this.placeName = null; this.setState({ free: null, ...(this.looking() ? { at: null, t: this.endOf(this.state.sel) } : {}) }); }
  stayHere() { /* a shot that goes on with the view of the last one, for when only what is on the map changes */ this.edit((x) => { const i = x.length, was = x[i - 1]; this.slot(x, i, { name: 'Shot ' + (i + 1), cam: this.C.ends(x, i - 1), stay: was.id, ...(was.angle ? { angle: was.angle } : {}), ...(was.still ? { still: true } : {}) }); return { sel: i, mark: null, free: null, menu: null, asking: false, then: () => this.setState({ t: this.endOf(i) }) }; }); }
  setCut(i, cut) { this.edit((x) => { if (cut) x[i].cut = true; else delete x[i].cut; return { sel: i, mark: null, free: null, then: () => { if (!calm()) { const t = this.C.plan(this.state.shots)[i].t0; this.play(Math.max(0, t - .8), this.endOf(i)); } } }; }); }
  setAngle(v) { this.shotSet({ still: v === 'flat' || undefined, angle: v === 'low' ? 'low' : undefined }); }
  nextShot() { this.setState({ asking: true, menu: null, tool: 'move', draft: null, video: false }); this.refs_.find?.focus(); }

  /* ---- keys ---- */
  keys = (e) => {
    const el = e.target, typing = /INPUT|SELECT|TEXTAREA/.test(el.tagName) && el.type !== 'range' && el.type !== 'checkbox', free = !typing || el.dataset.map !== undefined;
    if (e.defaultPrevented) return;
    if (e.key === 'Escape') { this.clean(); this.hp = null; this.setState({ menu: null, draft: null, tool: 'move', video: false, asking: false, ask: null, pt: null, aim: null }); if (typing) el.blur(); }
    else if (e.key === 'Enter' && this.state.draft && !typing && el.tagName !== 'BUTTON') this.finish();
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && free) { e.preventDefault(); this.undoAt = performance.now(); this.step(!e.shiftKey); }
    else if ((e.key === 'Backspace' || e.key === 'Delete') && !typing) { if (this.state.draft) this.backPoint(); else if (this.cur()) this.removePart(); }
    else if (e.key === ' ' && !typing && el.tagName !== 'BUTTON') { e.preventDefault(); this.toggle(); }
  };
  menuKey(n) { /* the same things chosen from the menus at the top of the screen */
    if (n === 'home') { this.props.onHome(); return; } if (n === 'guide') { if (this.state.playing) this.stop(); this.setState({ guide: 0 }); return; } if (performance.now() - (this.undoAt || -1e9) < 120) return; const el = document.activeElement;
    if (el && el.tagName === 'INPUT' && el.dataset.map === undefined && el.type === 'text') document.execCommand(n); else this.step(n === 'undo');
  }

  render() {
    return (<div className="edit">
      <Bar ed={this} job={this.props.job} />
      <div className="work"><Tools ed={this} /><Stage ed={this} /><Panel ed={this} /></div>
      <Shots ed={this} />
      {this.state.guide !== null && !this.state.playing && !this.state.video && <Guide at={this.state.guide} onNext={() => this.setState((s) => ({ guide: s.guide + 1 }))} onDone={() => { this.setState({ guide: null }); this.props.onGuided(); }} />}
    </div>);
  }
}
