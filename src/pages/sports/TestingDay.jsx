import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, PenLine, Printer, SearchX, Trash2 } from 'lucide-react';
import '../../components/sports/sports.css';
import SheetButtons from '../../components/common/SheetButtons';
import TestingDayWindow from '../../components/sports/TestingDayWindow';
import { byClass } from '../../lib/schoolLevels';
import { get, saveProblem } from '../../lib/saving';
import { className, count, dayOf, longDate } from '../../lib/format';
import { printTestingDay } from '../../lib/printSports';
import { classesOf, figure, figureWithUnit, readFigure } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useUnsaved } from '../../lib/useUnsaved';
import { addressOf } from '../../modules';
import { PageLink } from '../../shell/Menus';
import { Button, EmptyState, Field, Notice, Section, Table, Tabs, useAsk, useToast, Waiting } from '../../ui';

const LOOKS_LIKE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const SHOW = { all: { name: 'Everyone' }, F: { name: 'Girls', test: (one) => one.gender === 'F' }, M: { name: 'Boys', test: (one) => one.gender === 'M' }, missing: { name: 'Not typed yet' } };
const classKey = (one) => `${one.level_id} ${one.stream_id || ''}`;

// One testing day: its figures are typed test by test, as they are taken at each station.
export default function TestingDay({ about, ...props }) {
  return <OneDay key={about.day} id={about.day} {...props} />;
}

