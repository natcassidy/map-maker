/* The right-hand side: whatever can be set for the thing that is picked, and nothing else. */
import { useState } from 'react';
import { allPages, clock, papers, POINTS, seconds, timed } from './clips.js';
import { LABELS, Line } from '../../app/ui/icons.jsx';
import { HERE } from './Stage.jsx';

const Pick = ({ on, className = '', children, ...o }) => <button type="button" aria-pressed={!!on} className={'pick ' + className} {...o}>{children}</button>;
const Tick = ({ children, ...o }) => <label className="tick"><span>{children}</span><input type="checkbox" {...o} /></label>;
const Pair = ({ label, value, list, onPick, className = 'pair' }) => <div className="group" role="group" aria-label={label}><span className="head">{label}</span><div className={className}>{list.map(([v, n, off]) => <Pick key={String(v)} on={value === v} disabled={off} onClick={() => onPick(v)}>{n}</Pick>)}</div></div>;
/* the six ways to mark words, drawn as they look */
const STYLES = [['marker', 'Marker'], ['under', 'Underline'], ['ring', 'Circle'], ['tear', 'Tear out'], ['strike', 'Cross out'], ['bar', 'Black out']];
const Sample = ({ k, ink }) => <svg width="58" height="26" viewBox="0 0 58 26" aria-hidden="true">{k === 'marker' && <path d="M5 6l48-1 1 15-49 1z" fill={ink} />}{k === 'tear' && <path d="M4 6l4-1 5 1 6-1 6 1 7-1 6 1 6-1 6 1 4-1 1 5-1 5 1 5-5 1-6-1-6 1-7-1-6 1-6-1-7 1-5-1-3 1 1-6-1-5z" fill="#FFFDF6" stroke="#8FA9B3" />}<path d="M10 13h10M24 13h8M36 13h12" stroke="#12303C" strokeWidth="4" strokeLinecap="round" />{k === 'under' && <path d="M7 21c14-2 30 1 45-1" stroke={ink} strokeWidth="3" fill="none" strokeLinecap="round" />}{k === 'ring' && <path d="M30 3C10 2 2 8 4 14s16 9 30 8 22-6 20-12S40 2 24 4" stroke={ink} strokeWidth="2.6" fill="none" strokeLinecap="round" />}{k === 'strike' && <path d="M5 15c14-3 32-1 48-4" stroke={ink} strokeWidth="3.4" fill="none" strokeLinecap="round" />}{k === 'bar' && <path d="M5 5h48v16H5z" fill="#12100D" />}</svg>;

export function Panel({ ed }) {
  const S = ed.state, m = (S.playing && !S.solo) || S.tool === 'note' || S.tool === 'cut' ? null : ed.cur(), only = m && m.kind === 'page' && allPages(S.shots).length < 2;
  const title = m ? (m.kind === 'page' ? (m.cut ? 'Cutout: ' : 'Page: ') + m.name : m.name) : S.tool === 'note' ? 'Note' : S.tool === 'cut' ? 'Cut out' : S.tool === 'highlight' && (S.sel === 0 || S.asking || S.free) ? HERE.highlight[0] : S.shots[S.sel].name;
  return (<section aria-label="Settings" className="panel">
    <div className="title"><h2>{title}</h2>{m && !only && <button type="button" className="quiet" onClick={() => ed.removeMark()}>Remove</button>}</div>
    {m ? <Mark ed={ed} m={m} key={m.id} /> : S.tool === 'note' ? <><p>Pick one, then click the page.</p><Kinds ed={ed} /></> : S.tool === 'cut' ? <Cut ed={ed} /> : <>{S.tool === 'highlight' && <><p>Drag over words, or click a sentence. Hold Option to draw a box round anything else.</p><Styles ed={ed} /></>}<Shot ed={ed} /></>}
  </section>);
}

