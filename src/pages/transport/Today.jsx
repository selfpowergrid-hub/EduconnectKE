import { useEffect, useState } from 'react';
import { Bus, CalendarX, RefreshCw } from 'lucide-react';
import '../../components/transport/transport.css';
import AbsenceWindow from '../../components/transport/AbsenceWindow';
import Alerts from '../../components/transport/Alerts';
import TripWindow from '../../components/transport/TripWindow';
import { count, dayAfter, dayOf, longDate } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { classOf, halfInWords, HALVES, TRIP_STATES } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Field, IconButton, Notice, Section, Table, useAsk, useToast, Waiting } from '../../ui';

const EVERY = 30_000; // while the page is looked at

// Transport, Today's trips: where every bus is with its morning and its afternoon, what someone
// has to look at, and who does not come. The bus app sends it all.
export default function Today({ school, access }) {
  const say = useToast();
  const ask = useAsk();
  const today = dayOf();
  const mayEdit = access.can('transport.edit');
  const [day, setDay] = useState(today);
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null); // { trip: id } or { absence: true }
  const load = useLoad(day ? `${school.id} ${day}` : null, () => get(supabase.rpc('get_transport_day', { p_school_id: school.id, p_day: day })), setData);
  const { reload } = load;
  useEffect(() => {
    if (day !== today) return undefined;
    const timer = setInterval(() => { if (!document.hidden) reload(); }, EVERY);
    return () => clearInterval(timer);
  }, [day, today, reload]);

  const isThere = data?.day === day;
  const remove = async (one) => {
    if (!await ask({ title: `Does ${one.name} come after all?`, action: 'Take it off', body: `The crew of ${one.bus || 'the bus'} then waits for them again on ${longDate(day)}.` })) return;
    try {
      await get(supabase.rpc('remove_transport_absence', { p_school_id: school.id, p_id: one.id }));
      await reload();
      say(`${one.name} is expected again.`);
    } catch (error) { say(saveProblem(error), 'bad'); }
  };
  const half = (bus, when) => {
    const one = bus[when];
    const state = TRIP_STATES[one.state];
    return (
      <div className="tr-half">
        {one.state === 'none' ? <Badge>{day < today ? 'No trip' : 'Not started'}</Badge> : <Badge tone={state.tone}>{state.label}</Badge>}
        <span className="ui-small">{halfInWords(one)}</span>
        {one.trip_id && <button type="button" className="ui-link" aria-label={`Who was on ${bus.name} in the ${when}`} onClick={() => setOpen({ trip: one.trip_id })}>See who</button>}
      </div>
    );
  };

  return (
    <div className="ui ui-page" data-department="transport">
      <div className="ui-filters">
        <Field label="Day" type="date" value={day} max={dayAfter(today, 60)} onChange={(event) => setDay(event.target.value)} />
        {day !== today && <Button onClick={() => setDay(today)}>Today</Button>}
        <Button icon={RefreshCw} busy={isThere && load.status === 'loading'} disabled={!isThere} onClick={reload}>Look again</Button>
        {mayEdit && <Button icon={CalendarX} variant="primary" onClick={() => setOpen({ absence: true })}>Report an absence</Button>}
      </div>
      {!isThere ? (day ? <Waiting label="Loading the trips" rows={6} failed={load.status === 'failed'} onRetry={reload}>The trips did not load.</Waiting> : <p>Choose a day.</p>) : (
        <>
          {load.status === 'failed' && <Notice tone="warn" action={<Button small onClick={reload}>Try again</Button>}>What you see may be old: there is no connection now.</Notice>}
          <Alerts alerts={data.alerts} {...{ school, mayEdit }} onChange={reload} onTrip={(trip) => setOpen({ trip })} />
          {!data.is_school_day && <Notice>{day === today ? 'Today' : longDate(day)} is not a school day{data.has_terms ? '' : ', as far as is known'}. The buses can still make a trip.</Notice>}
          <Section title="Buses" description={day === today ? 'It looks again every half a minute.' : undefined}>
            {!data.buses.length ? (
              <EmptyState icon={Bus} title="No buses yet" action={access.can('transport.setup') && <PageLink page={access.find('transport-buses')} className="ui-button ui-button-primary">Add a bus</PageLink>}>Each trip of a bus shows here as soon as its crew starts it.</EmptyState>
            ) : (
              <Table
                label="Trips of the buses" rows={data.buses}
                columns={[
                  { key: 'name', label: 'Bus', render: (one) => <>{one.name}<span className="ui-small">{one.plate}</span>{!one.has_route && <span className="ui-small ui-warn">No route</span>}</> },
                  ...Object.entries(HALVES).map(([key, label]) => ({ key, label, render: (one) => half(one, key) })),
                ]}
              />
            )}
          </Section>
          <Section title={data.absences.length ? `${count(data.absences.length, 'learner does', 'learners do')} not come` : 'Everyone is expected'} description={data.absences.length ? 'The crew of the bus sees this too, and does not wait for them.' : 'Nobody has said that a learner stays away.'}>
            {data.absences.length > 0 && (
              <Table
                label="Learners who do not come" rows={data.absences}
                columns={[
                  { key: 'name', label: 'Learner', render: (one) => <>{one.name}<span className="ui-small">{[one.adm_no, classOf(one)].filter(Boolean).join(', ')}</span></> },
                  { key: 'when', label: 'When', render: (one) => (one.morning && one.afternoon ? 'All day' : one.morning ? 'Morning only' : 'Afternoon only') },
                  { key: 'bus', label: 'Bus', isWide: true, render: (one) => one.bus || 'None' },
                  { key: 'reason', label: 'Why', isWide: true, render: (one) => <>{one.reason || ''}{one.told_by && <span className="ui-small">From the parent portal: {one.told_by}</span>}</> },
                  ...(mayEdit && day >= today ? [{ key: 'off', label: '', align: 'right', render: (one) => <IconButton icon={CalendarX} label={`${one.name} comes after all`} onClick={() => remove(one)} /> }] : []),
                ]}
              />
            )}
          </Section>
        </>
      )}
      {open?.trip && <TripWindow id={open.trip} {...{ school, access }} onClose={() => setOpen(null)} />}
      {open?.absence && <AbsenceWindow {...{ school }} day={day >= today ? day : today} onClose={() => setOpen(null)} onSaved={reload} />}
    </div>
  );
}
