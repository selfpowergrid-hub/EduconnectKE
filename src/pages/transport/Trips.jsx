import { useState } from 'react';
import { Play, Route } from 'lucide-react';
import '../../components/transport/transport.css';
import Replay from '../../components/transport/Replay';
import { farInWords } from '../../lib/busMap';
import { count, dayAfter, dayOf, longDate } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { HALVES, lateInWords, timeOf, TRIP_STATES } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { useWanted } from '../../lib/useWanted';
import { Badge, Button, EmptyState, Field, Table, Waiting } from '../../ui';

const LATE = 10;
const SHOW = { all: 'Every trip', wrong: 'With a warning', late: `${LATE} minutes late or more` };

// Transport, Trips: every trip that was made, and each of them played back on the map.
export default function Trips({ school, access }) {
  const today = dayOf();
  const [wanted, opened] = useWanted('trip');
  const [picked, setPicked] = useState(null);
  const [days, setDays] = useState({ from: dayAfter(today, -6), to: today });
  const [bus, setBus] = useState('');
  const [show, setShow] = useState('all');
  const [data, setData] = useState(null);
  const trip = wanted?.trip || picked;
  const isRight = days.from && days.to && days.from <= days.to && days.to <= dayAfter(days.from, 92);
  const key = isRight && !trip ? `${school.id} ${days.from} ${days.to}` : null;
  const load = useLoad(key, async () => ({ key, trips: await get(supabase.rpc('get_transport_trips', { p_school_id: school.id, p_from: days.from, p_to: days.to })) }), setData);
  if (trip) return <Replay id={trip} {...{ school, access }} onBack={() => { opened(); setPicked(null); }} />;

  const isThere = data?.key === key;
  const all = isThere ? data.trips : [];
  const buses = [...new Map(all.map((one) => [one.bus_id, one.bus])).entries()].sort((a, b) => (a[1] < b[1] ? -1 : 1));
  const isBus = buses.some(([id]) => id === bus);
  const trips = all.filter((one) => (!isBus || one.bus_id === bus) && (show === 'all' || (show === 'wrong' ? one.warnings > 0 : one.late >= LATE)));
  const set = (values) => setDays({ ...days, ...values });
  return (
    <div className="ui ui-page" data-department="transport">
      <div className="ui-filters-many">
        <Field label="From" type="date" value={days.from} max={today} onChange={(event) => set({ from: event.target.value })} />
        <Field label="Until" type="date" value={days.to} max={today} onChange={(event) => set({ to: event.target.value })} />
        <Field as="select" label="Bus" value={isBus ? bus : ''} onChange={(event) => setBus(event.target.value)}>
          <option value="">Every bus</option>
          {buses.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </Field>
        <Field as="select" label="Show" value={show} onChange={(event) => setShow(event.target.value)}>
          {Object.entries(SHOW).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </Field>
      </div>
      {!isRight ? <p>Choose the first and the last day, three months at most.</p>
        : !isThere ? <Waiting label="Loading the trips" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The trips did not load.</Waiting>
          : !trips.length ? <EmptyState icon={Route} title={all.length ? 'No trip like that' : 'No trips on these days'}>{all.length ? `There were ${count(all.length, 'trip')} on these days. Choose “Every trip” to see them.` : 'A trip shows here once the crew of a bus has started it in the bus app.'}</EmptyState>
            : (
              <Table
                label="Trips" rows={trips} most={40}
                columns={[
                  { key: 'day', label: 'Trip', render: (one) => <>{longDate(one.day)}, {HALVES[one.half].toLowerCase()}<span className="ui-small">{one.bus}{one.route && `, ${one.route}`}</span></> },
                  { key: 'time', label: 'Time', isWide: true, render: (one) => <>{timeOf(one.started_at)}{one.ended_at ? ` to ${timeOf(one.ended_at)}` : ''}<span className="ui-small">{[one.crew, one.metres !== null && farInWords(one.metres)].filter(Boolean).join(', ')}</span></> },
                  { key: 'rode', label: 'Rode', align: 'right', isWide: true, render: (one) => <span className="ui-nowrap">{one.rode} of {one.all}</span> },
                  { key: 'state', label: 'How it went', render: (one) => (
                    <span className="tr-how">
                      {one.state !== 'completed' && <Badge tone={TRIP_STATES[one.state].tone}>{TRIP_STATES[one.state].label}</Badge>}
                      {one.state === 'completed' && one.late !== null && <Badge tone={one.late >= LATE ? 'warn' : 'good'}>{lateInWords(one.late)}</Badge>}
                      {one.state === 'completed' && one.late === null && <Badge>Finished</Badge>}
                      {one.warnings > 0 && <span className="ui-small">{count(one.warnings, 'warning')}</span>}
                    </span>
                  ) },
                  { key: 'play', label: '', align: 'right', render: (one) => <Button small icon={Play} aria-label={`Play back ${one.bus}, ${one.half} of ${longDate(one.day)}`} onClick={() => setPicked(one.id)}>Play</Button> },
                ]}
              />
            )}
    </div>
  );
}