const Styles = ({ ed, m }) => { const now = m ? m.style || 'marker' : ed.state.style; return <div className="styles six" role="group" aria-label="How to mark the words">{STYLES.map(([k, n]) => <Pick key={k} on={now === k} onClick={() => ed.setStyle(k)}><Sample k={k} ink={ed.C.inkOf(ed.state.look, { kind: 'hl', style: k, ink: m ? m.ink : ed.state.ink })} />{n}</Pick>)}</div>; };
const Kinds = ({ ed, m }) => <div className="styles">{LABELS.map(([k, n, d]) => <Pick key={k} on={(m ? m.style : ed.state.pstyle) === k} onClick={() => { ed.setState({ pstyle: k }); if (m) ed.tweak({ style: k, name: POINTS[k] + (m.text ? ': ' + m.text : ''), ...(k === 'circle' && !m.rx ? { rx: 110, ry: 74 } : {}) }); }}><Line d={d} w={34} h={26} box="0 0 34 26" width={2.6} />{n}</Pick>)}</div>;
const EDGES = [['white', 'White edge'], ['wide', 'Wide edge'], ['torn', 'Torn'], ['none', 'No edge']], PRINT = [['', 'Colour'], ['grey', 'Black and white'], ['dots', 'Newspaper']];
const Edge = ({ ed, m }) => <Pair label="Edge" value={m.edge || 'white'} list={EDGES} onPick={(v) => ed.tweak({ edge: v === 'white' ? undefined : v })} />;
const Print = ({ ed, m }) => <Pair label="Printed in" className="sizes" value={m.tone || ''} list={PRINT} onPick={(v) => ed.tweak({ tone: v || undefined })} />;
const Inks = ({ ed, m }) => <div className="swatches">{ed.C.inks(ed.state.look, m).map((c, i) => <button type="button" key={c + i} aria-label={'Colour ' + (i + 1)} aria-pressed={(m.ink || 0) === i} onClick={() => { if (m.kind === 'hl') ed.setState({ ink: i }); ed.tweak({ ink: i || undefined }); }}><span style={{ background: c }} /></button>)}</div>;

function Mark({ ed, m }) {
  const { shots } = ed.state, own = ed.own();
  return (<>
    {m.kind === 'hl' && (m.style === 'lift' ? <Lifted ed={ed} m={m} /> : <Quote ed={ed} m={m} />)}{m.kind === 'point' && <Note ed={ed} m={m} />}{m.kind === 'page' && (m.cut ? <Cutout ed={ed} m={m} /> : <Page ed={ed} m={m} />)}
    {(m.kind !== 'page' || (m.how && m.how !== 'there')) && <When ed={ed} m={m} own={own} />}
    {own < shots.length - 1 && <label className="field">Goes away<select value={m.until === undefined ? 'end' : String(m.until)} onChange={(e) => ed.tweak({ until: e.target.value === 'end' ? undefined : +e.target.value })}><option value="end">Never, it stays to the end</option>{shots.map((s, i) => (i > own ? <option key={s.id} value={i}>When {s.name} starts</option> : null))}</select></label>}
  </>);
}

function Quote({ ed, m }) {
  const style = m.style || 'marker', sweeps = ['marker', 'under', 'strike'].includes(style), zoomed = ed.zoomed(m);
  return (<>
    <Styles ed={ed} m={m} />{style !== 'bar' && <Inks ed={ed} m={m} />}
    {style !== 'tear' && <Tick checked={!!m.dim} onChange={(e) => ed.habit({ dim: e.target.checked })}>Darken the rest</Tick>}
    <Pair label="Camera" value={zoomed} list={[[true, 'Move in on it'], [false, 'Stay where it is', !ed.canStay(m)]]} onPick={(v) => ed.setZoom(v)} />
    <div className="group"><span className="head">Speed</span>{sweeps && <div className="pair"><Pick on={!m.secs && m.pace !== 'quick'} onClick={() => ed.habit({ pace: 'read' })}>As it is read aloud</Pick><Pick on={!m.secs && m.pace === 'quick'} onClick={() => ed.habit({ pace: 'quick' })}>Quick</Pick></div>}<Number label="Takes" value={ed.C.dur(m)} set={!!m.secs} onSet={(v) => ed.setTakes(v)} onAuto={() => ed.tweak({ secs: undefined })} /></div>
  </>);
}

function Note({ ed, m }) {
  return (<>
    <Kinds ed={ed} m={m} />
    <label className="field">Words<textarea ref={ed.r('words')} rows={2} data-map="" maxLength={160} value={m.text || ''} onChange={(e) => ed.setWords(e.target.value)} /></label>
    <Pair label="Lettering" value={!!m.hand} list={[[true, 'Handwritten'], [false, 'Printed']]} onPick={(v) => { ed.remember({ hand: v }); ed.tweak({ hand: v || undefined }); }} />
    <Inks ed={ed} m={m} /><Pair label="Size" className="sizes" value={m.size || 1} list={[[.7, 'Small'], [1, 'Medium'], [1.5, 'Large']]} onPick={(v) => ed.tweak({ size: v })} />
    <p className="note">Drag it to move it.{m.style === 'circle' && ' Drag the round handle to change its shape.'}</p>
  </>);
}

