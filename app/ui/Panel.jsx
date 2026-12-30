/* The right-hand side: whatever can be set for the thing that is picked, and nothing else. */
import { Art, Cross, LABELS, Line, TOOLS } from './icons.jsx';
import { PlaceInput } from './PlaceInput.jsx';
import { called, clock, ownColours, seconds, STYLES, timed, viewsOf } from './maps.js';
import { FLAGS, flagOf } from './flags.js';
import { Claims } from './Borders.jsx';
import { useEffect, useRef, useState } from 'react';

const Pick = ({ on, className = '', children, ...o }) => <button type="button" aria-pressed={!!on} className={'pick ' + className} {...o}>{children}</button>;
const Tick = ({ children, ...o }) => <label className="tick"><span>{children}</span><input type="checkbox" {...o} /></label>;

export function Panel({ ed }) {
  const S = ed.state, { tool } = S, m = (S.playing && !S.solo) || S.draft || (tool !== 'move' && tool !== 'highlight' && !(S.playing && S.solo)) ? null : ed.cur();
  const title = m ? m.name : tool === 'route' ? 'New route' : tool === 'area' ? 'New area' : tool !== 'move' ? TOOLS[tool][0] : S.shots[S.sel].name;
  return (<section aria-label="Settings" className="panel">
    <div className="title"><h2>{title}</h2>{m && <button type="button" className="quiet" aria-label={'Remove ' + (m.link ? 'line' : { hl: 'highlight', line: 'route', icon: 'marker', point: 'label', area: 'area' }[m.kind])} onClick={() => ed.removeMark()}>Remove</button>}</div>
    {m ? <Mark ed={ed} m={m} key={m.id} /> : tool === 'route' ? <HowTo n={S.draft ? S.draft.pts.length : 0} /> : tool === 'area' ? <><ol className="howto">{['Click a point on its edge', 'Click all the way round', 'Double-click to finish'].map((t, i) => { const n = S.draft ? S.draft.pts.length : 0, now = n > 2 ? 2 : n ? 1 : 0; return <li key={t} className={i === now ? 'now' : i < now ? 'past' : ''}><span>{i + 1}</span>{t}</li>; })}</ol><p className="note">The edge becomes smooth by itself. Drag the map if the area goes past the edge of the picture.</p></> : tool === 'highlight' ? <Highlighting ed={ed} /> : tool === 'marker' ? <><p>Pick one, then click the map.</p><Icons ed={ed} /></> : tool === 'label' ? <><p>Pick a style, then click the map.</p><Styles ed={ed} /></> : <Shot ed={ed} />}
  </section>);
}

function Highlighting({ ed }) {
  const { parts } = ed.state;
  return (<><p>{parts ? 'Click a state or province to colour it. Click it again to take the colour off.' : 'Click a country to colour it. Click it again to take the colour off.'}</p>
    <div className="pair"><Pick on={!parts} onClick={() => ed.setState({ parts: false })}>Countries</Pick><Pick on={parts} onClick={() => ed.setState({ parts: true })}>States and provinces</Pick></div></>);
}

const HowTo = ({ n }) => { const now = Math.min(n, 2); return (<><ol className="howto">{['Click where it starts', 'Click each place it passes through', 'Double-click to finish'].map((t, i) => <li key={t} className={i === now ? 'now' : i < now ? 'past' : ''}><span>{i + 1}</span>{t}</li>)}</ol><p className="note">Drag the map if the route goes past the edge. The white dots are cities: click one to stop there. Zoom in and more appear.</p></>); };

