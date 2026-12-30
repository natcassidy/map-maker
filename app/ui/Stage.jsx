/* The six tools, and the map with everything that lies over it while you work. */
import { Line, TOOLS, ZOOM } from './icons.jsx';

export function Tools({ ed }) {
  return (<nav aria-label="Tools" className="tools">{Object.keys(TOOLS).map((k) => <button type="button" key={k} aria-pressed={ed.state.tool === k} onClick={() => ed.setTool(k)}><Line d={TOOLS[k][1]} />{TOOLS[k][0]}</button>)}</nav>);
}

export function Stage({ ed }) {
  const S = ed.state, r = ed.r, sh = S.shots[S.sel], n = S.draft ? S.draft.pts.length : 0;
  const last = n && ed.cam && ed.px(...S.draft.pts[n - 1]), low = last && last[1] < 330; /* out of the way of the next click, which is usually near the last one */
  const hint = S.playing || S.video ? null : S.aim ? (S.aim.what === 'join' ? 'Click every ' + (ed.joining() === 'part' ? 'state or province' : 'country') + ' for this colour' : S.aim.what === 'move' ? 'Click where it should go' : S.aim.what === 'from' ? 'Click where it should start' : 'Click the place the line should lead to') : S.tool === 'route' ? ['Click where the route starts', 'Now click where it goes', 'Keep clicking, or double-click to finish'][Math.min(n, 2)] : S.tool === 'area' ? ['Click round the edge of the area', 'Click the next point of the edge', 'Keep going round', 'Keep going round, or double-click to finish'][Math.min(n, 3)] : S.tool === 'marker' || S.tool === 'label' ? 'Click the map to place it' : S.tool === 'highlight' ? (S.parts ? 'Click a state or province' : 'Click a country') : !S.free && !S.menu && S.shots.length === 1 && !sh.marks.length ? 'Drag to move around. Click to add something.' : null;
  return (<div className="stage"><div className="frame" data-guide="map">
    <canvas ref={r('stage')} className={ed.clear() ? 'clear' : ''} width="1280" height="720" tabIndex="0" role="application" aria-label="Your map. Drag to pan, scroll to zoom, click to add something." onPointerDown={ed.down} onPointerMove={ed.move} onPointerUp={ed.up} onPointerCancel={ed.up} onPointerLeave={ed.leave} style={{ cursor: S.tool === 'move' ? 'grab' : 'crosshair' }} />
    <svg viewBox="0 0 1280 720" aria-hidden="true">
      <path ref={r('hover')} className="hover" /><path ref={r('dots')} className="dots" /><path ref={r('frameBack')} className="frameback" /><path ref={r('frame')} className="frameline" /><path ref={r('way')} className="way" /><path ref={r('knobs')} className="knobs" /><path ref={r('knob')} className="knob" />
    </svg>
    <span ref={r('tip')} className="tip" />
    <div className="zooms"><button type="button" aria-label="Closer" onClick={() => ed.zoom(.7)}><Line d="M8 1v14M1 8h14" w={16} h={16} box="0 0 16 16" width={2} /></button><button type="button" aria-label="Further away" onClick={() => ed.zoom(1.4)}><Line d="M1 8h14" w={16} h={16} box="0 0 16 16" width={2} /></button></div>
    {hint && <div role="status" className={'hint' + (low ? ' low' : '')}><span>{hint}</span>{S.aim && <button type="button" className={S.aim.what === 'join' ? 'lit' : ''} onClick={() => ed.setState({ aim: null })}>{S.aim.what === 'join' ? 'Done' : 'Cancel'}</button>}{(S.tool === 'route' || S.tool === 'area') && n > 0 && <button type="button" onClick={() => ed.backPoint()}>Undo point</button>}{(S.tool === 'route' ? n > 1 : S.tool === 'area' && n > 2) && <button type="button" className="lit" onClick={() => ed.finish()}>Done</button>}</div>}
    {S.free && S.tool === 'move' && !S.playing && !S.aim && <Moves ed={ed} />}
    {S.menu && <Menu ed={ed} />}
  </div></div>);
}

