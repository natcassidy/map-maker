/* Under the map: play, the length, and the row of shots. */
import { Line, MOVES } from './icons.jsx';
import { clock, timed } from './maps.js';

export function Shots({ ed }) {
  const S = ed.state, total = ed.total(), C = ed.C, P = C.plan(S.shots);
  const still = (i) => { const w = []; S.shots.slice(0, i).forEach((z) => z.marks.forEach((m) => { if (typeof m.until === 'number' && i >= m.until) return; w.push(m.kind === 'hl' ? m.keys.map((k) => C.names[k]).join(', ') : m.kind === 'line' ? 'route' : m.text || 'marker'); })); return w.length ? 'Still showing: ' + w.join(', ') : 'Nothing added yet'; };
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
        {how && <div className="how"><Line d={MOVES[how]} w={38} h={22} box="0 0 38 22" />{how}</div>}
        <div className={'card' + (i === S.sel && !S.playing ? ' on' : '')}>
          <button type="button" className="pic" aria-label={'Go to shot ' + (i + 1) + ', ' + s.name} onClick={() => ed.pickShot(i)}><canvas ref={ed.r('c' + s.id)} width="400" height="120" /><span ref={ed.r('b' + s.id)} /></button>
          <div className="cardhead"><strong title={s.name}>{s.name}</strong><label><input type="number" data-map="" aria-label={'Seconds for ' + s.name} min="0.5" max="120" step="0.5" value={s.secs} onChange={(e) => ed.setSecs(i, +e.target.value)} />s</label></div>
          <div className="marks">{s.marks.map((m, j) => <button type="button" key={m.id} aria-pressed={S.mark === m.id && !S.playing} className={S.playing && S.started[m.id] ? 'lit' : ''} title={m.name} onClick={() => ed.pickShot(i, m.id)}><span>{m.name}</span><time className={timed(m) ? 'set' : ''}>{timed(m) ? clock(P[i].t0 + P[i].m[j][0]) : (P[i].t0 + P[i].m[j][0]).toFixed(1)}</time></button>)}{!s.marks.length && <p>{still(i)}</p>}</div>
        </div>
      </div>); })}
      <button type="button" className="next" onClick={() => ed.nextShot()}><Line d="M11 2v18M2 11h18" w={22} h={22} box="0 0 22 22" width={2.4} />Next shot<span>Find a place, or just drag the map</span></button>
    </div>
  </div>);
}
