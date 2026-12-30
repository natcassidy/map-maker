/* Holds the list of maps, saves them, and shows either the first screen or the open map. */
import { Component } from 'react';
import { setPlaces } from './places.js';
import { copyShots, EXAMPLES, newMapId, swap } from './maps.js';
import { Home } from './Home.jsx';
import { Editor } from './Editor.jsx';

const box = window.computer, SOON = 150, LATEST = 1000; /* milliseconds after the last change, and at most after the first */
const AGAIN = 4000; /* and if a map could not be saved, try again after this long */

export class App extends Component {
  state = { ready: false, broken: false, maps: [], open: null, job: { state: 'idle' }, trouble: null, note: null, guide: false };
  waiting = new Map(); /* maps that still have to be saved */

  async componentDidMount() {
    window.home = this; /* for tests */ box.video.onChange((job) => this.setState({ job })); box.onLeave(() => this.save()); window.addEventListener('pagehide', () => this.saveNow()); box.onMenu((n) => { if (n === 'guide' && !this.state.open) this.setState({ guide: true, note: 'Open a map, or make one. Three short notes will show you around.' }); });
    try {
      const C = window.MapCore, json = async (u) => (await fetch(u)).json();
      const [cities, kept, job, seen] = await Promise.all([json('/engine/data/cities.json'), box.maps.list(), box.video.job(), box.seen.read(), C.load('/engine/data')]); await C.loadStates('/engine/data'); await C.fonts(); setPlaces(cities.rows);
      let { maps } = kept; if (kept.first) { const now = Date.now(); maps = EXAMPLES().map((m, i) => ({ ...m, changed: new Date(now - i * 1000).toISOString() })); for (const m of maps) this.tell(await box.maps.save(m)); }
      this.setState({ ready: true, maps, job, guide: !seen.guide });
    } catch (e) { console.error(e); this.setState({ broken: true }); }
  }

  /* ---- saving: a moment after every change ---- */
  change = (map) => {
    const m = { ...map, changed: new Date().toISOString() }; this.setState((s) => ({ maps: [m].concat(s.maps.filter((x) => x.id !== m.id)) })); const now = performance.now();
    if (!this.waiting.size) this.since = now; this.waiting.set(m.id, m); clearTimeout(this.soon); this.soon = setTimeout(() => this.save(), Math.max(0, Math.min(SOON, this.since + LATEST - now)));
  };
  take() { clearTimeout(this.soon); const all = [...this.waiting.values()]; this.waiting.clear(); return all; }
  async save() { /* answers '' or what went wrong. A map that could not be written stays in line, and is tried again until there is room */
    let wrong = ''; for (const m of this.take()) { const w = await box.maps.save(m); if (w) { wrong = w; if (!this.waiting.has(m.id)) this.waiting.set(m.id, m); } }
    this.tell(wrong); if (wrong) { this.since = performance.now(); clearTimeout(this.soon); this.soon = setTimeout(() => this.save(), AGAIN); } return wrong;
  }
  saveNow() { this.take().forEach((m) => box.maps.saveNow(m)); }
  tell(wrong) { if (wrong) this.setState({ trouble: 'Your last change could not be saved. ' + wrong + ' Meridian keeps trying.' }); else if (this.state.trouble && this.state.trouble.startsWith('Your last change')) this.setState({ trouble: null }); }

  open = (map, how) => { if (this.state.open) return; this.setState({ open: { how, map: { id: map.id || newMapId(), name: map.name, look: map.look, borders: map.borders, shots: map.shots } } }); };
  guided = () => { this.setState({ guide: false }); box.seen.keep({ guide: true }); }; /* the first notes were read or skipped */
  home = () => { this.save(); this.setState({ open: null, note: null }); };
  copy = (m) => this.change({ id: newMapId(), name: m.name + ' copy', look: m.look, borders: m.borders, shots: copyShots(m.shots) });
  /* the same map about another country or city: a copy, opened at once */
  changePlace = (m, from, to) => { const { map, came } = swap(m, from, to); this.open(map, 'fresh'); this.setState({ note: came.length ? 'Check the words on the map: ' + came.join(', ') + ' came along from ' + from.name + '.' : null }); };
  bin = async (m) => { await this.save(); this.waiting.delete(m.id); try { await box.maps.bin(m.id); this.setState((s) => ({ maps: s.maps.filter((x) => x.id !== m.id) })); } catch (e) { console.error(e); this.setState({ trouble: m.name + ' could not be moved to the Trash.' }); } };

  render() {
    const { ready, broken, maps, open, job, trouble, note } = this.state;
    if (!ready) return <div className="wait" role="status">{broken ? 'The map data could not be read. Try downloading the app again.' : 'Unfolding the map…'}</div>;
    return (<>
      {open ? <Editor key={open.map.id} map={open.map} how={open.how} job={job} onChange={this.change} onHome={this.home} onTrouble={(t) => this.setState({ trouble: t })} guide={this.state.guide} onGuided={this.guided} /> : <Home maps={maps} job={job} onOpen={this.open} onCopy={this.copy} onChangePlace={this.changePlace} onBin={this.bin} />}
      {trouble && <div className="trouble" role="alert">{trouble}<button type="button" onClick={() => this.setState({ trouble: null })}>OK</button></div>}
      {note && !trouble && <div className="trouble calm" role="status">{note}<button type="button" onClick={() => this.setState({ note: null })}>OK</button></div>}
    </>);
  }
}
