import { useState } from 'react';
import { Plus } from 'lucide-react';
import '../../components/sports/sports.css';
import EventWindow from '../../components/sports/EventWindow';
import TestWindow from '../../components/sports/TestWindow';
import VenueWindow from '../../components/sports/VenueWindow';
import { get, saveProblem } from '../../lib/saving';
import { count } from '../../lib/format';
import { COMMON_SPORTS, CONSENT_WORDS, figureWithUnit, MEASURED, MEASURES, RESULTS_BY } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useUnsaved } from '../../lib/useUnsaved';
import { useWindow } from '../../lib/useWindow';
import { Badge, Button, Dialog, Field, Notice, Section, Table, useAsk, useToast, Waiting } from '../../ui';

// Sports settings: the sports that the school plays and their events, the venues, the training rules,
// the fitness tests, who goes on the talent list, what the consent form says, and what parents see.
export default function SportsSettings({ school }) {
  const [data, setData] = useState(null);
  const load = useLoad(school.id, async () => {
    const [overview, words, tests, training, competitions, forParents] = await Promise.all([
      get(supabase.rpc('get_sports_overview', { p_school_id: school.id, p_year: 2000 })), // only the sports are used
      get(supabase.rpc('get_sports_consent_words', { p_school_id: school.id })),
      get(supabase.rpc('get_sports_tests', { p_school_id: school.id })),
      get(supabase.rpc('get_sports_venues', { p_school_id: school.id })),
      get(supabase.rpc('get_sports_events', { p_school_id: school.id })),
      get(supabase.rpc('get_sports_for_parents', { p_school_id: school.id })),
    ]);
    // The overview does not say how a sport's results are kept; the events do.
    const resultsBy = new Map(competitions.sports.map((one) => [one.id, one.results_by]));
    return {
      sports: overview.sports.map((one) => ({ ...one, results_by: resultsBy.get(one.id) })),
      words, ...tests, venues: training.venues, training: training.rules, events: competitions.events, forParents,
    };
  }, setData);
  if (!data) return <div className="ui ui-page" data-department="sports"><Waiting label="Loading the sports" rows={5} failed={load.status === 'failed'} onRetry={load.reload}>The sports did not load.</Waiting></div>;
  return (
    <div className="ui ui-page" data-department="sports">
      <Sports school={school} sports={data.sports} tests={data.tests} reload={load.reload} />
      <Events school={school} sports={data.sports} events={data.events} reload={load.reload} />
      <Venues school={school} venues={data.venues} reload={load.reload} />
      <TrainingRules key={JSON.stringify(data.training)} school={school} rules={data.training} reload={load.reload} />
      <Tests school={school} sports={data.sports} tests={data.tests} usualMissing={data.usual_missing} reload={load.reload} />
      <TalentRule key={JSON.stringify(data.rule)} school={school} rule={data.rule} reload={load.reload} />
      <ConsentWords key={data.words ?? ''} school={school} words={data.words} reload={load.reload} />
      <ForParents school={school} isOn={data.forParents} reload={load.reload} />
    </div>
  );
}

