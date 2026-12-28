/* The Make video sheet. The work itself is done by main/video.js, in windows nobody sees. */
import { useEffect, useState } from 'react';
import { AllClaims } from './Borders.jsx';

const KEEP = 'video-settings', kept = () => { try { return { size: 'HD', fps: '24', ...JSON.parse(localStorage.getItem(KEEP)) }; } catch { return { size: 'HD', fps: '24' }; } };
export const leftWords = (s) => (s === null || s === undefined ? 'Working out how long it will take' : s < 8 ? 'Nearly there' : s < 55 ? 'About ' + Math.ceil(s / 10) * 10 + ' seconds left' : s < 90 ? 'About a minute left' : 'About ' + Math.round(s / 60) + ' minutes left');
const KINDS = [['map', 'Whole map', 'A finished shot for your timeline'], ['clear', 'Everything except the map', 'See-through background, to lay over footage']], long = (s) => s.toFixed(1) + ' seconds';

export function MakeVideo({ ed, job }) {
  const [how, setHow] = useState(kept), [seen, setSeen] = useState(ed.past), [found, setFiles] = useState(null), S = ed.state, { kind } = S, id = ed.props.map.id, name = S.name.trim() || 'My map', secs = ed.total() + 2, mine = job.map === id, making = job.state === 'making', files = found && found.kind === kind ? found : null; /* never the answer to an earlier question */
  useEffect(() => { let on = true; window.computer.video.names({ id, name, kind }).then((f) => { if (on) setFiles({ ...f, kind }); }); return () => { on = false; }; }, [id, name, kind, job.state]);
  const set = (o) => { const n = { ...how, ...o }; setSeen(job); setHow(n); localStorage.setItem(KEEP, JSON.stringify(n)); }, told = mine && job.state !== 'idle' && seen !== job && job.kind === kind; /* a finished message goes away once a setting or the map is changed */
  const make = (replace) => window.computer.video.make({ map: { id, name, look: S.look, borders: S.borders, shots: S.shots }, kind, replace, ...how }), old = files && files.old, same = old && old.size === how.size && old.fps === +how.fps && Math.abs(old.secs - secs) < .05;
  return (<div role="dialog" aria-label="Make video" className="sheet">
    {making ? (<>
      <p className="head">{mine ? 'Making your video' : 'Making another video first'}</p>
      <div className="progress" role="progressbar" aria-valuenow={Math.floor(job.done * 100)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: job.done * 100 + '%' }} /><b>{Math.floor(job.done * 100)}%</b></div>
      <p role="status" className="note">{job.name}. {leftWords(job.left)}.</p>
      <p className="note">You can carry on working. The video shows the map as it was when you pressed the button.</p>
      <button type="button" className="plain" onClick={() => window.computer.video.cancel()}>Cancel</button>
    </>) : (<>
      <div className="group" role="group" aria-label="What to include"><span className="head">What to include</span>{KINDS.map(([k, n, w]) => <button type="button" key={k} className="pick kind" aria-pressed={kind === k} onClick={() => { setSeen(job); ed.setState({ kind: k }); }}><b>{n}</b><span>{w}</span></button>)}</div>
      <div className="two">
        <label>Size<select value={how.size} onChange={(e) => set({ size: e.target.value })}><option value="HD">HD (1080p)</option><option value="4K">4K</option></select></label>
        <label>Frames a second<select value={how.fps} onChange={(e) => set({ fps: e.target.value })}><option value="24">24</option><option value="25">25</option><option value="30">30</option></select></label>
      </div>
      <p className="note">Not sure? 24 works in a new Resolve project.</p>
      {told && job.state === 'done' && <div className="told"><p role="status" className="done">Done. {job.name} {job.replaced ? 'was replaced.' : 'is in your Movies folder.'}</p>
        {job.replaced && <p className="note">If Resolve still shows the old one, quit Resolve and open it again.</p>}{kind === 'clear' && <p className="note">Put it on a track above your footage. If the edges look wrong, right-click the clip in Resolve, choose Clip Attributes and set Alpha Mode to Straight.</p>}
        <button type="button" className="plain" onClick={() => window.computer.video.show()}>Show in Finder</button></div>}
      {told && job.state === 'failed' && <p role="alert" className="wrong">The video was not made. {job.why}</p>}
      <AllClaims ed={ed} />
      <button type="button" className="main big" onClick={() => make(false)}>Make video</button>
      <p role="status" className="note">{files ? files.next : name}, {long(secs)} with the 2 spare. It goes in your Movies folder.</p>
      {old && <><button type="button" className="plain" onClick={() => make(true)}>Replace the old file</button>
        <p className="note">Puts the new video in the place of {old.name}.{!same && ` The old one is ${old.size === '4K' ? '4K' : 'HD'}, ${old.fps} frames a second and ${long(old.secs)}. If the new one is not the same, you may have to put it on your timeline again.`}</p></>}
    </>)}
  </div>);
}