const Icons = ({ ed, m }) => <div className="icons">{Object.keys(ed.C.icons).map((k) => <Pick key={k} on={m ? !m.img && m.icon === k : ed.state.icon === k} aria-label={ed.C.icons[k].n} title={ed.C.icons[k].n} onClick={() => { ed.setState({ icon: k }); if (m) ed.tweak({ icon: k, img: undefined, ...(m.text ? {} : { name: 'Marker: ' + ed.C.icons[k].n }) }); }}><Art k={k} /></Pick>)}</div>;
const Styles = ({ ed, m }) => <div className="styles">{LABELS.map(([k, n, d]) => <Pick key={k} on={m ? m.style === k : ed.state.pstyle === k} onClick={() => { ed.setState({ pstyle: k }); if (m) ed.tweak({ style: k, name: STYLES[k] + ': ' + (m.text || 'no words') }); }}><Line d={d} w={34} h={26} box="0 0 34 26" width={2.6} />{n}</Pick>)}</div>;

/* A picture from the computer. A small square copy goes inside the map's own file, so the original may be moved or deleted.
   A photo fills the circle; a picture with a see-through background, such as a logo, is shown whole. */
export const flagPicture = async (key) => smaller(await (await fetch(flagOf(key))).blob()); /* a flag as a picture that goes into the map file */
const SIDE = 512, viaPage = (src) => new Promise((done, no) => { const im = new Image(); im.onload = () => (im.naturalWidth ? done(im) : no(new Error('no size'))); im.onerror = () => no(new Error('not a picture')); im.src = src; });
async function openPicture(file) {
  try { return await createImageBitmap(file); } catch { /* not a kind every browser reads */ }
  const url = URL.createObjectURL(file); try { return await viaPage(url); } catch { return await viaPage(await window.computer.picture(file)); } finally { URL.revokeObjectURL(url); } /* first drawings such as SVG, then whatever the Mac itself can open, such as iPhone photos */
}
async function smaller(file) {
  const im = await openPicture(file), w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, c = Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE }), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high';
  const lay = (s) => { x.clearRect(0, 0, SIDE, SIDE); x.drawImage(im, (SIDE - w * s) / 2, (SIDE - h * s) / 2, w * s, h * s); }; lay(SIDE / Math.max(w, h)); const p = x.getImageData(0, 0, SIDE, SIDE).data, x0 = Math.ceil((SIDE - w * SIDE / Math.max(w, h)) / 2) + 2, y0 = Math.ceil((SIDE - h * SIDE / Math.max(w, h)) / 2) + 2; let holes = 0;
  for (let j = y0; j < SIDE - y0; j += 3) for (let i = x0; i < SIDE - x0; i += 3) if (p[(j * SIDE + i) * 4 + 3] < 128) holes++; const whole = holes > 40; lay(whole ? SIDE * .94 / Math.hypot(w, h) : SIDE / Math.min(w, h)); return c.toDataURL(whole ? 'image/png' : 'image/jpeg', .92);
}

