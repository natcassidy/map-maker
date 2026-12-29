/* One open clip. This class holds what the maker is doing and changes the clip; the pieces of the screen are in Stage, Panel and Shots. It works like the Editor of the map app, so what you know there holds here. */
import { Component } from 'react';
import { alter, allPages, bare, changePage, clearUntil, clock, copyShots, followShots, least, LONGEST, newId, pageMark, pageOf, pageShot, papers, place, POINTS, quoteName, relength, retime, share, shotOf, stand, timed } from './clips.js';
import { linesOf, onWords, recall } from './read.js';
import { find, nearest, passage, sentence, short } from './words.js';
import { warm } from './finder.js';
import { hold, picture } from '../../app/ui/pictures.js';
import { Bar } from './Bar.jsx';
import { Stage, Tools } from './Stage.jsx';
import { Panel } from './Panel.jsx';
import { Shots } from './Shots.jsx';

const FRAME = { width: 1280, height: 720 }, UNDO = 60, CLOSEST = 60, LOOKS = ['field', 'night', 'news', 'clean'];
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, within = (v, a, b) => Math.max(a, Math.min(b, v)), HABITS = 'habits';
const habits = () => { try { return JSON.parse(localStorage.getItem(HABITS)) || {}; } catch { return {}; } };

export class Editor extends Component {
  constructor(props) {
    super(props); const c = props.clip, h = habits(); this.C = window.PageCore; this.refs_ = {}; this.made = {}; this.knobs = [];
    this.state = {
      name: c.name, look: c.look, shots: copyShots(c.shots), sel: 0, mark: papers(c.shots).length ? null : allPages(c.shots)[0].id, t: c.shots[0].secs - .01, playing: false, solo: false, started: {}, past: [], future: [],
      tool: papers(c.shots).length ? 'highlight' : 'move', free: null, ask: null, asking: false, light: false, trim: false, video: false, kind: 'map', len: null, short: null,
      style: h.style || 'marker', dim: h.dim !== false, pace: h.pace || 'read', zoom: h.zoom !== false, ink: 0, pstyle: 'label', hand: h.hand !== false, /* how the next highlight or note will be: the way the last one was */
    };
    this.told = props.how === 'fresh' ? null : this.state; window.app = this; /* for tests */
  }
  r = (n) => this.made[n] || (this.made[n] = (el) => { this.refs_[n] = el; });

