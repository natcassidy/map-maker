/* The Make video sheet. The work itself is done by main/video.js, in a window nobody sees. */
import { useState } from 'react';

const KEEP = 'video-settings', kept = () => { try { return { size: 'HD', fps: '24', ...JSON.parse(localStorage.getItem(KEEP)) }; } catch { return { size: 'HD', fps: '24' }; } };
export const leftWords = (s) => (s === null || s === undefined ? 'Working out how long it will take' : s < 8 ? 'Nearly there' : s < 55 ? 'About ' + Math.ceil(s / 10) * 10 + ' seconds left' : s < 90 ? 'About a minute left' : 'About ' + Math.round(s / 60) + ' minutes left');

export function MakeVideo({ ed, job }) {
  const [how, setHow] = useState(kept), S = ed.state, id = ed.props.map.id, mine = job.map === id, making = job.state === 'making', set = (o) => { const n = { ...how, ...o }; setHow(n); localStorage.setItem(KEEP, JSON.stringify(n)); };
  const [seen, setSeen] = useState(null), told = mine && job.state !== 'idle' && seen !== job; /* a finished message goes away once a setting is changed */
  const make = () => window.computer.video.make({ map: { id, name: S.name, look: S.look, shots: S.shots }, ...how });
  return (<div role="dialog" aria-label="Make video" className="sheet">
    {making ? (<>
      <p className="head">{mine ? 'Making your video' : 'Making another video first'}</p>
      <div className="progress" role="progressbar" aria-valuenow={Math.floor(job.done * 100)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: job.done * 100 + '%' }} /><b>{Math.floor(job.done * 100)}%</b></div>
      <p role="status" className="note">{job.name}. {leftWords(job.left)}.</p>
      <p className="note">You can carry on working. The video shows the map as it was when you pressed Make video.</p>
      <button type="button" className="plain" onClick={() => window.computer.video.cancel()}>Cancel</button>
    </>) : (<>
      <div className="two">
        <label>Size<select value={how.size} onChange={(e) => { setSeen(job); set({ size: e.target.value }); }}><option value="HD">HD (1080p)</option><option value="4K">4K</option></select></label>
        <label>Frames a second<select value={how.fps} onChange={(e) => { setSeen(job); set({ fps: e.target.value }); }}><option value="24">24</option><option value="25">25</option><option value="30">30</option></select></label>
      </div>
      <p className="note">Not sure? 24 works in a new Resolve project.</p>
      <button type="button" className="main big" onClick={make}>Make video</button>
      {told && job.state === 'done' ? <p role="status" className="done">Done. {job.name} is in your Movies folder.</p>
        : told && job.state === 'failed' ? <p role="alert" className="wrong">The video was not made. {job.why}</p>
          : <p role="status" className="note">{(S.name.trim() || 'My map') + '.mp4, ' + (ed.total() + 2).toFixed(1)} seconds with the 2 spare. It goes in your Movies folder.</p>}
    </>)}
  </div>);
}
