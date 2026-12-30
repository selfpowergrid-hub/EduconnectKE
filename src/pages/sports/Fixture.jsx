import { useState } from 'react';
import { ArrowLeft, CalendarX, FileSpreadsheet, PenLine, Printer, SearchX } from 'lucide-react';
import '../../components/sports/sports.css';
import AthleteWindow from '../../components/sports/AthleteWindow';
import EntryPicker from '../../components/sports/EntryPicker';
import FixtureBus from '../../components/sports/FixtureBus';
import FixtureWindow from '../../components/sports/FixtureWindow';
import MatchSheet from '../../components/sports/MatchSheet';
import MeetSheet from '../../components/sports/MeetSheet';
import TeamPicker from '../../components/sports/TeamPicker';
import { saveExcel } from '../../lib/excel';
import { className, count, dayOf, longDate } from '../../lib/format';
import { usePhotos } from '../../lib/photos';
import { printTeam } from '../../lib/printSports';
import { get, saveProblem } from '../../lib/saving';
import { ageOn, fullDate, stageInWords, timeRange, weekdayOf, whereInWords, whoseInWords } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Notice, useAsk, useToast, Waiting } from '../../ui';

const LOOKS_LIKE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// One fixture: its team or events, how it went, and the team list to take along.
export default function Fixture({ about, ...props }) {
  return <OneFixture key={about.fixture} id={about.fixture} {...props} />;
}

function OneFixture({ id, school, access }) {
  const ask = useAsk();
  const say = useToast();
  const [fixture, setFixture] = useState(undefined);
  const load = useLoad(LOOKS_LIKE_ID.test(id) ? `${school.id} ${id}` : null, () => get(supabase.rpc('get_sports_fixture', { p_school_id: school.id, p_id: id })), setFixture);
  // What a change of the fixture needs: the squads, sports and venues.
  const [lists, setLists] = useState(null);
  useLoad(fixture?.may_work ? `${school.id} lists` : null, () => get(supabase.rpc('get_sports_fixtures', { p_school_id: school.id, p_from: fixture.day, p_to: fixture.day })), setLists);
  const [open, setOpen] = useState(null); // 'change' | 'team' | { event }
  const [athlete, setAthlete] = useState(null);
  const back = <PageLink page={access.find('sports-fixtures')} className="sp-back"><ArrowLeft size={18} />Fixtures</PageLink>;

  if (fixture === null || !LOOKS_LIKE_ID.test(id)) {
    return (
      <div className="ui ui-page" data-department="sports">
        {back}
        <h1 className="ui-page-title" tabIndex={-1}>Fixture</h1>
        <EmptyState icon={SearchX} title="This fixture is not here">{access.can('sports.see') ? 'The address is not complete.' : 'You see the fixtures of your squads and athletes.'}</EmptyState>
      </div>
    );
  }
  if (!fixture) return <div className="ui ui-page" data-department="sports">{back}<h1 className="ui-page-title" tabIndex={-1}>Fixture</h1><Waiting label="Loading the fixture" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The fixture did not load.</Waiting></div>;

  const today = dayOf();
  const mayWork = fixture.may_work && !fixture.cancelled;
  // The kind stands in the title already, but for a competition with a name of its own.
  const facts = [whoseInWords(fixture), fixture.name && stageInWords(fixture.stage), `${weekdayOf(fixture.day)} ${longDate(fixture.day)}`,
    fixture.starts && timeRange(fixture.starts, fixture.minutes), whereInWords(fixture), `Term ${fixture.term}`].filter(Boolean).join(' · ');
  const callOff = async () => {
    if (!await ask({ title: 'Call off this fixture?', action: 'Call it off', danger: true, body: 'It stays in the list, marked as called off, and frees the venue.' })) return;
    try {
      await get(supabase.rpc('cancel_sport_fixture', { p_school_id: school.id, p_id: fixture.id }));
      await load.reload();
      say('The fixture is called off.');
    } catch (error) {
      say(saveProblem(error), 'bad');
    }
  };
  const sheet = fixture.results_by === 'events'
    ? <MeetSheet fixture={fixture} school={school} onEnter={(event) => setOpen({ event })} onSaved={load.reload} onAthlete={setAthlete} />
    : <MatchSheet fixture={fixture} school={school} onPick={() => setOpen('team')} onSaved={load.reload} onAthlete={setAthlete} />;

  return (
    <div className="ui ui-page" data-department="sports">
      {back}
      <div className="sp-head">
        <div>
          <h1 className="ui-page-title" tabIndex={-1}>{fixture.title}</h1>
          <p>{facts}</p>
          {fixture.born_from && <p>Born on or after {fullDate(fixture.born_from)}.</p>}
          {fixture.day > today && fixture.note && <p>{fixture.note}</p>}
        </div>
        {mayWork && (
          <div className="ui-actions">
            <Button icon={PenLine} onClick={() => setOpen('change')} disabled={!lists}>Change</Button>
            {!fixture.results && <Button icon={CalendarX} onClick={callOff}>Call off</Button>}
          </div>
        )}
      </div>
      {fixture.cancelled && <Notice tone="warn">This fixture was called off.</Notice>}
      {load.status === 'failed' && <Notice tone="bad" action={<Button small onClick={load.reload}>Try again</Button>}>This may be out of date. Check your internet connection.</Notice>}
      {fixture.entries.length > 0 && fixture.may_work && !fixture.cancelled && <TeamPapers fixture={fixture} school={school} />}
      {fixture.is_away && <FixtureBus fixture={fixture} school={school} />}
      {sheet}
      {open === 'change' && lists && <FixtureWindow fixture={fixture} squads={lists.squads} sports={lists.sports} venues={lists.venues} wholeSports={lists.whole_sports} school={school} onClose={() => { setOpen(null); load.reload(); }} onSaved={load.reload} />}
      {open === 'team' && <TeamPicker fixture={fixture} school={school} onClose={() => { setOpen(null); load.reload(); }} onSaved={load.reload} />}
      {open?.event !== undefined && <EntryPicker fixture={fixture} event={open.event} school={school} onClose={() => { setOpen(null); load.reload(); }} onSaved={load.reload} />}
      {athlete && <AthleteWindow key={athlete} open id={athlete} school={school} access={access} onClose={() => { setAthlete(null); load.reload(); }} />}
    </div>
  );
}

