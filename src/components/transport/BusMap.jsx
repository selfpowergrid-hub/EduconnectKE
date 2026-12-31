import { useEffect, useMemo, useRef, useState } from 'react';
import { Bus, LocateFixed, Maximize, Minus, Plus, School } from 'lucide-react';
import { farInWords, fit, isPlaced, names, pushed, ruler, spread, toPaper } from '../../lib/busMap';
import MapCredit from './MapCredit';
import { useGlide } from './useGlide';
import { useRoads } from './useRoads';

// A map of the buses: the school, the routes with their stops, and the buses, each where it really
// is, over the roads of OpenStreetMap. Without the roads, on a weak phone or no connection, the same
// is drawn on squared paper. The buses are buttons that lie on the drawing, so the keyboard gets to them too.
//
//   label   what it shows, for a screen reader
//   school  { latitude, longitude }
//   routes  [{ id, stops: [{ id, name, latitude, longitude, state }] }], on the way to school.
//           state: 'done', 'next' or nothing, while one bus is looked at
//   buses   [{ id, name, latitude, longitude, heading, tone, words, count }]
//   focus   { bus, route }: what is looked at. Everything else is faint
//   tracks  [{ gap, places }]: the way that the bus went
//   hasLines  false: only the places, and not the way between them
//   glide     milliseconds in which a bus moves on to its new place. 0: it is there at once
export default function BusMap({ label, school, routes, buses, focus = null, tracks = [], hasLines = true, glide = 0, onPick, children }) {
  const frame = useRef(null);
  const [size, setSize] = useState(null);
  const [own, setOwn] = useState(null); // the view that someone chose: { of, view }
  const [auto, setAuto] = useState(null); // the view in which everything is seen: { key, view }
  const [follow, setFollow] = useState(null); // of which focus the bus is followed
  const roadsAt = useRef(null);
  const drag = useRef(null);
  useEffect(() => {
    const watcher = new ResizeObserver(([entry]) => setSize({ width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) }));
    watcher.observe(frame.current);
    return () => watcher.disconnect();
  }, []);

  const lines = useMemo(() => routes.map((route) => ({ ...route, isOn: !focus || focus.route === route.id, stops: route.stops.filter(isPlaced) })), [routes, focus]);
  const here = useGlide(buses.filter(isPlaced), glide);
  const at = isPlaced(school) ? school : null;
  const chosen = here.find((one) => one.id === focus?.bus);
  // The bus that is looked at with its route, or everything.
  const inView = focus
    ? [...lines.filter((one) => one.isOn).flatMap((one) => one.stops), ...tracks.flatMap((one) => one.places), ...(at ? [at] : []), ...(chosen && !tracks.length ? [chosen] : [])]
    : [...lines.flatMap((one) => one.stops), ...here, ...(at ? [at] : [])];
  const of = `${focus?.bus || ''} ${focus?.route || ''}`;
  const isReady = size?.width > 0 && size.height > 0 && inView.length > 0;
  // The paper stays where it is while the buses drive on it, until one comes to its edge.
  const key = `${of} ${size?.width} ${size?.height}`;
  const isOutside = (place) => { const { x, y } = toPaper(place, auto.view, size); return x < 8 || y < 8 || x > size.width - 8 || y > size.height - 8; };
  if (isReady && (auto?.key !== key || inView.some(isOutside))) setAuto({ key, view: fit(inView, size) });
  const whole = isReady && auto?.key === key ? auto.view : null;
  const kept = (own?.of === of && own.view) || whole;
  const isFollowing = follow === of && !!chosen;
  const view = kept && isFollowing ? { ...kept, latitude: chosen.latitude, longitude: chosen.longitude } : kept;
  const isMoved = isFollowing || (!!own && own.of === of);
  const hasRoads = useRoads(roadsAt, view);
  const change = (next) => setOwn({ of, view: next });
  const zoom = (times) => change({ ...view, scale: Math.min(whole.scale * 16, Math.max(whole.scale / 2, view.scale * times)) });
  // Close enough to read the names of the streets.
  const followIt = () => { change({ ...view, scale: Math.max(view.scale, 0.5) }); setFollow(isFollowing ? null : of); };

  const put = (place) => toPaper(place, view, size);
  const path = (places) => places.map((place) => { const { x, y } = put(place); return `${x.toFixed(1)},${y.toFixed(1)}`; }).join(' ');
  const draw = () => {
    const signs = spread(here.map((one) => ({ ...one, ...put(one) })).filter((one) => one.x > -40 && one.x < size.width + 40 && one.y > -40 && one.y < size.height + 60));
    const gate = at && put(at);
    const stops = lines.flatMap((route) => route.stops.map((stop) => ({ ...stop, ...put(stop), key: `${route.id} ${stop.id}`, isOn: route.isOn }))).sort((a, b) => b.isOn - a.isOn);
    const named = names(stops.filter((one) => one.isOn), [...signs.map((one) => one.box), ...(gate ? [{ x: gate.x - 18, y: gate.y - 18, width: 36, height: 36 }] : [])], size);
    const measure = ruler(view.scale);
    const grid = measure.pixels;
    return (
      <>
        <svg
          width={size.width} height={size.height} aria-hidden="true" className={isMoved ? 'is-moved' : undefined}
          onPointerDown={(event) => { if (event.pointerType === 'mouse' || isMoved) { drag.current = { x: event.clientX, y: event.clientY, view }; event.currentTarget.setPointerCapture(event.pointerId); } }}
          onPointerMove={(event) => { const from = drag.current; if (from) { setFollow(null); change(pushed(from.view, event.clientX - from.x, event.clientY - from.y)); } }}
          onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
        >
          <defs><pattern id="tr-map-grid" width={grid} height={grid} patternUnits="userSpaceOnUse" x={size.width / 2} y={size.height / 2}><path d={`M ${grid} 0 H 0 V ${grid}`} fill="none" className="tr-map-grid" /></pattern></defs>
          {!hasRoads && <rect width={size.width} height={size.height} fill="url(#tr-map-grid)" />}
          {hasLines && [...lines].sort((a, b) => a.isOn - b.isOn).map((route) => <polyline key={route.id} points={path([...route.stops, ...(at ? [at] : [])])} className={`tr-map-line${route.isOn && focus ? ' is-on' : ''}${route.isOn ? '' : ' is-faint'}${tracks.length ? ' is-under' : ''}`} />)}
          {tracks.map((one, i) => <polyline key={i} points={path(one.places)} className={`tr-map-track${one.gap ? ' is-gap' : ''}`} />)}
          {[...stops].reverse().map((stop) => <circle key={stop.key} cx={stop.x} cy={stop.y} r={stop.isOn ? 6 : 4} className={`tr-map-stop${stop.isOn ? '' : ' is-faint'}${focus && stop.isOn ? ' is-on' : ''}${stop.state ? ` is-${stop.state}` : ''}`} />)}
          {named.map((stop) => <text key={stop.key} x={stop.x + { start: 11, end: -11, middle: 0 }[stop.side]} y={stop.y + (stop.side === 'middle' ? 26 : 5)} textAnchor={stop.side} className={`tr-map-name${stop.state === 'next' ? ' is-next' : ''}`}>{stop.name}</text>)}
          {signs.map((one) => <line key={one.id} x1={one.x} y1={one.y} x2={one.x} y2={one.top + 30} className={`tr-map-stem ui-tone-${one.tone}`} />)}
        </svg>
        {gate && <span className="tr-map-school" style={{ transform: `translate(${gate.x}px, ${gate.y}px)` }}><School size={19} /><span className="sr-only">School</span></span>}
        {signs.map((one) => {
          const Sign = onPick ? 'button' : 'span';
          return (
            <span key={one.id} className="tr-map-bus" style={{ transform: `translate(${one.x}px, ${one.y}px)`, zIndex: one.id === focus?.bus ? 3 : 2 }}>
              {!(gate && Math.hypot(one.x - gate.x, one.y - gate.y) < 22) && <i className={`ui-tone-${one.tone}${one.heading === null || one.heading === undefined || !one.isOn ? '' : ' is-going'}`} style={{ rotate: `${one.heading || 0}deg` }} />}
              <Sign type={onPick ? 'button' : undefined} className={`ui-tone-${one.tone}${focus && one.id !== focus.bus ? ' is-faint' : ''}`} style={{ top: one.top - one.y }} aria-pressed={onPick ? one.id === focus?.bus : undefined} onClick={onPick ? () => onPick(one.id) : undefined}>
                <Bus size={16} />{one.name}{one.count > 0 && <b aria-hidden="true">{one.count}</b>}<span className="sr-only">, {one.words}</span>
              </Sign>
            </span>
          );
        })}
        {hasRoads && <MapCredit />}
        <span className="tr-map-ruler" aria-hidden="true"><i style={{ width: grid }} />{farInWords(measure.metres).replace('.0', '')}</span>
        <div className="tr-map-zoom">
          {chosen && <button type="button" aria-label="Follow the bus" title="Follow the bus" aria-pressed={isFollowing} onClick={followIt}><LocateFixed size={18} /></button>}
          <button type="button" aria-label="Closer" onClick={() => zoom(1.6)}><Plus size={18} /></button>
          <button type="button" aria-label="Further away" onClick={() => zoom(1 / 1.6)}><Minus size={18} /></button>
          <button type="button" aria-label="Show everything again" disabled={!isMoved} onClick={() => { setOwn(null); setFollow(null); }}><Maximize size={16} /></button>
        </div>
      </>
    );
  };
  return (
    <div ref={frame} className={`tr-map${hasRoads ? ' has-roads' : ''}`} role="group" aria-label={label}>
      <div className="tr-map-roads" aria-hidden="true"><div ref={roadsAt} /></div>
      {view && draw()}{children}
    </div>
  );
}
