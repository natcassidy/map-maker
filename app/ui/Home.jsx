/* The first screen: say what the map should do, or open one made before. */
import { Component } from 'react';
import { PlaceInput } from './PlaceInput.jsx';
import { city, country, named } from './places.js';
import { claims, empty, goFrom, lightUp, spread, whenWords, zoomIn } from './maps.js';
import { flagPicture } from './Panel.jsx';
import { flagOf } from './flags.js';
import { hold, picture } from './pictures.js';
import { leftWords } from './MakeVideo.jsx';
import { ChangePlace } from './ChangePlace.jsx';

const BY = [['train', 'train'], ['ship', 'ship'], ['plane', 'plane'], ['car', 'car'], ['person', 'foot'], ['none', 'line only']];
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Home extends Component {
  constructor(p) {
    super(p); this.C = window.MapCore; this.pics = {};
    this.state = { zoom: country('EGY'), from: city('Moscow'), to: city('Vladivostok'), by: 'train', one: country('ESP'), two: country('PRT'), who: country('FRA'), what: named('Paracel Islands', 'nature'), start: country('JPN'), a: country('KOR'), b: country('PHL'), c: country('IDN'), more: false, flag: {}, binning: null, changing: null };
  }
  componentDidMount() { this.off = this.C.whenReady(() => { if (!this.playing && this.demo) this.show(this.C.total(this.demo.shots) - .01); }); this.play(2); this.cards(); }
  componentDidUpdate() { this.cards(); }
  componentWillUnmount() { this.dead = true; this.off(); hold(false); cancelAnimationFrame(this.raf); cancelAnimationFrame(this.praf); }

  sentence(n) { const S = this.state; this.C.use(); return n === 1 ? zoomIn(S.zoom) : n === 2 ? goFrom(S.from, S.to, S.by) : n === 3 ? lightUp(S.one, S.two) : n === 4 ? claims(S.who, S.what, S.flag[S.who.key]) : spread(S.start, [S.a, S.b, S.c]); }
  async flag() { /* the flag of whoever claims something has to be read first */ const k = this.state.who.key; if (this.state.flag[k] || !flagOf(k)) return; try { const img = await flagPicture(k); if (!this.dead) await new Promise((done) => this.setState((s) => ({ flag: { ...s.flag, [k]: img } }), done)); } catch { /* then it is a plain marker */ } }
  set(n, o) { this.setState(o, async () => { if (n === 4) await this.flag(); this.play(n); }); }

  /* the preview on the right plays whatever sentence was changed last */
  show(t) { if (this.canvas) this.C.render(this.canvas, this.C.frame(this.demo.shots, t, this.demo.look)); }
  play(n) {
    cancelAnimationFrame(this.raf); this.demo = this.sentence(n); const end = this.C.total(this.demo.shots) + 1; if (calm()) { this.show(end); return; } const T0 = performance.now(); this.playing = true;
    const f = () => { if (this.dead) return; const t = (performance.now() - T0) / 1000; this.show(Math.min(t, end)); if (t < end) this.raf = requestAnimationFrame(f); else this.playing = false; }; this.raf = requestAnimationFrame(f);
  }

  cards() { this.props.maps.forEach((m) => { if (m.id !== this.over) picture(this.pics[m.id], m.id + m.changed + m.look, m.shots, this.C.total(m.shots), m.look, m.borders); }); }
  peek(m) { /* point at a map and it plays */
    if (calm()) return; this.over = m.id; const T0 = performance.now(), end = this.C.total(m.shots) + 1, c = this.pics[m.id]; cancelAnimationFrame(this.praf);
    const f = () => { if (this.dead || this.over !== m.id || !c.isConnected) return; this.C.render(c, this.C.frame(m.shots, ((performance.now() - T0) / 1000) % end, m.look, { borders: m.borders })); c.dataset.id = ''; this.praf = requestAnimationFrame(f); }; f();
  }
  unpeek() { this.over = null; cancelAnimationFrame(this.praf); this.cards(); }

  render() {
    const S = this.state, { maps, job, onOpen } = this.props, make = (n) => async () => { if (n === 4) await this.flag(); onOpen(this.sentence(n), 'fresh'); }, wide = (p) => ({ width: `calc(${Math.min(20, Math.max(4, p.name.length) * .56 + 1.1).toFixed(1)}em)` });
    const box = (n, key, kinds, label) => <PlaceInput className="blank" style={wide(S[key])} label={label} value={S[key].name} kinds={kinds} auto take onPick={(p) => this.set(n, { [key]: p })} none="Nothing called that" />;
    return (<div className="home">
      <div className="top"><span className="brand">Meridian</span>{job.state === 'making' && <span className="job" role="status">Making {job.name}, {Math.floor(job.done * 100)}%. {leftWords(job.left)}.<button type="button" className="quiet" onClick={() => window.computer.video.cancel()}>Cancel</button></span>}{job.state === 'done' && <span className="job" role="status">{job.name} {job.replaced ? 'was replaced' : 'is in your Movies folder'}.<button type="button" className="quiet" onClick={() => window.computer.video.show()}>Show in Finder</button></span>}{job.state === 'failed' && <span className="job" role="alert">{job.name} was not made. {job.why}</span>}</div>
      <div className="ask">
        <div className={'says' + (S.more ? ' all' : '')}>
          <h1>What should the map do?</h1>
          <div className="say"><span>Zoom in on</span>{box(1, 'zoom', 'country state city nature', 'Place to zoom in on')}<button type="button" className="main" onClick={make(1)}>Make it</button></div>
          <div className="say"><span>Go from</span>{box(2, 'from', 'city', 'Start city')}<span>to</span>{box(2, 'to', 'city', 'End city')}<span>by</span><select aria-label="What travels" className="blank" value={S.by} onChange={(e) => this.set(2, { by: e.target.value })}>{BY.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select><button type="button" className="main" onClick={make(2)}>Make it</button></div>
          <div className="say"><span>Light up</span>{box(3, 'one', 'country state', 'First place to light up')}<span>and</span>{box(3, 'two', 'country state', 'Second place to light up')}<button type="button" className="main" onClick={make(3)}>Make it</button></div>
          <div className="say extra">{box(4, 'who', 'country', 'Country that claims something')}<span>claims</span>{box(4, 'what', 'nature country state city', 'Place it claims')}<button type="button" className="main" onClick={make(4)}>Make it</button></div>
          <div className="say extra"><span>Spread from</span>{box(5, 'start', 'country state', 'Where it starts')}<span>to</span>{box(5, 'a', 'country state', 'First place it reaches')}{box(5, 'b', 'country state', 'Second place it reaches')}{box(5, 'c', 'country state', 'Third place it reaches')}<button type="button" className="main" onClick={make(5)}>Make it</button></div>
          <div className="unders">{!S.more && <button type="button" className="quiet under ideas" onClick={() => this.setState({ more: true }, async () => { await this.flag(); this.play(4); })}>More ideas</button>}<button type="button" className="quiet under" onClick={() => onOpen(empty(), 'empty')}>Or start with an empty map</button></div>
        </div>
        <div className="demo"><canvas ref={(c) => { this.canvas = c; }} width="1120" height="630" role="img" aria-label="Preview of the map you are describing" /></div>
      </div>
      <div className="mine">
        <h2>My maps</h2>
        {!maps.length && <p>The maps you make are kept here.</p>}
        <div>{maps.map((m) => <div className="map" key={m.id}>
          <button type="button" className="pic" aria-label={'Open ' + m.name} onClick={() => onOpen(m, 'edit')} onPointerEnter={() => this.peek(m)} onPointerLeave={() => this.unpeek()}><canvas ref={(c) => { if (c) this.pics[m.id] = c; }} width="640" height="320" /></button>
          <div className="about"><button type="button" className="title" tabIndex={-1} title={'Open ' + m.name} onClick={() => onOpen(m, 'edit')}>{m.name}</button><span>{m.example ? 'Example' : whenWords(m.changed)}</span>
            {S.binning === m.id ? <div className="does"><span>Move it to the Trash?</span><button type="button" className="quiet" onClick={() => { this.setState({ binning: null }); this.props.onBin(m); }}>Yes</button><button type="button" className="quiet" onClick={() => this.setState({ binning: null })}>No, keep it</button></div>
              : <div className="does"><button type="button" className="quiet" onClick={() => this.props.onCopy(m)}>Make a copy</button><button type="button" className="quiet" onClick={() => this.setState({ changing: m })}>Change place</button><button type="button" className="quiet" onClick={() => this.setState({ binning: m.id })}>Delete</button></div>}
          </div>
        </div>)}</div>
      </div>
      {S.changing && <ChangePlace map={S.changing} onClose={() => this.setState({ changing: null })} onDone={(from, to) => this.props.onChangePlace(S.changing, from, to)} />}
    </div>);
  }
}