/* the tool Cut out: from a new photo, or from one that lies on the desk */
function Cut({ ed }) {
  const { app } = ed.props, p = ed.current(); return (<>
    <p>Bring in a photo. The app finds the person or the thing in it, and you put it on the desk.</p>
    <button type="button" className="main big" onClick={() => app.choose(true)}>Choose a photo</button>
    <button type="button" className="plain" onClick={() => app.paste()}>Paste a photo</button>
    <p className="note">You can also drop one here, or several at once.</p>
    {p && !p.typed && <p>To lift something out of a photo that is already on the desk, click it there.</p>}
  </>);
}
function Cutout({ ed, m }) {
  const S = ed.state, size = m.size || 1, how = m.how || 'there', from = (v) => { ed.tweak({ how: v, at: undefined }); ed.showMoment(m.id); };
  return (<>
    <button type="button" className="plain" onClick={() => ed.recut()}>Change the outline</button>
    <Edge ed={ed} m={m} /><Print ed={ed} m={m} />
    <label className="field turn">Size<input type="range" min="-3.500" max="1.500" step="0.01" value={Math.log(size)} aria-label="Size of the cutout" onChange={(e) => ed.setPage({ size: Math.round(Math.exp(+e.target.value) * 1000) / 1000 }, 'size')} /></label>
    <label className="field turn">Turn it<input type="range" min="-45" max="45" step="0.5" value={m.turn || 0} aria-label="Turn the cutout" onChange={(e) => ed.setPage({ turn: Math.abs(+e.target.value) < 1 ? 0 : +e.target.value }, 'turn')} /></label>
    <Tick checked={!!m.flip} onChange={(e) => ed.setPage({ flip: e.target.checked || undefined })}>Mirror it</Tick>
    <Pair label="Height above the desk" className="sizes" value={m.lift || 'up'} list={[['flat', 'Flat'], ['up', 'Raised'], ['high', 'High']]} onPick={(v) => ed.tweak({ lift: v === 'up' ? undefined : v })} />
    {papers(S.shots).length > 0 && <Pair label="Where it lies" value={m.layer === 'back'} list={[[false, 'In front'], [true, 'Behind the pages']]} onPick={(v) => ed.tweak({ layer: v ? 'back' : undefined })} />}
    <Pair label="How it arrives" className="sizes" value={how} list={[['drop', 'Drops in'], ['left', 'From the left'], ['right', 'From the right'], ['slide', 'From below'], ['there', 'Already there']]} onPick={from} />
    <label className="field">Called<input type="text" maxLength={60} data-map="" value={m.name} onChange={(e) => ed.setPage({ name: e.target.value }, 'name')} /></label>
    <p className="note">Drag it to move it. Drag its round handle to make it larger or smaller.</p>
  </>);
}
function Lifted({ ed, m }) {
  return (<>
    <button type="button" className="plain" onClick={() => ed.recut()}>Change the outline</button>
    <Edge ed={ed} m={m} /><Print ed={ed} m={m} />
    <Tick checked={!!m.dim} onChange={(e) => ed.habit({ dim: e.target.checked })}>Darken the rest</Tick>
    <Pair label="Camera" value={ed.zoomed(m)} list={[[true, 'Move in on it'], [false, 'Stay where it is', !ed.canStay(m)]]} onPick={(v) => ed.setZoom(v)} />
    <Number label="Takes" value={ed.C.dur(m)} set={!!m.secs} onSet={(v) => ed.setTakes(v)} onAuto={() => ed.tweak({ secs: undefined })} />
  </>);
}

function Page({ ed, m }) {
  const S = ed.state, first = papers(S.shots)[0].id === m.id, trimmed = !!m.crop;
  return (<>
    {m.typed && <button type="button" className="plain" onClick={() => ed.props.app.setState({ type: { page: m } })}>Change the words</button>}
    {!m.typed && <button type="button" className="plain" onClick={() => ed.setTool('cut')}>Lift something out of it</button>}
    <Pair label="How it arrives" className="sizes" value={m.how || 'there'} list={[['there', 'Already there'], ['drop', 'Drops in'], ['slide', 'Slides in']]} onPick={(v) => { ed.tweak({ how: v, at: undefined }); ed.showShot(ed.own()); }} />
    {!first && <Pair label="Where it lies" value={ed.isBeside(m)} list={[[false, 'On top'], [true, 'Beside']]} onPick={(v) => ed.layPage(v)} />}
    <Pair label="Edges" value={m.edge === 'torn'} list={[[false, 'Clean'], [true, 'Torn']]} onPick={(v) => ed.tweak({ edge: v ? 'torn' : undefined })} />
    {!m.typed && <Print ed={ed} m={m} />}
    <label className="field turn">Turn it<input type="range" min="-15" max="15" step="0.2" value={m.turn || 0} aria-label="Turn the page" onChange={(e) => ed.setPage({ turn: Math.abs(+e.target.value) < .5 ? 0 : +e.target.value }, 'turn')} /></label>
    <Pair label="Size" className="sizes" value={m.size || 1} list={[[.7, 'Small'], [1, 'Medium'], [1.4, 'Large']]} onPick={(v) => ed.setPage({ size: v })} />
    <div className="pair"><Pick on={S.trim} onClick={() => ed.setState({ trim: !S.trim, tool: 'move', free: S.trim ? null : ed.C.fitPage(m) })}>{S.trim ? 'Done trimming' : 'Trim the edges'}</Pick>{trimmed && <Pick onClick={() => ed.setPage({ crop: undefined })}>Show all of it</Pick>}</div>
    <p className="note">With Move, drag the page to put it somewhere else on the desk.</p>
  </>);
}

