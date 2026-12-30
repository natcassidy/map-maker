/* Under the map: play, the bar that shows the clip, the length, and the row of shots. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Line, MOVES } from './icons.jsx';
import { clock, timed } from './maps.js';

export function Shots({ ed }) {
  const S = ed.state, total = ed.total(), C = ed.C, P = C.plan(S.shots), row = useRef(null);
  useEffect(() => { const el = row.current; if (S.sel === S.shots.length - 1) el.scrollLeft = el.scrollWidth; else el.querySelector('.card.on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }, [S.sel, S.shots.length]); /* the chosen card is always in sight, and after the last one also what adds another */
  return (<div className="shots">
    <div className="playrow">
      <button type="button" className="main play" onClick={ed.toggle}><svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true"><path d={S.playing ? 'M1 1h4v14H1zM9 1h4v14H9z' : 'M1 0l13 8L1 16z'} fill="currentColor" /></svg>{S.playing ? 'Pause' : 'Play'}</button>
      <span className="clock" title="Where you are in the clip"><b ref={ed.r('clock')}>0.0</b> s</span>
      <Track ed={ed} P={P} total={total} />
      <label className="length">Length<input type="text" inputMode="decimal" aria-label="Length in seconds" value={S.len === null ? total.toFixed(1) : S.len} onFocus={(e) => e.target.select()} onChange={(e) => ed.setState({ len: e.target.value, short: null })} onBlur={() => ed.commitLen()} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }} /><span>seconds</span></label>
      <span className="spare">+ 2 spare at the end</span>
      {S.short && <span role="status" className="short">{S.short.words}<button type="button" className="main" onClick={() => ed.setTotal(S.short.use)}>Use {S.short.use.toFixed(1)}</button></span>}
    </div>
    <div className="cards" data-guide="cards" ref={row}>
      {S.shots.map((s, i) => { const how = C.motion(S.shots[i - 1], s); return (<div className="card-with-move" key={s.id}>
        {how && <div className="how"><Line d={MOVES[how]} w={38} h={22} box="0 0 38 22" />{how}{!s.stay && <button type="button" title={s.cut ? 'Let the camera travel to this shot' : 'Jump to this shot at once'} onClick={() => ed.setCut(i, !s.cut)}>{s.cut ? 'Travel' : 'Cut'}</button>}</div>}
        <div className={'card' + (i === S.sel && !S.playing ? ' on' : '')}>
          <button type="button" className="pic" aria-label={'Go to shot ' + (i + 1) + ', ' + s.name} onClick={() => ed.pickShot(i)}><canvas ref={ed.r('c' + s.id)} width="400" height="120" /><span ref={ed.r('b' + s.id)} /></button>
          <div className="cardhead"><ShotName ed={ed} s={s} i={i} /><label><input type="number" data-map="" aria-label={'Seconds for ' + s.name} min="0.5" max="120" step="0.5" value={s.secs} onChange={(e) => ed.setSecs(i, +e.target.value)} />s</label></div>
          <Things ed={ed} i={i} P={P} />
        </div>
      </div>); })}
      <div className="adds"><button type="button" className="next" onClick={() => ed.nextShot()}><Line d="M11 2v18M2 11h18" w={22} h={22} box="0 0 22 22" width={2.4} />Next shot<span>Find a place, or just drag the map</span></button><button type="button" className="stay" title="A new shot with the same view, for when only what is on the map changes" onClick={() => ed.stayHere()}>Stay here</button></div>
    </div>
  </div>);
}

