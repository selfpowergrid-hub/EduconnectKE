import { useState } from 'react';
import { HeartPulse, ShieldCheck } from 'lucide-react';
import '../../components/sports/sports.css';
import SheetButtons from '../../components/common/SheetButtons';
import AthleteWindow from '../../components/sports/AthleteWindow';
import { ClearWindow, NoteWindow } from '../../components/sports/ReturnWindows';
import UnfitWindow from '../../components/sports/UnfitWindow';
import { className, count, dayOf, longDate } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { kindInWords, squadName, sportYear, untilInWords } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { Button, EmptyState, Field, Notice, Section, Table, Tabs, useAsk, useToast, Waiting } from '../../ui';

const HEADINGS = ['Adm. no.', 'Name', 'Class', 'Squads', 'Not fit since', 'Until'];
const COUNTED = [{ key: 'injury', label: 'Injury' }, { key: 'head', label: 'Knock to the head' }, { key: 'illness', label: 'Illness' }, { key: 'other', label: 'Something else' }, { key: 'total', label: 'All' }];

// Sports, Not fit: who cannot play for now, until when and what they must not do. The head of
// sports also sees what is wrong, clears a return and counts injuries.
export default function NotFit({ school, access }) {
  const health = access.can('sports.health');
  const tabs = [{ id: 'now', label: 'Now' }, { id: 'earlier', label: 'Earlier' }, ...(health ? [{ id: 'counted', label: 'Counted' }] : [])];
  const [tab, setTab] = useState('now');
  return (
    <div className="ui ui-page" data-department="sports">
      <Tabs label="What to show" tabs={tabs} value={tab} onChange={setTab}>
        {tab === 'counted' ? <Counted school={school} /> : <Records key={tab} school={school} access={access} past={tab === 'earlier'} />}
      </Tabs>
    </div>
  );
}

