import { useEffect, useRef, useState } from 'react';
import { LocateFixed, MapPin, Minus, Plus, Search } from 'lucide-react';
import { findPlace } from '../../lib/findPlace';
import { mapOf, placeFrom, whereIAm } from '../../lib/transport';
import { Button, Dialog, Field, Notice } from '../../ui';
import MapCredit from './MapCredit';

const KENYA = { latitude: 0.4, longitude: 37.9, zoom: 5.6 };
const CLOSE = 15; // from here on the streets have names, and the pin says one gate and not a whole town
const exact = ({ latitude, longitude }) => ({ latitude: Number(latitude).toFixed(5), longitude: Number(longitude).toFixed(5) });

// Where something is, chosen on a real map: the map moves, and the pin stays in its middle.
//   what    what it is about: 'the school', or the name of a stop
//   place   { latitude, longitude }, or null when it is not on the map yet
//   others  [{ name, latitude, longitude, isSchool }]: what is there already, to go by
//   onPick  gets { latitude, longitude } with five decimals, or null to take it off the map
export default function PlaceWindow({ what, place, others = [], onPick, onClose }) {
  const box = useRef(null);
  const map = useRef(null);
  const [start] = useState(() => (place ? { ...place, zoom: 17 } : others.length ? { ...others[0], zoom: CLOSE - 1 } : KENYA));
  const [begun] = useState(others);
  const [at, setAt] = useState(start);
  const [state, setState] = useState('loading'); // 'there' or 'failed'
  const [text, setText] = useState('');
  const [found, setFound] = useState(null);
  const [busy, setBusy] = useState('');
  const [wrong, setWrong] = useState('');

  useEffect(() => {
    let isGone = false;
    const failed = () => { if (!isGone) setState((was) => (was === 'there' ? was : 'failed')); };
    const patience = setTimeout(failed, 20_000);
    import('./roads').then(({ pickerIn }) => {
      if (isGone) return;
      map.current = pickerIn(box.current, start, begun, { onDrawn: () => setState('there'), onFailed: failed, onMoved: setAt });
    }).catch(failed);
    return () => { isGone = true; clearTimeout(patience); map.current?.remove(); map.current = null; };
  }, [start, begun]);

  const show = (spot, area) => {
    setFound(null);
    setAt({ ...spot, zoom: 17 });
    if (!map.current) return;
    if (area) map.current.fitBounds(area, { maxZoom: 17, padding: 20, animate: false });
    else map.current.jumpTo({ center: [Number(spot.longitude), Number(spot.latitude)], zoom: 17 });
  };
  const look = async (event) => {
    event.preventDefault();
    setWrong('');
    setFound(null);
    if (!text.trim()) return;
    const typed = placeFrom(text);
    if (typed) { show(typed); return; }
    setBusy('look');
    try {
      const all = await findPlace(text);
      if (all.length === 1) show(all[0], all[0].box);
      else setFound(all);
    } catch (error) {
      console.error('No search:', error.message);
      setWrong('The search did not answer. Move the map by hand, or try again in a minute.');
    }
    setBusy('');
  };
  const here = async () => {
    setWrong('');
    setBusy('here');
    try { show(await whereIAm()); } catch (error) { setWrong(error.message); }
    setBusy('');
  };
  const isClose = at.zoom >= CLOSE;
  return (
    <Dialog
      open className="ui-dialog-wide tr-place" title={`Where is ${what}?`} onClose={onClose}
      footer={(
        <>
          <Button variant="primary" icon={MapPin} disabled={!isClose} onClick={() => onPick(exact(at))}>Put it here</Button>
          <Button onClick={onClose}>Cancel</Button>
          {place && <Button variant="quiet" onClick={() => onPick(null)}>Take it off the map</Button>}
        </>
      )}
    >
      <form className="tr-find" role="search" onSubmit={look} noValidate>
        <Field label="Look for a place" type="search" placeholder="A town, an estate, a road or a school" autoComplete="off" value={text} onChange={(event) => { setText(event.target.value); setFound(null); }} />
        <Button type="submit" icon={Search} busy={busy === 'look'} disabled={!!busy}>Search</Button>
        {'geolocation' in navigator && <Button icon={LocateFixed} busy={busy === 'here'} disabled={!!busy} onClick={here}>Where I am now</Button>}
      </form>
      <div aria-live="polite">
        {wrong && <Notice tone="warn">{wrong}</Notice>}
        {found && (found.length ? (
          <ul className="tr-found" aria-label="Places found">
            {found.map((one) => <li key={one.id}><button type="button" onClick={() => show(one, one.box)}><MapPin size={16} /><span><strong>{one.name}</strong>{one.more && <small>{one.more}</small>}</span></button></li>)}
          </ul>
        ) : <Notice>Nothing with that name is on the map. Look for the nearest town or road, and move the map from there.</Notice>)}
        {state === 'failed' && <Notice tone="warn">The map did not load. Look at your connection, then close this window and open it again. When you stand at the place, “Where I am now” works without the map.</Notice>}
      </div>
      <div className="tr-map tr-place-map">
        <div className="tr-map-roads tr-place-roads"><div ref={box} /></div>
        <span className="tr-pin" aria-hidden="true"><MapPin size={44} /></span>
        {state === 'loading' && <p className="tr-map-say">Loading the map</p>}
        {state === 'there' && !isClose && <p className="tr-map-say">Go closer, until you see the streets.</p>}
        <MapCredit />
        <div className="tr-map-zoom">
          <button type="button" aria-label="Closer" onClick={() => map.current?.zoomIn()}><Plus size={18} /></button>
          <button type="button" aria-label="Further away" onClick={() => map.current?.zoomOut()}><Minus size={18} /></button>
        </div>
      </div>
      <p className="ui-note">
        Move the map until the point of the pin is at the gate, or where the bus stops. You can also press the spot itself.
        {isClose && <> Now at {exact(at).latitude}, {exact(at).longitude}. <a className="ui-link" href={mapOf(exact(at))} target="_blank" rel="noreferrer">Compare in Google Maps</a></>}
      </p>
    </Dialog>
  );
}
