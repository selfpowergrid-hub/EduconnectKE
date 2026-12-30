import { useState } from 'react';
import { Bus, CircleHelp, Footprints, MapPinOff, UsersRound } from 'lucide-react';
import '../../components/transport/transport.css';
import BusRiders from '../../components/transport/BusRiders';
import { Bars } from '../../components/Bars';
import { count, dayOf, longDate } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { classOf, PAPERS, seatsInWords, taken, untilInWords, WAYS } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { bookingTime } from '../../lib/vehicles';
import { PageLink } from '../../shell/Menus';
import { EmptyState, Notice, Section, StatTile, Table, Waiting } from '../../ui';

// Transport, Overview: how the day scholars come and go, and the buses. The crew of a bus gets their
// own bus here, and nothing else of Transport.
export default function Transport({ school, access }) {
  return access.can('transport.see') ? <Office {...{ school, access }} /> : <OwnBus school={school} />;
}

function OwnBus({ school }) {
  const [bus, setBus] = useState(null);
  const load = useLoad(school.id, () => get(supabase.rpc('get_transport_bus', { p_school_id: school.id, p_bus_id: null })), setBus);
  return (
    <div className="ui ui-page" data-department="transport">
      {load.status !== 'ready' ? <Waiting label="Loading your bus" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>Your bus did not load.</Waiting>
        : bus ? <BusRiders bus={bus} /> : <EmptyState icon={Bus} title="You have no bus yet">Ask the transport manager to put you on your bus. Its stops and learners then show here.</EmptyState>}
    </div>
  );
}

function Office({ school, access }) {
  const [figures, setFigures] = useState(null);
  const [vehicles, setVehicles] = useState({ next: [] });
  const load = useLoad(school.id, () => get(supabase.rpc('get_transport_overview', { p_school_id: school.id })), setFigures);
  useLoad(school.id, () => get(supabase.rpc('get_transport_vehicle_figures', { p_school_id: school.id })), setVehicles);
  if (load.status !== 'ready') return <div className="ui ui-page" data-department="transport"><Waiting label="Loading the figures" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The figures did not load.</Waiting></div>;
  const page = (id) => access.find(id);
  const today = dayOf();
  const { day_scholars: many, unknown, on_bus: seated, no_seat: waiting, no_stop: without, come, go, buses, ended, papers } = figures;
  const ways = Object.entries(WAYS).filter(([key]) => come[key] || go[key]);
  if (!many) {
    return <div className="ui ui-page" data-department="transport"><EmptyState icon={UsersRound} title="There are no day scholars">Every learner on the register is a boarder. Day scholars show here as soon as there are any.</EmptyState></div>;
  }
  return (
    <div className="ui ui-page" data-department="transport">
      <div className="ui-tiles">
        <StatTile as={PageLink} page={page('transport-ways')} icon={UsersRound} label="Day scholars" value={many} note="go home every day" />
        <StatTile as={PageLink} page={page('transport-lists')} icon={Bus} label="On a school bus" value={seated} note={count(buses.length, 'bus', 'buses')} />
        <StatTile as={PageLink} page={page('transport-ways')} open={{ show: 'unknown' }} icon={CircleHelp} label="Not known" value={unknown} note={unknown ? 'how they come or go' : 'all are written down'} />
        <StatTile as={PageLink} page={page('transport-ways')} open={{ show: waiting || !without ? 'waiting' : 'stopless' }} icon={MapPinOff} label="Without a seat or stop" value={waiting + without} note={waiting + without ? `${waiting} seat, ${without} stop` : 'everyone has theirs'} />
      </div>
      {/* Who can renew them has it above, under what needs them today. */}
      {papers.length > 0 && !access.can('transport.setup') && (
        <Notice tone={papers.some((one) => one.until < today) ? 'bad' : 'warn'}>
          {papers.slice(0, 4).map((one) => `${PAPERS[one.kind]} of ${one.whose} ${untilInWords(one.until, today)}`).join('. ')}.{papers.length > 4 && ` And ${papers.length - 4} more.`}
        </Notice>
      )}
      {ended.length > 0 && (
        <Notice>
          {count(ended.length, 'seat')} became free by {ended.length === 1 ? 'itself' : 'themselves'}: {ended.slice(0, 5).map((one) => `${one.name}, ${classOf(one)}, ${one.why === 'boards' ? 'is a boarder now' : 'left the school'} (${one.bus}, ${longDate(one.day)})`).join('; ')}.{ended.length > 5 && ` And ${ended.length - 5} more.`}
        </Notice>
      )}
      {ways.length > 0 ? (
        <Section title="How they come to school" description="In the morning, of all day scholars.">
          <Bars label="How they come to school" most={many} rows={[...ways.filter(([key]) => come[key]).sort((a, b) => come[b[0]] - come[a[0]]).map(([key, name]) => ({ key, label: name, value: come[key], text: String(come[key]) }))]} />
        </Section>
      ) : (
        <EmptyState icon={Footprints} title="Nobody’s way to school is written down yet" action={page('transport-ways') && access.can('transport.edit') && <PageLink page={page('transport-ways')} open={{ tab: 'classes' }} className="ui-button ui-button-primary">Start with a class</PageLink>}>
          For each day scholar, say how they come and how they go home. A whole class fits on one page.
        </EmptyState>
      )}
      {vehicles.next.length > 0 && (
        <Section title="Matches and outings this week" actions={<PageLink page={page('transport-bookings')} className="ui-link">All bookings</PageLink>}>
          <Table
            label="Matches and outings this week" rows={vehicles.next} most={4}
            columns={[
              { key: 'what', label: 'What for', render: (one) => <>{one.what}{one.place && <span className="ui-small">{one.place}</span>}</> },
              { key: 'when', label: 'When', render: bookingTime },
              { key: 'bus', label: 'Bus', render: (one) => <>{one.bus}<span className="ui-small">{one.driver || <span className="ui-warn">No driver yet</span>}</span></> },
            ]}
          />
        </Section>
      )}
      <Section title="Buses">
        {!buses.length ? <p>No bus yet. {access.can('transport.setup') && <PageLink page={page('transport-buses')} className="ui-link">Add the first one</PageLink>}</p> : (
          <Table
            label="Buses" rows={buses}
            columns={[
              { key: 'name', label: 'Bus', render: (one) => <><PageLink page={page('transport-lists')} open={{ bus: one.id }} className="ui-link">{one.name}</PageLink><span className="ui-small">{one.plate}</span></> },
              { key: 'route', label: 'Route', isWide: true, render: (one) => one.route || <span className="ui-warn">No route</span> },
              { key: 'crew', label: 'Crew', isWide: true, render: (one) => <>{one.driver?.name || <span className="ui-warn">No driver</span>}<span className="ui-small">{one.assistant ? `Assistant: ${one.assistant.name}` : 'No assistant'}</span></> },
              { key: 'morning', label: 'Morning', align: 'right' },
              { key: 'afternoon', label: 'Afternoon', align: 'right' },
              { key: 'seats', label: 'Seats', render: (one) => <><span className="ui-nowrap">{one.seats}, {seatsInWords(one)}</span><span className="tr-seats" aria-hidden="true"><i className={taken(one) >= one.seats ? 'is-full' : undefined} style={{ width: `${Math.min(100, (taken(one) / one.seats) * 100)}%` }} /></span></> },
            ]}
          />
        )}
      </Section>
    </div>
  );
}