  componentDidMount() {
    this.off = [this.C.whenReady(() => { if (!this.state.playing) this.draw(); }), onWords(() => this.forceUpdate())]; papers(this.state.shots).forEach((p) => recall(p.src));
    const c = this.refs_.stage; c.addEventListener('wheel', this.wheel, { passive: false }); this.fitStage(); this.watch = new ResizeObserver(() => this.fitStage()); this.watch.observe(c); window.addEventListener('keydown', this.keys); this.report(); this.paint();
  }
  componentWillUnmount() { this.dead = true; hold(false); cancelAnimationFrame(this.raf); cancelAnimationFrame(this.fly); clearTimeout(this.lazy); this.off.forEach((f) => f()); this.watch.disconnect(); this.refs_.stage?.removeEventListener('wheel', this.wheel); window.removeEventListener('keydown', this.keys); if (window.app === this) window.app = null; }
  componentDidUpdate(_, was) {
    this.report(); if (this.touched && document.activeElement === document.body) this.refs_.stage?.focus({ preventScroll: true });
    if (was.mark !== this.state.mark || was.playing !== this.state.playing) document.querySelector('.marks [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (was.sel !== this.state.sel) document.querySelector('.card.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (!this.state.playing) this.paint(); if (was.playing !== this.state.playing) hold(this.state.playing);
  }
  report() { const { shots, name, look } = this.state, t = this.told; if (t && t.shots === shots && t.name === name && t.look === look) return; this.told = { shots, name, look }; this.past = this.props.job; this.props.onChange({ id: this.props.clip.id, name, look, shots }); }
  remember(o) { this.setState(o); try { localStorage.setItem(HABITS, JSON.stringify({ ...habits(), ...o })); } catch { /* then it starts from the usual again */ } }

  /* ---- drawing ---- */
  fitStage() { const c = this.refs_.stage; if (!c || !c.clientWidth) return; const w = this.slow ? 1280 : within(2 * Math.round(c.clientWidth * devicePixelRatio / 2), 960, 1920); if (c.width === w) return; c.width = w; c.height = Math.round(w * 9 / 16); this.draw(); }
  paint() {
    this.draw(); clearTimeout(this.lazy); this.lazy = setTimeout(() => { const { shots, look, sel } = this.state; let id = '', end = 0, mine = 0; shots.forEach((s, i) => { end += s.secs; id += JSON.stringify(s); if (i === sel) mine = end; picture(this.refs_['c' + s.id], look + id, shots, end - .01, look, undefined, true); }); LOOKS.forEach((k) => picture(this.refs_['look' + k], k + sel + id, shots, mine - .01, k, undefined, true)); }, 60);
  }
  angled(cam) { return { x: cam.x, y: cam.y, w: cam.w, angle: this.C.angle({ ...this.state.shots[this.state.sel], cam }) }; }
  scene(t) {
    const S = this.state, f = this.C.frame(S.shots, t, S.look, { clear: this.clear() }); if (S.playing) return f;
    if (S.free) f.cam = this.angled(S.free); if (S.free || S.light) f.marks = f.marks.map((m) => ({ ...m, lit: 0 })); return f; /* while looking for the next words the whole page is light */
  }
  draw(t = this.state.t) {
    const c = this.refs_.stage; if (!c || this.dead) return null; const f = this.scene(t); this.cam = f.cam; this.shown = f.marks; this.C.render(c, f); this.extras();
    if (this.refs_.scrub) this.refs_.scrub.value = f.t; if (this.refs_.clock) this.refs_.clock.textContent = f.t.toFixed(1); this.state.shots.forEach((s, i) => { const b = this.refs_['b' + s.id]; if (b) b.style.width = (this.state.playing ? (i < f.shot ? 100 : i === f.shot ? f.local * 100 : 0) : 0) + '%'; }); return f;
  }
  clear() { return this.state.video && this.state.kind === 'clear' && this.props.job.state !== 'making'; }
  endOf(i, shots = this.state.shots) { return shots.slice(0, i + 1).reduce((a, s) => a + s.secs, 0) - .01; }
  total() { return this.C.total(this.state.shots); }

  /* ---- playing ---- */
  play(a, b) { /* all of it, or just from a to b to show a change */
    cancelAnimationFrame(this.raf); this.clean(); const S = this.state, solo = a !== undefined, end = this.total() + 2, from = solo ? a : S.t > end - 2.2 || S.sel === S.shots.length - 1 ? 0 : S.sel ? this.C.plan(S.shots)[S.sel].t0 : 0, to = b === undefined ? end : b, run = this.run = {}; this.kept = solo && S.free ? { free: S.free } : null; let T0, sig = '', before, n = 0, took = 0;
    this.setState({ playing: true, solo, free: null, ask: null, asking: false, light: false, trim: false, video: false, mark: solo ? S.mark : null }, () => { if (this.run !== run || !this.state.playing) return; T0 = before = performance.now(); this.raf = requestAnimationFrame(tick); }); /* not before the screen knows it is playing */
    const tick = () => {
      if (this.dead || this.run !== run || !this.state.playing) return; const now = performance.now(), t = Math.min(from + (now - T0) / 1000, to), f = this.draw(t); if (!f) return; if (n++) took += now - before; before = now; if (n === 40 && took / 39 > 34 && !this.slow) { this.slow = true; this.fitStage(); }
      const on = {}; f.marks.forEach((m) => { on[m.id] = 1; }); const s = f.shot + Object.keys(on).join(); if (s !== sig) { sig = s; this.setState({ sel: f.shot, started: on }); } if (t < to) this.raf = requestAnimationFrame(tick); else this.setState({ playing: false, t: Math.min(t, end - 2.01), ...this.restore() });
    };
  }
  stop() { cancelAnimationFrame(this.raf); this.setState({ playing: false, t: Math.min(+this.refs_.scrub.value, this.total() - .01), ...this.restore() }); }
  restore() { const k = this.kept; this.kept = null; return k || {}; }
  toggle = () => { if (this.state.playing) this.stop(); else if (this.unused()) this.setAsk('play'); else this.play(); };

  /* The view was moved, and nobody said yet what for. Play and Make video would leave it out, so they ask first. */
  unused() { const { free: f, shots, sel, asking } = this.state; if (!f || asking) return false; const c = shots[sel].cam; return Math.abs(Math.log(f.w / c.w)) > .03 || Math.hypot(f.x - c.x, f.y - c.y) > c.w * .015; }
  setAsk(go) { this.clean(); this.setState((st) => ({ ask: { view: st.free, go }, video: false })); }
  asked() { const { ask, free } = this.state; return ask && free && ask.view === free ? ask.go : null; }
  answer(how) { const then = this.asked() === 'video' ? () => this.setState({ video: true }) : () => this.play(); if (how === 'here') this.useHere(then); else if (how === 'new') this.goHere(then); else this.setState({ free: null }, then); }
  openVideo() { this.clean(); if (this.state.playing) this.stop(); if (!this.state.video && this.unused()) this.setAsk('video'); else this.setState((st) => ({ video: !st.video, free: null, asking: false, trim: false })); }
  scrub(v) { cancelAnimationFrame(this.raf); const { shots } = this.state; let i = 0, a = 0; while (i < shots.length - 1 && v >= a + shots[i].secs) { a += shots[i].secs; i++; } this.setState({ ...this.rest(), t: v, sel: i }); }
  rest() { return { playing: false, mark: null, free: null, ask: null, asking: false, light: false, trim: false, video: false }; }
  pickShot(i, mark = null) { cancelAnimationFrame(this.raf); this.clean(); this.setState({ ...this.rest(), sel: i, mark, t: this.endOf(i) }); }

  /* ---- changing the clip, and undo ---- */
  now() { const S = this.state; return { shots: S.shots, look: S.look, sel: S.sel }; }
  memory() { return { past: this.state.past.concat([this.now()]).slice(-UNDO), future: [] }; }
  edit(change, more) { /* `change` gets a copy of the shots to alter, and may answer with other things to set. `then` runs afterwards */
    const S = this.state, shots = copyShots(S.shots), { then, ...res } = change(shots) || {}, sel = res.sel === undefined ? S.sel : res.sel; this.typing = null; retime(shots); this.setState({ shots, ...this.memory(), sel, t: this.endOf(sel, shots), len: null, short: null, ...more, ...res }, then);
  }
  type(field, change) { /* typing or dragging counts as one change for Undo */ const more = this.typing === field ? {} : this.memory(); this.typing = field; this.setState((st) => { const shots = change(st.shots); return { ...more, shots, t: st.free ? st.t : this.endOf(st.sel, shots) }; }); }
  step(back) {
    const S = this.state, [a, b] = back ? ['past', 'future'] : ['future', 'past']; if (!S[a].length) return; cancelAnimationFrame(this.raf); this.typing = null; this.clean(); const x = S[a][S[a].length - 1], sel = Math.min(x.sel, x.shots.length - 1);
    this.setState({ ...this.rest(), [a]: S[a].slice(0, -1), [b]: S[b].concat([this.now()]), ...x, sel, len: null, short: null, t: this.endOf(sel, x.shots) });
  }
  cur() { for (const s of this.state.shots) for (const m of s.marks) if (m.id === this.state.mark) return m; return null; }
  own() { return shotOf(this.state.shots, this.state.mark); }
  tweak(o) { this.edit((shots) => shots.forEach((s) => s.marks.forEach((m) => { if (m.id !== this.state.mark) return; Object.assign(m, o); Object.keys(o).forEach((k) => { if (m[k] === undefined) delete m[k]; }); }))); }
  tidyPages(shots) { /* after shots changed places: a page is on the desk before anything is marked on it */
    allPages(shots).forEach((p) => { const own = shotOf(shots, p.id), needs = shots.findIndex((s) => s.on === p.id || s.marks.some((m) => m.page === p.id)); if (needs >= 0 && needs < own) { shots[own].marks = shots[own].marks.filter((m) => m !== p); shots[needs].marks.unshift(p); } });
  }
  slot(shots, i, s) { const ids = shots.map((q) => q.id), was = shots[i - 1] || {}; shots.splice(i, 0, { id: newId(), marks: [], secs: 3, ...(was.angle ? { angle: was.angle } : {}), ...(was.still ? { still: true } : {}), ...s }); followShots(ids, shots); }
  moveShot(d) { this.edit((x) => { const i = this.state.sel, ids = x.map((s) => s.id); [x[i], x[i + d]] = [x[i + d], x[i]]; followShots(ids, x); this.tidyPages(x); return { sel: i + d, mark: null }; }); }
  dropShot(x, i) { /* a page that is still needed later moves on to the next shot */
    const ids = x.map((s) => s.id), gone = x[i]; x.splice(i, 1); gone.marks.filter((m) => m.kind === 'page').reverse().forEach((p) => { const n = x.findIndex((s) => s.on === p.id || s.marks.some((m) => m.page === p.id)); if (n >= 0) x[n].marks.unshift({ ...p, how: 'there' }); }); const left = new Set(allPages(x).map((p) => p.id)); x.forEach((s) => { s.marks = s.marks.filter((m) => m.page === undefined || left.has(m.page)); }); followShots(ids, x);
  }
  canDropShot() { const { shots, sel } = this.state; if (shots.length < 2) return false; const x = copyShots(shots); this.dropShot(x, sel); return allPages(x).length > 0; }
  removeShot() { this.edit((x) => { this.dropShot(x, this.state.sel); return { sel: Math.max(0, this.state.sel - 1), mark: null, free: null }; }); }
  shotSet(o) { this.edit((x) => { const s = x[this.state.sel]; Object.assign(s, o); Object.keys(o).forEach((k) => { if (s[k] === undefined) delete s[k]; }); return { free: null }; }); }
  setLook(look) { this.edit(() => ({ look })); }

  /* ---- marking words ---- */
  sees(cam, page, boxes, room = .02) { const c = this.angled(cam); return boxes.every((r) => this.C.corners(r).every((q) => { const d = this.C.onDesk(page, q[0], q[1]), p = this.C.project(FRAME, c, d[0], d[1]); return p[0] > 1280 * room && p[0] < 1280 * (1 - room) && p[1] > 720 * room && p[1] < 720 * (1 - room); })); }
  close(cam, page, boxes) { return this.sees(cam, page, boxes) && (boxes[0][3] - boxes[0][1]) * (page.size || 1) * 1280 / cam.w > 30; } /* near enough to read without effort */
  quote(page, p) { /* p: a passage from words.js. The camera moves to it in a shot of its own, unless it can be read well from where it is, or the maker wants it to stay */
    const S = this.state, own = shotOf(S.shots, page.id), at = within(S.sel, own, clearUntil(S.shots, page.id)), free = at === S.sel && !S.asking ? S.free : null, cam = S.shots[at].cam, tight = { by: true };
    const go = S.zoom ? (free && this.close(free, page, p.boxes) ? free : this.close(cam, page, p.boxes) && !S.asking ? null : tight) : this.sees(cam, page, p.boxes) && !S.asking ? null : free && this.sees(free, page, p.boxes) ? free : tight;
    const m = { id: newId(), kind: 'hl', page: page.id, style: p.cut ? 'lift' : S.style, when: 'after', ...(p.cut ? { cut: p.cut } : {}), ...(S.ink ? { ink: S.ink } : {}), ...(S.dim ? { dim: true } : {}), ...(S.pace === 'quick' ? { pace: 'quick' } : {}), boxes: p.boxes, text: p.text, ...(p.from ? { from: p.from, to: p.to } : {}), name: p.cut ? 'Lifted out' : quoteName(p.text) }; let i = at;
    this.edit((shots) => {
      if (go) { i = at + 1; this.slot(shots, i, { name: p.text ? short(bare(p.text), 26) : 'Close up', cam: go === tight ? this.C.fitWords(page, p.boxes) : { ...go }, on: page.id, by: m.id, ...(go === tight ? {} : { mine: true }) }); } shots[i].marks.push(m);
      return { sel: i, mark: m.id, free: null, asking: false, light: false, then: () => { if (calm()) return; const P = this.C.plan(this.state.shots)[i], w = P.m[P.m.length - 1]; this.play(go ? P.t0 : P.t0 + w[0], P.t0 + P.secs - .01); } };
    });
  }
  zoomed(m) { const s = this.state.shots[this.own()]; return !!s && s.by === m.id; }
  canStay(m) { const i = this.own(), s = this.state.shots[i], w = this.state.shots[i - 1]; return !this.zoomed(m) || (!!w && this.sees(w.cam, pageOf(this.state.shots, m.page), m.boxes, 0) && s.marks.every((x) => x.kind !== 'page')); }
  setZoom(on) { /* gives a highlight a shot of its own, or puts it into the shot before */
    const id = this.state.mark, i = this.own(), m = this.cur(); this.remember({ zoom: on }); if (on === this.zoomed(m)) return;
    this.edit((x) => {
      if (on) { x[i].marks = x[i].marks.filter((q) => q.id !== id); this.slot(x, i + 1, { name: short(bare(m.text || 'Close up'), 26), cam: this.C.fitWords(pageOf(x, m.page), m.boxes), on: m.page, by: id }); delete m.at; x[i + 1].marks.push({ ...m }); return { sel: i + 1, free: null, then: () => this.showShot(i + 1) }; }
      const ids = x.map((s) => s.id), went = x.splice(i, 1)[0]; x[i - 1].marks.push(...went.marks.map((q) => { const { at, ...rest } = q; return rest; })); followShots(ids, x); return { sel: i - 1, free: null, then: () => this.showShot(i - 1) }; /* eslint-disable-line no-unused-vars */
    });
  }
  showShot(i) { if (!calm()) this.play(this.C.plan(this.state.shots)[i].t0, this.endOf(i)); }
  showMoment(id, lead = .3) { if (!calm()) setTimeout(() => { if (this.dead || this.state.playing) return; const own = shotOf(this.state.shots, id), P = this.C.plan(this.state.shots)[own], j = own < 0 ? -1 : this.state.shots[own].marks.findIndex((x) => x.id === id); if (j >= 0) this.play(Math.max(P.t0, P.t0 + P.m[j][0] - lead), Math.min(this.total(), P.t0 + P.m[j][0] + P.m[j][1] + .5)); }, 30); }
  setStyle(style) { this.remember({ style }); if (this.cur()) { this.tweak({ style }); this.showMoment(this.state.mark); } }
  habit(o) { this.remember(o); const m = this.cur(); if (m && m.kind === 'hl') { const v = { ...o }; if ('dim' in v) v.dim = v.dim || undefined; if ('pace' in v) { v.pace = v.pace === 'quick' ? 'quick' : undefined; v.secs = undefined; } this.tweak(v); this.showMoment(m.id); } }
  setTakes(v) { if (!(v > 0)) return; this.tweak({ secs: within(Math.round(v * 100) / 100, .2, 60) }); this.showMoment(this.state.mark); }

  /* ---- notes ---- */
  putPoint(p) {
    const S = this.state, q = this.back(p), page = this.pageAt(q), style = S.pstyle, d = page ? this.C.onPage(page, ...this.lowered(page, q)) : q, seen = this.inView(S.shots[S.sel].cam, q), here = seen && S.free ? S.free : null, i = seen ? S.sel : S.sel + 1, text = style === 'label' ? 'Your words' : '';
    const m = { id: newId(), kind: 'point', style, text, x: d[0], y: d[1], unit: this.cam.w / 1280, when: 'after', ...(page ? { page: page.id } : {}), ...(style === 'circle' ? { rx: 110, ry: 74 } : {}), ...(S.hand ? { hand: true } : {}), name: POINTS[style] + (text ? ': ' + text : '') };
    this.edit((x) => { if (!seen) this.slot(x, i, { name: 'Close up', cam: { ...S.free }, on: page ? page.id : S.shots[S.sel].on, mine: true }); x[i].marks.push(m); return { sel: i, mark: m.id, free: here, asking: false, tool: 'move', then: () => { const w = this.refs_.words; if (w) { w.focus(); w.select(); } } }; });
  }
  inView(cam, q) { const p = this.C.project(FRAME, this.angled(cam), q[0], q[1]); return p[0] > 10 && p[0] < 1270 && p[1] > 10 && p[1] < 710; }
  setWords(v) { this.type('words', (shots) => alter(shots, this.state.mark, (m) => { m.text = v; m.name = POINTS[m.style] + (v ? ': ' + v.replace(/\n/g, ' ') : ''); })); }

  removeMark() {
    const id = this.state.mark, m = this.cur(), own = this.own(); if (!m || (m.kind === 'page' && allPages(this.state.shots).length < 2)) return;
    this.edit((x) => { let sel = this.state.sel; x.forEach((s) => { s.marks = s.marks.filter((q) => q.id !== id && q.page !== id); }); for (let i = x.length - 1; i >= 0; i--) if (x.length > 1 && !x[i].marks.length && (x[i].by === id || x[i].on === id)) { const ids = x.map((s) => s.id); x.splice(i, 1); followShots(ids, x); if (i <= sel) sel--; } /* the shot that was only there for it goes too */ x.forEach((s) => { if (s.on === id) { delete s.on; delete s.whole; } }); return { mark: null, trim: false, free: null, sel: within(own === this.state.sel ? sel : this.state.sel, 0, x.length - 1) }; });
  }

  /* ---- pages ---- */
  addPage(page, beside) {
    recall(page.src); const S = this.state, pages = papers(S.shots), last = pageOf(S.shots, S.shots[S.sel].on) || pages[pages.length - 1], m = pageMark(page, { how: 'drop' }); Object.assign(m, place(m, last, beside, pages.length + 1)); if (beside) m.how = 'there';
    this.edit((x) => { const i = this.state.sel + 1; this.slot(x, i, pageShot(m)); return { ...this.rest(), sel: i, tool: 'highlight', then: () => this.showShot(i) }; });
  }
  setPage(o, field) { const id = this.state.mark, go = (shots) => { const x = copyShots(shots); changePage(x, id, o); return x; }; if (field) this.type(field, go); else this.edit((x) => { changePage(x, id, o); }); }
  layPage(beside) { /* on top of the page before it, or beside it */
    const m = this.cur(), pages = papers(this.state.shots), i = pages.findIndex((p) => p.id === m.id), last = pages[i - 1]; if (!last) return; const o = place(m, last, beside, i + 1); this.edit((x) => { changePage(x, m.id, o); return { free: null, then: () => this.showShot(this.own()) }; });
  }
  isBeside(m) { const pages = papers(this.state.shots), last = pages[pages.findIndex((p) => p.id === m.id) - 1]; if (!last) return false; const a = this.C.boxOf(last), b = this.C.boxOf(m); return b[0] >= a[2] - 40 || b[2] <= a[0] + 40; }
  swapPage(id, page) { /* the words of a typed page were changed: what was marked is looked up again */
    recall(page.src); const lines = linesOf(page.src) || [], lost = [];
    this.edit((x) => { changePage(x, id, { src: page.src, w: page.w, h: page.h, name: page.name, typed: page.typed, crop: undefined }); const p = pageOf(x, id); x.forEach((s) => { s.marks = s.marks.filter((m) => { if (m.kind !== 'hl' || m.page !== id) return true; const q = m.text && find(lines, m.text)[0]; if (!q) { lost.push(short(m.text || 'a part', 30)); return false; } Object.assign(m, { boxes: q.boxes, from: q.from, to: q.to, text: q.text, name: quoteName(q.text) }); if (s.by === m.id && !s.mine) s.cam = this.C.fitWords(p, q.boxes); return true; }); }); for (let i = x.length - 1; i > 0; i--) if (x[i].by !== undefined && !x[i].marks.length) this.dropShot(x, i); return { sel: Math.min(this.state.sel, x.length - 1), mark: id }; });
    if (lost.length) this.props.app.setState({ note: 'These words are not on the page any more, so their highlight is gone: ' + lost.join(', ') + '.' });
  }

  /* ---- cutouts. A cutout on the desk is a page with `cut`; something lifted out of a photo is a highlight with `cut` ---- */
  addCut(p) { /* into the shot that is open, where there is room. If the view was moved, or the maker asked what comes next, into a new shot there */
    const S = this.state, own = S.asking || this.unused(), cam = own ? S.free : S.shots[S.sel].cam, m = pageMark(p, { when: 'after' }); Object.assign(m, stand(m, cam, S.shots, S.sel));
    this.edit((x) => { let i = S.sel; if (own) { i++; const on = this.current(); this.slot(x, i, { name: short(m.name, 26), cam: { x: cam.x, y: cam.y, w: cam.w }, ...(on ? { on: on.id } : {}), mine: true }); } x[i].marks.push(m); return { ...this.rest(), sel: i, mark: m.id, tool: 'move', then: () => this.showMoment(m.id) }; });
  }
  cutFrom(page, at) { warm(); this.props.app.setState({ cut: { photo: { src: page.src, w: page.w, h: page.h, name: page.name }, at, does: 'Lift it out', done: (o) => { const p = pageOf(this.state.shots, page.id); if (p) this.quote(p, { boxes: [o.crop], text: '', cut: o.cut }); this.setState({ tool: 'move' }); } } }); }
  recut() { /* the outline of the picked one is changed */
    const m = this.cur(), P = m.kind === 'page' ? m : pageOf(this.state.shots, m.page), id = m.id; this.props.app.setState({ cut: { photo: { src: P.src, w: P.w, h: P.h, name: P.name }, was: { cut: m.cut, crop: m.kind === 'page' ? m.crop : m.boxes[0] }, does: 'Use it', done: (o) => { if (m.kind === 'page') this.setPage({ cut: o.cut, crop: o.crop }); else this.edit((x) => { x.forEach((s) => { s.marks.forEach((q) => { if (q.id === id) Object.assign(q, { cut: o.cut, boxes: [o.crop] }); }); if (s.by === id && !s.mine) s.cam = this.C.fitWords(P, [o.crop]); }); }); } } });
  }
  shownOf(id) { return (this.shown || []).find((m) => m.id === id); }
  raised(P, d) { const m = P && P.cut && (this.shownOf(P.id) || P); return m ? this.C.raise(this.cam, m, d) : d; } /* where a point of a cutout is seen, and what point of it is under a place on the desk */
  lowered(P, d) { const m = P && P.cut && (this.shownOf(P.id) || P); return m ? this.C.lower(this.cam, m, d) : d; }

  /* ---- length ---- */
  setTotal(v) { const n = share(this.state.shots, v, LONGEST, least(this.state.shots)); if (n.words) { this.setState({ short: n, len: String(v) }); return; } this.edit((x) => { relength(x, n.secs); x.forEach((s) => { s.set = s.set || 'total'; }); }); }
  commitLen() { const { len } = this.state; if (len === null) return; const v = Math.round(parseFloat(String(len).replace(',', '.')) * 10) / 10; if (!(v > 0) || Math.abs(v - this.total()) < .04) { this.setState({ len: null, short: null }); return; } this.setTotal(v); }
  setSecs(i, v) { if (!(v >= .5)) return; this.edit((x) => { relength(x, x.map((s, j) => (j === i ? Math.min(LONGEST, Math.round(v * 10) / 10) : s.secs))); x[i].set = 'shot'; return { sel: i, free: null }; }); }
  autoSecs() { this.edit((x) => { delete x[this.state.sel].set; }); }
  setAt(t) { /* when the picked thing appears, in seconds of the clip. Answers what to say if that was not possible */
    const own = this.own(), P = this.C.plan(this.state.shots)[own], s = this.state.shots[own], id = this.state.mark, most = s.set ? P.secs - .3 : LONGEST, at = Math.round(within(t - P.t0, 0, most) * 100) / 100; this.edit((x) => { x[own].marks.forEach((m) => { if (m.id === id) m.at = at; }); }); this.showMoment(id, .6);
    return t < P.t0 - .005 ? `This shot starts at ${clock(P.t0)} seconds.` : t > P.t0 + most + .005 ? `This shot ends at ${clock(P.t0 + P.secs)} seconds. You typed its length yourself.` : null;
  }

  /* ---- where things are. Everything is measured on a 1280 x 720 frame ---- */
  at(e) { const b = this.refs_.stage.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * 1280, (e.clientY - b.top) / b.height * 720]; }
  px(x, y) { return this.C.project(FRAME, this.cam, x, y); }
  back(p, cam = this.cam) { return this.C.back(FRAME, cam, p[0], p[1]); }
  pageAt(q) { const l = (this.shown || []).filter((m) => m.kind === 'page').reverse(); return l.filter((m) => m.layer !== 'back').concat(l.filter((m) => m.layer === 'back')).find((m) => { const d = this.lowered(m, q), p = this.C.onPage(m, d[0], d[1]); return this.C.within(m, p[0], p[1]); }) || null; }
  spotOf(m) { const P = m.page !== undefined && pageOf(this.state.shots, m.page); return P ? this.raised(P, this.C.onDesk(P, m.x, m.y)) : [m.x, m.y]; }
  hitPoint(p) {
    const l = (this.shown || []).filter((m) => m.kind === 'point').reverse(); return l.find((m) => { const s = this.spotOf(m), a = this.px(s[0], s[1]), z = 1280 / this.cam.w * (m.unit || 1) * (m.size || 1), x = (p[0] - a[0]) / z, y = (p[1] - a[1]) / z, rows = String(m.text || '').split('\n'), long = Math.max(...rows.map((r) => r.length)) * (m.hand ? 22 : 20), near = 8 / z, on = (x0, y0) => m.text && x > x0 - near && x < x0 + long + near && Math.abs(y - y0) < rows.length * 24 + near;
      if (m.style === 'circle') { const d = Math.hypot(x / m.rx, y / m.ry); return (d > .72 && d < 1 + 16 / z / m.ry) || on(m.rx + 18, -m.ry * .5); } if (m.style === 'arrow') return (x > -14 - near && x < 126 + near && y < 14 + near && y > -100 - near && Math.hypot(x - 120, y - 20) > 78) || on(134, -84); return on(-long / 2, 0); }) || null;
  }
  hitQuote(q) { const l = (this.shown || []).filter((m) => m.kind === 'hl').reverse(), top = this.pageAt(q); return top && l.find((m) => { if (m.page !== top.id) return false; const p = this.C.onPage(top, q[0], q[1]); return m.boxes.some((r) => p[0] > r[0] - 4 && p[0] < r[2] + 4 && p[1] > r[1] && p[1] < r[3]); }); }
  wordAt(page, q) { const l = linesOf(page.src); return l && l.length ? nearest(l, ...this.C.onPage(page, q[0], q[1])) : null; }
  current() { const S = this.state, on = pageOf(S.shots, S.shots[S.sel].on), all = papers(S.shots); return (on && !on.cut ? on : null) || all.filter((p) => shotOf(S.shots, p.id) <= S.sel).pop() || all[0]; } /* the page one is working on. None, if there are only cutouts */