function Mark({ ed, m }) {
  const K = ed.C.looks[ed.state.look], own = ed.own(), shots = ed.state.shots, others = K.hl.filter((_, i) => i !== 1).slice(0, 4), pal = m.kind === 'hl' || m.kind === 'area' ? K.hl : m.link ? [K.text, K.line, ...others.slice(0, 3)] : [m.kind === 'line' ? K.line : K.pen, ...others], hex = m.color || pal[0], mine = ownColours(shots, ed.C.looks);
  const image = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const img = await smaller(f); if (ed.cur() && ed.cur().id === m.id) ed.tweak({ img }); } catch { ed.props.onTrouble('That picture could not be opened. Try a JPG or PNG.'); } };
  return (<>
    {m.kind === 'icon' && <><Icons ed={ed} m={m} /><Flag ed={ed} m={m} /><label className="own">{m.img && <img src={m.img} alt="" style={{ background: hex }} />}{m.img ? 'Change my image' : 'Use my own image'}<input type="file" accept="image/*" aria-label="Use my own image" onChange={image} /></label></>}
    {m.kind === 'point' && <Styles ed={ed} m={m} />}
    {(m.kind === 'icon' || m.kind === 'point' || m.kind === 'area') && <label className="field">Words<input ref={ed.r('words')} type="text" data-map="" maxLength={32} value={m.text || ''} onChange={(e) => ed.setWords(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }} /></label>}
    {m.kind === 'line' && (m.link ? <label className="field">Words at the end<input type="text" data-map="" maxLength={32} value={(m.names || [])[m.pts.length - 1] || ''} onChange={(e) => ed.nameStop(m.pts.length - 1, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }} /><small className="note">Drag its end to another place. Drag the line to move the bend.</small></label> : <Route ed={ed} m={m} />)}
    <div className="colours"><div className="swatches">{pal.map((c, i) => <button type="button" key={c + i} aria-label={'Colour ' + (i + 1)} aria-pressed={hex === c} onClick={() => ed.tweak({ color: m.kind !== 'hl' && m.kind !== 'area' && !m.link && !i ? undefined : c })}><span style={{ background: c }} /></button>)}</div>
      <div className="mix"><label className={pal.includes(hex) ? '' : 'on'}><input type="color" aria-label="Other colour" value={hex} onChange={(e) => ed.setColour(e.target.value.toUpperCase())} />Other colour</label>{mine.length > 0 && <div className="swatches small">{mine.map((c) => <button type="button" key={c} aria-label={'Your colour ' + c} aria-pressed={hex === c} onClick={() => ed.tweak({ color: c })}><span style={{ background: c }} /></button>)}</div>}</div></div>
    {m.kind === 'icon' && <div className="sizes">{[['Small', .72], ['Medium', 1], ['Large', 1.45]].map(([n, z]) => <Pick key={n} on={(m.size || 1) === z} onClick={() => ed.tweak({ size: z })}>{n}</Pick>)}</div>}
    {m.kind === 'icon' && <div className="group"><span className="head">Shape</span><div className="pair low"><Pick on={m.shape !== 'octagon'} onClick={() => ed.tweak({ shape: undefined })}>Round</Pick><Pick on={m.shape === 'octagon'} onClick={() => ed.tweak({ shape: 'octagon' })}>Octagon</Pick></div></div>}
    {m.kind === 'hl' && <div className="group"><span className="head">In this colour</span><div className="members">{m.keys.map((k) => <button type="button" key={k} aria-label={'Remove ' + ed.C.names[k]} onClick={() => ed.dropKey(k)}>{ed.C.names[k]}<Cross /></button>)}</div><button type="button" className="pick" aria-pressed={!!ed.joining()} onClick={() => (ed.joining() ? ed.setState({ aim: null }) : ed.aim('join'))}>Add more...</button></div>}
    {m.kind === 'hl' && <Tick checked={!m.noname} onChange={(e) => ed.tweak({ noname: e.target.checked ? undefined : true })}>{m.keys.length > 1 ? 'Show names' : 'Show the name'}</Tick>}
    {m.link && <Tick checked={!!m.dash} onChange={(e) => ed.tweak({ dash: e.target.checked || undefined })}>Dashed</Tick>}
    {m.kind === 'line' && !m.link && <div><Tick checked={!!m.follow} onChange={(e) => ed.tweak({ follow: e.target.checked || undefined, when: e.target.checked ? 'moving' : 'after' })}>Camera follows it</Tick><Tick checked={!!m.dash} onChange={(e) => ed.tweak({ dash: e.target.checked || undefined })}>Dashed</Tick><Tick checked={!!m.glow} onChange={(e) => ed.tweak({ glow: e.target.checked || undefined })}>Glow<small>A bright line with a soft shine round it.</small></Tick><Tick checked={!!m.straight} onChange={(e) => ed.setStraight(e.target.checked)}>Straight<small>No curve, and no dots at the ends.</small></Tick></div>}
    {m.kind === 'area' && <Area ed={ed} m={m} />}
    {m.kind === 'icon' && <Arrives ed={ed} m={m} />}
    {!m.follow && <When ed={ed} m={m} own={own} />}
    <Then ed={ed} m={m} />
    {m.kind === 'icon' && <div className="group"><button type="button" className="pick" aria-pressed={!!ed.state.aim && ed.state.aim.what === 'link'} onClick={() => ed.aim('link')}>Link to...</button><p className="note">Draws a thin line from this marker to a place you click.</p></div>}
    {own < shots.length - 1 && <label className="field">Goes away<select value={m.until === undefined ? 'end' : String(m.until)} onChange={(e) => ed.tweak({ until: e.target.value === 'end' ? undefined : +e.target.value })}><option value="end">Never, it stays to the end</option>{shots.map((s, i) => (i > own ? <option key={s.id} value={i}>When {s.name} starts</option> : null))}</select></label>}
    {m.kind === 'hl' && <Claims ed={ed} keys={m.keys} />}
  </>);
}

