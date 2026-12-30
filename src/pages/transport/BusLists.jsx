import { useState } from 'react';
import { Bus, Printer, UserPlus } from 'lucide-react';
import '../../components/transport/transport.css';
import AddRiders from '../../components/transport/AddRiders';
import BusRiders from '../../components/transport/BusRiders';
import WayWindow from '../../components/transport/WayWindow';
import { count } from '../../lib/format';
import { printBusLists } from '../../lib/printTransport';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useLogo, useTransport } from '../../lib/useTransport';
import { useWanted } from '../../lib/useWanted';
import { PageLink } from '../../shell/Menus';
import { Button, EmptyState, Field, useToast, Waiting } from '../../ui';

// Transport, Bus lists: who is on each bus, stop by stop, and the lists to print for the week.
export default function BusLists({ school, access }) {
  const say = useToast();
  const mayEdit = access.can('transport.edit');
  const { setup, learners, status, reload } = useTransport(school.id, { withWays: true });
  const { logo, isReady } = useLogo(school.id);
  const [wanted] = useWanted('bus');
  const [chosen, setChosen] = useState(null);
  const [open, setOpen] = useState(null); // { learner } or { adding: true }
  const [busy, setBusy] = useState(false);
  const buses = setup.buses.filter((one) => one.is_active);
  const id = [chosen, wanted?.bus].find((one) => buses.some((bus) => bus.id === one)) || buses[0]?.id || null;
  const [bus, setBus] = useState(null);
  const askFor = (one) => get(supabase.rpc('get_transport_bus', { p_school_id: school.id, p_bus_id: one }));
  const load = useLoad(status === 'ready' || bus ? id : null, () => askFor(id), setBus);
  const refresh = async () => { await reload(); await load.reload(); };

  const print = async (ids) => {
    setBusy(true);
    try {
      const all = ids.length === 1 && bus?.id === ids[0] ? [bus] : await Promise.all(ids.map(askFor));
      if (!printBusLists({ school, logo, buses: all })) say('The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.', 'bad');
    } catch (error) {
      console.error('The lists did not load:', error);
      say('The lists did not load, so nothing was printed. Check your internet connection, then try again.', 'bad');
    }
    setBusy(false);
  };

  if (status !== 'ready' && !buses.length) return <div className="ui ui-page" data-department="transport"><Waiting label="Loading the buses" rows={6} failed={status === 'failed'} onRetry={reload}>The buses did not load.</Waiting></div>;
  if (!buses.length) {
    return (
      <div className="ui ui-page" data-department="transport">
        <EmptyState icon={Bus} title="No buses yet" action={access.can('transport.setup') && <PageLink page={access.find('transport-buses')} className="ui-button ui-button-primary">Add a bus</PageLink>}>Each bus has a list here of who gets on and off at every stop.</EmptyState>
      </div>
    );
  }
  const isThere = load.status === 'ready' && bus?.id === id;
  return (
    <div className="ui ui-page" data-department="transport">
      <div className="ui-filters">
        <Field as="select" label="Bus" value={id} onChange={(event) => setChosen(event.target.value)}>
          {buses.map((one) => <option key={one.id} value={one.id}>{one.name}, {count(one.learners, 'learner')}</option>)}
        </Field>
        {mayEdit && <Button icon={UserPlus} variant="primary" disabled={!isThere || status !== 'ready'} onClick={() => setOpen({ adding: true })}>Give learners a seat</Button>}
        <Button icon={Printer} busy={busy} disabled={!isThere || !isReady} onClick={() => print([id])}>Print this bus</Button>
        {buses.length > 1 && <Button icon={Printer} disabled={busy || status !== 'ready' || !isReady} onClick={() => print(buses.map((one) => one.id))}>Print every bus</Button>}
      </div>
      {!isThere ? <Waiting label="Loading the bus" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>This bus did not load.</Waiting> : <BusRiders bus={bus} onChange={mayEdit ? (one) => setOpen({ learner: learners.find((learner) => learner.id === one.id) }) : null} />}
      {open?.learner && <WayWindow key={open.learner.id} learner={open.learner} {...{ setup, school }} onClose={() => setOpen(null)} onSaved={refresh} />}
      {open?.adding && <AddRiders bus={setup.buses.find((one) => one.id === id)} {...{ learners, setup, school }} onClose={() => setOpen(null)} onSaved={refresh} />}
    </div>
  );
}
