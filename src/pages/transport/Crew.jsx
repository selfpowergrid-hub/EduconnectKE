import { useState } from 'react';
import { IdCard, Pencil, Plus, Smartphone } from 'lucide-react';
import '../../components/transport/transport.css';
import BusAppWindow from '../../components/transport/BusAppWindow';
import CrewWindow from '../../components/transport/CrewWindow';
import { dayAfter, dayOf, inWords, longDate } from '../../lib/format';
import { isDue, JOBS } from '../../lib/transport';
import { useTransport } from '../../lib/useTransport';
import { Button, EmptyState, IconButton, Notice, Section, Table, Waiting } from '../../ui';

// Transport, Crew: who drives which bus, and who looks after the learners on it.
export default function Crew({ school, access }) {
  const maySetUp = access.can('transport.setup');
  const { setup, status, reload } = useTransport(school.id);
  const [open, setOpen] = useState(null); // { member }: the one to change, or null for a new one
  const [isAppOpen, setIsAppOpen] = useState(false);
  const { crew } = setup;
  const [today, soon] = [dayOf(), dayAfter(dayOf(), 30)];
  const until = (number, day) => (!number && !day ? <span className="ui-small">Not said</span> : <>{number || 'No number'}{day && <span className={`ui-small${isDue(day, soon) ? ' ui-warn' : ''}`}>{day < today ? 'Ran out on' : 'Until'} {longDate(day)}</span>}</>);
  const locked = crew.filter((one) => one.bus_id && !one.can_open);
  const add = maySetUp && <Button icon={Plus} variant="primary" onClick={() => setOpen({ member: null })}>Add to the crew</Button>;
  return (
    <div className="ui ui-page" data-department="transport">
      {status !== 'ready' && !crew.length ? <Waiting label="Loading the crew" rows={5} failed={status === 'failed'} onRetry={reload}>The crew did not load.</Waiting> : !crew.length ? (
        <EmptyState icon={IdCard} title="No crew yet" action={add}>The crew are people on your staff list: the drivers, and the assistants who look after the learners on the bus.</EmptyState>
      ) : (
        <Section title="Crew" actions={<>{add}<Button icon={Smartphone} onClick={() => setIsAppOpen(true)}>The bus app</Button></>}>
          {locked.length > 0 && maySetUp && <Notice>{inWords(locked.map((one) => one.name))} cannot open {locked.length === 1 ? 'their bus' : 'their buses'} in the app yet. For that they need a sign-in with the role “Driver” or “Bus assistant”, from Settings, Users and access.</Notice>}
          <Table
            label="Crew" rows={crew} rowKey={(one) => one.staff_id}
            columns={[
              { key: 'name', label: 'Name', render: (one) => <>{one.name}<span className="ui-small">{JOBS[one.job]}</span></> },
              { key: 'bus', label: 'Bus', render: (one) => one.bus || <span className="ui-warn">No bus</span> },
              { key: 'phone', label: 'Phone', isWide: true, render: (one) => (one.phone ? <a className="ui-link ui-nowrap" href={`tel:${one.phone.replace(/\s/g, '')}`}>{one.phone}</a> : '') },
              { key: 'licence', label: 'Driving licence', isWide: true, render: (one) => (one.job === 'driver' ? until(one.licence_no, one.licence_until) : '') },
              { key: 'badge', label: 'PSV badge', isWide: true, render: (one) => until(one.badge_no, one.badge_until) },
              ...(maySetUp ? [{ key: 'edit', label: <span className="sr-only">Change</span>, align: 'right', render: (one) => <IconButton icon={Pencil} label={`Change ${one.name}`} onClick={() => setOpen({ member: one })} /> }] : []),
            ]}
          />
        </Section>
      )}
      {isAppOpen && <BusAppWindow onClose={() => setIsAppOpen(false)} />}
      {open && <CrewWindow member={open.member} {...{ setup, school }} onClose={() => setOpen(null)} onSaved={reload} />}
    </div>
  );
}
