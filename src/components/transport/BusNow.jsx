import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, MapPin, Phone } from 'lucide-react';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { classOf, JOBS, lateInWords, mapOf, timeOf } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { Badge, Button, Waiting } from '../../ui';
import EndTrip from './EndTrip';

// One bus on the live map: how it is doing, its crew, its stops and who is on it now. It is asked for
// again whenever the map is (turn).
export default function BusNow({ bus, how, now, turn, school, mayEdit, onBack, onChange, onStops }) {
  const { trip, place } = bus;
  const [data, setData] = useState(null);
  const load = useLoad(trip ? `${school.id} ${trip.id}` : null, async () => {
    const [riders, track] = await Promise.all([
      get(supabase.rpc('get_transport_trip', { p_school_id: school.id, p_trip_id: trip.id })),
      get(supabase.rpc('get_transport_track', { p_school_id: school.id, p_trip_id: trip.id, p_with_points: false })),
    ]);
    return { ...track, learners: riders.learners };
  }, (one) => { setData(one); onStops(one); });
  const { reload } = load;
  const first = useRef(turn);
  useEffect(() => { if (turn !== first.current) { first.current = turn; reload(); } }, [turn, reload]);
  const back = useRef(null);
  useEffect(() => { back.current?.querySelector('button').focus({ preventScroll: true }); }, []);

  const isThere = data?.id === trip?.id;
  const isGoing = trip?.state === 'active';
  const of = (state) => data.learners.filter((one) => one.state === state);
  const next = isGoing && isThere ? data.stops.find((one) => !one.arrived_at)?.name : null;
  return (
    <div className="tr-now">
      <div ref={back}><Button small variant="quiet" icon={ArrowLeft} onClick={onBack}>All buses</Button></div>
      <div className="tr-now-head">
        <h2>{bus.name}<span>{bus.plate}</span></h2>
        <Badge tone={how.tone}>{how.words}</Badge>
      </div>
      <p className="tr-more">
        {trip && <span>{trip.half === 'morning' ? 'Morning' : 'Afternoon'}, {trip.ended_at ? `${timeOf(trip.started_at)} to ${timeOf(trip.ended_at)}` : `since ${timeOf(trip.started_at)}`}</span>}
        {place && isGoing && <span>Heard at {timeOf(place.at)}</span>}
        {place && isGoing && <a className="ui-link" href={mapOf(place)} target="_blank" rel="noreferrer"><MapPin size={14} /> In Google Maps</a>}
      </p>
      {bus.crew.length > 0 && (
        <ul className="tr-crew" aria-label="Crew">
          {bus.crew.map((one) => <li key={one.name}><span>{one.name}<small>{JOBS[one.job]}</small></span>{one.phone && <a className="ui-button ui-button-secondary ui-button-small" href={`tel:${one.phone.replace(/\s/g, '')}`}><Phone size={16} />Call<span className="sr-only"> {one.name}</span></a>}</li>)}
        </ul>
      )}
      {isGoing && mayEdit && <EndTrip {...{ bus, trip, school, now }} heard={place?.at || trip.started_at} onDone={onChange} />}
      {trip && !isThere && <Waiting label="Loading who is on the bus" rows={4} failed={load.status === 'failed'} onRetry={reload}>Who is on the bus did not load.</Waiting>}
      {trip && isThere && (
        <>
          {data.learners.length > 0 && isGoing && <Riders title={`On the bus: ${of('onBoard').length}`} learners={of('onBoard')} none="Nobody now" />}
          {of('expected').length > 0 && <Riders title={`${isGoing ? (trip.half === 'morning' ? 'Still to get on' : 'Not marked yet') : 'Not marked'}: ${of('expected').length}`} learners={of('expected')} />}
          {of('dropped').length > 0 && <Riders title={`Got off: ${of('dropped').length}`} learners={of('dropped')} />}
          {data.stops.length > 0 && (
            <section>
              <h3>Stops</h3>
              <ol className="tr-way">
                {data.stops.map((one) => (
                  <li key={one.id || 'school'} className={one.arrived_at ? 'is-done' : one.name === next ? 'is-next' : undefined}>
                    <span>{one.name}</span>
                    <small>{one.arrived_at ? [timeOf(one.arrived_at), lateInWords(one.late)].filter(Boolean).join(', ') : one.due_at ? `due ${timeOf(one.due_at)}` : ''}</small>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Riders({ title, learners, none }) {
  return (
    <section>
      <h3>{title}</h3>
      {!learners.length ? <p className="ui-small">{none}</p> : <ul className="tr-names">{learners.map((one) => <li key={one.id}>{one.name}<small>{classOf(one)}</small></li>)}</ul>}
    </section>
  );
}
