import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Flag, LogIn, LogOut, MapPin, Pause, Play, TriangleAlert, Undo2, UserX } from 'lucide-react';
import { busAt, farInWords, pieces, pointOf, ridersAt, spanOf } from '../../lib/busMap';
import { longDate } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { lateInWords, RIDER_STATES, timeOf, TRIP_STATES } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { Badge, Button, EmptyState, Notice, Waiting } from '../../ui';
import BusMap from './BusMap';
import EndTrip from './EndTrip';

const SPEEDS = { 10: 'Slow', 30: 'Normal', 90: 'Fast' }; // seconds of the trip in one second

// One trip played back: where the bus was at each moment, who was on it, and what happened.
export default function Replay({ id, school, access, onBack }) {
  const [data, setData] = useState(null);
  const load = useLoad(`${school.id} ${id}`, async () => {
    const [trip, track] = await Promise.all([
      get(supabase.rpc('get_transport_trip', { p_school_id: school.id, p_trip_id: id })),
      get(supabase.rpc('get_transport_track', { p_school_id: school.id, p_trip_id: id, p_with_points: true })),
    ]);
    return { ...trip, ...track, gone: !trip };
  }, setData);
  const back = <div><Button small variant="quiet" icon={ArrowLeft} onClick={onBack}>All trips</Button></div>;
  return (
    <div className="ui ui-page" data-department="transport">
      {back}
      {load.status === 'failed' || !data ? <Waiting label="Loading the trip" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The trip did not load.</Waiting>
        : data.gone ? <EmptyState title="This trip was not found">It may belong to another school.</EmptyState>
          : <Player key={data.ended_at || 'open'} trip={data} {...{ school }} mayEdit={access.can('transport.edit')} onChange={load.reload} />}
    </div>
  );
}

const ICONS = { boarded: LogIn, alighted: LogOut, markedAbsent: UserX, undo: Undo2 };
const WORDS = { boarded: 'got on', alighted: 'got off', markedAbsent: 'was marked absent', undo: 'was put back: it was a mistake' };

// Everything that happened, in order.
function logOf(trip) {
  const names = new Map(trip.learners.map((one) => [one.id, one.name]));
  return [
    { key: 'start', at: trip.started_at, icon: Play, text: 'The trip began', more: trip.crew, isBig: true },
    ...trip.stops.filter((one) => one.arrived_at).map((one) => ({ key: `at ${one.id}`, at: one.arrived_at, icon: MapPin, text: one.id ? one.name : 'At school', more: [one.due_at && `due ${timeOf(one.due_at)}`, lateInWords(one.late).toLowerCase()].filter(Boolean).join(', '), isBig: true })),
    ...trip.events.map((one) => ({ key: one.id, at: one.at, icon: ICONS[one.kind], text: `${names.get(one.student_id) || 'A learner'} ${WORDS[one.kind]}`, more: one.stop })),
    ...trip.warnings.map((one) => ({ key: one.id, at: one.created_at, icon: TriangleAlert, text: one.message, more: one.note, tone: one.is_urgent ? 'bad' : 'warn' })),
    trip.ended_at && { key: 'end', at: trip.ended_at, icon: Flag, text: 'The trip ended', more: trip.walked_at && 'The bus was looked through', isBig: true },
  ].filter(Boolean).map((one) => ({ ...one, time: Date.parse(one.at) })).sort((a, b) => a.time - b.time);
}

