import { useEffect, useMemo, useState } from 'react';
import { Bus, ChevronRight, MapPinOff } from 'lucide-react';
import '../../components/transport/transport.css';
import Alerts from '../../components/transport/Alerts';
import BusMap from '../../components/transport/BusMap';
import BusNow from '../../components/transport/BusNow';
import TripWindow from '../../components/transport/TripWindow';
import { isPlaced } from '../../lib/busMap';
import { count } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { busNow } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { useWanted } from '../../lib/useWanted';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Notice, Waiting } from '../../ui';

const EVERY = 10_000; // as often as the phones say where they are

// Transport, Live map: where every bus is, how it is doing, and who is on it.
export default function LiveMap({ school, access }) {
  const mayEdit = access.can('transport.edit');
  const [data, setData] = useState(null); // with skew: how far the clock of this device is off
  const [turn, setTurn] = useState(0);
  const [wanted, opened] = useWanted('bus');
  const [picked, setPicked] = useState(null);
  const [stops, setStops] = useState(null); // of the trip that is looked at
  const [trip, setTrip] = useState(null); // in a window
  const [, setTick] = useState(0);
  const load = useLoad(school.id, () => get(supabase.rpc('get_transport_live', { p_school_id: school.id })), (figures) => { setData({ ...figures, skew: Date.parse(figures.now) - Date.now() }); setTurn((n) => n + 1); });
  const { reload } = load;
  useEffect(() => {
    // Also when nothing arrives: then the page has to say how long a bus was silent.
    const timer = setInterval(() => { if (!document.hidden) { setTick((n) => n + 1); reload(); } }, EVERY);
    const back = () => { if (!document.hidden) reload(); };
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', back); };
  }, [reload]);

  const chosen = data?.buses.find((one) => one.id === (wanted?.bus || picked)) || null;
  const pick = (id) => { opened(); setPicked(id); };
  const own = stops && stops.id === chosen?.trip?.id ? stops.stops : null;
  const routes = useMemo(() => {
    const next = own?.find((one) => !one.arrived_at)?.id;
    return (data?.routes || []).map((route) => (own && route.id === chosen.route_id
      ? { ...route, stops: route.stops.map((stop) => ({ ...stop, state: own.find((one) => one.id === stop.id)?.arrived_at ? 'done' : chosen.trip.state === 'active' && stop.id === next ? 'next' : null })) } : route));
  }, [data, own, chosen]);
  if (!data) return <div className="ui ui-page" data-department="transport"><Waiting label="Loading the map" rows={8} failed={load.status === 'failed'} onRetry={reload}>The map did not load.</Waiting></div>;

  // eslint-disable-next-line react-hooks/purity -- the page is drawn again every ten seconds, for this
  const now = Date.now() + data.skew;
  const buses = data.buses.map((one) => ({ ...one, how: busNow(one, data.alerts, now) }));
  if (!buses.length) {
    return (
      <div className="ui ui-page" data-department="transport">
        <EmptyState icon={Bus} title="No buses yet" action={access.can('transport.setup') && <PageLink page={access.find('transport-buses')} className="ui-button ui-button-primary">Add a bus</PageLink>}>Each bus shows here on the map as soon as its crew starts a trip.</EmptyState>
      </div>
    );
  }
  const onMap = buses.filter((one) => one.place).map((one) => ({ id: one.id, name: one.name, ...one.place, tone: one.how.tone, words: one.how.words, count: one.trip.on_board, isOn: one.trip.state === 'active' }));
  const going = buses.filter((one) => one.trip?.state === 'active').length;
  const red = data.alerts.filter((one) => one.is_urgent);
  const other = data.alerts.length - red.length;
  const lost = [...(isPlaced(data.school) ? [] : ['the school']), ...data.routes.filter((route) => !route.stops.every(isPlaced)).map((route) => route.name)];
  const setUp = access.can('transport.setup') && access.find(isPlaced(data.school) ? 'transport-routes' : 'transport-settings');
  const hasMap = onMap.length > 0 || isPlaced(data.school) || data.routes.some((route) => route.stops.some(isPlaced));
  return (
    <div className="ui ui-page tr-live-page" data-department="transport">
      {load.status === 'failed' && <Notice tone="warn" action={<Button small onClick={reload}>Try again</Button>}>What you see may be old: there is no connection now.</Notice>}
      {red.length > 0 && <Alerts alerts={red} {...{ school, mayEdit }} onChange={reload} onTrip={setTrip} />}
      <div className="tr-live" style={{ '--tr-above': `${red.length ? 214 + 57 * Math.min(red.length, 3) : 184}px` }}>
        {hasMap ? (
          <BusMap
            label={`Map of ${count(onMap.length, 'bus', 'buses')}`} school={data.school} routes={routes} buses={onMap} onPick={pick}
            focus={chosen ? { bus: chosen.id, route: chosen.route_id } : null} glide={EVERY}
          >
            {!onMap.length && <p className="tr-map-say">No bus is on the road. A bus shows here once its crew starts a trip.</p>}
            {chosen && !chosen.place && <p className="tr-map-say">Nobody knows where {chosen.name} is.</p>}
          </BusMap>
        ) : (
          <EmptyState icon={MapPinOff} title="Nothing is on the map yet" action={setUp && <PageLink page={setUp} className="ui-button ui-button-primary">Say where they are</PageLink>}>Say where the school and the stops are. The buses then show here.</EmptyState>
        )}
        <div className="tr-side">
          {chosen ? (
            <BusNow key={chosen.id} bus={chosen} how={buses.find((one) => one.id === chosen.id).how} {...{ now, turn, school, mayEdit }} onBack={() => { pick(null); setStops(null); }} onChange={reload} onStops={setStops} />
          ) : (
            <>
              <h2>{going ? `${count(going, 'bus', 'buses')} on the road` : 'No bus is on the road'}</h2>
              <ul className="tr-buses">
                {buses.map((one) => (
                  <li key={one.id}>
                    <button type="button" onClick={() => pick(one.id)}>
                      <span><strong>{one.name}</strong><small>{one.trip?.state === 'active' ? [one.trip.next && `Next: ${one.trip.next}`, `${one.trip.on_board} on the bus`].filter(Boolean).join(', ') : one.plate}</small></span>
                      <Badge tone={one.how.tone}>{one.how.words}</Badge>
                      <ChevronRight size={18} />
                    </button>
                  </li>
                ))}
              </ul>
              {other > 0 && <p className="ui-small"><PageLink page={access.find('transport-warnings')} className="ui-link">{count(other, 'more warning')}</PageLink> to look at.</p>}
              {lost.length > 0 && hasMap && <p className="ui-small">Not on the map yet: {lost.join(', ')}. Without that, nobody is warned when a bus leaves its route. {setUp && <PageLink page={setUp} className="ui-link">Say where they are</PageLink>}</p>}
            </>
          )}
        </div>
      </div>
      {trip && <TripWindow id={trip} {...{ school, access }} onClose={() => setTrip(null)} />}
    </div>
  );
}
