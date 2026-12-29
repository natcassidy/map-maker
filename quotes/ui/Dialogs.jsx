/* Two boxes that open over everything: which pages of a PDF, and typing the words yourself. */
import { useEffect, useRef, useState } from 'react';
import { FACES } from './typeset.js';
import { pdfText, pdfThumb } from './read.js';

export function Box({ label, onClose, children, wide }) { const r = useRef(null); useEffect(() => { r.current.showModal(); }, []); return <dialog ref={r} className={'change' + (wide ? ' wide' : '')} aria-label={label} onCancel={(e) => { e.preventDefault(); onClose(); }} onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation(); }}><div className="inside">{children}</div></dialog>; }

let line = Promise.resolve(); /* small pictures of pages are drawn one at a time */
function Thumb({ doc, n, on, onClick }) {
  const c = useRef(null), b = useRef(null); useEffect(() => { let live = true; const o = new IntersectionObserver((e) => { if (!e.some((x) => x.isIntersecting)) return; o.disconnect(); line = line.then(() => (live ? pdfThumb(doc, n, c.current) : 0)).catch(() => {}); }, { rootMargin: '300px' }); o.observe(b.current); return () => { live = false; o.disconnect(); }; }, [doc, n]);
  return <button type="button" ref={b} className="leaf" aria-pressed={on} aria-label={'Page ' + n} onClick={onClick}><canvas ref={c} width="320" height="414" /><span>{n}</span></button>;
}
export function PickPages({ doc, name, onDone, onClose }) {
  const [on, setOn] = useState([]), [text, setText] = useState(''), [hits, setHits] = useState(null), told = useRef({}); const all = Array.from({ length: doc.numPages }, (_, i) => i + 1);
  useEffect(() => { /* finds the pages that say something. Reads a page only once */
    const want = text.toLowerCase().replace(/\s+/g, ' ').trim(); if (want.length < 2) { setHits(null); return undefined; } let live = true; const t = setTimeout(async () => { const found = []; for (const n of all) { if (!live) return; if (told.current[n] === undefined) told.current[n] = (await pdfText(doc, n).catch(() => '')).toLowerCase().replace(/\s+/g, ' '); if (told.current[n].includes(want)) found.push(n); if (live && (n % 20 === 0 || n === all.length)) setHits({ found: found.slice(), done: n === all.length }); } }, 200); return () => { live = false; clearTimeout(t); };
  }, [text]); // eslint-disable-line
  const shown = hits ? hits.found : all, flip = (n) => setOn((l) => (l.includes(n) ? l.filter((x) => x !== n) : l.concat([n]).sort((a, b) => a - b)));
  return (<Box label="Which page?" onClose={onClose} wide>
    <div className="pickhead"><div><h2>Which page?</h2><p className="note">{name} has {doc.numPages} pages. Pick one, or several.</p></div><input type="text" className="looking" autoFocus aria-label="Find a page by its words" placeholder="Find a page by its words" value={text} onChange={(e) => setText(e.target.value)} /></div>
    <div className="leaves">{shown.map((n) => <Thumb key={n} doc={doc} n={n} on={on.includes(n)} onClick={() => flip(n)} />)}{hits && !shown.length && <p>{hits.done ? 'No page says that. If the PDF was scanned, look for the page by eye.' : 'Looking…'}</p>}</div>
    <div className="ends"><button type="button" className="quiet" onClick={onClose}>Cancel</button><button type="button" className="main" disabled={!on.length} onClick={() => onDone(on)}>{on.length > 1 ? `Use these ${on.length} pages` : 'Use this page'}</button></div>
  </Box>);
}

export function TypeWords({ start, onDone, onClose }) {
  const was = start.page ? start.page.typed : start, [o, setO] = useState({ title: was.title || '', words: was.words || '', source: was.source || '', face: was.face || 'book' }), set = (k) => (e) => setO({ ...o, [k]: e.target.value });
  return (<Box label="Type the words" onClose={onClose}>
    <h2>{start.page ? 'Change the words' : 'Type or paste the words'}</h2>
    <label className="field">Heading<input type="text" maxLength={120} placeholder="Leave empty for none" value={o.title} onChange={set('title')} /></label>
    <label className="field">Words<textarea rows={8} autoFocus={!was.words} value={o.words} onChange={set('words')} /></label>
    <label className="field">Who said it, and when<input type="text" maxLength={160} placeholder="Leave empty for none" value={o.source} onChange={set('source')} /></label>
    <div className="faces" role="group" aria-label="Lettering">{Object.keys(FACES).map((k) => <button type="button" key={k} className="pick" aria-pressed={o.face === k} style={{ fontFamily: FACES[k][1] }} onClick={() => setO({ ...o, face: k })}>{FACES[k][0]}</button>)}</div>
    <div className="ends"><button type="button" className="quiet" onClick={onClose}>Cancel</button><button type="button" className="main" disabled={!o.words.trim()} onClick={() => onDone(o)}>{start.page ? 'Change it' : 'Make the page'}</button></div>
  </Box>);
}
