/* "Change place": the same map, about another country or city. It makes a copy, so nothing is lost. */
import { useEffect, useRef, useState } from 'react';
import { PlaceInput } from './PlaceInput.jsx';
import { placesIn } from './maps.js';

export function ChangePlace({ map, onDone, onClose }) {
  const box = useRef(null), input = useRef(null), list = placesIn(map), [n, setN] = useState(0), [to, setTo] = useState(null), from = list[n];
  useEffect(() => { box.current.showModal(); input.current?.focus(); }, []);
  const same = to && from && (to.key ? to.key === from.key : to.name === from.name && to.lon === from.lon);
  return (<dialog ref={box} className="change" aria-label="Change place" onClose={onClose} onClick={(e) => { if (e.target === box.current) onClose(); }}>
    <div className="inside">
      <h2>Same map, another place</h2>
      {from ? (<>
        <div className="say"><span>Change</span>{list.length > 1 ? <select className="blank" aria-label="Which place" value={n} onChange={(e) => { setN(+e.target.value); setTo(null); }}>{list.map((p, i) => <option key={p.id} value={i}>{p.name}</option>)}</select> : <span className="given">{from.name}</span>}
          <span>to</span><PlaceInput key={from.kind} className="blank" label="New place" hint={from.kind === 'city' ? 'Type a city' : 'Type a country'} value={to ? to.name : ''} kinds={from.kind === 'city' ? 'city' : 'country state'} auto take box={(el) => { input.current = el; }} onPick={setTo} none="Nothing called that" /></div>
        <p className="note">This makes a copy. {map.name} stays as it is.</p>
        <div className="does"><button type="button" className="main" disabled={!to || same} onClick={() => onDone(from, to)}>Make it</button><button type="button" className="quiet" onClick={onClose}>Cancel</button></div>
      </>) : (<><p>There is no country or city in this map to change. Open it and add one first.</p><div className="does"><button type="button" className="main" onClick={onClose}>OK</button></div></>)}
    </div>
  </dialog>);
}
