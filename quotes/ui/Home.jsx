/* The first screen: bring in a page, or open a clip made before. */
import { Component } from 'react';
import { whenWords } from './clips.js';
import { Line } from '../../app/ui/icons.jsx';
import { hold, picture } from '../../app/ui/pictures.js';
import { leftWords } from './MakeVideo.jsx';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Home extends Component {
  state = { binning: null }; pics = {}; C = window.PageCore;
  componentDidMount() { this.cards(); this.demo(); }
  componentDidUpdate() { this.cards(); }
  componentWillUnmount() { this.dead = true; hold(false); cancelAnimationFrame(this.raf); cancelAnimationFrame(this.praf); }
  async demo() { /* the big picture plays an example, over and over */
    const c = this.props.clips.find((x) => x.example) || this.props.clips[0]; if (!c || !this.canvas) return; const end = this.C.total(c.shots) + 1.6, show = (t) => { if (this.canvas) this.C.render(this.canvas, this.C.frame(c.shots, t, c.look)); }; await this.C.ready(this.canvas, this.C.frame(c.shots, end, c.look)); if (this.dead) return; if (calm()) { show(this.C.total(c.shots) - .01); return; }
    let T0 = performance.now(), was = T0; const f = () => { if (this.dead) return; const now = performance.now(); if (document.querySelector('dialog[open]') || this.props.app.state.work) { T0 += now - was; was = now; this.raf = requestAnimationFrame(f); return; } was = now; /* it waits while something else is being worked on */ show(((performance.now() - T0) / 1000) % end); this.raf = requestAnimationFrame(f); }; f();
  }
  cards() { this.props.clips.forEach((c) => { if (c.id !== this.over) picture(this.pics[c.id], c.id + c.changed + c.look, c.shots, this.C.total(c.shots) - .01, c.look); }); }
  peek(c) { /* point at a clip and it plays */
    if (calm()) return; this.over = c.id; const T0 = performance.now(), end = this.C.total(c.shots) + 1, v = this.pics[c.id]; cancelAnimationFrame(this.praf); const f = () => { if (this.dead || this.over !== c.id || !v.isConnected) return; this.C.render(v, this.C.frame(c.shots, ((performance.now() - T0) / 1000) % end, c.look)); v.dataset.id = ''; this.praf = requestAnimationFrame(f); }; f();
  }
  unpeek() { this.over = null; cancelAnimationFrame(this.praf); this.cards(); }

  render() {
    const { clips, job, app } = this.props, S = this.state, video = window.computer.video;
    return (<div className="home">
      <div className="top"><span className="brand">Excerpt</span>{job.state === 'making' && <span className="job" role="status">Making {job.name}, {Math.floor(job.done * 100)}%. {leftWords(job.left)}.<button type="button" className="quiet" onClick={() => video.cancel()}>Cancel</button></span>}{job.state === 'done' && <span className="job" role="status">{job.name} {job.replaced ? 'was replaced' : 'is in your Movies folder'}.<button type="button" className="quiet" onClick={() => video.show()}>Show in Finder</button></span>}{job.state === 'failed' && <span className="job" role="alert">{job.name} was not made. {job.why}</span>}</div>
      <div className="ask">
        <div className="bring">
          <h1>What do you want to show?</h1>
          <button type="button" className="dropzone" onClick={() => app.choose()}><Line d="M14 19V4M8 10l6-6 6 6M4 18v5h20v-5" size={34} /><b>Drop a PDF or a picture of a page here</b><span>Or click to choose a file</span></button>
          <div className="ways three"><button type="button" className="plain" onClick={app.paste}>Paste a screenshot</button><button type="button" className="plain" onClick={() => app.setState({ type: {} })}>Type or paste words</button><button type="button" className="plain" onClick={() => app.choose(true)}>Cut out a photo</button></div>
        </div>
        <div className="demo"><canvas ref={(c) => { this.canvas = c; }} width="1120" height="630" role="img" aria-label="An example: a page, and the camera moving to a highlighted quote" /></div>
      </div>
      <div className="mine">
        <h2>My clips</h2>{!clips.length && <p>The clips you make are kept here.</p>}
        <div>{clips.map((c) => <div className="map" key={c.id}>
          <button type="button" className="pic" aria-label={'Open ' + c.name} onClick={() => app.open(c, 'edit')} onPointerEnter={() => this.peek(c)} onPointerLeave={() => this.unpeek()}><canvas ref={(v) => { if (v) this.pics[c.id] = v; }} width="640" height="360" /></button>
          <div className="about"><button type="button" className="called" onClick={() => app.open(c, 'edit')}>{c.name}</button><span>{c.example ? 'Example' : whenWords(c.changed)}</span>
            {S.binning === c.id ? <div className="does"><span>Move it to the Trash?</span><button type="button" className="quiet" onClick={() => { this.setState({ binning: null }); app.bin(c); }}>Yes</button><button type="button" className="quiet" onClick={() => this.setState({ binning: null })}>No, keep it</button></div>
              : <div className="does"><button type="button" className="quiet" onClick={() => app.copy(c)}>Make a copy</button><button type="button" className="quiet" onClick={() => this.setState({ binning: c.id })}>Delete</button></div>}
          </div>
        </div>)}</div>
      </div>
    </div>);
  }
}
