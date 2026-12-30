/* Three short notes the first time somebody opens a map. They point at the real thing, and nothing is blocked meanwhile. Help > Show me around brings them back. */
import { useLayoutEffect, useRef, useState } from 'react';

const NOTES = [
  ['map', 'The map', 'Drag to move. Click a country to add something.'],
  ['cards', 'The cards', 'Each card is one shot. The camera travels from one to the next.'],
  ['bar', 'The play bar', 'This is when things happen. Drag a mark to match your voiceover.'],
];
export function Guide({ at, onNext, onDone }) {
  const [on, head, words] = NOTES[at], box = useRef(null), [p, setP] = useState(null), last = at === NOTES.length - 1;
  const place = () => { const el = document.querySelector('[data-guide=' + on + ']'), b = el && el.getBoundingClientRect(), n = box.current; if (!b || !n) return; const x = on === 'map' ? b.left + b.width / 2 : on === 'cards' ? b.left + 118 : b.left + Math.min(b.width * .3, 260), y = on === 'map' ? b.top + b.height * .52 : b.top - 4, left = Math.max(12, Math.min(innerWidth - n.offsetWidth - 12, x - n.offsetWidth / 2)); setP((q) => (q && q.left === left && q.y === y ? q : { left, y, tip: x - left })); };
  useLayoutEffect(place); useLayoutEffect(() => { window.addEventListener('resize', place); return () => window.removeEventListener('resize', place); }, [at]);
  return (<div className="guide" role="dialog" aria-label={head} ref={box} style={p ? { left: p.left, bottom: `calc(100vh - ${p.y - 12}px)` } : { visibility: 'hidden' }}>
    <b>{head}</b><p>{words}</p><div><span>{at + 1} of {NOTES.length}</span>{!last && <button type="button" className="quiet" onClick={onDone}>Skip</button>}<button type="button" className="main" onClick={last ? onDone : onNext}>{last ? 'Got it' : 'Next'}</button></div>
    <i style={{ left: p ? p.tip : 0 }} /></div>);
}
