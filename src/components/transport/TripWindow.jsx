import { useState } from 'react';
import { count, longDate } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { classOf, RIDER_STATES, timeOf, TRIP_STATES } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Dialog, Table, Waiting } from '../../ui';

// One trip of a bus: everyone on it, with when and where they got on and off.
export default function TripWindow({ id, school, access, onClose }) {
  const [trip, setTrip] = useState(null);
  const load = useLoad(`${school.id} ${id}`, () => get(supabase.rpc('get_transport_trip', { p_school_id: school.id, p_trip_id: id })), setTrip);
  const moment = (one) => (one ? <>{timeOf(one.at)}<span className="ui-small">{one.stop}</span></> : '');
  return (
    <Dialog open className="ui-dialog-wide" title={trip ? `${trip.bus}, ${trip.half} of ${longDate(trip.day)}` : 'A trip'} onClose={onClose} footer={<>{trip && <PageLink page={access.find('transport-trips')} open={{ trip: id }} className="ui-button ui-button-primary">Play it back</PageLink>}<Button onClick={onClose}>Close</Button></>}>
      {!trip ? <Waiting label="Loading the trip" rows={5} failed={load.status === 'failed'} onRetry={load.reload}>The trip did not load.</Waiting> : (
        <>
          <div className="tr-trip">
            <Badge tone={TRIP_STATES[trip.state].tone}>{TRIP_STATES[trip.state].label}</Badge>
            <p>
              {[trip.route, trip.crew && `with ${trip.crew}`, `started at ${timeOf(trip.started_at)}`, trip.ended_at && `ended at ${timeOf(trip.ended_at)}`].filter(Boolean).join(', ')}.
              {trip.headcount !== null && ` The assistant counted ${count(trip.headcount, 'learner')}.`}
              {trip.walked_at && ` The bus was looked through at ${timeOf(trip.walked_at)}, and it was empty.`}
            </p>
          </div>
          {!trip.learners.length ? <p>Nobody has a seat on this trip.</p> : <Table
            label="Learners on this trip" rows={trip.learners}
            columns={[
              { key: 'name', label: 'Learner', render: (one) => <>{one.name}<span className="ui-small">{[one.adm_no, classOf(one)].filter(Boolean).join(', ')}</span></> },
              { key: 'state', label: 'Now', render: (one) => <Badge tone={RIDER_STATES[one.state].tone}>{one.state === 'absent' && one.told ? 'Said beforehand' : one.state === 'expected' && trip.ended_at ? 'Not marked' : RIDER_STATES[one.state].label}</Badge> },
              { key: 'on', label: 'Got on', isWide: true, render: (one) => moment(one.on) },
              { key: 'off', label: 'Got off', isWide: true, render: (one) => moment(one.off) },
              { key: 'both', label: 'On and off', isPhone: true, render: (one) => [one.on, one.off].filter(Boolean).map((at) => <span key={at.at} className="tr-moment">{timeOf(at.at)}<span className="ui-small">{at.stop}</span></span>) },
              { key: 'parent_phone', label: 'Parent’s phone', isWide: true, render: (one) => (one.parent_phone ? <a className="ui-link ui-nowrap" href={`tel:${one.parent_phone.replace(/\s/g, '')}`}>{one.parent_phone}</a> : '') },
            ]}
          />}
        </>
      )}
    </Dialog>
  );
}
