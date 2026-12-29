/* Holds the list of clips, saves them, takes in pages from anywhere, and shows either the first screen or the open clip. */
import { Component } from 'react';
import { examples, fresh, newClip, newClipId } from './clips.js';
import { isPdf, linesOf, openPdf, pageName, pdfPage, pictureFile, typedPage } from './read.js';
import { typeset } from './typeset.js';
import { find } from './words.js';
import { Home } from './Home.jsx';
import { Editor } from './Editor.jsx';
import { PickPages, TypeWords } from './Dialogs.jsx';
import { CutOut } from './CutOut.jsx';
import { warm } from './finder.js';

const box = window.computer, SOON = 150, LATEST = 1000, AGAIN = 4000; /* milliseconds: after the last change, at most after the first, and before another try if a clip could not be saved */

export class App extends Component {
  state = { ready: false, broken: false, clips: [], open: null, job: { state: 'idle' }, trouble: null, note: null, work: null, pdf: null, type: null, cut: null, over: false };
  waiting = new Map();

  async componentDidMount() {
    window.home = this; window.findWords = (src, t) => find(linesOf(src) || [], t); /* for tests */ box.video.onChange((job) => this.setState({ job })); box.onLeave(() => this.save()); window.addEventListener('pagehide', () => this.saveNow());
    box.onMenu((n) => { if (n === 'open') this.choose(); else if (n === 'paste') this.paste(); else if (n === 'home') this.home(); else if (this.editor) this.editor.menuKey(n); });
    for (const [n, f] of [['dragover', this.dragOver], ['dragleave', this.dragOut], ['drop', this.drop]]) window.addEventListener(n, f);
    try {
      const [kept, job] = await Promise.all([box.clips.list(), box.video.job(), window.PageCore.fonts()]); let { maps: clips } = kept;
      if (kept.first) { const now = Date.now(); clips = (await examples()).map((c, i) => ({ ...c, changed: new Date(now - i * 1000).toISOString() })); for (const c of clips) this.tell(await box.clips.save(c)); }
      this.setState({ ready: true, clips, job });
    } catch (e) { console.error(e); this.setState({ broken: true }); }
  }

  /* ---- saving: a moment after every change ---- */
  change = (clip) => {
    const c = { ...clip, changed: new Date().toISOString() }; this.setState((s) => ({ clips: [c].concat(s.clips.filter((x) => x.id !== c.id)) })); const now = performance.now();
    if (!this.waiting.size) this.since = now; this.waiting.set(c.id, c); clearTimeout(this.soon); this.soon = setTimeout(() => this.save(), Math.max(0, Math.min(SOON, this.since + LATEST - now)));
  };
  take() { clearTimeout(this.soon); const all = [...this.waiting.values()]; this.waiting.clear(); return all; }
  async save() { let wrong = ''; for (const c of this.take()) { const w = await box.clips.save(c); if (w) { wrong = w; if (!this.waiting.has(c.id)) this.waiting.set(c.id, c); } } this.tell(wrong); if (wrong) { this.since = performance.now(); clearTimeout(this.soon); this.soon = setTimeout(() => this.save(), AGAIN); } return wrong; }
  saveNow() { this.take().forEach((c) => box.clips.saveNow(c)); }
  tell(wrong) { if (wrong) this.setState({ trouble: 'Your last change could not be saved. ' + wrong + ' Excerpt keeps trying.' }); else if (this.state.trouble && this.state.trouble.startsWith('Your last change')) this.setState({ trouble: null }); }

  open = (clip, how) => this.setState({ open: { how, clip: { id: clip.id || newClipId(), name: clip.name, look: clip.look, shots: clip.shots } }, note: null });
  home = () => { if (!this.state.open) return; this.save(); this.setState({ open: null, note: null }); };
  copy = (c) => this.change({ id: newClipId(), name: c.name + ' copy', look: c.look, shots: fresh(c.shots) });
  bin = async (c) => { await this.save(); this.waiting.delete(c.id); try { await box.clips.bin(c.id); this.setState((s) => ({ clips: s.clips.filter((x) => x.id !== c.id) })); } catch (e) { console.error(e); this.setState({ trouble: c.name + ' could not be moved to the Trash.' }); } };

