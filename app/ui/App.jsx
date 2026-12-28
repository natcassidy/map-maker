/* Holds the list of maps, saves them, and shows either the first screen or the open map. */
import { Component } from 'react';
import { setPlaces } from './places.js';
import { copyShots, EXAMPLES, newMapId } from './maps.js';
import { Home } from './Home.jsx';
import { Editor } from './Editor.jsx';

const box = window.computer, SOON = 150, LATEST = 1000; /* milliseconds after the last change, and at most after the first */

export class App extends Component {
  state = { ready: false, broken: false, maps: [], open: null, job: { state: 'idle' }, trouble: null };

  async componentDidMount() {
    window.home = this; /* for tests */ box.video.onChange((job) => this.setState({ job })); box.onLeave(() => this.save()); window.addEventListener('pagehide', () => this.saveNow());
    try {
      const C = window.MapCore, json = async (u) => (await fetch(u)).json();
      const [cities, kept, job] = await Promise.all([json('/engine/data/cities.json'), box.maps.list(), box.video.job(), C.load('/engine/data')]); await C.loadStates('/engine/data'); await C.fonts(); setPlaces(cities.rows);
      let { maps } = kept; if (kept.first) { const now = Date.now(); maps = EXAMPLES().map((m, i) => ({ ...m, changed: new Date(now - i * 1000).toISOString() })); for (const m of maps) this.tell(await box.maps.save(m)); }
      this.setState({ ready: true, maps, job });
    } catch (e) { console.error(e); this.setState({ broken: true }); }
  }

  /* ---- saving: a moment after every change ---- */
  change = (map) => {
    const m = { ...map, changed: new Date().toISOString() }; this.setState((s) => ({ maps: [m].concat(s.maps.filter((x) => x.id !== m.id)) })); if (this.late && this.late.id !== m.id) this.save();
    const now = performance.now(); if (!this.late) this.since = now; this.late = m; clearTimeout(this.soon); this.soon = setTimeout(() => this.save(), Math.max(0, Math.min(SOON, this.since + LATEST - now)));
  };
  async save() { clearTimeout(this.soon); const m = this.late; this.late = null; if (m) this.tell(await box.maps.save(m), m); }
  saveNow() { clearTimeout(this.soon); const m = this.late; this.late = null; if (m) box.maps.saveNow(m); }
  tell(wrong) { if (wrong) this.setState({ trouble: 'Your last change could not be saved. ' + wrong }); else if (this.state.trouble && this.state.trouble.startsWith('Your last change')) this.setState({ trouble: null }); }

  open = (map, how) => { if (this.state.open) return; this.setState({ open: { how, map: { id: map.id || newMapId(), name: map.name, look: map.look, shots: map.shots } } }); };
  home = () => { this.save(); this.setState({ open: null }); };
  copy = (m) => this.change({ id: newMapId(), name: m.name + ' copy', look: m.look, shots: copyShots(m.shots) });
  bin = async (m) => { await this.save(); try { await box.maps.bin(m.id); this.setState((s) => ({ maps: s.maps.filter((x) => x.id !== m.id) })); } catch (e) { console.error(e); this.setState({ trouble: m.name + ' could not be moved to the Trash.' }); } };

  render() {
    const { ready, broken, maps, open, job, trouble } = this.state;
    if (!ready) return <div className="wait" role="status">{broken ? 'The map data could not be read. Try downloading the app again.' : 'Unfolding the map…'}</div>;
    return (<>
      {open ? <Editor key={open.map.id} map={open.map} how={open.how} job={job} onChange={this.change} onHome={this.home} onTrouble={(t) => this.setState({ trouble: t })} /> : <Home maps={maps} job={job} onOpen={this.open} onCopy={this.copy} onBin={this.bin} />}
      {trouble && <div className="trouble" role="alert">{trouble}<button type="button" onClick={() => this.setState({ trouble: null })}>OK</button></div>}
    </>);
  }
}