/* After the map was moved: nothing changes until one of these is chosen. Play and Make video ask, so that the view is not left out by accident. */
function Moves({ ed }) {
  const at = ed.looking(); if (at) { const go = ed.asked(); return (<div className="moves keep"><p role={go ? 'alert' : 'status'}>{go ? 'Keep this view for ' + at.name + '?' : 'Zoom and drag until ' + at.name + ' looks right'}</p>
    <div><button type="button" className="lit" onClick={() => (go ? ed.answer('here') : ed.keepView())}>Keep this view</button><button type="button" onClick={() => (go ? ed.answer('no') : ed.goBack())}>{go === 'video' ? 'No, leave it out' : go ? 'No, just play' : 'Go back'}</button></div></div>); }
  const S = ed.state, sh = S.shots[S.sel], goes = { Pans: 'Pan to here', 'Zooms in': 'Zoom in to here', 'Zooms out': 'Zoom out to here', Stays: 'Move to here' }[ed.how()], bare = !sh.marks.length && S.sel === 0, go = ed.asked();
  const list = [[goes, () => (go ? ed.answer('new') : ed.panHere())], [bare ? 'Start from here' : 'Change this shot', () => (go ? ed.answer('here') : ed.useHere())]], lit = go ? list[1] : bare ? list[1] : list[0]; if (bare) list.reverse(); list.push(go ? [go === 'video' ? 'No, leave it out' : 'No, just play', () => ed.answer('no')] : ['Go back', () => ed.goBack()]);
  return <div className={'moves' + (go ? ' keep' : '')}>{go && <p role="alert">You moved the map. Keep this view in your clip?</p>}<div>{list.map((b) => <button type="button" key={b[0]} className={b === lit ? 'lit' : ''} onClick={b[1]}>{b[0]}</button>)}</div></div>;
}

function Menu({ ed }) {
  const S = ed.state, { x, y, h, city } = S.menu, C = ed.C, hls = S.shots[S.sel].marks.filter((m) => m.kind === 'hl'), next = C.looks[S.look].hl[ed.used() % 5], close = () => ed.clean(), rows = [];
  const part = h.state && (S.parts || ed.cam.deg < 45) ? h.state : null, has = hls.find((m) => m.keys.includes(h.key)), hasPart = part && hls.find((m) => m.keys.includes(part.key)), like = (parts) => hls.filter((m) => m !== has && m !== hasPart && ed.isPart(m) === parts).pop(), other = like(false), otherPart = like(true);
  const ll = city ? [city.lon, city.lat] : [h.lon, h.lat], hl = TOOLS.highlight[1], change = (m) => () => { close(); ed.setState({ menu: null, mark: m.id }); };
  if (h.key && !has) rows.push(['Highlight ' + h.name, hl, next, () => { close(); ed.addHl(h.key); }]);
  if (h.key && !has && other) rows.push(['Same colour as ' + C.names[other.keys[0]], hl, other.color || C.looks[S.look].hl[0], () => { close(); ed.alike(other.id, h.key); }]);
  if (has) rows.push(['Change the highlight', hl, has.color || C.looks[S.look].hl[0], change(has)]);
  if (part && !hasPart) rows.push(['Highlight ' + part.name, hl, next, () => { close(); ed.addHl(part.key); }]);
  if (part && !hasPart && otherPart) rows.push(['Same colour as ' + C.names[otherPart.keys[0]], hl, otherPart.color || C.looks[S.look].hl[0], () => { close(); ed.alike(otherPart.id, part.key); }]);
  if (hasPart) rows.push(['Change ' + part.name, hl, hasPart.color || C.looks[S.look].hl[0], change(hasPart)]);
  const area = S.menu.area; if (area) rows.push(['Change the area', TOOLS.area[1], area.color || C.looks[S.look].hl[0], change(area)]); else rows.push(['Draw an area from here', TOOLS.area[1], 'none', () => ed.startArea([h.lon, h.lat])]);
  rows.push(['Start a route here', TOOLS.route[1], 'none', () => ed.startRoute(ll, city && city.name)]);
  rows.push(['Put a marker here', TOOLS.marker[1], 'none', () => { close(); ed.putIcon(ll, city && city.name); }]);
  rows.push(['Write a label here', TOOLS.label[1], 'none', () => { close(); ed.putLabel(ll, ed.wordsFor(ll, h, city && city.name)); }]);
  const to = part || (h.key && { key: h.key, name: h.name }); if (to) rows.push(['Zoom to ' + to.name, ZOOM, 'none', () => ed.visit({ kind: 'country', key: to.key, name: to.name })]);
  const tall = rows.length * 44 + 12, up = Math.max(0, Math.min(100, (y / 720 * 565 + tall + 8 - 555) / tall * 100)); /* slides up near the bottom edge */
  return (<div role="menu" aria-label="Add to the map" className="menu" style={{ left: x / 12.8 + '%', top: y / 7.2 + '%', transform: `translate(${x > 930 ? 'calc(-100% - 10px)' : '10px'}, -${Math.round(up)}%)` }}>
    {rows.map(([n, d, fill, go]) => <button type="button" role="menuitem" key={n} onClick={go}><Line d={d} size={24} fill={fill} stroke="#12303C" />{n}</button>)}
  </div>);
}
