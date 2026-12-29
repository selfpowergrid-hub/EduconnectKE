import { useState } from 'react';
import { Medal, Plus, Trophy } from 'lucide-react';
import '../../components/sports/sports.css';
import SheetButtons from '../../components/common/SheetButtons';
import RecordWindow from '../../components/sports/RecordWindow';
import { className, count, dayOf, longDate } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { markInWords, matchInWords, ordinal, outcomeInWords, sportYear, whoseInWords } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Field, Section, Table, Tabs, useAsk, useToast, Waiting } from '../../ui';

const TABS = [{ id: 'records', label: 'School records' }, { id: 'results', label: 'Season results' }, { id: 'medals', label: 'Medals' }];
const ALL = 'all';
const SEX = { F: 'Girls', M: 'Boys' };
const whenInWords = (one) => (one.record_id ? (one.year ? String(one.year) : '') : [one.competition, longDate(one.day, new Date(0))].filter(Boolean).join(', '));
const resultOf = (line) => [line.value !== null && markInWords(line.value, line.measured), line.outcome && outcomeInWords(line.outcome), line.scored > 0 && `Scored ${line.scored}`].filter(Boolean).join(' ');

// Sports, Results and records: the school records, what was done in a year, and the medals.
export default function Records({ school, access }) {
  const [tab, setTab] = useState('records');
  const [year, setYear] = useState(() => sportYear());
  return (
    <div className="ui ui-page" data-department="sports">
      <Tabs label="What to show" tabs={TABS} value={tab} onChange={setTab}>
        <div className="sp-tabbed">
          {tab === 'records' ? <SchoolRecords school={school} access={access} />
            : <Season school={school} access={access} year={year} setYear={setYear} show={tab} />}
        </div>
      </Tabs>
    </div>
  );
}

