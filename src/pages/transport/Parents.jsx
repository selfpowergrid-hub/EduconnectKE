import { useState } from 'react';
import { KeyRound, MessageSquarePlus, Printer, Trash2 } from 'lucide-react';
import '../../components/transport/transport.css';
import NoticeWindow from '../../components/transport/NoticeWindow';
import { count, longDate } from '../../lib/format';
import { printBusCodes } from '../../lib/printTransport';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { classOf, codeInWords } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { useLogo } from '../../lib/useTransport';
import { linkForParents } from '../../signin/device';
import { Button, EmptyState, Field, IconButton, Notice, Section, Table, useAsk, useToast, Waiting } from '../../ui';

const FILTERS = { all: 'Everyone', none: 'No code yet', unused: 'Not used yet', used: 'In use' };
const isOf = { all: () => true, none: (one) => !one.code, unused: (one) => one.code && !one.used_at, used: (one) => !!one.used_at };

// Transport, Parents: whether parents see the bus in the parent portal, what the office writes to
// them, and the bus codes that let them in.
export default function Parents({ school, access }) {
  const [data, setData] = useState(null);
  const load = useLoad(school.id, () => get(supabase.rpc('get_transport_parents', { p_school_id: school.id })), setData);
  if (!data) return <div className="ui ui-page" data-department="transport"><Waiting label="Loading the parents’ page" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>This page did not load.</Waiting></div>;
  const rest = { school, data, reload: load.reload };
  return (
    <div className="ui ui-page" data-department="transport">
      <ForParents {...rest} mayChange={access.can('transport.setup')} />
      {data.for_parents && <Messages {...rest} />}
      <Codes {...rest} />
    </div>
  );
}

function ForParents({ school, data: { for_parents: isOn, learners }, mayChange, reload }) {
  const say = useToast();
  const ask = useAsk();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const flip = async () => {
    if (!isOn && !await ask({ title: 'Show the bus to parents?', action: 'Show it', body: 'Only parents with a bus code see it. Try it first with the families of one bus: give only them their codes. You can stop it at any time.' })) return;
    if (isOn && !await ask({ title: 'Stop showing the bus to parents?', action: 'Stop showing it', body: `Then no parent sees the bus or can report an absence there. The ${count(learners.filter((one) => one.code).length, 'code')} stay, and work again when you show it again.` })) return;
    setBusy(true);
    setProblem('');
    try {
      await get(supabase.rpc('save_transport_for_parents', { p_school_id: school.id, p_on: !isOn }));
      await reload();
      say(isOn ? 'Parents no longer see the bus.' : 'Parents with a bus code see the bus now.');
    } catch (error) { setProblem(saveProblem(error)); }
    setBusy(false);
  };
  return (
    <Section
      title="Parent portal" description={isOn ? 'Parents with a bus code see the bus of their own child.' : 'Parents do not see the bus.'}
      actions={mayChange && <Button variant={isOn ? 'secondary' : 'primary'} busy={busy} onClick={flip}>{isOn ? 'Stop showing it' : 'Show the bus to parents'}</Button>}
    >
      <div className="tr-words">
        <p><strong>They see</strong> the bus on the map while their own child waits for it or is on it, when the child got on and off, their own stop, and the name and phone number of the bus assistant. They can say that their child does not come.</p>
        <p><strong>They never see</strong> other children, the stops of others, or the route.</p>
        {!isOn && !mayChange && <p>Someone who sets up Transport can switch it on.</p>}
        {problem && <Notice tone="bad">{problem}</Notice>}
      </div>
    </Section>
  );
}

function Messages({ school, data: { notices, buses }, reload }) {
  const say = useToast();
  const ask = useAsk();
  const [isOpen, setIsOpen] = useState(false);
  const remove = async (one) => {
    if (!await ask({ title: 'Take this message away?', action: 'Take it away', body: one.words })) return;
    try { await get(supabase.rpc('remove_transport_notice', { p_school_id: school.id, p_id: one.id })); await reload(); say('Parents no longer see it.'); } catch (error) { say(saveProblem(error), 'bad'); }
  };
  return (
    <Section title="Messages to parents" description="They read it when they open the page of the bus. It is not sent by SMS." actions={<Button icon={MessageSquarePlus} onClick={() => setIsOpen(true)}>Write to parents</Button>}>
      {!notices.length ? <p>Nothing now.</p> : (
        <Table
          label="Messages to parents" rows={notices}
          columns={[
            { key: 'words', label: 'Message', render: (one) => <>{one.words}<span className="ui-small">{[one.by, longDate(one.created_at)].filter(Boolean).join(', ')}</span></> },
            { key: 'bus', label: 'For', render: (one) => <span className="tr-nowrap">{one.bus || 'Every bus'}</span> },
            { key: 'until_day', label: 'Until', isWide: true, render: (one) => longDate(one.until_day) },
            { key: 'off', label: '', align: 'right', render: (one) => <IconButton icon={Trash2} label={`Take away: ${one.words}`} onClick={() => remove(one)} /> },
          ]}
        />
      )}
      {isOpen && <NoticeWindow {...{ school, buses }} onClose={() => setIsOpen(false)} onSaved={reload} />}
    </Section>
  );
}