  /* ---- what is drawn over the picture while working, and never in the video ---- */
  path(n, d) { this.refs_[n]?.setAttribute('d', d); }
  ring(x, y, r) { return `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`; }
  quads(page, boxes) { return boxes.map((r) => 'M' + this.C.corners(r).map((c) => { const d = this.raised(page, this.C.onDesk(page, c[0], c[1])), p = this.px(d[0], d[1]); return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L') + 'Z').join(''); }
  clean() { this.path('hover', ''); this.path('sel', ''); }
  extras() {
    const S = this.state, m = this.cur(), k = []; let sheet = '', frame = ''; const put = (kind, page, x, y) => { const d = page ? this.raised(page, this.C.onDesk(page, x, y)) : [x, y], p = this.px(d[0], d[1]); k.push({ kind, x: p[0], y: p[1] }); };
    if (!S.playing && this.cam && !S.video) {
      if (m && this.shown.some((x) => x.id === m.id)) {
        if (m.kind === 'hl' && m.style !== 'lift' && (m.style !== 'tear' || S.free || S.light || S.shots[S.sel].by !== m.id)) { const P = pageOf(S.shots, m.page), a = m.boxes[0], z = m.boxes[m.boxes.length - 1]; if (m.from) { put('from', P, a[0], a[3]); put('to', P, z[2], z[3]); } else { put('corner0', P, a[0], a[1]); put('corner1', P, a[2], a[3]); } }
        if (m.kind === 'page') { const r = this.C.rect(m), x = (r[0] + r[2]) / 2, y = (r[1] + r[3]) / 2; sheet = this.quads(m, [r]); if (m.cut) put('size', m, m.flip ? r[0] : r[2], r[1]); if (S.trim) [[x, r[1]], [r[2], y], [x, r[3]], [r[0], y]].forEach((q, i) => put('trim' + i, m, q[0], q[1])); }
        if (m.kind === 'point' && m.style === 'circle') { const s = this.spotOf(m), z = (m.unit || 1) * (m.size || 1); put('round', null, s[0] + m.rx * .74 * z, s[1] + m.ry * .74 * z); }
      }
      if (S.free && !S.asking && !S.trim) { /* where the camera was, and an arrow to where it is now */
        const c = this.angled(S.shots[S.sel].cam), q = [[2, 2], [1278, 2], [1278, 718], [2, 718]].map((z) => this.px(...this.back(z, c))), z = this.px(c.x, c.y); frame = 'M' + q.map((w) => w[0].toFixed(1) + ' ' + w[1].toFixed(1)).join('L') + 'Z';
        const dx = 640 - z[0], dy = 360 - z[1], L = Math.hypot(dx, dy); if (L > 70) { const ux = dx / L, uy = dy / L; frame += `M${z[0]} ${z[1]}L640 360M${640 - ux * 22 - uy * 14} ${360 - uy * 22 + ux * 14}L640 360L${640 - ux * 22 + uy * 14} ${360 - uy * 22 - ux * 14}`; }
      }
    }
    this.knobs = k; this.path('knobs', k.map((q) => this.ring(q.x, q.y, 9)).join('')); this.path('sheet', sheet); this.path('frame', frame); this.path('frameBack', frame);
  }

  /* ---- the pointer ---- */
  down = (e) => {
    if (e.button) return; if (this.state.playing) this.stop(); const S = this.state, p = this.at(e); this.touched = true; this.typing = null; e.currentTarget.focus({ preventScroll: true }); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine without */ } cancelAnimationFrame(this.fly);
    const d = this.d = { p, cam: this.cam, had: S.video }; let best = 18; this.knobs.forEach((k) => { const l = Math.hypot(k.x - p[0], k.y - p[1]); if (l < best) { best = l; d.knob = k.kind; } }); if (d.knob) { d.was = this.cur(); d.at = this.back(p); return; } if (S.tool === 'note') return;
    const hit = this.hitPoint(p), q = this.back(p); if (hit && (S.tool === 'move' || hit.id === S.mark)) { const s = this.spotOf(hit), a = this.px(s[0], s[1]); d.id = hit.id; d.off = [a[0] - p[0], a[1] - p[1]]; return; }
    const page = this.pageAt(q); if (page && page.cut) { d.sheet = pageOf(S.shots, page.id); d.q = q; return; } if (S.tool === 'cut') return; if (S.tool === 'highlight') { if (page) { d.page = page; d.from = this.C.onPage(page, q[0], q[1]); const w = e.altKey ? null : this.wordAt(page, q); d.word = w && w.far < 1.5 ? w : null; } return; }
    const m = this.cur(); if (m && m.kind === 'page' && page && page.id === m.id) { d.sheet = m; d.q = q; }
  };
  move = (e) => {
    if (!this.cam || this.state.playing) return; const S = this.state, p = this.at(e); if (this.d) { this.drag(this.d, p); return; } const knob = this.knobs.some((k) => Math.hypot(k.x - p[0], k.y - p[1]) < 18), q = this.back(p), page = this.pageAt(q); let cur = 'grab', tint = '';
    if (knob) cur = 'pointer'; else if (S.tool === 'note') cur = 'crosshair'; else if (this.hitPoint(p)) cur = 'pointer'; else if (page && page.cut) cur = 'move'; else if (S.tool === 'cut') cur = page && !page.typed ? 'copy' : 'grab'; else if (this.hitQuote(q)) cur = 'pointer';
    else if (S.tool === 'highlight' && page) { const w = this.wordAt(page, q); cur = w && w.far < 1.5 ? 'text' : 'crosshair'; if (w && w.far < .35) { const s = sentence(linesOf(page.src), w); if (s) tint = this.quads(page, s.boxes); } } else if (page && S.mark === page.id) cur = 'move';
    this.path('hover', tint); this.refs_.stage.style.cursor = cur;
  };
  drag(d, p) {
    if (!d.moved) { if (Math.hypot(p[0] - d.p[0], p[1] - d.p[1]) < 5) return; d.moved = true; this.clean(); this.setState({ video: false, ...(d.page ? { light: true, mark: null } : {}), ...(d.id ? { mark: d.id } : d.sheet && d.sheet.cut ? { mark: d.sheet.id } : {}) }); }
    const q = this.back(p); if (d.knob) { this.pull(d, q); return; }
    if (d.page) { const c = this.C.onPage(d.page, q[0], q[1]); d.got = d.word ? passage(linesOf(d.page.src), d.word, this.wordAt(d.page, q)) : this.free(d.page, d.from, c); this.path('sel', d.got ? this.quads(d.page, d.got.boxes) : ''); return; }
    if (d.id) { const s = this.back([p[0] + d.off[0], p[1] + d.off[1]]); this.type('drag' + d.id, (shots) => alter(shots, d.id, (m) => { const P = m.page !== undefined && pageOf(shots, m.page), c = P ? this.C.onPage(P, ...this.lowered(P, s)) : s; m.x = c[0]; m.y = c[1]; })); return; }
    if (d.sheet) { const m = this.shownOf(d.sheet.id), z = m && m.cut ? this.C.raise(this.cam, m, [1, 0])[0] - this.C.raise(this.cam, m, [0, 0])[0] : 1; /* what is held up moves faster than the desk below it */ this.setPage({ x: d.sheet.x + (q[0] - d.q[0]) / z, y: d.sheet.y + (q[1] - d.q[1]) / z }, 'sheet'); if (!this.state.free && this.state.shots.some((s) => s.on === d.sheet.id || s.whole === d.sheet.id)) this.setState({ free: { x: d.cam.x, y: d.cam.y, w: d.cam.w } }); return; } /* the view stays, the page moves under it */
    const a = this.back(d.p, d.cam), b = this.back(p, d.cam); this.setState({ free: this.legal({ x: d.cam.x + a[0] - b[0], y: d.cam.y + a[1] - b[1], w: d.cam.w }) });
  }
  free(page, a, b) { const r = this.C.rect(page), x = [a[0], b[0]].map((v) => within(v, r[0], r[2])), y = [a[1], b[1]].map((v) => within(v, r[1], r[3])), o = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)].map((v) => Math.round(v * 10) / 10); return o[2] - o[0] > 6 && o[3] - o[1] > 6 ? { boxes: [o], text: '' } : null; } /* a box round anything: a photo, a signature, words that could not be read */
  pull(d, q) { /* one of the round handles is being dragged */
    const m = d.was, P = m.kind === 'page' ? m : m.page !== undefined ? pageOf(this.state.shots, m.page) : null, c = P ? this.C.onPage(P, ...this.lowered(P, q)) : q; if (m.kind === 'hl') this.path('sel', '');
    if (d.knob === 'size') { const o = this.lowered(m, d.at), n = this.lowered(m, q), r = Math.hypot(n[0] - m.x, n[1] - m.y) / Math.max(1, Math.hypot(o[0] - m.x, o[1] - m.y)); this.setPage({ size: within(Math.round((m.size || 1) * r * 1000) / 1000, .02, 12) }, 'size'); return; }
    if (d.knob === 'from' || d.knob === 'to') { const l = linesOf(P.src), w = l && nearest(l, c[0], c[1] - (m.boxes[0][3] - m.boxes[0][1]) * .4), other = d.knob === 'from' ? m.to : m.from, g = w && passage(l, w, { l: other[0], j: other[1] }); if (g) this.type('pull', (shots) => alter(shots, m.id, (x) => { Object.assign(x, g, { name: quoteName(g.text) }); })); return; }
    if (d.knob.startsWith('corner')) { const b = m.boxes[0], g = this.free(P, d.knob === 'corner0' ? [b[2], b[3]] : [b[0], b[1]], c); if (g) this.type('pull', (shots) => alter(shots, m.id, (x) => { x.boxes = g.boxes; })); return; }
    if (d.knob === 'round') { const s = this.spotOf(m), z = (m.unit || 1) * (m.size || 1) * .74; this.type('pull', (shots) => alter(shots, m.id, (x) => { x.rx = Math.max(24, Math.abs(q[0] - s[0]) / z); x.ry = Math.max(18, Math.abs(q[1] - s[1]) / z); })); return; }
    const i = +d.knob.slice(4), T = this.C.tall(m), r = this.C.rect(m).slice(), side = [1, 2, 3, 0][i]; r[side] = side % 2 ? within(c[1], side === 1 ? 0 : r[1] + 40, side === 1 ? r[3] - 40 : T) : within(c[0], side === 0 ? 0 : r[0] + 40, side === 0 ? r[2] - 40 : 1000); if (!this.state.free) this.setState({ free: { x: d.cam.x, y: d.cam.y, w: d.cam.w } }); this.setPage({ crop: r.map((v) => Math.round(v)) }, 'trim');
  }
  up = () => {
    const d = this.d; this.d = null; if (!d) return; const S = this.state, q = this.back(d.p); this.path('sel', '');
    if (d.moved) {
      if (d.page) { this.setState({ light: false }); if (d.got) this.quote(d.page, d.got); return; } if (!d.knob && !d.id && !d.sheet) return; const id = d.sheet ? d.sheet.id : d.knob ? d.was.id : d.id; this.typing = null; /* settled: the shot follows, and gets the time it needs */
      this.setState((st) => { const x = copyShots(st.shots), s = x.find((y) => y.by === id && !y.mine), m = d.was && d.was.kind === 'hl' && s && s.marks.find((y) => y.id === id); if (m) { s.cam = this.C.fitWords(pageOf(x, m.page), m.boxes); s.name = m.text ? short(bare(m.text), 26) : s.name; } retime(x); return { shots: x, t: this.endOf(st.sel, x) }; }); return;
    }
    if (d.had) { this.setState({ video: false }); return; } if (d.knob) return; if (S.tool === 'note') { this.putPoint(d.p); return; } const m = this.hitPoint(d.p) || this.hitQuote(q); if (m) { this.setState({ mark: m.id, trim: false }); return; }
    const page = this.pageAt(q); if (page && page.cut) { this.setState({ mark: page.id, trim: false }); return; } if (S.tool === 'cut') { if (page && !page.typed) this.cutFrom(page, this.C.onPage(page, q[0], q[1])); else this.setState({ mark: null }); return; } if (S.tool === 'highlight') { if (page && d.word && d.word.far < .35) { const s = sentence(linesOf(page.src), d.word); if (s) this.quote(page, s); } else this.setState({ mark: null }); return; } this.setState({ mark: page ? page.id : null, trim: false });
  };
  leave = () => { if (!this.d) this.path('hover', ''); };
  setTool(tool) { this.clean(); if (tool === 'cut') warm(); if (this.state.playing) this.stop(); this.setState((st) => ({ tool, mark: tool === 'note' || tool === 'cut' ? null : st.mark, video: false, trim: false })); }

  /* ---- the camera ---- */
  legal(c) { const b = this.C.around(allPages(this.state.shots).flatMap((p) => { const q = this.C.boxOf(p); return [[q[0], q[1]], [q[2], q[3]]]; })), w = within(c.w, CLOSEST, Math.max(4200, (b[2] - b[0]) * 2, (b[3] - b[1]) * 3)); return { x: within(c.x, b[0] - w * .4, b[2] + w * .4), y: within(c.y, b[1] - w * .25, b[3] + w * .25), w }; }
  wheel = (e) => { /* two fingers move the page, a pinch zooms. With Command, or on a mouse with Control, the wheel zooms too */
    e.preventDefault(); if (!this.cam) return; if (e.ctrlKey || e.metaKey) { this.zoom(Math.exp(within(e.deltaY, -60, 60) * .012), this.at(e)); return; } if (this.state.playing) this.stop(); const c = this.state.free || this.cam, z = c.w / this.refs_.stage.clientWidth * (e.deltaMode ? 16 : 1); this.clean(); this.setState({ video: false, free: this.legal({ x: c.x + e.deltaX * z, y: c.y + e.deltaY * z, w: c.w }) });
  };
  zoom(f, p) { const c = this.state.free || this.cam, to = this.legal({ x: c.x, y: c.y, w: c.w * f }); if (this.state.playing) this.stop(); if (p) { const a = this.back(p, this.angled(c)), b = this.back(p, this.angled(to)); to.x += a[0] - b[0]; to.y += a[1] - b[1]; } this.clean(); this.setState({ video: false, free: this.legal(to) }); }
  goTo(cam, more) {
    this.clean(); cancelAnimationFrame(this.fly); if (this.state.playing) this.stop(); const c = this.state.free || this.cam, a = { x: c.x, y: c.y, w: c.w }, T0 = performance.now(); if (calm()) { this.setState({ free: cam, ...more }); return; }
    const f = () => { if (this.dead) return; const p = Math.min(1, (performance.now() - T0) / 600), e = 1 - Math.pow(1 - p, 3); this.setState({ free: p < 1 ? { x: a.x + (cam.x - a.x) * e, y: a.y + (cam.y - a.y) * e, w: a.w * Math.pow(cam.w / a.w, e) } : cam, ...more }); if (p < 1) this.fly = requestAnimationFrame(f); }; f();
  }
  how() { return this.state.free && this.C.motion(this.state.shots[this.state.sel], { cam: this.state.free }); }
  useHere(then) { this.edit((x) => { const s = x[this.state.sel]; s.cam = { ...this.state.free }; delete s.whole; s.mine = true; return { free: null, then }; }); }
  goHere(then) { const over = this.pageAt([this.state.free.x, this.state.free.y]), p = over && !over.cut ? over : this.current(); this.edit((x) => { const i = this.state.sel + 1; this.slot(x, i, { name: 'Shot ' + (x.length + 1), cam: { ...this.state.free }, ...(p ? { on: p.id } : {}), mine: true }); return { sel: i, mark: null, free: null, then: then || (() => this.showShot(i)) }; }); }
  goBack() { this.setState({ free: null, asking: false }); }
  nextShot() { const p = this.current(); if (!p) { this.edit((x) => { const i = this.state.sel + 1, c = x[i - 1].cam; this.slot(x, i, { name: 'Shot ' + (x.length + 1), cam: { ...c, w: c.w * .72 }, mine: true }); return { ...this.rest(), sel: i, tool: 'move', then: () => this.showShot(i) }; }); return; } this.setState({ tool: 'highlight', mark: null, trim: false }); this.goTo(this.C.fitPage(p), { asking: true }); } /* the whole page again, to pick the next words from */

  /* ---- keys ---- */
  keys = (e) => {
    const el = e.target, typing = /INPUT|SELECT|TEXTAREA/.test(el.tagName) && el.type !== 'range' && el.type !== 'checkbox', free = !typing || el.dataset.map !== undefined; if (e.defaultPrevented || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') { this.clean(); if (this.d) this.d = null; this.setState({ video: false, asking: false, ask: null, light: false, trim: false, ...(this.state.asking ? { free: null } : {}) }); if (typing) el.blur(); }
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && free) { e.preventDefault(); this.undoAt = performance.now(); this.step(!e.shiftKey); }
    else if ((e.key === 'Backspace' || e.key === 'Delete') && !typing) this.removeMark();
    else if (e.key === ' ' && !typing && el.tagName !== 'BUTTON') { e.preventDefault(); this.toggle(); }
  };
  menuKey(n) { if (performance.now() - (this.undoAt || -1e9) < 120) return; const el = document.activeElement; if (el && /INPUT|TEXTAREA/.test(el.tagName) && el.dataset.map === undefined && !/range|checkbox/.test(el.type)) document.execCommand(n); else this.step(n === 'undo'); }

  render() { return (<div className="edit"><Bar ed={this} job={this.props.job} /><div className="work"><Tools ed={this} /><Stage ed={this} /><Panel ed={this} /></div><Shots ed={this} /></div>); }
}
export { timed };