/* The flag of a country, instead of a drawing. It is turned into a small picture and kept in the map, as your own pictures are */
function Flag({ ed, m }) {
  const [open, setOpen] = useState(false), box = useRef(null), id = m.id; useEffect(() => { if (open) box.current?.focus(); }, [open]);
  const use = async (p) => { setOpen(false); const f = flagOf(p.key); if (!f) { ed.props.onTrouble('There is no flag for ' + p.name + ' here. You can use your own image.'); return; } try { const img = await flagPicture(p.key); if (ed.cur() && ed.cur().id === id) { const words = ed.cur().text || p.name; ed.tweak({ img, text: words, name: 'Marker: ' + words }); } } catch { ed.props.onTrouble('That flag could not be opened.'); } };
  return open ? <PlaceInput data-map="" label="Which flag" hint="Type a country" value="" kinds="country" take className="flags" box={(n) => { box.current = n; }} onPick={use} none="No country by that name." picture={(p) => (FLAGS[p.key] ? flagOf(p.key) : null)} /> : <button type="button" className="own flagged" onClick={() => setOpen(true)}>Use a flag</button>;
}

/* Where an area shows, its edge, and how it comes on */
function Area({ ed, m }) {
  const how = m.how || '', side = typeof m.from === 'string' ? m.from : 'n', aiming = ed.state.aim && ed.state.aim.what === 'from'; return (<>
    <label className="field">Where it shows<select value={m.over || ''} onChange={(e) => ed.tweak({ over: e.target.value || undefined })}><option value="">Everywhere</option><option value="sea">Only over the sea</option><option value="land">Only over land</option></select></label>
    <div className="group"><span className="head">Its edge</span><div className="pair low"><Pick on={m.edge !== 'line'} onClick={() => ed.tweak({ edge: undefined })}>Soft</Pick><Pick on={m.edge === 'line'} onClick={() => ed.tweak({ edge: 'line' })}>A line</Pick></div></div>
    <div className="group"><label className="field">How it appears<select value={how} onChange={(e) => ed.setHow(e.target.value)}><option value="">Fades in</option><option value="spread">Spreads across</option><option value="grow">Grows from a point</option><option value="sweep">Sweeps through and is gone</option></select></label>
      {(how === 'spread' || how === 'sweep') && <label className="field">Coming from<select value={side} onChange={(e) => { ed.tweak({ from: e.target.value }); ed.showMoment(ed.own(), m.id, .2); }}><option value="n">The north</option><option value="e">The east</option><option value="s">The south</option><option value="w">The west</option></select></label>}
      {how === 'grow' && <div className="pair low"><Pick on={!Array.isArray(m.from) && !aiming} onClick={() => ed.tweak({ from: undefined })}>From its middle</Pick><Pick on={Array.isArray(m.from) || aiming} onClick={() => ed.aim('from')}>From a place...</Pick></div>}</div>
    <p className="note">Drag a dot to move it. Drag the edge to add one. To take one away, click it and press the delete key.</p></>);
}