function Codes({ school, data: { learners, buses }, reload }) {
  const say = useToast();
  const ask = useAsk();
  const { logo, isReady } = useLogo(school.id);
  const [bus, setBus] = useState('');
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState('');
  const nameOf = (id) => buses.find((one) => one.id === id)?.name || '';
  const ofBus = learners.filter((one) => !bus || one.bus_id === bus);
  const shown = ofBus.filter(isOf[filter]);
  const missing = ofBus.filter((one) => !one.code);
  const noPhone = ofBus.filter((one) => !one.has_phone);

  const make = async (ids, again) => {
    setBusy(again ? ids[0] : 'make');
    try {
      const n = await get(supabase.rpc('make_transport_codes', { p_school_id: school.id, p_student_ids: ids, p_again: again }));
      await reload();
      say(again ? 'There is a new code. Print it for the family.' : `${count(n, 'code is', 'codes are')} ready to print.`);
    } catch (error) { say(saveProblem(error), 'bad'); }
    setBusy('');
  };
  const again = async (one) => {
    if (await ask({ title: `A new code for ${one.name}?`, action: 'Make a new code', body: 'For a lost paper, or when someone has the code who should not. The old one stops working at once.' })) make([one.id], true);
  };
  const print = (some) => {
    if (!printBusCodes({ school, logo, address: linkForParents(school.schoolCode || ''), learners: some.map((one) => ({ ...one, bus: nameOf(one.bus_id) })) })) say('The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.', 'bad');
  };
  if (!learners.length) return <Section title="Bus codes"><EmptyState icon={KeyRound} title="Nobody has a seat on a bus yet">Give learners a seat first, in Bus lists. Then each family can get a code.</EmptyState></Section>;
  const withCode = shown.filter((one) => one.code);
  return (
    <Section
      title="Bus codes" description="Six digits for each child. A parent types it once, after their phone number and the admission number."
      actions={(
        <>
          {missing.length > 0 && <Button variant="primary" icon={KeyRound} busy={busy === 'make'} disabled={!!busy} onClick={() => make(missing.map((one) => one.id), false)}>Make {count(missing.length, 'code')}</Button>}
          <Button icon={Printer} disabled={!withCode.length || !isReady} onClick={() => print(withCode)}>Print {count(withCode.length, 'code')}</Button>
        </>
      )}
    >
      <div className="ui-filters">
        <Field as="select" label="Bus" value={bus} onChange={(event) => setBus(event.target.value)}>
          <option value="">Every bus</option>
          {buses.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
        </Field>
        <Field as="select" label="Show" value={filter} onChange={(event) => setFilter(event.target.value)}>
          {Object.entries(FILTERS).map(([key, label]) => <option key={key} value={key}>{label}: {ofBus.filter(isOf[key]).length}</option>)}
        </Field>
      </div>
      {noPhone.length > 0 && <Notice tone="warn">{count(noPhone.length, 'learner has', 'learners have')} no phone number of a parent, so nobody can sign in for them: {noPhone.slice(0, 3).map((one) => one.name).join(', ')}{noPhone.length > 3 && ` and ${noPhone.length - 3} more`}.</Notice>}
      {!shown.length ? <p>Nobody here.</p> : (
        <Table
          label="Bus codes" rows={shown} most={40}
          columns={[
            { key: 'name', label: 'Learner', render: (one) => <>{one.name}<span className="ui-small">{[one.adm_no, classOf(one)].filter(Boolean).join(', ')}</span></> },
            { key: 'bus', label: 'Bus', isWide: true, render: (one) => nameOf(one.bus_id) },
            { key: 'code', label: 'Code', render: (one) => (one.code ? <span className="tr-code">{codeInWords(one.code)}</span> : 'None yet') },
            { key: 'used', label: 'Last used', isWide: true, render: (one) => (one.used_at ? longDate(one.used_at) : one.code ? 'Not yet' : '') },
            { key: 'again', label: '', align: 'right', render: (one) => one.code && <Button small busy={busy === one.id} disabled={!!busy} aria-label={`New code for ${one.name}`} onClick={() => again(one)}>New code</Button> },
          ]}
        />
      )}
    </Section>
  );
}