function OneDay({ id, school, access }) {
  const say = useToast();
  const ask = useAsk();
  const navigate = useNavigate();
  const mayEdit = access.can('sports.edit');
  const [data, setData] = useState(undefined);
  const load = useLoad(LOOKS_LIKE_ID.test(id) ? `${school.id} ${id}` : null, () => get(supabase.rpc('get_sports_testing_day', { p_school_id: school.id, p_day_id: id })), setData);
  // For the window that changes the day.
  const [setup, setSetup] = useState(null);
  const setupLoad = useLoad(mayEdit ? school.id : null, async () => {
    const [days, tests] = await Promise.all([get(supabase.rpc('get_sports_testing_days', { p_school_id: school.id })), get(supabase.rpc('get_sports_tests', { p_school_id: school.id }))]);
    return { classes: days.classes, tests: tests.tests };
  }, setSetup);
  const [logo, setLogo] = useState(null);
  const crest = useLoad(school.id, async () => (await supabase.from('school_information').select('logo_url').eq('school_id', school.id).maybeSingle()).data?.logo_url || null, setLogo);
  const [tab, setTab] = useState('type');
  const [testId, setTestId] = useState(null);
  const [klass, setKlass] = useState('');
  const [show, setShow] = useState('all');
  const [drafts, setDrafts] = useState({}); // 'learner test' -> what is typed
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [changing, setChanging] = useState(false);

  const savedOf = (learner, test) => data?.results[learner]?.[test] ?? null;
  const testOf = (key) => data?.tests.find((one) => one.id === key);
  // What is typed and is not what is saved.
  const changes = data ? Object.entries(drafts).map(([key, text]) => {
    const [learner, tid] = key.split(' ');
    const test = testOf(tid);
    if (!test) return null;
    const read = readFigure(text, test);
    const saved = savedOf(learner, tid);
    return (read.error ? text.trim() !== figure(saved, test.unit) : read.value !== saved) ? { key, learner, test: tid, text, read } : null;
  }).filter(Boolean) : [];
  useUnsaved(changes.length > 0);

  const back = <PageLink page={access.find('sports-testing')} className="sp-back"><ArrowLeft size={18} />All testing days</PageLink>;
  const title = <h1 className="ui-page-title" tabIndex={-1}>{data?.name || 'Testing day'}</h1>;
  if (data === null || !LOOKS_LIKE_ID.test(id)) {
    return <div className="ui ui-page" data-department="sports">{back}{title}<EmptyState icon={SearchX} title="This testing day is not here">It was taken away, or the address is not complete.</EmptyState></div>;
  }
  if (!data) return <div className="ui ui-page" data-department="sports">{back}{title}<Waiting label="Loading the testing day" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The testing day did not load.</Waiting></div>;

  const isToCome = data.day > dayOf();
  const mayType = mayEdit && !isToCome;
  const test = testOf(testId) || data.tests[0];
  const view = mayType ? tab : 'all';
  const learners = [...data.learners].sort(byClass);
  const classes = [...new Map(learners.map((one) => [classKey(one), className(one.level_id, one.stream)])).entries()];
  const inClass = learners.filter((one) => !klass || classKey(one) === klass);
  const shown = inClass.filter((one) => (SHOW[show].test ? SHOW[show].test(one) : true))
    .filter((one) => show !== 'missing' || (view === 'type' ? savedOf(one.id, test.id) === null : data.tests.some((t) => savedOf(one.id, t.id) === null)));
  const typedOf = (t) => learners.filter((one) => savedOf(one.id, t.id) !== null).length;
  const figures = Object.values(data.results).reduce((sum, one) => sum + Object.keys(one).length, 0);
  const wrong = changes.filter((one) => one.read.error);

  const save = async () => {
    if (wrong.length) {
      setTestId(wrong[0].test);
      setTab('type');
      setKlass('');
      setShow('all');
      setProblem(`${count(wrong.length, 'figure is', 'figures are')} not right. Each one says why under it.`);
      return;
    }
    setBusy(true);
    setProblem('');
    const sent = new Map(changes.map((one) => [one.key, one.text]));
    const rows = changes.map((one) => ({ student_id: one.learner, test_id: one.test, value: one.read.value }));
    try {
      for (let at = 0; at < rows.length; at += 2000) {
        await get(supabase.rpc('save_sport_results', { p_school_id: school.id, p_day_id: id, p_rows: rows.slice(at, at + 2000) }));
      }
      await load.reload();
      // What was typed while it was saving stays.
      setDrafts((was) => Object.fromEntries(Object.entries(was).filter(([key, text]) => sent.get(key) !== text)));
      say(`${count(rows.length, 'figure')} saved.`);
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };

  const remove = async () => {
    if (!await ask({ title: `Take away ${data.name}?`, body: 'Nothing was typed on it, so nothing is lost.', action: 'Take it away', danger: true })) return;
    try {
      await get(supabase.rpc('remove_sport_testing_day', { p_school_id: school.id, p_id: id }));
      say(`${data.name} is taken away.`);
      navigate(addressOf(access.find('sports-testing')));
    } catch (error) {
      setProblem(saveProblem(error));
    }
  };

  // Enter and the arrows go down the list, as on a marksheet.
  const move = (event) => {
    const step = event.key === 'Enter' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const boxes = [...event.currentTarget.closest('table').querySelectorAll('input[data-figure]')];
    boxes[boxes.indexOf(event.currentTarget) + step]?.focus();
  };

  const box = (learner) => {
    const key = `${learner.id} ${test.id}`;
    const text = drafts[key] ?? figure(savedOf(learner.id, test.id), test.unit);
    const read = readFigure(text, test);
    const hint = read.error || (test.unit === 'min' && read.value !== null && text.trim() !== figure(read.value, test.unit) ? `= ${figure(read.value, test.unit)}` : '');
    return (
      <span className="sp-figure">
        <input
          data-figure className="ui-input" type="text" inputMode={test.unit === 'min' || test.lowest < 0 ? 'text' : 'decimal'} autoComplete="off" enterKeyHint="next"
          aria-label={`${test.name} of ${learner.name}`} aria-invalid={read.error ? true : undefined} value={text}
          onChange={(event) => { setDrafts((was) => ({ ...was, [key]: event.target.value })); setProblem(''); }} onKeyDown={move}
        />
        {hint && <span className={read.error ? 'ui-small ui-warn' : 'ui-small'}>{hint}</span>}
      </span>
    );
  };
  const who = (learner) => <>{learner.name}<span className="ui-small">{[learner.adm_no, className(learner.level_id, learner.stream), learner.gender === 'F' ? 'Girl' : learner.gender === 'M' ? 'Boy' : ''].filter(Boolean).join(', ')}</span></>;

  const groups = (rows) => classes.map(([key, name]) => ({ title: name, learners: rows.filter((one) => classKey(one) === key) })).filter((group) => group.learners.length);
  const paper = (isBlank) => printTestingDay({ school, logo, testing: data, tests: data.tests, groups: groups(isBlank ? inClass : shown), results: data.results, isBlank });
  const printBlank = () => { if (!paper(true)) say('The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.', 'bad'); };
  const sheet = () => ({
    name: data.name,
    headings: ['Adm. no.', 'Name', 'Class', 'Gender', ...data.tests.map((t) => (t.unit === 'count' || t.unit === 'level' ? t.name : `${t.name} (${t.unit === 'min' ? 'min:sec' : t.unit})`))],
    rows: shown.map((one) => [one.adm_no, one.name, className(one.level_id, one.stream), one.gender === 'F' ? 'Girl' : one.gender === 'M' ? 'Boy' : '',
      ...data.tests.map((t) => { const value = savedOf(one.id, t.id); return value === null ? '' : t.unit === 'min' ? figure(value, t.unit) : value; })]),
    onPrint: () => paper(false),
  });

  const list = (
    <>
      <div className="ui-filters-many ui-find-first">
        {view === 'type' && (
          <Field as="select" label="Test" value={test.id} onChange={(event) => setTestId(event.target.value)}>
            {data.tests.map((one) => <option key={one.id} value={one.id}>{one.name} ({typedOf(one)} of {learners.length})</option>)}
          </Field>
        )}
        <Field as="select" label="Class" value={klass} onChange={(event) => setKlass(event.target.value)}>
          <option value="">All classes</option>
          {classes.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </Field>
        <Field as="select" label="Show" value={show} onChange={(event) => setShow(event.target.value)}>
          {Object.entries(SHOW).map(([key, one]) => <option key={key} value={key}>{one.name}</option>)}
        </Field>
      </div>

      {view === 'type' ? (
        <Section title={test.name} description={`${count(shown.length, 'learner')}. ${test.best === 'less' ? 'Less is better' : test.best === 'more' ? 'More is better' : 'Noted, not compared'}, from ${figureWithUnit(test.lowest, test.unit)} to ${figureWithUnit(test.highest, test.unit)}.`}>
          {!shown.length ? <p>{show === 'missing' ? 'Every one of them has a figure.' : 'No learner to show.'}</p> : (
            <Table
              label={`${test.name}: figures`} rows={shown}
              columns={[
                { key: 'name', label: 'Learner', render: who },
                { key: 'figure', label: test.unit === 'min' ? 'Min:sec' : test.unit === 'count' || test.unit === 'level' ? 'Figure' : `In ${test.unit}`, align: 'right', render: box },
              ]}
            />
          )}
        </Section>
      ) : (
        <Section title="Figures" description={count(shown.length, 'learner')} actions={<SheetButtons school={school} disabled={crest.status === 'loading' || !shown.length} sheet={sheet} />}>
          {!shown.length ? <p>No learner to show.</p> : (
            <Table
              label="All figures of the testing day" rows={shown}
              columns={[
                { key: 'name', label: 'Learner', render: who },
                ...data.tests.map((t) => ({ key: t.id, label: t.name, align: 'right', render: (one) => figureWithUnit(savedOf(one.id, t.id), t.unit) || '–' })),
              ]}
            />
          )}
        </Section>
      )}
    </>
  );

  return (
    <div className="ui ui-page" data-department="sports">
      {back}
      <div className="sp-head">
        <div>
          {title}
          <p>{[longDate(data.day, new Date(0)), classesOf(data), count(data.tests.length, 'test'), figures ? `${count(figures, 'figure')} typed` : 'nothing typed yet'].join(' · ')}</p>
        </div>
        <div className="ui-actions">
          {mayEdit && setup && <Button icon={PenLine} disabled={setupLoad.status === 'loading'} onClick={() => setChanging(true)}>Change</Button>}
          {mayEdit && !figures && <Button icon={Trash2} onClick={remove}>Take away</Button>}
          <Button icon={Printer} disabled={crest.status === 'loading' || !inClass.length} onClick={printBlank}>Blank sheets</Button>
        </div>
      </div>
      {isToCome && <Notice>This day has not come yet. Print blank sheets, and type the figures on the day.</Notice>}
      {problem && <Notice tone="bad">{problem}</Notice>}

      {mayType ? (
        <Tabs label="What to show" tabs={[{ id: 'type', label: 'Type figures' }, { id: 'all', label: 'All figures' }]} value={tab} onChange={setTab}>
          <div className="sp-tabbed">{list}</div>
        </Tabs>
      ) : list}

      {changes.length > 0 && (
        <div className="ui-savebar">
          <Button variant="primary" busy={busy} onClick={save}>Save {count(changes.length, 'figure')}</Button>
          <Button disabled={busy} onClick={async () => { if (await ask({ title: 'Undo what you typed?', body: 'The figures that are not saved go back to what they were.', action: 'Undo', danger: true })) { setDrafts({}); setProblem(''); } }}>Undo</Button>
          <span className="ui-small">{wrong.length ? `${count(wrong.length, 'figure')} to look at` : 'Not saved yet'}</span>
        </div>
      )}

      {changing && setup && <TestingDayWindow day={data} classes={setup.classes} tests={setup.tests} school={school} onClose={() => setChanging(false)} onSaved={load.reload} />}
    </div>
  );
}