function Records({ school, access, past }) {
  const health = access.can('sports.health');
  const ask = useAsk();
  const say = useToast();
  const [records, setRecords] = useState(null);
  const load = useLoad(`${school.id} ${past}`, () => get(supabase.rpc('get_sports_not_fit', { p_school_id: school.id, p_past: past })), setRecords);
  const [open, setOpen] = useState(null); // { what: 'record' | 'clear' | 'note' | 'athlete', record }
  const hide = () => setOpen(null);
  // Who works in all of Sports records it for anyone; a coach for the athletes of their squads.
  const anyone = access.can('sports.edit');
  const [mine, setMine] = useState([]);
  const squads = useLoad(anyone || past ? null : school.id, async () => (await get(supabase.rpc('get_sports_overview', { p_school_id: school.id, p_year: sportYear() }))).squads.filter((one) => one.mine && one.is_active).map((one) => one.id), setMine);
  const mayRecord = anyone || mine.length > 0;
  const withdraw = async (record) => {
    const yes = await ask({ title: `Take back this record of ${record.name}?`, action: 'Take it back', danger: true, body: `Use this for a mistake. ${health ? 'When they are well again, press “Fit again” instead.' : 'When they are well again, the head of sports records it.'}` });
    if (!yes) return;
    try {
      await get(supabase.rpc('withdraw_sport_unfit', { p_school_id: school.id, p_id: record.id }));
      await load.reload();
      say('The record is taken back.');
    } catch (error) {
      say(saveProblem(error), 'bad');
    }
  };

  // What was loaded stays on the screen while it is asked for again, so that nothing jumps.
  const rows = records || [];
  const squadsOf = (one) => one.squads.map(squadName).join('; ');
  const sheet = () => ({
    title: `Not fit to play, on ${longDate(dayOf())}`, name: 'Not fit', headings: HEADINGS,
    rows: rows.map((one) => [one.adm_no, one.name, className(one.level_id, one.stream), squadsOf(one), longDate(one.from_day), untilInWords({ ...one, cleared_name: null })]),
    write: String,
  });
  const whatIsWrong = (one) => one.health && (
    <>
      {kindInWords(one.health.kind)}{one.health.sport ? `, ${one.health.sport}` : ''}
      {one.health.notes.map((note, i) => <span key={i} className="ui-small">{note.note} ({[note.by, longDate(note.on)].filter(Boolean).join(', ')})</span>)}
    </>
  );
  // Under the name on a phone, at the end of the row on a wide screen.
  const actions = (one) => (
    <span className="sp-acts">
      {health && !past && !one.cleared_on && <Button small icon={ShieldCheck} aria-label={`Fit again: ${one.name}`} onClick={() => setOpen({ what: 'clear', record: one })}>Fit again</Button>}
      {health && <Button small variant="quiet" aria-label={`Add a note about ${one.name}`} onClick={() => setOpen({ what: 'note', record: one })}>Note</Button>}
      {one.may_withdraw && <Button small variant="quiet" aria-label={`Take back the record of ${one.name}`} onClick={() => withdraw(one)}>Take back</Button>}
    </span>
  );
  const columns = [
    {
      key: 'name', label: 'Name', render: (one) => (
        <>
          <button type="button" className="ui-link" onClick={() => setOpen({ what: 'athlete', record: one })}>{one.name}</button>
          <span className="ui-small">{[one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span>
          <span className="ui-small ui-phone-only">{untilInWords(one)}. {one.restriction}</span>
          {one.health && <span className="ui-small ui-phone-only">{whatIsWrong(one)}</span>}
          {(health || one.may_withdraw) && <span className="ui-phone-only">{actions(one)}</span>}
        </>
      ),
    },
    { key: 'since', label: 'Since', isWide: true, render: (one) => longDate(one.from_day) },
    { key: 'until', label: 'Until', isWide: true, render: (one) => untilInWords(one) },
    { key: 'must', label: 'Must not', isWide: true, render: (one) => one.restriction },
    ...(health ? [{ key: 'wrong', label: 'What is wrong', isWide: true, render: whatIsWrong }] : []),
    { key: 'act', label: '', align: 'right', isWide: true, render: actions },
  ];

  return (
    <>
      <Section
        title={past ? 'Earlier' : 'Not fit to play'}
        description={past ? 'Who was out in the last two years, the latest first.' : rows.length ? `${count(new Set(rows.map((one) => one.student_id)).size, 'athlete')}. They are left out of team lists.` : undefined}
        actions={!past && (
          <>
            {mayRecord && <Button icon={HeartPulse} variant="primary" onClick={() => setOpen({ what: 'record' })}>Mark an athlete not fit</Button>}
            <SheetButtons school={school} disabled={load.status !== 'ready' || !rows.length} sheet={sheet} />
          </>
        )}
      >
        {records && load.status === 'failed' && <Notice tone="bad" action={<Button small onClick={load.reload}>Try again</Button>}>This may be out of date. Check your internet connection.</Notice>}
        {squads.status === 'failed' && <Notice tone="bad" action={<Button small onClick={squads.reload}>Try again</Button>}>Your squads did not load, so you cannot mark an athlete yet.</Notice>}
        {!records ? <Waiting label="Loading who is not fit" rows={4} failed={load.status === 'failed'} onRetry={load.reload}>Who is not fit did not load.</Waiting>
          : !rows.length ? <EmptyState icon={HeartPulse} title={past ? 'Nothing earlier' : 'Nobody is marked not fit'}>{access.can('sports.see') ? undefined : 'The athletes of your squads show here.'}</EmptyState>
          : <Table label={past ? 'Earlier records' : 'Not fit to play'} rows={rows} columns={columns} />}
      </Section>
      {open?.what === 'record' && <UnfitWindow school={school} access={access} mine={mine} onClose={() => { hide(); load.reload(); }} onSaved={load.reload} />}
      {open?.what === 'clear' && <ClearWindow record={open.record} school={school} onClose={() => { hide(); load.reload(); }} onSaved={load.reload} />}
      {open?.what === 'note' && <NoteWindow record={open.record} school={school} onClose={() => { hide(); load.reload(); }} onSaved={load.reload} />}
      {open?.what === 'athlete' && <AthleteWindow open id={open.record.student_id} school={school} access={access} onClose={() => { hide(); load.reload(); }} />}
    </>
  );
}

// Injuries of a time, by sport and kind, without names: for the Board.
function Counted({ school }) {
  const today = dayOf();
  const [from, setFrom] = useState(() => `${sportYear(today) - 1}-12-01`);
  const [to, setTo] = useState(today);
  const isRange = !!from && !!to && from <= to;
  const [found, setFound] = useState(null);
  const load = useLoad(isRange ? `${school.id} ${from} ${to}` : null, () => get(supabase.rpc('get_sports_injury_counts', { p_school_id: school.id, p_from: from, p_to: to })), setFound);
  const bySport = load.status === 'ready' && found ? found.map((one) => ({ ...one, id: one.sport || '', name: one.sport || 'Not in sport' })) : [];
  const sum = Object.fromEntries(COUNTED.map(({ key }) => [key, bySport.reduce((all, one) => all + one[key], 0)]));
  const rows = bySport.length ? [...bySport, { id: 'all sports', name: 'All', ...sum }] : [];
  const title = `Injuries counted, ${longDate(from, new Date(0))} to ${longDate(to, new Date(0))}`;
  const sheet = () => ({
    title, name: 'Injuries counted', headings: ['Sport', ...COUNTED.map((one) => one.label)],
    rows: rows.map((one) => [one.name, ...COUNTED.map(({ key }) => one[key])]), write: String,
  });
  return (
    <>
      <div className="ui-filters">
        <Field label="From" type="date" max={today} value={from} onChange={(event) => setFrom(event.target.value)} />
        <Field label="To" type="date" max={today} value={to} onChange={(event) => setTo(event.target.value)} />
      </div>
      <Section title="Counted, without names" description="Each record of not fit counts once, by the day it began." actions={<SheetButtons school={school} disabled={!rows.length} sheet={sheet} />}>
        {!isRange ? <p className="ui-warn">Choose a first day, and a last day that is not before it.</p>
          : load.status !== 'ready' ? <Waiting label="Counting" rows={4} failed={load.status === 'failed'} onRetry={load.reload}>The counts did not load.</Waiting>
          : !rows.length ? <EmptyState icon={HeartPulse} title="Nothing to count on these days" />
          : <Table label="Injuries by sport and kind" rows={rows} columns={[{ key: 'name', label: 'Sport' }, ...COUNTED.map((one) => ({ ...one, align: 'right', isWide: one.key === 'illness' || one.key === 'other' }))]} />}
      </Section>
    </>
  );
}