  /* ---- pages come in: dropped, chosen, pasted or typed ---- */
  add(pages) { /* to the open clip, or as a new one */
    if (!pages.length) return; if (this.editor) { pages.forEach((p) => this.editor.addPage(p)); return; } const [one, ...more] = pages; this.open(newClip(one), 'fresh'); if (more.length) { const wait = () => (this.editor ? more.forEach((p) => this.editor.addPage(p)) : setTimeout(wait, 20)); wait(); }
  }
  async busy(words, f) { if (this.state.work) return; this.setState({ work: words, trouble: null, note: null }); try { await f(); } catch (e) { console.warn(e); this.setState({ trouble: e.plain || 'Something went wrong with that page.' }); } finally { this.setState({ work: null }); } }
  /* a photo to cut something out of: with the tool Cut out, or from the button on the first screen. Several are done one after another */
  wantsCut() { return this.cutNext || (this.editor && this.editor.state.tool === 'cut'); }
  cutPhotos(list) { this.cutNext = false; warm(); this.busy('Opening the photo…', async () => { const photos = []; for (const f of list) photos.push(await pictureFile(f, true)); this.queue = photos; this.nextPhoto(); }); }
  nextPhoto() { const photo = (this.queue || []).shift(); this.setState({ cut: photo ? { photo, done: (o) => this.addCut({ ...photo, tone: 'grey', ...o }) } : null }); }
  addCut(p) { if (this.editor) this.editor.addCut(p); else this.open(newClip(p), 'fresh'); setTimeout(() => this.nextPhoto(), 60); }
  bring(files) {
    const list = [...files]; if (!list.length) return; if (this.wantsCut() && !list.some(isPdf)) { this.cutPhotos(list); return; } this.cutNext = false; if (list.length === 1 && isPdf(list[0])) { this.busy('Opening the PDF…', async () => { const doc = await openPdf(list[0]), name = pageName(list[0].name); if (doc.numPages === 1) this.add([await pdfPage(doc, 1, name)]); else this.setState({ pdf: { doc, name } }); }); return; }
    this.busy(list.length > 1 ? 'Opening the pages…' : 'Opening the page…', async () => { const pages = []; for (const f of list) { if (isPdf(f)) pages.push(await pdfPage(await openPdf(f), 1, pageName(f.name))); else pages.push(await pictureFile(f)); } this.add(pages); });
  }
  picked = (nums) => { const { doc, name } = this.state.pdf; this.setState({ pdf: null }); this.busy('Opening the page…', async () => { const pages = []; for (const n of nums) pages.push(await pdfPage(doc, n, name)); this.add(pages); doc.destroy?.(); }); };
  typed = (o) => { const { page } = this.state.type; this.setState({ type: null }); this.busy('Setting the page…', async () => { const p = await typedPage(o, typeset); if (page && this.editor) this.editor.swapPage(page.id, p); else this.add([p]); }); };
  choose = (cut) => { this.cutNext = cut === true; if (this.wantsCut()) warm(); const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = '.pdf,image/*,.heic,.heif,.tif,.tiff'; i.onchange = () => this.bring(i.files); this.picker = i; /* for tests */ i.click(); };
  paste = async () => {
    const el = document.activeElement; if (el && /INPUT|TEXTAREA/.test(el.tagName) && !/range|checkbox/.test(el.type)) { box.paste(); return; } if (this.state.pdf || this.state.type || this.state.cut) return;
    const c = await box.copied(); if (!c) { this.setState({ note: 'There is nothing to paste yet. Press Shift, Control, Command and 4 together, drag over the page on your screen, then paste.' }); return; }
    if (c.text) { this.setState({ type: { words: c.text } }); return; } const pdf = /\.pdf$/i.test(c.name), jpg = /\.jpe?g$/i.test(c.name), png = /\.png$/i.test(c.name), f = new File([c.bytes], c.name, { type: pdf ? 'application/pdf' : jpg ? 'image/jpeg' : png ? 'image/png' : '' }); f.from = c.path; this.bring([f]);
  };
  dragOver = (e) => { if (!e.dataTransfer || !(e.dataTransfer.types.includes('Files') || e.dataTransfer.types.includes('text/plain'))) return; e.preventDefault(); if (!this.state.over) this.setState({ over: true }); };
  dragOut = (e) => { if (!e.relatedTarget) this.setState({ over: false }); };
  drop = (e) => { e.preventDefault(); this.setState({ over: false }); if (e.dataTransfer.files.length) this.bring(e.dataTransfer.files); else { const words = e.dataTransfer.getData('text/plain').trim(); if (words) this.setState({ type: { words } }); } };

  render() {
    const { ready, broken, clips, open, job, trouble, note, work, pdf, type, cut, over } = this.state; if (!ready) return <div className="wait" role="status">{broken ? 'The app could not read its files. Try downloading it again.' : 'Clearing the desk…'}</div>;
    return (<>
      {open ? <Editor key={open.clip.id} ref={(e) => { this.editor = e; }} clip={open.clip} how={open.how} job={job} app={this} onChange={this.change} onHome={this.home} /> : <Home clips={clips} job={job} app={this} />}
      {pdf && <PickPages doc={pdf.doc} name={pdf.name} onDone={this.picked} onClose={() => this.setState({ pdf: null })} />}
      {type && <TypeWords start={type} onDone={this.typed} onClose={() => this.setState({ type: null })} />}
      {cut && <CutOut key={cut.photo.src + (cut.at || '')} start={cut} onDone={(o) => { this.setState({ cut: null }); cut.done(o); }} onClose={() => { this.setState({ cut: null }); this.queue = []; }} />}
      {work && <div className="working" role="status"><span>{work}</span></div>}
      {over && <div className="over" aria-hidden="true"><b>Drop it anywhere</b></div>}
      {trouble && <div className="trouble" role="alert">{trouble}<button type="button" onClick={() => this.setState({ trouble: null })}>OK</button></div>}
      {note && !trouble && <div className="trouble calm" role="status">{note}<button type="button" onClick={() => this.setState({ note: null })}>OK</button></div>}
    </>);
  }
}
