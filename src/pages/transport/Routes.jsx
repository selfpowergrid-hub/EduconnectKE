import { useState } from 'react';
import { Pencil, Plus, Route } from 'lucide-react';
import '../../components/transport/transport.css';
import RouteWindow from '../../components/transport/RouteWindow';
import { count } from '../../lib/format';
import { clock, placeInWords } from '../../lib/transport';
import { useTransport } from '../../lib/useTransport';
import { Badge, Button, EmptyState, Section, Table, Waiting } from '../../ui';

// Transport, Routes and stops: each route with its stops and times.
export default function Routes({ school, access }) {
  const maySetUp = access.can('transport.setup');
  const { setup, status, reload } = useTransport(school.id);
  const [open, setOpen] = useState(null); // { route }: the one to change, or null for a new one
  const add = maySetUp && <Button icon={Plus} variant="primary" onClick={() => setOpen({ route: null })}>Add a route</Button>;
  const change = (one) => maySetUp && <Button small icon={Pencil} onClick={() => setOpen({ route: one })}>Change<span className="sr-only"> {one.name}</span></Button>;
  const active = setup.routes.filter((one) => one.is_active);
  const stopped = setup.routes.filter((one) => !one.is_active);
  return (
    <div className="ui ui-page" data-department="transport">
      {status !== 'ready' && !setup.routes.length ? <Waiting label="Loading the routes" rows={6} failed={status === 'failed'} onRetry={reload}>The routes did not load.</Waiting> : !setup.routes.length ? (
        <EmptyState icon={Route} title="No routes yet" action={add}>A route is the road that a bus drives, with the stops where learners get on and off.</EmptyState>
      ) : (
        <>
          {add && <div className="ui-actions">{add}</div>}
          {active.map((one) => (
            <Section
              key={one.id} title={one.name} actions={change(one)}
              description={[one.buses.length ? `Driven by ${one.buses.join(' and ')}` : 'No bus drives it yet', count(one.stops.length, 'stop'), one.note].filter(Boolean).join('. ')}
            >
              {!one.stops.length ? <p>It has no stops yet.</p> : (
                <Table
                  label={`Stops of ${one.name}`} rows={one.stops}
                  columns={[
                    { key: 'name', label: 'Stop', render: (stop) => <><span className="ui-small" style={{ display: 'inline' }}>{stop.place}. </span>{stop.name}</> },
                    { key: 'morning', label: 'Morning', render: (stop) => clock(stop.morning) || <span className="ui-small">Not said</span> },
                    { key: 'afternoon', label: 'Afternoon', render: (stop) => clock(stop.afternoon) || <span className="ui-small">Not said</span> },
                    { key: 'on', label: 'Get on', align: 'right' },
                    { key: 'off', label: 'Get off', align: 'right' },
                    { key: 'where', label: 'Place on the map', isWide: true, render: (stop) => (placeInWords(stop) ? <a className="ui-link" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${stop.latitude},${stop.longitude}`}>See it<span className="sr-only"> on the map: {stop.name}</span></a> : <Badge>Not yet</Badge>) },
                  ]}
                />
              )}
            </Section>
          ))}
          {stopped.length > 0 && <Section title="No longer driven"><Table label="Routes that are no longer driven" rows={stopped} columns={[{ key: 'name', label: 'Route' }, { key: 'edit', label: <span className="sr-only">Change</span>, align: 'right', render: change }]} /></Section>}
        </>
      )}
      {open && <RouteWindow route={open.route} school={school} onClose={() => setOpen(null)} onSaved={reload} />}
    </div>
  );
}
