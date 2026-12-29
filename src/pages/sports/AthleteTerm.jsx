import { useState } from 'react';
import { ArrowLeft, ClipboardCheck, GraduationCap, Medal, PenLine, Plus, Printer, SearchX, Target } from 'lucide-react';
import { useSearchParams } from 'react-router';
import '../../components/sports/sports.css';
import AthleteWindow from '../../components/sports/AthleteWindow';
import GoalWindow from '../../components/sports/GoalWindow';
import ReviewWindow from '../../components/sports/ReviewWindow';
import { className, longDate } from '../../lib/format';
import { printReports } from '../../lib/printSports';
import { get, saveProblem } from '../../lib/saving';
import { averageInWords, FELL, figureWithUnit, GOAL_OUTCOMES, goalProgress, goalState, markInWords, ownResult, readTerm, sportTerm, squadName, termAfter, termInWords, termKey, termsToChoose, trainingInWords } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Field, Notice, Section, StatTile, Table, useAsk, useToast, Waiting } from '../../ui';

const LOOKS_LIKE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// One athlete in one term: the goals, what they did, and what the coach writes for the report.
export default function AthleteTerm({ about, ...props }) {
  return <OneAthlete key={about.athlete} id={about.athlete} {...props} />;
}

function OneAthlete({ id, school, access }) {
  const say = useToast();
  const now = sportTerm();
  // The term stands in the address, so that going back and sending a link keep it.
  const [search, setSearch] = useSearchParams();
  const term = readTerm(search.get('term'));
  const key = termKey(term);
  const [data, setData] = useState(undefined);
  const load = useLoad(LOOKS_LIKE_ID.test(id) ? `${school.id} ${id} ${key}` : null, () => get(supabase.rpc('get_sports_athlete_term', { p_school_id: school.id, p_student_id: id, p_year: term.year, p_term: term.term })), setData);
  const [logo, setLogo] = useState(null);
  const crest = useLoad(school.id, async () => (await supabase.from('school_information').select('logo_url').eq('school_id', school.id).maybeSingle()).data?.logo_url || null, setLogo);
  const [open, setOpen] = useState(null); // { goal, term } | { review } | 'athlete'
  const back = <PageLink page={access.find('sports-progress')} open={{ term: key }} className="sp-back"><ArrowLeft size={18} />Goals and reports</PageLink>;

  if (data === null || !LOOKS_LIKE_ID.test(id)) {
    return (
      <div className="ui ui-page" data-department="sports">
        {back}
        <h1 className="ui-page-title" tabIndex={-1}>Goals and report</h1>
        <EmptyState icon={SearchX} title="This athlete is not here">{access.can('sports.see') ? 'The address is not complete.' : 'You see the athletes of your squads.'}</EmptyState>
      </div>
    );
  }
  if (!data) return <div className="ui ui-page" data-department="sports">{back}<h1 className="ui-page-title" tabIndex={-1}>Goals and report</h1><Waiting label="Loading the athlete" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The athlete did not load.</Waiting></div>;

  const isHere = termKey(data) === key; // not still the term that was shown before
  const isNext = key > termKey(now);
  const following = termAfter(term);
  const mayWork = data.sports.length > 0;
  const average = averageInWords(data.average);
  const terms = termsToChoose(now);
  if (!terms.some((one) => termKey(one) === key)) terms.push(term);
  const print = () => {
    if (!printReports({ school, logo, reports: [data] })) say('The browser did not open the window to print. Allow pop-up windows for this page, then press again.', 'bad');
  };
  const goalParts = { athlete: data, school, onChanged: load.reload, onChange: (goal) => setOpen({ goal }), sports: data.sports };
  // What the coach wrote, and a line to write in for each sport that has nothing yet.
  const reviews = [...data.reviews.map((one) => ({ ...one, mine: data.sports.some((sport) => sport.id === one.sport_id) })),
    ...data.sports.filter((sport) => !data.reviews.some((one) => one.sport_id === sport.id)).map((sport) => ({ sport_id: sport.id, sport: sport.name, words: '', mine: true }))];
  const mayWrite = !isNext && term.year >= now.year - 1;

  return (
    <div className="ui ui-page" data-department="sports">
      {back}
      <div className="sp-head">
        <div>
          <h1 className="ui-page-title" tabIndex={-1}>{data.name}</h1>
          <p>{[className(data.level_id, data.stream), `adm. no. ${data.adm_no}`, ...data.squads.filter((one) => !one.left_on).map(squadName)].join(' · ')}</p>
          {data.scholarships?.length > 0 && <p>Sports scholarship: {data.scholarships.map((one) => one.given_by).join('; ')}</p>}
        </div>
        <div className="ui-actions">
          <Button icon={ClipboardCheck} onClick={() => setOpen('athlete')}>All about them in Sports</Button>
          {!isNext && <Button icon={Printer} disabled={!isHere || crest.status === 'loading'} onClick={print}>Print the report</Button>}
        </div>
      </div>
      <div className="ui-filters">
        <Field as="select" label="Term" value={key} onChange={(event) => setSearch({ term: event.target.value }, { replace: true })}>
          {terms.map((one) => <option key={termKey(one)} value={termKey(one)}>{termInWords(one)}{termKey(one) === termKey(now) ? ' (now)' : ''}</option>)}
        </Field>
      </div>
      {!isHere ? <Waiting label="Loading the term" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The term did not load.</Waiting> : (
        <>
          {load.status === 'failed' && <Notice tone="bad" action={<Button small onClick={load.reload}>Try again</Button>}>This may be out of date. Check your internet connection.</Notice>}
          {!isNext && (
            <div className="ui-tiles">
              <StatTile icon={ClipboardCheck} label="Training" value={trainingInWords(data.attendance)} note={data.attendance.absent + data.attendance.present + data.attendance.late ? 'sessions with a register' : 'in this term'} />
              <StatTile icon={GraduationCap} label="Average in class" value={average?.value ?? null} note={average ? <>{average.of}{average.change && <span className={data.average.change <= FELL ? 'ui-small ui-warn' : 'ui-small'}>{average.change}</span>}</> : 'No average yet'} />
              <StatTile icon={Medal} label="Medals" value={data.medals.length} note="in this term" />
            </div>
          )}
          <Section
            title={`Goals for ${termInWords(term)}`} description={mayWork ? 'Up to three for each sport.' : undefined}
            actions={mayWork && key >= termKey(now) && <Button icon={Plus} variant="primary" onClick={() => setOpen({ goal: null, term })}>Set a goal</Button>}
          >
            {data.goals.length ? <Goals goals={data.goals} {...goalParts} /> : <EmptyState icon={Target} title="No goal for this term">{mayWork && key >= termKey(now) ? 'A goal can be a time or a distance to reach, a fitness test, or something in words.' : null}</EmptyState>}
          </Section>
          {key === termKey(now) && (data.next_goals.length > 0 || mayWork) && (
            <Section title={`For ${termInWords(following)}`} description="They stand on the report, so that parents know what comes next." actions={mayWork && <Button icon={Plus} onClick={() => setOpen({ goal: null, term: following })}>Set a goal for next term</Button>}>
              {data.next_goals.length > 0 ? <Goals goals={data.next_goals} {...goalParts} /> : <p>No goal yet.</p>}
            </Section>
          )}
          {!isNext && (reviews.length > 0) && (
            <Section title="Words of the coach" description="They go home in the report.">
              <ul className="sp-rows" aria-label="Words of the coach">
                {reviews.map((one) => (
                  <li key={one.sport_id}>
                    <span><strong>{one.sport}</strong><span className="sp-words">{one.words || 'Nothing written yet.'}</span>{one.words && <span className="ui-small">{[one.by, longDate(one.on)].filter(Boolean).join(', ')}</span>}</span>
                    {one.mine && mayWrite && <Button small icon={PenLine} aria-label={`${one.words ? 'Change' : 'Write'} the words for ${one.sport}`} onClick={() => setOpen({ review: one })}>{one.words ? 'Change' : 'Write'}</Button>}
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {!isNext && <Done data={data} find={access.find} />}
        </>
      )}
      {open?.goal !== undefined && <GoalWindow goal={open.goal} athlete={data} term={open.goal || open.term} sports={data.sports} tests={data.tests_to_choose} school={school} onClose={() => setOpen(null)} onSaved={load.reload} />}
      {open?.review && <ReviewWindow review={open.review} athlete={data} term={term} school={school} onClose={() => { setOpen(null); load.reload(); }} onSaved={load.reload} />}
      {open === 'athlete' && <AthleteWindow open id={id} school={school} access={access} onClose={() => setOpen(null)} onChanged={load.reload} />}
    </div>
  );
}

// Goals, each with how it stands. sports: those in which this person may change them.
function Goals({ goals, sports, school, onChange, onChanged }) {
  const ask = useAsk();
  const say = useToast();
  const [busy, setBusy] = useState(null);
  const now = termKey(sportTerm());
  const several = new Set(goals.map((one) => one.sport_id)).size > 1;
  const act = async (goal, work, done) => {
    setBusy(goal.id);
    try {
      await get(work());
      await onChanged();
      if (done) say(done);
    } catch (error) {
      say(saveProblem(error), 'bad');
    }
    setBusy(null);
  };
  const takeOut = async (goal) => {
    if (await ask({ title: 'Take out this goal?', action: 'Take it out', danger: true, body: goal.title })) await act(goal, () => supabase.rpc('withdraw_sport_goal', { p_school_id: school.id, p_id: goal.id }), 'The goal is taken out.');
  };
  return (
    <ul className="sp-rows" aria-label="Goals">
      {goals.map((goal) => {
        const state = goalState(goal);
        const mine = sports.some((one) => one.id === goal.sport_id);
        const progress = goalProgress(goal);
        return (
          <li key={goal.id} className="sp-goal">
            <span><strong>{goal.title}</strong> <Badge tone={state.tone}>{state.label}</Badge>{(several || progress) && <span className="ui-small">{[several && `${goal.sport}.`, progress].filter(Boolean).join(' ')}</span>}</span>
            {mine && (
              <span className="sp-acts">
                {goal.words && termKey(goal) <= now && (
                  <span className="sp-acts" role="group" aria-label={`How it went: ${goal.title}`}>
                    {GOAL_OUTCOMES.map((one) => <button key={one.id} type="button" className="sp-chip" aria-pressed={goal.outcome === one.id} disabled={busy === goal.id} onClick={() => act(goal, () => supabase.rpc('set_sport_goal_outcome', { p_school_id: school.id, p_id: goal.id, p_outcome: goal.outcome === one.id ? '' : one.id }))}>{one.label}</button>)}
                  </span>
                )}
                {termKey(goal) >= now && <Button small variant="quiet" aria-label={`Change the goal: ${goal.title}`} onClick={() => onChange(goal)}>Change</Button>}
                {termKey(goal) >= now && <Button small variant="quiet" aria-label={`Take out the goal: ${goal.title}`} disabled={busy === goal.id} onClick={() => takeOut(goal)}>Take out</Button>}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// What they did in the term: bests, results and tests.
function Done({ data, find }) {
  return (
    <>
      <Section title="Matches and meets">
        {!data.results.length ? <p>None with a result in this term.</p> : (
          <>
            {data.bests.length > 0 && (
              <Table
                label="Best of the term" rows={data.bests} rowKey={(one) => one.event_id} most={6}
                columns={[
                  { key: 'event', label: 'Event', render: (one) => <>{one.event}<span className="ui-small">{one.sport}</span></> },
                  { key: 'value', label: 'Best this term', align: 'right', render: (one) => <>{markInWords(one.value, one.measured)}<span className="ui-small">{longDate(one.day)}</span></> },
                  { key: 'before', label: 'Best before', align: 'right', render: (one) => (one.before === null ? '–' : markInWords(one.before, one.measured)) },
                  { key: 'is_best', label: 'Personal best', isWide: true, render: (one) => (one.is_best ? <Badge tone="good">New</Badge> : '–') },
                ]}
              />
            )}
            <Table
              label="Results of the term" rows={data.results.map((one, i) => ({ ...one, id: i }))} most={8}
              columns={[
                { key: 'title', label: 'Match or meet', render: (one) => <><PageLink page={find('sports-fixture')} open={{ fixture: one.fixture_id }} className="ui-link">{one.title}</PageLink><span className="ui-small">{[one.event || one.sport, longDate(one.day)].join(', ')}</span></> },
                { key: 'result', label: 'Result', render: ownResult },
              ]}
            />
          </>
        )}
      </Section>
      {data.tests.length > 0 && (
        <Section title="Fitness tests">
          <Table
            label="Fitness tests of the term" rows={data.tests} rowKey={(one) => one.test}
            columns={[{ key: 'test', label: 'Test' }, { key: 'value', label: 'Result', align: 'right', render: (one) => figureWithUnit(one.value, one.unit) }, { key: 'day', label: 'On', align: 'right', render: (one) => longDate(one.day) }]}
          />
        </Section>
      )}
    </>
  );
}