/* a number of seconds that the app works out, until somebody types one */
function Number({ label, value, set, onSet, onAuto, says, children }) {
  const [text, setText] = useState(null), shown = set ? clock(value) : value.toFixed(1), commit = () => { if (text === null) return; const v = seconds(text); setText(null); if (v >= 0 && clock(v) !== clock(parseFloat(shown))) onSet(v); };
  return (<><div className={'when' + (set ? ' set' : '')}><span>{label}</span><input type="text" inputMode="decimal" data-map="" aria-label={says || label + ', in seconds'} value={text === null ? shown : text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); else if (e.key === 'Escape') { e.stopPropagation(); setText(null); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setText(null); onSet(Math.max(0, Math.round((value + (e.key === 'ArrowUp' ? .1 : -.1)) * 10) / 10)); } }} /><span>seconds</span>{set && <button type="button" className="quiet" onClick={onAuto}>Automatic</button>}</div>{children}</>);
}
function When({ ed, m, own }) {
  const [told, setTold] = useState(null), { shots } = ed.state, P = ed.C.plan(shots)[own], w = P && P.m[shots[own].marks.findIndex((x) => x.id === m.id)]; if (!w) return null; const auto = (v) => { setTold(null); ed.tweak({ when: v, at: undefined }); };
  return (<div className="group"><span className="head">Appears</span>
    {own > 0 && (m.kind !== 'page' || m.cut) && <div className="pair"><Pick on={!timed(m) && m.when === 'moving'} onClick={() => auto('moving')}>While the camera moves</Pick><Pick on={!timed(m) && m.when !== 'moving'} onClick={() => auto('after')}>After it stops</Pick></div>}
    <Number label="At" says="Appears at, in seconds" value={Math.max(0, P.t0 + w[0])} set={timed(m)} onSet={(v) => setTold(ed.setAt(v))} onAuto={() => auto(m.when)}>{told ? <p role="status" className="note">{told}</p> : !timed(m) && <p className="note">Type a time to match your voiceover.</p>}</Number></div>);
}

function Shot({ ed }) {
  const S = ed.state, s = S.shots[S.sel], last = S.shots.length - 1, small = blurry(ed);
  return (<>
    <Pair label="Camera angle" value={s.still ? null : s.angle || 'low'} list={[['low', 'Leaning back'], ['flat', 'Straight down'], ['left', 'From the left'], ['right', 'From the right']]} onPick={(v) => ed.shotSet({ angle: v === 'low' ? undefined : v, still: undefined })} />
    <Tick checked={!!s.still} onChange={(e) => ed.shotSet({ still: e.target.checked || undefined })}>Flat and still<small>Stops the gentle drift and the angle.</small></Tick>
    {small && <p className="note">{small}</p>}
    <div className="shotdo">{s.set && <button type="button" className="quiet" onClick={() => ed.autoSecs()}>Automatic length</button>}<button type="button" className="quiet" disabled={S.sel === 0} onClick={() => ed.moveShot(-1)}>Move earlier</button><button type="button" className="quiet" disabled={S.sel === last} onClick={() => ed.moveShot(1)}>Move later</button><button type="button" className="quiet" disabled={!ed.canDropShot()} onClick={() => ed.removeShot()}>Delete shot</button></div>
    <div className="looks"><h3>Look of the whole clip</h3><div>{['field', 'night', 'news', 'clean'].map((k) => <button type="button" key={k} aria-pressed={S.look === k} onClick={() => ed.setLook(k)}><canvas ref={ed.r('look' + k)} width="280" height="158" />{ed.C.looks[k].name}</button>)}</div></div>
  </>);
}
function blurry(ed) { /* a small screenshot, seen from very near */ const S = ed.state, p = ed.current(), w = (S.free || S.shots[S.sel].cam).w; if (!p || p.typed) return null; const have = w / (1000 * (p.size || 1)) * p.w; return have < 760 ? 'This close, the picture of the page is a little soft. A sharper one would help: zoom in on the page before you take the screenshot.' : null; }