function Player({ trip, school, mayEdit, onChange }) {
  const points = useMemo(() => trip.points.map(pointOf), [trip]);
  const tracks = useMemo(() => pieces(points), [points]);
  const log = useMemo(() => logOf(trip), [trip]);
  const { from, to } = spanOf(trip, points, trip.events);
  const [opened] = useState(() => Date.now());
  const [time, setTime] = useState(from);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(30);
  useEffect(() => {
    if (!isPlaying) return undefined;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const passed = (now - last) * speed;
      last = now;
      setTime((then) => Math.min(to, then + passed));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [isPlaying, speed, to]);

  const isOver = time >= to;
  const isGoing = isPlaying && !isOver;
  const toggle = () => { if (isOver) setTime(from); setIsPlaying(!isGoing); };
  const jump = (then) => { setIsPlaying(false); setTime(then); };
  const bus = busAt(points, time);
  const states = [...ridersAt(trip.learners, trip.events, time).values()];
  const many = (state) => states.filter((one) => one === state).length;
  const next = trip.stops.find((one) => !one.arrived_at || Date.parse(one.arrived_at) > time)?.id;
  const routes = useMemo(() => [{
    id: 'own', stops: (trip.half === 'morning' ? trip.stops : [...trip.stops].reverse()).filter((one) => one.id).map((one) => ({ ...one, state: one.arrived_at && Date.parse(one.arrived_at) <= time ? 'done' : one.id === next ? 'next' : null })),
  }], [trip, time, next]);
  const facts = [
    trip.route, trip.crew && `with ${trip.crew}`, trip.metres > 0 && farInWords(trip.metres), trip.late !== null && lateInWords(trip.late).toLowerCase(),
    trip.headcount !== null && `counted ${trip.headcount}`,
  ].filter(Boolean);
  const happened = log.filter((one) => one.time <= time).length;
  return (
    <>
      <div className="tr-trip">
        <h2>{trip.bus}, {trip.half} of {longDate(trip.day)}</h2>
        <Badge tone={TRIP_STATES[trip.state].tone}>{TRIP_STATES[trip.state].label}</Badge>
        <p>{facts.join(', ')}</p>
        {!trip.ended_at && mayEdit && <EndTrip bus={{ name: trip.bus }} {...{ trip, school }} now={opened} heard={points.length ? new Date(points.at(-1).at).toISOString() : trip.started_at} onDone={onChange} />}
      </div>
      {!points.length && <Notice>{trip.has_track ? 'The phone did not say where this bus was. Below is who got on and off, and when.' : 'Where a bus was is deleted after 90 days. The times, and who got on and off, are kept.'}</Notice>}
      <div className="tr-live">
        <div className="tr-player">
          <BusMap
            label={`Map of the trip, at ${timeOf(time)}`} school={trip.school} {...{ routes, tracks }} focus={{ bus: 'own', route: 'own' }}
            buses={bus ? [{ id: 'own', name: trip.bus, ...bus, isOn: true, tone: bus.isGuess ? 'warn' : 'info', words: timeOf(time), count: many('onBoard') }] : []}
          >
            {bus?.isGuess && <p className="tr-map-say">No signal here. This is a guess.</p>}
          </BusMap>
          <div className="tr-controls">
            <Button variant="primary" icon={isGoing ? Pause : Play} onClick={toggle}>{isGoing ? 'Stop' : 'Play'}</Button>
            <output>{timeOf(time)}</output>
            <input type="range" aria-label="Time of the trip" aria-valuetext={timeOf(time)} min={from} max={to} step={1000} value={time} onChange={(event) => jump(Number(event.target.value))} />
            <select className="ui-input" aria-label="How fast" value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
              {Object.entries(SPEEDS).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </div>
        </div>
        <div className="tr-side">
          <dl className="tr-counts">
            {['onBoard', 'expected', 'dropped', 'absent'].map((state) => <div key={state}><dt>{RIDER_STATES[state].label}</dt><dd>{many(state)}</dd></div>)}
          </dl>
          <Log {...{ log, happened }} follow={isGoing} onJump={jump} />
        </div>
      </div>
    </>
  );
}

// Drawn again when the next thing happens, and not with every step of the bus.
const Log = memo(function Log({ log, happened, follow, onJump }) {
  const list = useRef(null);
  useEffect(() => {
    const line = list.current.children[happened - 1];
    if (follow && line) list.current.scrollTop = line.offsetTop - list.current.clientHeight / 2; // the list only, never the page
  }, [happened, follow]);
  return (
    <ol ref={list} className="tr-log" aria-label="What happened">
      {log.map((one, i) => {
        const Icon = one.icon;
        return (
          <li key={one.key} className={[i >= happened && 'is-later', one.isBig && 'is-big', one.tone && `ui-tone-${one.tone}`].filter(Boolean).join(' ') || undefined}>
            <button type="button" aria-current={i === happened - 1 ? 'step' : undefined} onClick={() => onJump(one.time)}>
              <time>{timeOf(one.at)}</time><Icon size={17} />
              <span>{one.text}{one.more && <small>{one.more}</small>}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}, (a, b) => a.log === b.log && a.happened === b.happened && a.follow === b.follow);
