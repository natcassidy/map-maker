/* The strip along the top of an open map: back, name, Find a place, Undo, Redo, Make video. */
import { PlaceInput } from './PlaceInput.jsx';
import { Line } from './icons.jsx';
import { MakeVideo } from './MakeVideo.jsx';

export function Bar({ ed, job }) {
  const S = ed.state, making = job.state === 'making';
  return (<header className="bar">
    <div className="side">
      <button type="button" className="quiet back" onClick={ed.props.onHome}><Line d="M8 1 2 7l6 6" w={9} h={14} box="0 0 9 14" width={2} />My maps</button>
      <input type="text" className="name" aria-label="Map name" maxLength={80} value={S.name} onChange={(e) => ed.setState({ name: e.target.value })} onBlur={() => { if (!S.name.trim()) ed.setState({ name: 'My map' }); }} />
    </div>
    <PlaceInput className="find" label="Find a place" hint={S.asking ? 'Where next? Type a place' : 'Find a place'} value="" kinds="country state city nature" clear box={ed.r('find')} onPick={(p) => ed.visit(p)} none="Nothing called that. Try a country, a city, a sea or a desert." />
    <div className="side right">
      <button type="button" className="quiet" onClick={() => ed.step(true)} disabled={!S.past.length}>Undo</button>
      <button type="button" className="quiet" onClick={() => ed.step(false)} disabled={!S.future.length}>Redo</button>
      <button type="button" className="main" aria-expanded={S.video} onClick={() => { ed.clean(); if (S.playing) ed.stop(); ed.setState({ video: !S.video, menu: null, free: null, draft: null, tool: 'move' }); }}>{making ? 'Making video, ' + Math.floor(job.done * 100) + '%' : 'Make video'}</button>
    </div>
    {S.video && <MakeVideo ed={ed} job={job} />}
  </header>);
}