// The list to take to the match: who is picked and may play, with their dates of birth, UPI and
// photos. Who may not play is left off, and said.
function TeamPapers({ fixture, school }) {
  const say = useToast();
  const [logo, setLogo] = useState(null);
  const crest = useLoad(school.id, async () => (await supabase.from('school_information').select('logo_url').eq('school_id', school.id).maybeSingle()).data?.logo_url || null, setLogo);
  const events = Object.fromEntries(fixture.events.map((one) => [one.id, one.name]));
  // One line for each athlete, with the events they are in.
  const people = [...new Map(fixture.entries.map((one) => [one.student_id, one])).values()].map((one) => ({
    ...one,
    position: fixture.results_by === 'events' ? fixture.entries.filter((e) => e.student_id === one.student_id).map((e) => events[e.event_id]).join(', ')
      : [one.is_reserve && 'Reserve', one.position].filter(Boolean).join(', '),
  }));
  const playing = people.filter((one) => fixture.day < dayOf() || !one.reasons.length);
  const left = people.length - playing.length;
  const photos = usePhotos(playing.map((one) => one.photo_path));
  const print = () => {
    if (photos.status === 'failed') {
      say('The photos did not load. Check your internet connection, then press again.', 'bad');
      photos.reload();
      return;
    }
    const opened = printTeam({
      school, logo, heading: fixture.squad || fixture.sport, occasion: fixture.title, born: fixture.born_from || '', day: fixture.day, match: fixture.day,
      members: playing.map((one) => ({ ...one, photo: photos.of(one.photo_path) })),
    });
    if (!opened) say('The browser did not open the window to print. Allow pop-up windows for this page, then press again.', 'bad');
    else if (left) say(`${count(left, 'athlete')} left off: they may not play.`);
  };
  const excel = async () => {
    try {
      await saveExcel({
        name: `Team ${fixture.title}`, sheet: 'Team',
        headings: ['Adm. no.', 'Name', 'Class', 'Date of birth', 'Age', 'UPI', 'Birth certificate', fixture.results_by === 'events' ? 'Events' : 'Position'],
        rows: playing.map((one) => [one.adm_no, one.name, className(one.level_id, one.stream), one.date_of_birth ? fullDate(one.date_of_birth) : '', ageOn(one.date_of_birth, fixture.day) ?? '', one.upi_number || '', one.birth_cert_no || '', one.position || '']),
      });
    } catch (error) {
      console.error('The Excel file was not made:', error);
      say('The Excel file was not made. Check your internet connection, then try again.', 'bad');
    }
  };
  return (
    <div className="ui-actions">
      <Button icon={Printer} disabled={crest.status === 'loading' || photos.status === 'loading' || !playing.length} onClick={print}>Print the team list</Button>
      <Button icon={FileSpreadsheet} disabled={!playing.length} onClick={excel}>Excel</Button>
      {left > 0 && <Badge tone="warn">{count(left, 'athlete')} may not play</Badge>}
    </div>
  );
}