/* How a marker comes on */
function Arrives({ ed, m }) {
  const others = ed.others(), how = m.how || ''; return (<div className="group"><label className="field">How it arrives<select value={how} onChange={(e) => ed.setHow(e.target.value)}><option value="">Pops up</option><option value="fly">Flies in</option>{(others.length > 0 || how === 'from') && <option value="from">Comes out of another marker</option>}</select></label>
    {how === 'from' && others.length > 1 && <label className="field">Which one<select value={String(m.src)} onChange={(e) => ed.tweak({ src: +e.target.value })}>{others.map((o) => <option key={o.id} value={String(o.id)}>{called(o)}</option>)}</select></label>}</div>);
}

/* What it does after it has appeared, one moment each */
const DO = { move: 'Move to...', color: 'Change colour', pulse: 'Pulse', away: 'Go away' }, DID = { move: 'Moves', color: 'Changes colour', pulse: 'Pulses', away: 'Goes away' };
function Then({ ed, m }) {
  const [open, setOpen] = useState(false), S = ed.state, K = ed.C.looks[S.look], list = ed.C.steps(S.shots, m), can = { icon: ['move', 'color', 'pulse', 'away'], point: ['move', 'color', 'away'], hl: ['color', 'pulse', 'away'], line: ['color', 'away'] }[m.kind] || ['color', 'away'], aiming = S.aim && S.aim.what === 'move';
  const add = (k) => { setOpen(false); if (k === 'move') { ed.aim('move'); return; } if (k !== 'color') { ed.addStep(k); return; } const was = [...list].reverse().find((z) => z.color), now = (was && was.color) || ed.inkOf(m); ed.addStep(k, { color: K.hl.find((c) => c !== now) }); };
  return (<div className="group"><span className="head">Then</span>
    {list.length > 0 && <div className="steps">{list.map((z) => <Step key={z.id} ed={ed} m={m} z={z} K={K} />)}</div>}
    {open ? <div className="does">{can.map((k) => <Pick key={k} onClick={() => add(k)}>{DO[k]}</Pick>)}</div> : <button type="button" className="pick" aria-pressed={aiming} onClick={() => setOpen(true)}>Then...</button>}
    {aiming ? <p role="status" className="note">Click the map where it should go.</p> : !list.length && !open && <p className="note">Make it do something else later on.</p>}</div>);
}
function Step({ ed, m, z, K }) {
  const [text, setText] = useState(null), [told, setTold] = useState(null), shown = clock(z.t), on = ed.state.step === z.id;
  const commit = () => { if (text === null) return; const v = seconds(text); setText(null); setTold(v >= 0 && clock(v) !== shown ? ed.setStepAt(m.id, z.id, v) : null); };
  const keys = (e) => { if (e.key === 'Enter') commit(); else if (e.key === 'Escape') { e.stopPropagation(); setText(null); setTold(null); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setText(null); setTold(ed.setStepAt(m.id, z.id, Math.round((z.t + (e.key === 'ArrowUp' ? .1 : -.1)) * 10) / 10, true)); } };
  return (<div className={on ? 'on' : ''}><button type="button" className="what" aria-pressed={on} onClick={() => ed.pickShot(z.in, m.id, z.id)}>{DID[z.do]}</button>
    <span className="when set"><input type="text" inputMode="decimal" data-map="" aria-label={DID[z.do] + ' at, in seconds'} value={text === null ? shown : text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={keys} />s</span>
    <button type="button" className="drop" aria-label={'Remove: ' + DID[z.do]} title="Remove" onClick={() => ed.dropStep(m.id, z.id)}><Cross /></button>
    {z.do === 'color' && <div className="swatches small">{K.hl.map((c, i) => <button type="button" key={c} aria-label={'To colour ' + (i + 1)} aria-pressed={z.color === c} onClick={() => { ed.setStep(m.id, z.id, { color: c }); ed.showStep(m.id, z.id); }}><span style={{ background: c }} /></button>)}<label className={'any' + (K.hl.includes(z.color) ? '' : ' on')} title="Other colour"><input type="color" aria-label="To another colour" value={z.color} onChange={(e) => ed.setStep(m.id, z.id, { color: e.target.value.toUpperCase() }, true)} /></label></div>}
    {told && <p role="status" className="note">{told}</p>}</div>);
}

/* When something appears: the app picks a good moment, or the maker types one, such as where a word is said in the voiceover */
function When({ ed, m, own }) {
  const [text, setText] = useState(null), [told, setTold] = useState(null), shots = ed.state.shots, P = ed.C.plan(shots)[own], w = P && P.m[shots[own].marks.findIndex((x) => x.id === m.id)]; if (!w) return null;
  const now = P.t0 + w[0], set = timed(m), shown = set ? clock(now) : now.toFixed(1), auto = (v) => { setTold(null); ed.tweak({ when: v, at: undefined }); };
  const commit = () => { if (text === null) return; const v = seconds(text); setText(null); setTold(v >= 0 && clock(v) !== shown ? ed.setAt(v) : null); /* a time the app chose is rounded here, so leaving it alone changes nothing */ };
  const keys = (e) => { if (e.key === 'Enter') commit(); else if (e.key === 'Escape') { e.stopPropagation(); setText(null); setTold(null); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setText(null); setTold(ed.setAt(Math.round((now + (e.key === 'ArrowUp' ? .1 : -.1)) * 10) / 10, true)); } };
  return (<div className="group"><span className="head">Appears</span>
    {own > 0 && <div className="pair">{[['moving', 'While the map is moving'], ['after', 'After it stops']].map(([v, n]) => <Pick key={v} on={!set && m.when === v} onClick={() => auto(v)}>{n}</Pick>)}</div>}
    <div className={'when' + (set ? ' set' : '')}><label htmlFor="at">At</label><input id="at" type="text" inputMode="decimal" data-map="" aria-label="Appears at, in seconds" value={text === null ? shown : text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={keys} /><span>seconds</span>{set && own === 0 && <button type="button" className="quiet" onClick={() => auto(m.when)}>Automatic</button>}</div>
    {told ? <p role="status" className="note">{told}</p> : !set && <p className="note">Type a time to match your voiceover.</p>}</div>);
}

function Route({ ed, m }) {
  const z = m.pts.length - 1, S = ed.state, rows = m.pts.map((_, i) => ({ i, name: (m.names || [])[i] || '', end: i === 0 || i === z })).filter((s) => s.end || s.name || s.i === S.pt);
  return (<>
    <div className="stops">{rows.map(({ i, name, end }) => <div key={i} className={i === S.pt ? 'stop picked' : 'stop'}>
      <span>{i === 0 ? 'Start' : i === z ? 'End' : 'Stop'}</span>
      <PlaceInput data-map="" label={i === 0 ? 'Where it starts' : i === z ? 'Where it ends' : 'Stop'} hint={end ? 'Type a city or a name' : 'Name this stop'} value={name} kinds="city" auto={end} box={i === S.pt ? ed.r('stopIn') : undefined} onText={(v) => ed.nameStop(i, v)} onPick={(p) => ed.moveStop(i, p)} onFocus={() => { if (S.pt !== i) ed.setState({ pt: i }); }} maxLength={32} />
      {z > 1 && <button type="button" className="drop" aria-label={'Remove ' + (name || 'this point')} title="Remove" onClick={() => ed.dropPoint(i)}><Cross /></button>}
    </div>)}<p className="note">Drag the line to bend it. Drag a dot to move it. Click a dot to name it as a stop.</p></div>
    {m.follow && ed.own() > 0 && <Views ed={ed} m={m} own={ed.own()} />}
    <div className="group"><span className="head">What travels along it</span><div className="riders">{['none', 'ship', 'plane', 'train', 'car', 'person'].map((k) => { const n = k === 'none' ? 'Just the line' : ed.C.icons[k].n; return <Pick key={k} on={(m.rider || 'none') === k} aria-label={n} title={n} onClick={() => ed.setRider(k)}><Art k={k} size={24} /></Pick>; })}</div></div>
  </>);
}

/* How close the camera is at each stop of a route it follows */
function Views({ ed, m, own }) {
  const z = m.pts.length - 1, s = ed.state.shots[own], v = viewsOf(m), at = ed.looking(), rows = v.map((x, i) => ({ i, mine: i < z && !!x, name: (m.names || [])[i] || (i === 0 ? 'Start' : i === z ? 'End' : '') })).filter((r) => r.name || r.mine), P = ed.passes(), calm = v.some(Boolean) && P ? Math.ceil(P.calm * 2) / 2 : 0;
  return (<div className="group"><span className="head">Zoom at each stop</span>
    <div className="views">{rows.map((r) => <div key={r.i}><Pick on={at && at.i === r.i} aria-label={'Set the zoom at ' + (r.name || 'this stop')} onClick={() => ed.lookAt(r.i)}><span>{r.name || 'Stop'}</span><small>{r.mine ? 'Your zoom' : r.i === z ? 'End of the shot' : 'Automatic'}</small></Pick>{r.mine && <button type="button" className="drop" aria-label={'Automatic zoom at ' + (r.name || 'this stop')} title="Back to automatic" onClick={() => ed.dropView(r.i)}><Cross /></button>}</div>)}</div>
    <p className="note">{calm > s.secs + .4 ? `That is a lot of zooming for ${+s.secs.toFixed(1)} seconds. About ${calm} looks calmer.` : 'Pick a stop, then zoom and drag the map.'}</p></div>);
}

function Shot({ ed }) {
  const S = ed.state, s = S.shots[S.sel], last = S.shots.length - 1, angle = s.still ? 'flat' : s.angle === 'low' ? 'low' : 'gentle', way = S.sel > 0 && s.marks.find((m) => m.kind === 'line' && m.follow);
  return (<>
    {way && <div className="group"><p className="note">The camera follows the route in this shot.</p><button type="button" className="pick" onClick={() => ed.pickShot(S.sel, way.id)}>Set the zoom at each stop</button></div>}
    <div className="group"><span className="head">Camera angle</span><div className="trio">{[['flat', 'Flat'], ['gentle', 'Gentle'], ['low', 'Low']].map(([k, n]) => <Pick key={k} on={k === angle} onClick={() => ed.setAngle(k)}>{n}</Pick>)}</div><p className="note">{{ flat: 'Straight down, and quite still.', gentle: 'Leans back a little when it is close, and drifts slowly.', low: 'Looks along the ground, as if from a plane.' }[angle]}</p></div>
    <Tick checked={!!(s.names && s.names.length)} onChange={(e) => ed.shotSet({ names: e.target.checked ? 'auto' : [] })}>Names of countries<small>Small, wherever there is room.</small></Tick>
    <Tick checked={!!s.seas} onChange={(e) => ed.shotSet({ seas: e.target.checked || undefined })}>Names of seas</Tick>
    <div className="shotdo"><button type="button" className="quiet" disabled={S.sel === 0} onClick={() => ed.moveShot(-1)}>Move earlier</button><button type="button" className="quiet" disabled={S.sel === last} onClick={() => ed.moveShot(1)}>Move later</button><button type="button" className="quiet" disabled={!last} onClick={() => ed.removeShot()}>Delete shot</button></div>
    <div className="looks"><h3>Look of the whole map</h3><div>{['doc', 'field', 'night', 'news', 'clean'].map((k) => <button type="button" key={k} aria-pressed={S.look === k} onClick={() => ed.setLook(k)}><img src={`/assets/look-${k}.jpg`} alt="" />{ed.C.looks[k].name}</button>)}</div></div>
  </>);
}
