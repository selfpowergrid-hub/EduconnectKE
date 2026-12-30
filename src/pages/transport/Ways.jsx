import { useState } from 'react';
import { FileUp, Pencil, UsersRound } from 'lucide-react';
import '../../components/transport/transport.css';
import Listing from '../../components/common/Listing';
import SheetButtons from '../../components/common/SheetButtons';
import ClassWays from '../../components/transport/ClassWays';
import ImportWays from '../../components/transport/ImportWays';
import WayWindow from '../../components/transport/WayWindow';
import { count } from '../../lib/format';
import { printWays } from '../../lib/printTransport';
import { byClass } from '../../lib/schoolLevels';
import { classOf, hasNoSeat, hasNoStop, isKnown, takesBus, wayInWords, WAYS } from '../../lib/transport';
import { useLogo, useTransport } from '../../lib/useTransport';
import { isUnsaved } from '../../lib/useUnsaved';
import { useWanted } from '../../lib/useWanted';
import { Badge, Button, IconButton, Tabs, useAsk, Waiting } from '../../ui';

const TABS = [{ id: 'all', label: 'Everyone' }, { id: 'classes', label: 'By class' }];

// Transport, Ways to school: how every day scholar comes and goes.
export default function Ways({ school, access }) {
  const mayEdit = access.can('transport.edit');
  const { setup, learners, status, reload } = useTransport(school.id, { withWays: true });
  const { logo, isReady } = useLogo(school.id);
  const ask = useAsk();
  const [wanted, opened] = useWanted('show', 'tab', 'learner');
  const [tab, setTab] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [importing, setImporting] = useState(false);
  const now = (mayEdit && (tab || wanted?.tab)) || 'all';
  const bus = new Map(setup.buses.map((one) => [one.id, one.name]));
  const stop = new Map(setup.routes.flatMap((one) => one.stops).map((one) => [one.id, one.name]));
  const rows = learners.map((one) => ({ ...one, bus: bus.get(one.bus_id), on_stop: stop.get(one.on_stop_id), off_stop: stop.get(one.off_stop_id) }));
  const open = chosen || (wanted?.learner && status === 'ready' ? learners.find((one) => one.id === wanted.learner) : null);
  const close = () => { setChosen(null); if (wanted?.learner) opened(); };
  const turn = async (next) => { if (!isUnsaved() || await ask({ title: 'Leave without saving?', action: 'Leave', danger: true, body: 'What you changed here is not saved yet, and will be lost.' })) setTab(next); };
  const waiting = status !== 'ready' && !learners.length && <Waiting label="Loading the learners" rows={8} failed={status === 'failed'} onRetry={reload}>The learners did not load.</Waiting>;

  const filter = {
    label: 'Show', start: wanted?.show || 'all',
    options: {
      all: { name: 'All day scholars' },
      unknown: { name: 'Not known yet', test: (one) => !isKnown(one), none: 'It is known of every day scholar how they come and go.' },
      waiting: { name: 'Waiting for a seat', test: hasNoSeat, none: 'Everyone who takes the bus has a seat.' },
      stopless: { name: 'Without a stop', test: hasNoStop, none: 'Everyone on a bus has a stop.' },
      ...Object.fromEntries(Object.entries(WAYS).map(([key, name]) => [key, { name, test: (one) => one.come_by === key || one.go_by === key, none: `Nobody comes or goes like this: ${name.toLowerCase()}.` }])),
      classes: { name: 'In order of class', sort: byClass },
    },
  };
  const sheet = (found) => () => ({
    name: 'Ways to school', headings: ['Adm. no.', 'Name', 'Class', 'Comes by', 'Goes home by', 'Bus', 'Gets on at', 'Gets off at', 'May be collected by', 'Their phone', 'Note'],
    rows: found.map((one) => [one.adm_no, one.name, classOf(one), WAYS[one.come_by] || '', WAYS[one.go_by] || '', one.bus || '', one.on_stop || '', one.off_stop || '', one.collect_by || '', one.collect_phone || '', one.note || '']),
    onPrint: () => printWays({ school, logo, rows: found, about: `${count(found.length, 'day scholar')}${found.length < rows.length ? ` of ${rows.length}` : ''}.` }),
  });
  const list = (
    <Listing
      key={wanted?.show || 'all'} title="Day scholars" rows={rows} textOf={(one) => `${one.name} ${one.adm_no} ${classOf(one)} ${one.bus || ''} ${one.on_stop || ''} ${one.off_stop || ''}`} placeholder="Name, number, class, bus or stop" filter={filter}
      instead={waiting} describe={(found) => count(found.length, 'learner')}
      actions={(found) => <>{mayEdit && <Button icon={FileUp} disabled={status !== 'ready'} onClick={() => setImporting(true)}>From Excel</Button>}<SheetButtons school={school} disabled={status !== 'ready' || !isReady || !found.length} sheet={sheet(found)} /></>}
      empty={{ icon: UsersRound, title: 'There are no day scholars', text: 'Every learner on the register is a boarder.' }}
      columns={[
        { key: 'name', label: 'Name', render: (one) => <>{mayEdit ? <button type="button" className="ui-link" onClick={() => setChosen(one)}>{one.name}</button> : one.name}<span className="ui-small">{one.adm_no}, {classOf(one)}</span></> },
        { key: 'way', label: 'How they come and go', render: (one) => <>{wayInWords(one) || <Badge tone="warn">Not known</Badge>}{one.collect_by && <span className="ui-small">Collected by {one.collect_by}{one.collect_phone && `, ${one.collect_phone}`}</span>}{one.note && <span className="ui-small">{one.note}</span>}</> },
        { key: 'bus', label: 'Bus and stop', isWide: true, render: (one) => (!takesBus(one) ? '' : !one.bus ? <Badge tone="warn">No seat yet</Badge> : <>{one.bus}<span className={`ui-small${hasNoStop(one) ? ' ui-warn' : ''}`}>{hasNoStop(one) ? 'No stop yet' : [...new Set([one.on_stop, one.off_stop].filter(Boolean))].join(', home to ')}</span></>) },
        ...(mayEdit ? [{ key: 'edit', label: <span className="sr-only">Change</span>, align: 'right', render: (one) => <IconButton icon={Pencil} label={`Change ${one.name}`} onClick={() => setChosen(one)} /> }] : []),
      ]}
    />
  );
  return (
    <div className="ui ui-page" data-department="transport">
      {!mayEdit ? list : (
        <Tabs label="Ways to school" tabs={TABS} value={now} onChange={turn}>
          {now === 'all' ? list : waiting || <ClassWays {...{ learners, setup, school }} onOpen={setChosen} onSaved={reload} />}
        </Tabs>
      )}
      {open && mayEdit && <WayWindow key={open.id} learner={open} {...{ setup, school }} onClose={close} onSaved={reload} />}
      {importing && <ImportWays {...{ learners, setup, school }} onClose={() => setImporting(false)} onSaved={reload} />}
    </div>
  );
}
