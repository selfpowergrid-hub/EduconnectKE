import { useState } from 'react';
import { CircleCheck } from 'lucide-react';
import '../../components/transport/transport.css';
import Alerts from '../../components/transport/Alerts';
import TripWindow from '../../components/transport/TripWindow';
import { dayAfter, dayOf, longDate } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { timeOf, WARNINGS } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { Badge, Button, EmptyState, Field, Section, Table, Waiting } from '../../ui';

// Transport, Warnings: those that someone still has to look at, and how the others ended.
export default function Warnings({ school, access }) {
  const today = dayOf();
  const [days, setDays] = useState({ from: dayAfter(today, -30), to: today });
  const [kind, setKind] = useState('');
  const [data, setData] = useState(null);
  const [trip, setTrip] = useState(null);
  const isRight = days.from && days.to && days.from <= days.to && days.to <= dayAfter(days.from, 92);
  const key = isRight ? `${school.id} ${days.from} ${days.to}` : null;
  const load = useLoad(key, async () => ({ key, alerts: await get(supabase.rpc('get_transport_warnings', { p_school_id: school.id, p_from: days.from, p_to: days.to })) }), setData);
  const alerts = data?.alerts || [];
  const open = alerts.filter((one) => !one.closed_at);
  const closed = alerts.filter((one) => one.closed_at && (!kind || one.kind === kind));
  const set = (values) => setDays({ ...days, ...values });
  const isThere = data?.key === key;
  return (
    <div className="ui ui-page" data-department="transport">
      {data && (open.length ? <Alerts title={`Open: ${open.length}`} alerts={open} {...{ school }} mayEdit={access.can('transport.edit')} onChange={load.reload} onTrip={setTrip} />
        : <p className="tr-fine"><CircleCheck size={20} />Nothing to look at now.</p>)}
      <Section title="Closed">
        <div className="ui-filters-many">
          <Field label="From" type="date" value={days.from} max={today} onChange={(event) => set({ from: event.target.value })} />
          <Field label="Until" type="date" value={days.to} max={today} onChange={(event) => set({ to: event.target.value })} />
          <Field as="select" label="What" value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="">Everything</option>
            {Object.entries(WARNINGS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </Field>
        </div>
        {!isRight ? <p>Choose the first and the last day, three months at most.</p>
          : !isThere ? <Waiting label="Loading the warnings" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The warnings did not load.</Waiting>
            : !closed.length ? <EmptyState title="No closed warnings">None of these days had one{kind && ' of this kind'}.</EmptyState>
              : (
                <Table
                  label="Closed warnings" rows={closed} most={40}
                  columns={[
                    { key: 'message', label: 'Warning', render: (one) => <>{one.message}<span className="ui-small">{longDate(one.created_at)} at {timeOf(one.created_at)}</span></> },
                    { key: 'kind', label: 'What', isWide: true, render: (one) => <Badge tone={one.is_urgent ? 'bad' : 'warn'}>{WARNINGS[one.kind] || one.kind}</Badge> },
                    { key: 'note', label: 'How it ended', render: (one) => <>{one.note || 'It was all right'}<span className="ui-small">{one.closed_by ? `${one.closed_by}, ` : 'By itself, '}{timeOf(one.closed_at)}{one.closed_at.slice(0, 10) !== one.created_at.slice(0, 10) && ` on ${longDate(one.closed_at)}`}</span></> },
                    { key: 'trip', label: '', align: 'right', isWide: true, render: (one) => one.trip_id && <Button small aria-label={`Trip of: ${one.message}`} onClick={() => setTrip(one.trip_id)}>See the trip</Button> },
                  ]}
                />
              )}
      </Section>
      {trip && <TripWindow id={trip} {...{ school, access }} onClose={() => setTrip(null)} />}
    </div>
  );
}
