/* The strip along the top of an open clip: back, name, Find the words, Undo, Redo, Make video. */
import { useState } from 'react';
import { allPages } from './clips.js';
import { linesOf, reading } from './read.js';
import { context, find, short } from './words.js';
import { Line } from '../../app/ui/icons.jsx';
import { MakeVideo } from './MakeVideo.jsx';

function Find({ ed }) { /* type a few words, or paste a whole quote from the script: it is found on the page and highlighted */
  const [text, setText] = useState(''), [on, setOn] = useState(false), [at, setAt] = useState(0), pages = allPages(ed.state.shots), here = ed.current(), near = (f) => f.q.score + (f.page === here ? .1 : 0), busy = pages.some((p) => reading(p.src)), found = text.trim().length > 1 ? pages.flatMap((p) => find(linesOf(p.src) || [], text).map((q) => ({ page: p, q }))).sort((a, b) => near(b) - near(a)).slice(0, 8) : [];
  const pick = (f) => { setText(''); setOn(false); document.activeElement.blur(); ed.quote(f.page, f.q); };
  const keys = (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % (found.length || 1)); } else if (e.key === 'Enter' && found.length) { e.preventDefault(); pick(found[Math.min(at, found.length - 1)]); } else if (e.key === 'Escape') setText(''); };
  return (<div className="place find">
    <input type="text" role="combobox" aria-expanded={on && text.trim().length > 1} aria-label="Find the words" placeholder="Find the words, or paste the quote" value={text} onFocus={() => setOn(true)} onBlur={() => setTimeout(() => setOn(false), 120)} onChange={(e) => { setText(e.target.value); setAt(0); setOn(true); }} onKeyDown={keys} />
    {on && text.trim().length > 1 && <div className="found" role="listbox">{found.map((f, i) => <div key={f.page.id + f.q.from.join() + i} role="option" aria-selected={i === at} className="option words" onPointerDown={(e) => { e.preventDefault(); pick(f); }} onPointerEnter={() => setAt(i)}><span className="says">{context(linesOf(f.page.src), f.q)} <mark>{short(f.q.text, 90)}</mark></span>{pages.length > 1 && <span>{short(f.page.name, 22)}</span>}</div>)}{!found.length && <p>{busy ? 'Still reading the words on the page…' : 'Those words are not on the page. Try fewer of them, or drag over them yourself.'}</p>}</div>}
  </div>);
}

export function Bar({ ed, job }) {
  const S = ed.state, making = job.state === 'making';
  return (<header className="bar">
    <div className="side">
      <button type="button" className="quiet back" onClick={ed.props.onHome}><Line d="M8 1 2 7l6 6" w={9} h={14} box="0 0 9 14" width={2} />My clips</button>
      <input type="text" className="name" aria-label="Clip name" maxLength={80} value={S.name} onChange={(e) => ed.setState({ name: e.target.value })} onBlur={() => { if (!S.name.trim()) ed.setState({ name: 'My clip' }); }} />
    </div>
    <Find ed={ed} />
    <div className="side right">
      <button type="button" className="quiet" onClick={() => ed.step(true)} disabled={!S.past.length}>Undo</button><button type="button" className="quiet" onClick={() => ed.step(false)} disabled={!S.future.length}>Redo</button>
      <button type="button" className="main" aria-expanded={S.video} onClick={() => ed.openVideo()}>{making ? 'Making video, ' + Math.floor(job.done * 100) + '%' : 'Make video'}</button>
    </div>
    {S.video && <MakeVideo ed={ed} job={job} />}
  </header>);
}
