import { useState } from 'react';
import { Printer, Target } from 'lucide-react';
import '../../components/sports/sports.css';
import Listing from '../../components/common/Listing';
import SheetButtons from '../../components/common/SheetButtons';
import ReportsWindow from '../../components/sports/ReportsWindow';
import { className, count } from '../../lib/format';
import { byClass } from '../../lib/schoolLevels';
import { printWideList } from '../../lib/printSports';
import { get } from '../../lib/saving';
import { averageInWords, FELL, readTerm, sportTerm, squadName, termInWords, termKey, termsToChoose, trainingInWords } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useWanted } from '../../lib/useWanted';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Field, Waiting } from '../../ui';

const ALL = 'all';
const sum = (sports, key) => sports.reduce((n, one) => n + one[key], 0);

// Sports, Goals and reports: how the term goes for each athlete, with the average in class beside it.
export default function Progress({ school, access }) {
  const now = sportTerm();
  const [wanted] = useWanted('show', 'term');
  const [term, setTerm] = useState(() => readTerm(wanted?.term));
  const [squad, setSquad] = useState(ALL);
  const [printing, setPrinting] = useState(null);
  const [data, setData] = useState(null);
  const key = termKey(term);
  const load = useLoad(`${school.id} ${key}`, async () => ({ key, rows: await get(supabase.rpc('get_sports_progress', { p_school_id: school.id, p_year: term.year, p_term: term.term })) }), setData);
  const isHere = data?.key === key;
  const all = isHere ? data.rows.map((one) => ({ ...one, id: one.student_id })) : [];
  const squads = [...new Map(all.flatMap((one) => one.squads).map((one) => [one.id, one])).values()].sort((a, b) => squadName(a).localeCompare(squadName(b)));
  const rows = squad === ALL ? all : all.filter((one) => one.squads.some((each) => each.id === squad));
  const isNext = termKey(term) > termKey(now);
  // The sports for which this person sets goals and writes. Who only looks sees how it stands in all.
  const mine = (one) => (one.sports.some((each) => each.mine) ? one.sports.filter((each) => each.mine) : one.sports);
  const goalsOf = (one) => { const n = sum(one.sports, 'goals'); return !n ? 'None yet' : isNext ? count(n, 'goal') : `${sum(one.sports, 'reached')} of ${n} reached`; };
  const written = (one) => one.sports.filter((each) => each.written).length;
  const wordsOf = (one) => (written(one) === one.sports.length ? 'Written' : written(one) ? `${written(one)} of ${one.sports.length} written` : 'Not written');
  const filter = {
    label: 'Show', start: wanted?.show || ALL,
    options: {
      all: { name: 'All athletes' },
      nogoal: { name: 'No goal yet', test: (one) => mine(one).some((each) => !each.goals), none: 'Every athlete has a goal for this term.' },
      unwritten: { name: 'Coach has not written', test: (one) => mine(one).some((each) => !each.written), none: 'The coach has written about every athlete.' },
      fell: { name: `Average fell by ${-FELL} or more`, test: (one) => one.average && one.average.before && one.average.change <= FELL, none: 'Nobody’s average fell that much.' },
      classes: { name: 'In order of class', sort: byClass },
    },
  };
  const sheet = (found) => () => {
    const headings = ['Adm. no.', 'Name', 'Class', 'Squads', 'Goals', 'Training attended', 'Average', 'Average of', 'Change', 'Coach’s words'];
    const lines = found.map((one) => { const average = averageInWords(one.average); return [one.adm_no, one.name, className(one.level_id, one.stream), one.squads.map(squadName).join('; '), goalsOf(one), trainingInWords(one.attendance), average?.value || '', average?.of || '', average?.change || '', wordsOf(one)]; });
    return { name: `Sports ${termInWords(term)}`, headings, rows: lines, onPrint: () => printWideList({ school, title: `Goals and reports, ${termInWords(term)}`, headings, rows: lines }) };
  };
  const terms = termsToChoose(now);
  if (!terms.some((one) => termKey(one) === key)) terms.push(term);
  return (
    <div className="ui ui-page" data-department="sports">
      <Listing
        key={wanted?.show || ALL} title={`Athletes in ${termInWords(term)}`} label="Athletes" rows={rows} textOf={(one) => `${one.name} ${one.adm_no}`} placeholder="Name or number" filter={filter} isMany
        first={(
          <>
            <Field as="select" label="Term" value={key} onChange={(event) => setTerm(readTerm(event.target.value))}>
              {terms.map((one) => <option key={termKey(one)} value={termKey(one)}>{termInWords(one)}{termKey(one) === termKey(now) ? ' (now)' : ''}</option>)}
            </Field>
            {squads.length > 1 && (
              <Field as="select" label="Squad" value={squad} onChange={(event) => setSquad(event.target.value)}>
                <option value={ALL}>All squads</option>
                {squads.map((one) => <option key={one.id} value={one.id}>{squadName(one)}</option>)}
              </Field>
            )}
          </>
        )}
        instead={!isHere && <Waiting label="Loading the athletes" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The athletes did not load.</Waiting>}
        describe={(found) => count(found.length, 'athlete')}
        actions={(found) => <><Button icon={Printer} disabled={!isHere || !found.length || isNext} onClick={() => setPrinting(found.map((one) => one.student_id))}>Print the reports</Button><SheetButtons school={school} disabled={!isHere || !found.length} sheet={sheet(found)} /></>}
        empty={{ icon: Target, title: 'No athletes yet', text: access.can('sports.see') ? 'Whoever is added to a squad shows here.' : 'The athletes of your squads show here.' }}
        columns={[
          { key: 'name', label: 'Name', render: (one) => <><PageLink page={access.find('sports-progress-athlete')} open={{ athlete: one.student_id, term: key }} className="ui-link">{one.name}</PageLink><span className="ui-small">{className(one.level_id, one.stream)}</span><span className="ui-small ui-wide-only">{one.squads.map(squadName).join('; ')}</span></> },
          { key: 'goals', label: 'Goals', render: goalsOf },
          { key: 'training', label: 'Training', isWide: true, render: (one) => trainingInWords(one.attendance) },
          { key: 'average', label: 'Average', align: 'right', render: (one) => <Average average={one.average} /> },
          ...(isNext ? [] : [{ key: 'words', label: 'Coach’s words', isWide: true, render: (one) => <Badge tone={written(one) === one.sports.length ? 'good' : 'neutral'}>{wordsOf(one)}</Badge> }]),
        ]}
      />
      {printing && <ReportsWindow athletes={printing} term={term} school={school} onClose={() => setPrinting(null)} />}
    </div>
  );
}

function Average({ average }) {
  const words = averageInWords(average);
  if (!words) return '–';
  const fell = average.before && average.change <= FELL;
  return <>{words.value}<span className="ui-small ui-wide-only">{words.of}</span>{words.change && <span className={fell ? 'ui-small ui-warn' : 'ui-small'}>{average.change ? `${average.change > 0 ? 'Up' : 'Down'} ${Math.abs(average.change)}` : 'The same'}</span>}</>;
}
