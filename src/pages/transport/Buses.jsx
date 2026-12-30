import { useState } from 'react';
import { Bus, Pencil, Plus } from 'lucide-react';
import '../../components/transport/transport.css';
import BusWindow from '../../components/transport/BusWindow';
import { dayAfter, dayOf, longDate } from '../../lib/format';
import { isDue, seatsInWords } from '../../lib/transport';
import { useTransport } from '../../lib/useTransport';
import { PageLink } from '../../shell/Menus';
import { Button, EmptyState, IconButton, Section, Table, Waiting } from '../../ui';

// Transport, Buses: every bus with its route, seats, crew and papers.
export default function Buses({ school, access }) {
  const maySetUp = access.can('transport.setup');
  const { setup, status, reload } = useTransport(school.id);
  const [open, setOpen] = useState(null); // { bus }: the one to change, or null for a new one
  const [today, soon] = [dayOf(), dayAfter(dayOf(), 30)];
  const until = (day) => (!day ? <span className="ui-small">Not said</span> : isDue(day, soon) ? <span className="ui-warn">{longDate(day)}{day < today && ', has run out'}</span> : longDate(day));
  const columns = [
    { key: 'name', label: 'Bus', render: (one) => <><PageLink page={access.find('transport-lists')} open={{ bus: one.id }} className="ui-link">{one.name}</PageLink><span className="ui-small">{one.plate}</span></> },
    { key: 'route', label: 'Route', render: (one) => one.route || <span className="ui-warn">No route</span> },
    { key: 'crew', label: 'Crew', isWide: true, render: (one) => <>{one.driver?.name || <span className="ui-warn">No driver</span>}<span className="ui-small">{one.assistant ? `Assistant: ${one.assistant.name}` : 'No assistant'}</span></> },
    { key: 'seats', label: 'Seats', render: (one) => <>{one.seats}<span className="ui-small">{seatsInWords(one)}</span></> },
    { key: 'insurance', label: 'Insurance until', isWide: true, render: (one) => until(one.insurance_until) },
    { key: 'inspection', label: 'Inspection until', isWide: true, render: (one) => until(one.inspection_until) },
    ...(maySetUp ? [{ key: 'edit', label: <span className="sr-only">Change</span>, align: 'right', render: (one) => <IconButton icon={Pencil} label={`Change ${one.name}`} onClick={() => setOpen({ bus: one })} /> }] : []),
  ];
  const add = maySetUp && <Button icon={Plus} variant="primary" onClick={() => setOpen({ bus: null })}>Add a bus</Button>;
  const active = setup.buses.filter((one) => one.is_active);
  const stopped = setup.buses.filter((one) => !one.is_active);
  return (
    <div className="ui ui-page" data-department="transport">
      {status !== 'ready' && !setup.buses.length ? <Waiting label="Loading the buses" rows={5} failed={status === 'failed'} onRetry={reload}>The buses did not load.</Waiting> : !setup.buses.length ? (
        <EmptyState icon={Bus} title="No buses yet" action={add}>Add each school bus with its number plate and how many learners can sit in it.</EmptyState>
      ) : (
        <>
          <Section title="Buses" actions={add}>{active.length ? <Table label="Buses" rows={active} columns={columns} /> : <p>No bus is in use now.</p>}</Section>
          {stopped.length > 0 && <Section title="No longer used"><Table label="Buses that are no longer used" rows={stopped} columns={columns.filter((one) => ['name', 'edit'].includes(one.key))} /></Section>}
        </>
      )}
      {open && <BusWindow bus={open.bus} {...{ setup, school }} onClose={() => setOpen(null)} onSaved={reload} />}
    </div>
  );
}
