/* A box you type a place into. Suggestions appear underneath; Enter takes the first, or use the arrow keys or the mouse. */
import { useEffect, useRef, useState } from 'react';
import { named, search } from './places.js';

/* kinds: which places it knows. onPick: a place was chosen. onText: also takes words that are no place (a name for a stop).
   picture: a small one for each row, such as its flag.
   auto: a whole name, typed out, counts as choosing it. take: leaving the box takes the best match, or puts the old words back */
export function PlaceInput({ value, kinds, onPick, onText, auto, take, box, clear, onFocus, className, style, label, hint, none, picture, ...rest }) {
  const [text, setText] = useState(null), [open, setOpen] = useState(false), [at, setAt] = useState(0), el = useRef(null), list = useRef(null);
  const shown = text === null ? value : text, found = open ? search(shown, kinds, 7, !!onText) : [], id = 'list-' + (label || '').replace(/\W+/g, '-');
  useEffect(() => { list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); }, [at]);
  const pick = (p) => { setOpen(false); setText(clear ? '' : null); setAt(0); onPick(p); };
  const change = (e) => { const v = e.target.value; setText(v); setOpen(true); setAt(0); if (onText) onText(v); const p = auto && named(v, kinds, true); if (p) { setOpen(false); onPick(p); if (onText) setText(null); } };
  const keys = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (found.length) setAt((at + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length); }
    else if (e.key === 'Enter') { if (open && found[at] && !(onText && !at && !named(shown, kinds))) pick(found[at]); else setOpen(false); }
    else if (e.key === 'Escape' && open && !clear) { e.stopPropagation(); setOpen(false); setText(null); }
  };
  const leave = () => { setOpen(false); if (clear) { setText(''); return; } if (open && text !== null) { const p = take ? found[at] : auto ? named(shown, kinds) : null; if (p) onPick(p); } setText(null); };
  return (<div className={'place ' + (className || '')} style={style}>
    <input type="text" role="combobox" aria-expanded={open} aria-controls={id} aria-autocomplete="list" aria-label={label} placeholder={hint} autoComplete="off" value={shown} {...rest}
      ref={(n) => { el.current = n; if (box) box(n); }} onChange={change} onKeyDown={keys} onBlur={leave} onFocus={(e) => { if (take) e.target.select(); if (onFocus) onFocus(e); }} />
    {open && (found.length > 0 || none) && <div className="found" role="listbox" id={id} ref={list}>
      {found.map((p, i) => <div key={(p.key || p.name + p.lon) + i} role="option" aria-selected={i === at} className="option" onPointerDown={(e) => e.preventDefault()} onPointerEnter={() => setAt(i)} onClick={() => pick(p)}>{picture && picture(p) && <img src={picture(p)} alt="" />}<b>{p.name}</b><span>{p.where}</span></div>)}
      {!found.length && shown.trim() && <p>{none}</p>}
    </div>}
  </div>);
}
