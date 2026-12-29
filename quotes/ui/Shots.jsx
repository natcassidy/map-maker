/* Under the picture: play, the length, and the row of shots. */
import { useState } from 'react';
import { Line, MOVES } from '../../app/ui/icons.jsx';
import { clock, timed } from './clips.js';

const ARROWS = { ...MOVES, Moves: MOVES.Pans };
export function Shots({ ed }) {
  const S = ed.state, total = ed.total(), C = ed.C, P = C.plan(S.shots);
  return (<div className="shots">
    <div className="playrow">
      <button type="button" className="main play" onClick={ed.toggle}><svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true"><path d={S.playing ? 'M1 1h4v14H1zM9 1h4v14H9z' : 'M1 0l13 8L1 16z'} fill="currentColor" /></svg>{S.playing ? 'Pause' : 'Play'}</button>
      <span className="clock" title="Where you are in the clip"><b ref={ed.r('clock')}>0.0</b> s</span>
      <input ref={ed.r('scrub')} type="range" aria-label="Move through the clip" min="0" max={(total + 2).toFixed(1)} step="0.05" defaultValue={0} onInput={(e) => ed.scrub(+e.target.value)} />
      <label className="length">Length<input type="text" inputMode="decimal" aria-label="Length in seconds" value={S.len === null ? total.toFixed(1) : S.len} onFocus={(e) => e.target.select()} onChange={(e) => ed.setState({ len: e.target.value, short: null })} onBlur={() => ed.commitLen()} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }} /><span>seconds</span></label>
      <span className="spare">+ 2 spare at the end</span>
      {S.short && <span role="status" className="short">{S.short.words}<button type="button" className="main" onClick={() => ed.setTotal(S.short.use)}>Use {S.short.use.toFixed(1)}</button></span>}
    </div>
    <div className="cards">
      {S.shots.map((s, i) => { const how = C.motion(S.shots[i - 1], s); return (<div className="card-with-move" key={s.id}>
        {how && <div className="how"><Line d={ARROWS[how]} w={38} h={22} box="0 0 38 22" />{how}</div>}
        <div className={'card' + (i === S.sel && !S.playing ? ' on' : '')}>
          <button type="button" className="pic" aria-label={'Go to shot ' + (i + 1) + ', ' + s.name} onClick={() => ed.pickShot(i)}><canvas ref={ed.r('c' + s.id)} width="400" height="160" /><span ref={ed.r('b' + s.id)} /></button>
          <div className="cardhead"><strong title={s.name}>{s.name}</strong><Secs ed={ed} s={s} i={i} /></div>
          <div className="marks">{s.marks.map((m, j) => <button type="button" key={m.id} aria-pressed={S.mark === m.id && !S.playing} className={S.playing && S.started[m.id] ? 'lit' : ''} title={m.name} onClick={() => ed.pickShot(i, m.id)}><span>{m.kind === 'page' ? (m.cut ? 'Cutout: ' : 'Page: ') + m.name : m.name}</span><time className={timed(m) ? 'set' : ''}>{timed(m) ? clock(P[i].t0 + P[i].m[j][0]) : Math.max(0, P[i].t0 + P[i].m[j][0]).toFixed(1)}</time></button>)}{!s.marks.length && <p>Just the camera</p>}</div>
        </div>
      </div>); })}
      <button type="button" className="next" onClick={() => ed.nextShot()}><Line d="M11 2v18M2 11h18" w={22} h={22} box="0 0 22 22" width={2.4} />{ed.current() ? 'Next words' : 'Next shot'}<span>{ed.current() ? 'Shows the whole page again to pick from' : 'Moves a little closer. Change it as you like'}</span></button>
    </div>
  </div>);
}

function Secs({ ed, s, i }) { /* counts once it is finished: with Enter, by leaving it, or with its arrows */
  const [text, setText] = useState(null), done = () => { if (text === null) return; setText(null); const v = parseFloat(text.replace(',', '.')); if (v && Math.abs(v - s.secs) > .001) ed.setSecs(i, v); };
  return <label className={s.set ? 'set' : ''}><input type="text" inputMode="decimal" aria-label={'Seconds for ' + s.name} value={text === null ? String(Math.round(s.secs * 10) / 10) : text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setText(null); ed.setSecs(i, Math.max(.5, s.secs + (e.key === 'ArrowUp' ? .5 : -.5))); } }} />s</label>;
}
