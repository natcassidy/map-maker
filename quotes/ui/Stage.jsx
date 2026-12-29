/* The four tools, and the picture with everything that lies over it while you work. */
import { Line, TOOLS } from '../../app/ui/icons.jsx';
import { linesOf, reading } from './read.js';

export const HERE = { highlight: ['Highlight', 'M5 23h18M8 18l-1 3h4l11-11-4-4L7 17zM15.500 8.500l4 4'], move: ['Move', TOOLS.move[1]], cut: ['Cut out', 'M9 9.500 22.500 21M9 18.500 22.500 7M9.500 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM9.500 21a3 3 0 1 1-6 0 3 3 0 0 1 6 0z'], note: ['Note', 'M6 22l1.500-5.500L19 5a2.500 2.500 0 0 1 3.500 3.500L11 20zM16.500 7.500l3.500 3.500M15 23h8'] };
const PAGE = 'M7 3h10l5 5v17H7zM17 3v5h5M14.500 12v8M10.500 16h8';

export function Tools({ ed }) {
  return (<nav aria-label="Tools" className="tools">{Object.keys(HERE).map((k) => <button type="button" key={k} aria-pressed={ed.state.tool === k} onClick={() => ed.setTool(k)}><Line d={HERE[k][1]} />{HERE[k][0]}</button>)}
    <hr /><button type="button" onClick={() => ed.props.app.choose()}><Line d={PAGE} />Add page</button></nav>);
}

export function Stage({ ed }) {
  const S = ed.state, r = ed.r, p = ed.current(), lines = p && linesOf(p.src), none = lines && !lines.length, bare = !S.shots.some((s) => s.marks.some((m) => m.kind !== 'page')), photo = p && !p.typed;
  const hint = S.playing || S.video ? null : S.tool === 'note' ? 'Click where it should go' : S.tool === 'cut' ? (photo ? 'Click a person or a thing in a photo to lift it out' : null) : S.tool === 'highlight' && p && reading(p.src) ? 'Reading the words on the page…' : S.tool === 'highlight' && none ? 'No words here. Drag a box round the part you want, or choose Cut out' : S.tool === 'highlight' && S.asking ? 'What next? Drag over the words' : S.tool === 'highlight' && !p ? 'There is no page with words here yet. Add one, or choose another tool' : S.tool === 'highlight' && bare && !S.free ? 'Drag over the words you want, or click a sentence' : S.tool === 'move' && S.trim ? 'Drag the round handles to trim the page' : null;
  return (<div className="stage"><div className="frame">
    <canvas ref={r('stage')} className={ed.clear() ? 'clear' : ''} width="1280" height="720" tabIndex="0" role="application" aria-label="Your page. Drag over words to highlight them, scroll to move, pinch to zoom." onPointerDown={ed.down} onPointerMove={ed.move} onPointerUp={ed.up} onPointerCancel={ed.up} onPointerLeave={ed.leave} />
    <svg viewBox="0 0 1280 720" aria-hidden="true"><path ref={r('hover')} className="tinted" /><path ref={r('sel')} className="chosen" /><path ref={r('sheet')} className="sheetline" /><path ref={r('frameBack')} className="frameback" /><path ref={r('frame')} className="frameline" /><path ref={r('knobs')} className="knobs" /></svg>
    <div className="zooms"><button type="button" aria-label="Closer" onClick={() => ed.zoom(.7)}><Line d="M8 1v14M1 8h14" w={16} h={16} box="0 0 16 16" width={2} /></button><button type="button" aria-label="Further away" onClick={() => ed.zoom(1.4)}><Line d="M1 8h14" w={16} h={16} box="0 0 16 16" width={2} /></button></div>
    {hint && <div role="status" className="hint"><span>{hint}</span>{S.asking && <button type="button" onClick={() => ed.goBack()}>Never mind</button>}</div>}
    {S.free && !S.asking && !S.playing && !S.trim && ed.unused() && <Moves ed={ed} />}
  </div></div>);
}

/* After the view was moved: nothing changes until one of these is chosen. Play and Make video ask, so that the view is not left out by accident. */
function Moves({ ed }) {
  const goes = { Moves: 'Move to here', 'Zooms in': 'Zoom in to here', 'Zooms out': 'Zoom out to here', Stays: 'Move to here' }[ed.how()], go = ed.asked(), list = [[goes, () => (go ? ed.answer('new') : ed.goHere())], ['Change this shot', () => (go ? ed.answer('here') : ed.useHere())], go ? [go === 'video' ? 'No, leave it out' : 'No, just play', () => ed.answer('no')] : ['Go back', () => ed.goBack()]], lit = go ? list[1] : list[0];
  return <div className={'moves' + (go ? ' keep' : '')}>{go && <p role="alert">You moved the view. Keep it in your clip?</p>}<div>{list.map((b) => <button type="button" key={b[0]} className={b === lit ? 'lit' : ''} onClick={b[1]}>{b[0]}</button>)}</div></div>;
}
