/* The box where a person or a thing is cut out of a photo. The app finds the main thing by itself; a click adds or takes away another one; a brush does the rest. */
import { Component } from 'react';
import { Box } from './Dialogs.jsx';
import { ask } from './finder.js';
import { alike, boxOf, crisp, cutPicture, near, outlines, resize, tidy, toEdges } from './outline.js';
import { keepCut } from './read.js';

const MOST = 1400, HOVER = 360, canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), pen = (c) => c.getContext('2d', { willReadFrequently: true });
const picture = (src) => new Promise((yes, no) => { const im = new Image(); im.onload = () => yes(im); im.onerror = () => no(new Error('no photo')); im.src = '/pages/' + src; });

/* start: { photo: { src, w, h, name }, at: [x, y] on the page, where somebody clicked, was: the cutout to change, does: what the button says } */
export class CutOut extends Component {
  state = { says: 'Looking at the photo…', how: 'click', size: 34, ops: [], gone: [], any: false, busy: true, wrong: null, saving: false };
  async componentDidMount() {
    window.cutting = this; /* for tests */ const { photo, at, was } = this.props.start;
    try {
      const im = this.im = await picture(photo.src), z = Math.min(1, MOST / Math.max(im.naturalWidth, im.naturalHeight)), w = this.w = Math.round(im.naturalWidth * z), h = this.h = Math.round(im.naturalHeight * z); this.small = canvas(w, h); const x = pen(this.small); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, w, h);
      const d = x.getImageData(0, 0, w, h).data; this.light = new Float32Array(w * h); for (let i = 0; i < this.light.length; i++) this.light[i] = (d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) / 255;
      this.stencil = canvas(w, h); this.tint = canvas(w, h); this.dark = canvas(w, h); this.mask = new Float32Array(w * h); if (this.dead) return; this.cv.width = w; this.cv.height = h; this.draw();
      if (was) { await this.again(was); this.setState({ says: null, busy: false }); this.eyes(); } else if (at) await this.click([at[0] / 1000 * w, at[1] / 1000 * w]); else await this.first();
    } catch (e) { this.fail(e); }
  }
  componentWillUnmount() { this.dead = true; if (window.cutting === this) window.cutting = null; }
  fail(e) { console.warn(e); if (!this.dead) this.setState({ says: null, busy: false, wrong: 'The outline could not be found by itself. You can still paint over what you want.', how: 'paint' }); }

  /* ---- finding ---- */
  dots(w, h, [x0, y0, x1, y1] = [0, 0, this.w, this.h]) { const c = canvas(w, h), x = pen(c), q = this.im.naturalWidth / this.w; x.imageSmoothingQuality = 'high'; x.fillStyle = '#808080'; x.fillRect(0, 0, w, h); x.drawImage(this.im, x0 * q, y0 * q, (x1 - x0) * q, (y1 - y0) * q, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; }
  async main(b = [0, 0, this.w, this.h]) { /* the main thing in a part of the photo, as a mask of the whole photo */ const m = await ask('find', { px: this.dots(512, 512, b) }), W = b[2] - b[0], H = b[3] - b[1], part = toEdges(resize(m, 512, 512, W, H), this.part(this.light, b), W, H, Math.max(2, Math.round(Math.max(W, H) / 260))), out = new Float32Array(this.w * this.h); for (let y = 0; y < H; y++) out.set(part.subarray(y * W, (y + 1) * W), (y + b[1]) * this.w + b[0]); return out; }
  part(m, b) { const W = b[2] - b[0], o = new Float32Array(W * (b[3] - b[1])); for (let y = b[1]; y < b[3]; y++) o.set(m.subarray(y * this.w + b[0], y * this.w + b[2]), (y - b[1]) * W); return o; }
  eyes() { return this.looked || (this.looked = (async () => { const z = 1024 / Math.max(this.w, this.h), w = Math.round(this.w * z), h = Math.round(this.h * z); await ask('look', { px: this.dots(w, h), w, h }); })().catch((e) => { this.looked = null; throw e; })); }
  async first() {
    const m = await this.main(); if (this.dead) return; const b = boxOf(m, this.w, this.h); let n = 0; m.forEach((v) => { n += v; }); if (!b || n < m.length * .002) { this.setState({ says: null, busy: false, wrong: 'Nothing stood out in this photo. Click the person or the thing you want.' }); this.eyes().catch(() => {}); return; }
    const op = this.add({ add: true, mask: m }); this.setState({ says: null, busy: false }); await this.sharpen(op, true); this.eyes().catch(() => {});
  }
  async sharpen(op, main) { /* looks once more, from nearer by, for a finer edge. Kept only if it is the same thing */
    const { w, h } = this, b = boxOf(op.mask, w, h); if (!b || (main && b[2] - b[0] > w * .8 && b[3] - b[1] > h * .8)) return; const px = Math.round((b[2] - b[0]) * .1 + 6), py = Math.round((b[3] - b[1]) * .1 + 6), a = [Math.max(0, b[0] - px), Math.max(0, b[1] - py), Math.min(w, b[2] + px), Math.min(h, b[3] + py)], S = Math.sqrt((b[2] - b[0]) * (b[3] - b[1]));
    this.setState({ fine: true }); try { const m = await this.main(a); if (this.dead || !this.state.ops.includes(op)) return; if (alike(m, op.mask) > .72) { const round = near(op.mask, w, h, S * .02); for (let i = 0; i < m.length; i++) m[i] *= round[i]; op.mask = m; this.redo(); } } catch (e) { console.warn(e); } finally { if (!this.dead) this.setState({ fine: false }); }
  }
  async thing(p, w, h) { const z = w / this.w; return ask('point', { points: [[p[0] * z, p[1] * z, 1]], w, h }); }
  async click(p) { /* what is under it joins the cutout, or leaves it */
    const { w, h } = this, on = this.mask[Math.min(h - 1, Math.floor(p[1])) * w + Math.min(w - 1, Math.floor(p[0]))] > .5; this.setState({ says: 'Finding what you clicked…', busy: true, wrong: null });
    try { await this.eyes(); const rough = await this.thing(p, w, h); if (this.dead) return; const mask = toEdges(rough.map((v) => crisp(v, .3, .7)), this.light, w, h, Math.max(2, Math.round(Math.max(w, h) / 260))); this.clearTint(); if (on) { const b = boxOf(mask, w, h), wide = near(mask, w, h, b ? Math.max(1, Math.sqrt((b[2] - b[0]) * (b[3] - b[1])) * .008) : 1); this.add({ add: false, mask: wide }); this.setState({ says: null, busy: false }); } else { const op = this.add({ add: true, mask }); this.setState({ says: null, busy: false }); await this.sharpen(op); } } catch (e) { this.fail(e); }
  }
  async again(m) { /* a cutout made before, to go on with */ const im = await picture(m.cut), c = canvas(this.w, this.h), x = pen(c), k = this.w / 1000, b = m.crop; x.drawImage(im, b[0] * k, b[1] * k, (b[2] - b[0]) * k, (b[3] - b[1]) * k); const d = x.getImageData(0, 0, this.w, this.h).data, mask = new Float32Array(this.w * this.h); for (let i = 0; i < mask.length; i++) mask[i] = d[i * 4 + 3] / 255; this.add({ add: true, mask }); }

  /* ---- what is chosen: a row of steps, so that every one can be undone. A step is a mask or a brush stroke, that adds or takes away ---- */
  add(op) { this.setState((s) => ({ ops: s.ops.concat([op]), gone: [], wrong: null })); this.steps = (this.steps || []).concat([op]); this.redo(this.steps); return op; }
  undo = () => { const ops = this.state.ops.slice(0, -1); if (!this.state.ops.length) return; this.steps = ops; this.setState({ ops }); this.redo(ops); };
  redo(ops = this.steps) {
    const { w, h } = this, m = new Float32Array(w * h); (ops || []).forEach((o) => { const a = o.mask || (o.ink || (o.ink = this.inkOf(o))); if (o.add) { for (let i = 0; i < m.length; i++) if (a[i] > m[i]) m[i] = a[i]; } else for (let i = 0; i < m.length; i++) if (1 - a[i] < m[i]) m[i] = 1 - a[i]; }); this.mask = m;
    const x = pen(this.stencil), d = x.createImageData(w, h); let n = 0; for (let i = 0; i < m.length; i++) { d.data[i * 4 + 3] = m[i] * 255; n += m[i]; } x.putImageData(d, 0, 0); const o = n > 40 ? outlines(m, w, h) : null; this.line = null; if (o) { this.line = new Path2D(); const k = w / 1000; o.white.forEach((r) => { r.forEach((p, i) => (i ? this.line.lineTo(p[0] * k, p[1] * k) : this.line.moveTo(p[0] * k, p[1] * k))); this.line.closePath(); }); } this.setState({ any: !!o }); this.draw();
  }
  brush(x, o) { x.lineJoin = x.lineCap = 'round'; x.lineWidth = o.size; x.beginPath(); o.pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); if (o.pts.length === 1) x.lineTo(o.pts[0][0] + .01, o.pts[0][1]); x.stroke(); }
  inkOf(o) { const c = canvas(this.w, this.h), x = pen(c); this.brush(x, o); const d = x.getImageData(0, 0, this.w, this.h).data, m = new Float32Array(this.w * this.h); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] / 255; return m; }

  /* ---- drawing: the photo, dark where it is not wanted, and the paper edge ---- */
  draw() {
    if (this.dead || !this.cv) return; const { w, h } = this, x = this.cv.getContext('2d'), n = this.dark.getContext('2d'); n.globalCompositeOperation = 'copy'; n.fillStyle = 'rgba(14,30,38,.78)'; n.fillRect(0, 0, w, h); if (this.steps && this.steps.length) { n.globalCompositeOperation = 'destination-out'; n.drawImage(this.stencil, 0, 0); } else { n.fillStyle = 'rgba(14,30,38,.35)'; n.fillRect(0, 0, w, h); }
    x.clearRect(0, 0, w, h); x.drawImage(this.small, 0, 0); x.drawImage(this.dark, 0, 0); if (this.line && !this.stroke) { x.lineJoin = 'round'; x.strokeStyle = '#FFFFFF'; x.lineWidth = Math.max(w, h) / 420; x.stroke(this.line); } x.drawImage(this.tint, 0, 0);
    if (this.spot && this.state.how !== 'click') { x.beginPath(); x.arc(this.spot[0], this.spot[1], this.wide() / 2, 0, 7); x.lineWidth = Math.max(w, h) / 500; x.strokeStyle = '#12303C'; x.stroke(); x.beginPath(); x.arc(this.spot[0], this.spot[1], this.wide() / 2 - x.lineWidth, 0, 7); x.strokeStyle = '#FFFFFF'; x.stroke(); }
  }
  wide() { return this.state.size / 1000 * Math.max(this.w, this.h) * 1.6; }
  clearTint() { this.want = null; if (this.tint) { this.tint.getContext('2d').clearRect(0, 0, this.w, this.h); this.draw(); } }
  async hover(p) { /* shows what a click here would take */
    this.want = p; if (this.looking || !this.looked || this.state.busy) return; this.looking = true; try { await this.looked; while (this.want && !this.dead && !this.state.busy) { const q = this.want; this.want = null; const z = HOVER / Math.max(this.w, this.h), w = Math.round(this.w * z), h = Math.round(this.h * z), m = await this.thing(q, w, h); if (this.dead || this.state.busy || this.state.how !== 'click' || !this.spot) break; const on = this.mask[Math.floor(q[1]) * this.w + Math.floor(q[0])] > .5, c = canvas(w, h), x = pen(c), d = x.createImageData(w, h), ink = on ? [214, 40, 60] : [248, 198, 47]; for (let i = 0; i < m.length; i++) { d.data[i * 4] = ink[0]; d.data[i * 4 + 1] = ink[1]; d.data[i * 4 + 2] = ink[2]; d.data[i * 4 + 3] = m[i] > .5 ? 120 : 0; } x.putImageData(d, 0, 0); const t = this.tint.getContext('2d'); t.clearRect(0, 0, this.w, this.h); t.imageSmoothingQuality = 'high'; t.drawImage(c, 0, 0, this.w, this.h); this.draw(); } } catch { /* then without */ } finally { this.looking = false; }
  }

  /* ---- the pointer ---- */
  at(e) { const b = this.cv.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * this.w, (e.clientY - b.top) / b.height * this.h]; }
  down = (e) => { if (e.button || !this.w) return; const p = this.at(e); if (this.state.how === 'click') { if (!this.state.busy) this.click([Math.max(0, Math.min(this.w - 1, p[0])), Math.max(0, Math.min(this.h - 1, p[1]))]); return; } e.currentTarget.setPointerCapture(e.pointerId); this.stroke = { add: (this.state.how === 'paint') !== e.altKey, size: this.wide(), pts: [p] }; this.dab(); };
  dab() { const x = pen(this.stencil); x.globalCompositeOperation = this.stroke.add ? 'source-over' : 'destination-out'; this.brush(x, { ...this.stroke, pts: this.stroke.pts.slice(-2) }); x.globalCompositeOperation = 'source-over'; if (!this.steps) this.steps = []; this.draw(); }
  move = (e) => { if (!this.w) return; const p = this.spot = this.at(e); if (this.stroke) { this.stroke.pts.push(p); this.dab(); } else if (this.state.how === 'click') this.hover(p); else this.draw(); };
  up = () => { const s = this.stroke; if (!s) return; this.stroke = null; this.add(s); };
  leave = () => { this.spot = null; this.clearTint(); if (this.w) this.draw(); };
  keys = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); this.undo(); } else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') this.done(); };

  done = async () => {
    if (!this.state.any || this.state.saving || this.state.busy) return; this.setState({ saving: true, says: 'Cutting it out…' }); await new Promise((r) => { setTimeout(r, 40); });
    try { const m = tidy(this.mask, this.w, this.h), lines = outlines(m, this.w, this.h), { canvas: c, box } = cutPicture(this.im, m, this.w, this.h), cut = await keepCut(c, { box, ...lines }); this.props.onDone({ cut, crop: box }); } catch (e) { console.warn(e); this.setState({ saving: false, says: null, wrong: e.plain || 'That could not be cut out. Try again.' }); }
  };

  render() {
    const S = this.state, { does = 'Use it' } = this.props.start, pick = (how, words) => <button type="button" className="pick" aria-pressed={S.how === how} onClick={() => { this.clearTint(); this.setState({ how }); }}>{words}</button>;
    return (<Box label="Cut out" onClose={this.props.onClose} wide><div className="cutter" onKeyDown={this.keys}>
      <div className="pickhead"><div><h2>What do you want to cut out?</h2><p className="note">{S.how === 'click' ? 'Click a person or a thing to add it, and any part that is still missing. Click it again to take it away.' : S.how === 'paint' ? 'Paint over what is missing.' : 'Paint over what should go.'}</p></div>{S.fine && !S.says && <span className="note" role="status">Making the edge finer…</span>}</div>
      <div className="photo"><canvas ref={(c) => { this.cv = c; }} width="900" height="600" className={S.how} aria-label="The photo. What is dark will be cut away." onPointerDown={this.down} onPointerMove={this.move} onPointerUp={this.up} onPointerCancel={this.up} onPointerLeave={this.leave} />{S.says && <div className="says" role="status"><span>{S.says}</span></div>}</div>
      {S.wrong && <p className="wrong" role="alert">{S.wrong}</p>}
      <div className="cutrow"><div className="pair three" role="group" aria-label="How to change it">{pick('click', 'Click a thing')}{pick('paint', 'Paint it in')}{pick('rub', 'Rub it out')}</div>
        {S.how !== 'click' && <label className="bsize">Brush<input type="range" min="6" max="120" value={S.size} aria-label="Size of the brush" onChange={(e) => this.setState({ size: +e.target.value })} /></label>}
        <span className="grow" /><button type="button" className="quiet" disabled={!S.ops.length} onClick={this.undo}>Undo</button><button type="button" className="quiet" onClick={this.props.onClose}>Cancel</button><button type="button" className="main" disabled={!S.any || S.saving || S.busy} onClick={this.done}>{does}</button></div>
    </div></Box>);
  }
}