/* The bar: a block for each shot, as wide as its seconds, and a small mark for each thing at the moment it appears. Blocks and marks can be dragged; anywhere else, the bar moves through the clip. */
const WIDE = 12, tenth = (v) => Math.round(v * 10) / 10;
function Track({ ed, P, total }) {
  const S = ed.state, el = useRef(null), [w, setW] = useState(700), [held, setHeld] = useState(null), [lift, setLift] = useState(null), max = held || total + 2, part = (t) => t / max * 100 + '%'; /* held: while a block is stretched the scale stays as it was, or it would run away from the pointer */
  useEffect(() => { const o = new ResizeObserver(() => setW(el.current.clientWidth)); o.observe(el.current); return () => o.disconnect(); }, []);
  const grab = (id, go, click, done) => (e) => { /* follows the pointer, also outside the bar, until it is let go */
    if (e.button) return; e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); const x0 = e.clientX, on = e.currentTarget; let moved = false; on.setPointerCapture(e.pointerId);
    const move = (q) => { if (!moved && Math.abs(q.clientX - x0) < 3) return; if (!moved) { moved = true; ed.halt(); } setLift(id); go((q.clientX - x0) / w * max); };
    const up = () => { on.removeEventListener('pointermove', move); on.removeEventListener('pointerup', up); on.removeEventListener('pointercancel', up); setLift(null); setHeld(null); if (moved) { ed.typing = null; if (done) done(); } else if (click) click(); };
    on.addEventListener('pointermove', move); on.addEventListener('pointerup', up); on.addEventListener('pointercancel', up);
  };
  const list = ed.moments(P).map((q) => ({ ...q, x: q.t / max * w })).sort((a, b) => a.x - b.x), rows = [-99, -99]; /* two rows; what still does not fit steps aside a little */
  list.forEach((q) => { const row = rows.findIndex((x) => q.x - x >= WIDE); q.row = row >= 0 ? row : rows[0] <= rows[1] ? 0 : 1; if (row < 0) q.x = Math.max(q.x, rows[q.row] + 5); rows[q.row] = q.x; });
  return (<div className="track" ref={el} data-guide="bar">
    <div className="blocks" aria-hidden="true">{S.shots.map((s, i) => <div key={s.id} className={'block' + (i === S.sel && !S.playing ? ' on' : '')} style={{ left: part(P[i].t0), width: part(s.secs) }}>{s.secs / max * w > 34 && <span>{s.name}</span>}</div>)}</div>
    <input ref={ed.r('scrub')} type="range" aria-label="Move through the clip" min="0" max={max.toFixed(2)} step="0.05" defaultValue={0} onInput={(e) => ed.scrub(+e.target.value)} />
    {S.shots.map((s, i) => <div key={s.id} className={'edge' + (lift === 'edge' + s.id ? ' lift' : '')} style={{ left: part(P[i].t0 + s.secs) }} title={'Drag to change the length of ' + s.name} onPointerDown={(e) => { setHeld(total + 2); grab('edge' + s.id, (d) => ed.setSecs(i, Math.max(.5, tenth(s.secs + d))))(e); }}>{lift === 'edge' + s.id && <b>{s.name} {s.secs.toFixed(1)} s</b>}</div>)}
    {list.map((q) => <button type="button" key={q.id} className={'moment' + (q.on ? ' on' : '') + (lift === q.id ? ' lift' : '') + (q.fixed ? ' fixed' : '')} aria-label={q.name + ', at ' + q.words + ' seconds'} style={{ left: q.x, top: 17 + q.row * 13 }}
      onPointerDown={grab(q.id, (d) => { if (!q.fixed) q.put(tenth(q.t + d), true); }, q.pick, () => { if (!q.fixed) q.show(); })} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); q.pick(); } else if (!q.fixed && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); q.put(tenth(q.t + (e.key === 'ArrowRight' ? .1 : -.1)), true); } }}>
      <i style={{ background: q.color }} /><b className={q.x > w * .7 ? 'left' : ''}>{q.words} s&ensp;{q.name}</b></button>)}
  </div>);
}

/* The name of a shot. Click it to write another */
function ShotName({ ed, s, i }) {
  const [text, setText] = useState(null), box = useRef(null); useEffect(() => { if (text !== null && document.activeElement !== box.current) { box.current.focus(); box.current.select(); } }, [text]);
  if (text === null) return <button type="button" className="shotname" title="Click to rename" onClick={() => setText(s.name)}>{s.name}</button>;
  const done = (keep) => { const n = text.trim(); setText(null); if (keep && n && n !== s.name) ed.nameShot(i, n); };
  return <input ref={box} type="text" className="shotname" aria-label={'Name of shot ' + (i + 1)} maxLength={40} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => done(true)} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); else if (e.key === 'Escape') { e.stopPropagation(); done(false); } }} />;
}

/* What is in a shot, and when. If there is more than fits, it says how much */
function Things({ ed, i, P }) {
  const S = ed.state, s = S.shots[i], C = ed.C, list = useRef(null), [more, setMore] = useState(null), mine = ed.moments(P).filter((q) => q.shot === i);
  const still = () => { const w = []; S.shots.slice(0, i).forEach((z) => z.marks.forEach((m) => { if (typeof m.until === 'number' && i >= m.until) return; w.push(m.kind === 'hl' ? m.keys.map((k) => C.names[k]).join(', ') : m.kind === 'line' ? 'route' : m.text || 'marker'); })); return w.length ? 'Still showing: ' + w.join(', ') : 'Nothing added yet'; };
  const count = () => { const el = list.current; if (!el) return; const rows = [...el.children], full = el.parentElement.clientHeight, all = rows.reduce((a, r) => a + r.offsetHeight, 7); setMore(all <= full + 1 ? null : rows.filter((r) => r.offsetTop + r.offsetHeight - el.offsetTop > el.scrollTop + full - 22 + 6).length); };
  useLayoutEffect(() => { count(); }); useEffect(() => { const o = new ResizeObserver(count); o.observe(list.current.parentElement); return () => o.disconnect(); }, []);
  return (<div className="things"><div className="marks" ref={list} onScroll={count}>{mine.map((q) => <button type="button" key={q.id} aria-pressed={q.on} className={S.playing && S.started[q.mark] ? 'lit' : ''} title={q.name} onClick={q.pick}><span>{q.name}</span><time className={q.set ? 'set' : ''}>{q.words}</time></button>)}{!mine.length && <p>{still()}</p>}</div>
    {more !== null && <button type="button" className="more" tabIndex={-1} onClick={() => list.current.scrollBy({ top: more ? 60 : -999, behavior: 'smooth' })}>{more ? '+ ' + more + ' more' : 'Back to the top'}</button>}</div>);
}