function Sports({ school, sports, tests, reload }) {
  const say = useToast();
  const [ticked, setTicked] = useState([]);
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [changing, setChanging] = useState(null);
  const have = new Set(sports.filter((one) => one.is_active).map((one) => one.name.toLowerCase()));
  const offered = COMMON_SPORTS.filter((name) => !have.has(name.toLowerCase()));
  const names = [...ticked.filter((name) => !have.has(name.toLowerCase())), ...(other.trim() ? [other.trim()] : [])];

  const add = async (event) => {
    event.preventDefault();
    if (!names.length) return setProblem('Tick a sport, or type one.');
    setBusy(true);
    setProblem('');
    try {
      const added = await get(supabase.rpc('save_sports', { p_school_id: school.id, p_names: names }));
      setTicked([]);
      setOther('');
      await reload();
      say(added ? `${count(added, 'sport')} added.` : 'The school has these already.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
    return setBusy(false);
  };

  return (
    <>
      <Section title="Sports of the school" description={sports.length ? undefined : 'Tick the sports that the school plays. Their squads are made in Squads.'}>
        {sports.length > 0 && (
          <Table
            label="Sports of the school" rows={sports}
            columns={[
              { key: 'name', label: 'Sport' },
              { key: 'squads', label: 'Squads', align: 'right' },
              { key: 'state', label: '', render: (one) => (one.is_active ? '' : <Badge>Not played now</Badge>) },
              { key: 'change', label: '', align: 'right', render: (one) => <Button small variant="quiet" aria-label={`Change ${one.name}`} onClick={() => setChanging(one)}>Change</Button> },
            ]}
          />
        )}
      </Section>
      <Section title="Add sports">
        <form onSubmit={add} className="sp-part">
          {offered.length > 0 && (
            <fieldset className="sp-chips">
              <legend>Common sports</legend>
              {offered.map((name) => <label key={name} className="sp-chip"><input type="checkbox" checked={ticked.includes(name)} onChange={() => setTicked((was) => (was.includes(name) ? was.filter((one) => one !== name) : [...was, name]))} />{name}</label>)}
            </fieldset>
          )}
          <div className="ui-filters">
            <Field label="Another sport" placeholder="Such as Tug of war" maxLength={60} value={other} onChange={(event) => { setOther(event.target.value); setProblem(''); }} />
            <Button type="submit" variant="primary" icon={Plus} busy={busy}>{names.length > 1 ? `Add ${names.length} sports` : 'Add'}</Button>
          </div>
          {problem && <Notice tone="bad">{problem}</Notice>}
        </form>
      </Section>
      {changing && <SportWindow key={changing.id} sport={changing} tests={tests} school={school} onClose={() => setChanging(null)} onSaved={reload} />}
    </>
  );
}

function SportWindow({ sport, tests, school, onClose, onSaved }) {
  const say = useToast();
  const linked = tests.filter((one) => one.sport_ids.includes(sport.id)).map((one) => one.id);
  const { form, box, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => ({ name: sport.name, tests: linked, results_by: sport.results_by }) });
  const offered = tests.filter((one) => one.best && (one.is_active || linked.includes(one.id)));
  const flip = (id) => set({ tests: form.tests.includes(id) ? form.tests.filter((one) => one !== id) : [...form.tests, id] });
  const send = (isActive, said) => {
    const name = form.name.trim();
    const testsChanged = JSON.stringify([...form.tests].sort()) !== JSON.stringify([...linked].sort());
    save({
      found: { ...(!name && { name: 'Type the name of the sport.' }) },
      send: async () => {
        await get(supabase.rpc('save_sport', { p_school_id: school.id, p_id: sport.id, p_name: name, p_is_active: isActive }));
        if (testsChanged) await get(supabase.rpc('set_sport_tests', { p_school_id: school.id, p_sport_id: sport.id, p_test_ids: form.tests }));
        if (form.results_by !== sport.results_by) await get(supabase.rpc('set_sport_results_by', { p_school_id: school.id, p_sport_id: sport.id, p_results_by: form.results_by }));
      },
      done: async () => { await onSaved(); say(said); onClose(); },
    });
  };
  return (
    <Dialog
      open title={sport.name} onClose={close} onSubmit={() => send(sport.is_active, 'Saved.')}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <Field label="Name of the sport" maxLength={60} {...box('name')} />
      <fieldset className="sp-chips">
        <legend>Its results are</legend>
        {Object.entries(RESULTS_BY).map(([id, label]) => <label key={id} className="sp-chip"><input type="radio" name="results_by" checked={form.results_by === id} onChange={() => set({ results_by: id })} />{label}</label>)}
      </fieldset>
      {offered.length > 0 && (
        <fieldset className="sp-chips">
          <legend>Tests that matter for {sport.name}</legend>
          {offered.map((one) => <label key={one.id} className="sp-chip"><input type="checkbox" checked={form.tests.includes(one.id)} onChange={() => flip(one.id)} />{one.name}</label>)}
          <p className="ui-small">A learner who stands out in one of these is suggested for {sport.name} on the talent list.</p>
        </fieldset>
      )}
      <div className="sp-part">
        <h3>{sport.is_active ? 'Stop this sport' : 'Play it again'}</h3>
        <p className="ui-small">{sport.is_active ? 'Its squads and what they did stay. A sport with a squad that still plays cannot be stopped.' : 'It comes back with its squads.'}</p>
        <div><Button variant={sport.is_active ? 'danger' : 'secondary'} disabled={busy} onClick={() => send(!sport.is_active, sport.is_active ? `${sport.name} is stopped.` : `${sport.name} is played again.`)}>{sport.is_active ? 'Stop this sport' : 'Bring it back'}</Button></div>
      </div>
    </Dialog>
  );
}

// What is competed in, for the sports whose results are of events.
function Events({ school, sports, events, reload }) {
  const offered = sports.filter((one) => one.is_active && one.results_by === 'events');
  const [chosen, setChosen] = useState('');
  const [open, setOpen] = useState(null); // { event } or { event: null } for a new one
  const sport = offered.find((one) => one.id === chosen) || offered[0];
  if (!sport) return null;
  const rows = events.filter((one) => one.sport_id === sport.id);
  return (
    <Section
      title="Events" description="The races, jumps and throws of a sport such as athletics. Athletes are entered in them, and school records are kept for each."
      actions={<Button icon={Plus} onClick={() => setOpen({ event: null })}>Add an event</Button>}
    >
      {offered.length > 1 && (
        <div className="ui-filters">
          <Field as="select" label="Sport" value={sport.id} onChange={(event) => setChosen(event.target.value)}>
            {offered.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </Field>
        </div>
      )}
      {!rows.length ? <p className="ui-small">No event yet. Press “Add an event”.</p> : (
        <Table
          label={`Events of ${sport.name}`} rows={rows} most={8}
          columns={[
            { key: 'name', label: 'Event' },
            { key: 'measured', label: 'Measured by', isWide: true, render: (one) => `${MEASURED[one.measured]}${one.measured === 'score' ? `, the ${one.best === 'less' ? 'lower' : 'higher'} wins` : ''}` },
            { key: 'state', label: '', render: (one) => (one.is_active ? '' : <Badge>Not used now</Badge>) },
            { key: 'change', label: '', align: 'right', render: (one) => <Button small variant="quiet" aria-label={`Change ${one.name}`} onClick={() => setOpen({ event: one })}>Change</Button> },
          ]}
        />
      )}
      {open && <EventWindow key={open.event?.id || 'new'} event={open.event} sport={sport} school={school} onClose={() => setOpen(null)} onSaved={reload} />}
    </Section>
  );
}

function Tests({ school, sports, tests, usualMissing, reload }) {
  const say = useToast();
  const [open, setOpen] = useState(null); // { test } or { test: null } for a new one
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const sportsOf = (test) => sports.filter((one) => one.is_active && test.sport_ids.includes(one.id)).map((one) => one.name).join(', ');
  const addUsual = async () => {
    setBusy(true);
    setProblem('');
    try {
      const added = await get(supabase.rpc('add_usual_sport_tests', { p_school_id: school.id }));
      await reload();
      say(`${count(added, 'test')} added.`);
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };
  return (
    <Section
      title="Fitness tests" description={tests.length ? 'What testing days measure. Height, weight and arm span are noted, but nobody is better for them.' : 'What testing days measure. The usual ones need a stopwatch, a tape and a ball.'}
      actions={<>{usualMissing > 0 && <Button busy={busy} onClick={addUsual}>Add the usual tests</Button>}<Button icon={Plus} onClick={() => setOpen({ test: null })}>Add a test</Button></>}
    >
      {problem && <Notice tone="bad">{problem}</Notice>}
      {tests.length > 0 && (
        <Table
          label="Fitness tests" rows={tests}
          columns={[
            { key: 'name', label: 'Test', render: (one) => <>{one.name}<span className="ui-small ui-phone-only">{MEASURES[one.measures]}</span></> },
            { key: 'measures', label: 'Measures', isWide: true, render: (one) => MEASURES[one.measures] },
            { key: 'limits', label: 'Figures', isWide: true, render: (one) => `${figureWithUnit(one.lowest, one.unit)} to ${figureWithUnit(one.highest, one.unit)}${one.best ? `, ${one.best} is better` : ''}` },
            { key: 'sports', label: 'For', render: (one) => sportsOf(one) || <span className="ui-small">{one.best ? 'No sport' : ''}</span> },
            { key: 'state', label: '', render: (one) => (one.is_active ? '' : <Badge>Not used now</Badge>) },
            { key: 'change', label: '', align: 'right', render: (one) => <Button small variant="quiet" aria-label={`Change ${one.name}`} onClick={() => setOpen({ test: one })}>Change</Button> },
          ]}
        />
      )}
      {open && <TestWindow key={open.test?.id || 'new'} test={open.test} school={school} onClose={() => setOpen(null)} onSaved={reload} />}
    </Section>
  );
}

function Venues({ school, venues, reload }) {
  const [open, setOpen] = useState(null); // { venue } or { venue: null } for a new one
  return (
    <Section
      title="Venues" description={venues.length ? 'Where squads train and play. A venue is never booked for more squads than it takes at once, and a fixture takes all of it.' : 'The grounds, pools and halls where squads train and play. A session books its venue, so that none is booked twice.'}
      actions={<Button icon={Plus} onClick={() => setOpen({ venue: null })}>Add a venue</Button>}
    >
      {venues.length > 0 && (
        <Table
          label="Venues" rows={venues}
          columns={[
            { key: 'name', label: 'Venue' },
            { key: 'holds', label: 'Squads at once', align: 'right' },
            { key: 'to_come', label: 'Booked to come', align: 'right', isWide: true },
            { key: 'state', label: '', render: (one) => (one.is_active ? '' : <Badge>Not used now</Badge>) },
            { key: 'change', label: '', align: 'right', render: (one) => <Button small variant="quiet" aria-label={`Change ${one.name}`} onClick={() => setOpen({ venue: one })}>Change</Button> },
          ]}
        />
      )}
      {open && <VenueWindow key={open.venue?.id || 'new'} venue={open.venue} school={school} onClose={() => setOpen(null)} onSaved={reload} />}
    </Section>
  );
}

function TrainingRules({ school, rules, reload }) {
  const say = useToast();
  const start = { weekly: String(rules.weekly_hours), jump: String(rules.jump_percent), head: String(rules.head_days) };
  const [form, setForm] = useState(start);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const changed = JSON.stringify(form) !== JSON.stringify(start);
  useUnsaved(changed);
  const box = (key) => ({ type: 'number', inputMode: 'numeric', min: 0, value: form[key], onChange: (event) => { setForm((was) => ({ ...was, [key]: event.target.value })); setProblem(''); } });
  const save = async (event) => {
    event.preventDefault();
    const whole = (text) => (/^\d+$/.test(text) ? Number(text) : null);
    const values = { p_weekly_hours: whole(form.weekly), p_jump_percent: whole(form.jump), p_head_days: whole(form.head) };
    if (Object.values(values).includes(null)) return setProblem('Type a whole number in each box.');
    setBusy(true);
    setProblem('');
    try {
      await get(supabase.rpc('save_sport_training_rules', { p_school_id: school.id, ...values }));
      await reload();
      say('Saved.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
    return setBusy(false);
  };
  return (
    <Section title="Training and safety" description="When a coach is warned that a child trains too much, and how long a knock to the head keeps them out. Warnings never stop a session from being booked.">
      <form className="sp-part" onSubmit={save}>
        <div className="ui-form">
          <Field label="Most hours a week" hint="Or their age, when that is less" max={40} {...box('weekly')} />
          <Field label="Warn at a jump of, in every 100" hint="Such as 50: half as much again" max={300} {...box('jump')} />
          <Field label="Days out after a knock to the head" hint="21 or more. Cleared by a health worker" max={90} {...box('head')} />
        </div>
        {problem && <Notice tone="bad">{problem}</Notice>}
        <div className="ui-actions"><Button type="submit" variant="primary" busy={busy} disabled={!changed} aria-label="Save the training rules">Save</Button></div>
      </form>
    </Section>
  );
}

function TalentRule({ school, rule, reload }) {
  const say = useToast();
  const start = { percent: String(rule.percent), places: String(rule.places), least: String(rule.least) };
  const [form, setForm] = useState(start);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const changed = JSON.stringify(form) !== JSON.stringify(start);
  useUnsaved(changed);
  const box = (key) => ({ type: 'number', inputMode: 'numeric', min: 0, value: form[key], onChange: (event) => { setForm((was) => ({ ...was, [key]: event.target.value })); setProblem(''); } });
  const save = async (event) => {
    event.preventDefault();
    const whole = (text) => (/^\d+$/.test(text) ? Number(text) : null);
    const values = { p_percent: whole(form.percent), p_places: whole(form.places), p_least: whole(form.least) };
    if (Object.values(values).includes(null)) return setProblem('Type a whole number in each box.');
    setBusy(true);
    setProblem('');
    try {
      await get(supabase.rpc('save_sport_talent_rule', { p_school_id: school.id, ...values }));
      await reload();
      say('Saved.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
    return setBusy(false);
  };
  return (
    <Section title="Who goes on the talent list for a test" description="Learners are compared with those of the same age and sex who did the test this year. The most improved, and those a teacher names, are listed too.">
      <form className="sp-part" onSubmit={save}>
        <div className="ui-form">
          <Field label="The best, in every 100" hint="Such as 10, for the best tenth" max={50} {...box('percent')} />
          <Field label="Or among the first" hint="Such as 3, for the first three" max={20} {...box('places')} />
          <Field label="Only where at least this many did it" hint="A small group says little" max={100} {...box('least')} />
        </div>
        {problem && <Notice tone="bad">{problem}</Notice>}
        <div className="ui-actions"><Button type="submit" variant="primary" busy={busy} disabled={!changed}>Save</Button></div>
      </form>
    </Section>
  );
}

function ConsentWords({ school, words, reload }) {
  const say = useToast();
  const [text, setText] = useState(words ?? CONSENT_WORDS);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const changed = text !== (words ?? CONSENT_WORDS);
  useUnsaved(changed);
  const save = async (value) => {
    setBusy(true);
    setProblem('');
    try {
      // The words of the app are not kept, so that the school gets them when they are made better.
      await get(supabase.rpc('save_sport_settings', { p_school_id: school.id, p_consent_words: value.trim() === CONSENT_WORDS ? '' : value }));
      await reload();
      say('Saved.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };
  return (
    <Section title="Consent form" description="What the form says above its questions. A parent reads it, then says yes or no to playing, travel and photos.">
      <div className="sp-part">
        <Field as="textarea" label="Words of the form" rows={5} maxLength={2000} value={text} onChange={(event) => setText(event.target.value)} />
        {problem && <Notice tone="bad">{problem}</Notice>}
        <div className="ui-actions">
          <Button variant="primary" busy={busy} disabled={!changed} onClick={() => save(text)}>Save the words</Button>
          {(words !== null || changed) && <Button disabled={busy} onClick={() => (words === null ? setText(CONSENT_WORDS) : save(''))}>Use the words of the app</Button>}
        </div>
      </div>
    </Section>
  );
}

// Whether parents see Sports in the parent portal. The school decides: the words of the coaches
// show there as soon as they are saved.
function ForParents({ school, isOn, reload }) {
  const say = useToast();
  const ask = useAsk();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const flip = async () => {
    if (!isOn && !await ask({ title: 'Show Sports to parents?', action: 'Show it', body: 'Parents of children in a squad see it at once, with what the coaches wrote this term and before. You can stop it at any time.' })) return;
    setBusy(true);
    setProblem('');
    try {
      await get(supabase.rpc('save_sports_for_parents', { p_school_id: school.id, p_on: !isOn }));
      await reload();
      say(isOn ? 'Parents no longer see Sports.' : 'Parents see Sports now.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };
  return (
    <Section
      title="Parent portal" description={isOn ? 'Parents see Sports of their own child.' : 'Parents do not see Sports.'}
      actions={<Button variant={isOn ? 'secondary' : 'primary'} busy={busy} onClick={flip}>{isOn ? 'Stop showing it' : 'Show Sports to parents'}</Button>}
    >
      <div className="sp-part">
        <p><strong>They see</strong> the squads, matches and training to come, training attended, results, bests, medals, goals, the words of the coach, and what the consent form says.</p>
        <p><strong>They never see</strong> anything about health, the names or results of other children, or where an away match is, because a phone number and an admission number are enough to open the portal.</p>
        {problem && <Notice tone="bad">{problem}</Notice>}
      </div>
    </Section>
  );
}