function SchoolRecords({ school, access }) {
  const ask = useAsk();
  const say = useToast();
  const [data, setData] = useState(null);
  const load = useLoad(school.id, () => get(supabase.rpc('get_sports_records', { p_school_id: school.id })), setData);
  const [sport, setSport] = useState(ALL);
  const [adding, setAdding] = useState(false);
  if (!data) return <Waiting label="Loading the records" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The records did not load.</Waiting>;

  const mayEdit = access.can('sports.edit');
  const sports = [...new Set(data.records.map((one) => one.sport))];
  const rows = data.records.filter((one) => sport === ALL || one.sport === sport).map((one) => ({ ...one, id: `${one.event_id} ${one.sex}` }));
  const typed = data.typed.filter((one) => sport === ALL || one.sport === sport);
  const sheet = () => ({
    title: `School records, on ${longDate(dayOf(), new Date(0))}`, name: 'School records', headings: ['Sport', 'Event', 'For', 'Record', 'Held by', 'Year', 'Set at'],
    rows: rows.map((one) => [one.sport, one.event, SEX[one.sex], markInWords(one.value, one.measured), one.holder, one.year || '', one.record_id ? '' : [one.competition, longDate(one.day, new Date(0))].join(', ')]),
    write: String,
  });
  const takeOut = async (record) => {
    if (!await ask({ title: `Take out the record of ${record.holder}?`, action: 'Take it out', danger: true, body: `${record.event}, ${SEX[record.sex].toLowerCase()}: ${markInWords(record.value, record.measured)}. Use this for a mistake.` })) return;
    try {
      await get(supabase.rpc('withdraw_sport_record', { p_school_id: school.id, p_id: record.id }));
      await load.reload();
      say('The record is taken out.');
    } catch (error) {
      say(saveProblem(error), 'bad');
    }
  };

  return (
    <>
      {sports.length > 1 && (
        <div className="ui-filters">
          <Field as="select" label="Sport" value={sport} onChange={(event) => setSport(event.target.value)}>
            <option value={ALL}>All sports</option>
            {sports.map((one) => <option key={one} value={one}>{one}</option>)}
          </Field>
        </div>
      )}
      <Section
        title="School records" description="The best of each event, for girls and for boys. They are worked out from the results, and from those typed from before."
        actions={<>{mayEdit && data.events.length > 0 && <Button icon={Plus} onClick={() => setAdding(true)}>Add a record from before</Button>}<SheetButtons school={school} disabled={!rows.length} sheet={sheet} /></>}
      >
        {!rows.length ? (
          <EmptyState icon={Trophy} title="No record yet">{data.events.length ? 'They appear as results are typed for events such as a sprint or a jump.' : 'Records are of events, such as athletics and swimming. Add a sport with events first.'}</EmptyState>
        ) : (
          <Table
            label="School records" rows={rows}
            columns={[
              { key: 'event', label: 'Event', render: (one) => <>{one.event}<span className="ui-small">{one.sport}, {SEX[one.sex].toLowerCase()}</span></> },
              { key: 'value', label: 'Record', align: 'right', render: (one) => <strong>{markInWords(one.value, one.measured)}</strong> },
              { key: 'holder', label: 'Held by', render: (one) => <>{one.holder}<span className="ui-small ui-phone-only">{whenInWords(one)}</span></> },
              { key: 'when', label: 'When', isWide: true, render: (one) => whenInWords(one) },
            ]}
          />
        )}
      </Section>
      {mayEdit && typed.length > 0 && (
        <Section title="Typed from before" description="Take out one that was typed by mistake.">
          <ul className="sp-rows" aria-label="Typed from before">
            {typed.map((one) => (
              <li key={one.id}>
                <span>{one.event}, {SEX[one.sex].toLowerCase()}: {markInWords(one.value, one.measured)}<span className="ui-small">{[one.holder, one.year, one.note].filter(Boolean).join(' · ')}</span></span>
                <Button small variant="quiet" aria-label={`Take out the record of ${one.holder} in ${one.event}`} onClick={() => takeOut(one)}>Take out</Button>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {adding && <RecordWindow events={data.events} school={school} onClose={() => setAdding(false)} onSaved={load.reload} />}
    </>
  );
}

// The results of a year of sport, or its medals.
function Season({ school, access, year, setYear, show }) {
  const [found, setFound] = useState(null);
  const load = useLoad(`${school.id} ${year}`, async () => ({ year, ...(await get(supabase.rpc('get_sports_results', { p_school_id: school.id, p_year: year }))) }), setFound);
  const here = found?.year === year ? found : null;
  const whose = access.can('sports.see') ? '' : ', of your squads and athletes'; // a coach gets no others
  const now = sportYear();
  const years = Array.from({ length: Math.max(1, now - 2025) }, (_, i) => now - i); // the first fixtures are of 2026
  return (
    <>
      <div className="ui-filters">
        <Field as="select" label="Year of sport" value={year} onChange={(event) => setYear(Number(event.target.value))}>
          {years.map((one) => <option key={one} value={one}>{one}</option>)}
        </Field>
      </div>
      {!here ? <Waiting label="Loading the results" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The results did not load.</Waiting>
        : show === 'results' ? <Results school={school} access={access} year={year} fixtures={here.fixtures} whose={whose} />
        : <Medals school={school} year={year} medals={here.medals} whose={whose} />}
    </>
  );
}

function Results({ school, access, year, fixtures, whose }) {
  const rows = fixtures.flatMap((one) => {
    const start = [longDate(one.day, new Date(0)), one.title, whoseInWords(one)];
    const team = (matchInWords(one) || one.team_place) ? [[...start, 'The team', '', matchInWords(one), one.team_place || '']] : [];
    return [...team, ...one.lines.map((line) => [...start, line.name, line.event || '', resultOf(line), line.place || ''])];
  });
  const sheet = () => ({ title: `Results of ${year}`, name: `Results ${year}`, headings: ['Date', 'Fixture', 'Squad', 'Athlete', 'Event', 'Result', 'Place'], rows, write: String });
  if (!fixtures.length) return <EmptyState icon={Trophy} title={`No result in ${year}`}>Type the result of a fixture, and it shows here.</EmptyState>;
  return (
    <Section title={`Results of ${year}`} description={`${count(fixtures.length, 'fixture')}${whose}`} actions={<SheetButtons school={school} disabled={!rows.length} sheet={sheet} />}>
      {[...fixtures].reverse().map((one) => (
        <div key={one.id} className="sp-part">
          <h3><PageLink page={access.find('sports-fixture')} open={{ fixture: one.id }} className="ui-link">{one.title}</PageLink></h3>
          <p className="ui-small">{[longDate(one.day, new Date(0)), whoseInWords(one)].join(' · ')} {matchInWords(one) && <Badge tone={one.our_score > one.their_score ? 'good' : one.our_score < one.their_score ? 'bad' : 'neutral'}>{matchInWords(one)}</Badge>} {one.team_place && <Badge>{ordinal(one.team_place)} place</Badge>}</p>
          {one.lines.length > 0 && (
            <ul className="sp-rows" aria-label={one.title}>
              {one.lines.map((line, i) => (
                <li key={i}>
                  <span>{line.name}{line.event && <span className="ui-small">{line.event}</span>}</span>
                  <span className="sp-state">{[resultOf(line), line.place && `${ordinal(line.place)}`].filter(Boolean).join(' · ')}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </Section>
  );
}

function Medals({ school, year, medals, whose }) {
  const rows = medals.map((one, i) => ({ ...one, id: i }));
  const counts = [1, 2, 3].map((place) => [place, medals.filter((one) => one.place === place).length]).filter(([, n]) => n);
  const sheet = () => ({
    title: `Medals of ${year}`, name: `Medals ${year}`, headings: ['Place', 'Adm. no.', 'Name', 'Class', 'Sport', 'Event', 'Competition', 'Date'],
    rows: rows.map((one) => [ordinal(one.place), one.adm_no, one.name, className(one.level_id, one.stream), one.sport, one.event || 'The team', one.title, longDate(one.day, new Date(0))]),
    write: String,
  });
  if (!medals.length) return <EmptyState icon={Medal} title={`No medal in ${year}`}>The first three of an event, and a team that comes first, second or third, in a competition. Friendlies and league matches have none.</EmptyState>;
  return (
    <Section title={`Medals of ${year}`} description={`${counts.map(([place, n]) => `${n} ${['gold', 'silver', 'bronze'][place - 1]}`).join(', ')}${whose}`} actions={<SheetButtons school={school} sheet={sheet} />}>
      <Table
        label={`Medals of ${year}`} rows={rows}
        columns={[
          { key: 'place', label: 'Place', render: (one) => ordinal(one.place) },
          { key: 'name', label: 'Athlete', render: (one) => <>{one.name}<span className="ui-small">{[one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span></> },
          { key: 'event', label: 'Event', render: (one) => <>{one.event || 'The team'}<span className="ui-small">{one.sport}</span></> },
          { key: 'title', label: 'Competition', isWide: true },
          { key: 'day', label: 'Date', isWide: true, render: (one) => longDate(one.day, new Date(0)) },
        ]}
      />
    </Section>
  );
}
