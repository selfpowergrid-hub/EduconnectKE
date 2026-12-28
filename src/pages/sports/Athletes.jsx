import { useState } from 'react';
import { Medal } from 'lucide-react';
import '../../components/sports/sports.css';
import Listing from '../../components/common/Listing';
import SheetButtons from '../../components/common/SheetButtons';
import AthleteWindow from '../../components/sports/AthleteWindow';
import { className, count, dayOf, longDate } from '../../lib/format';
import { byClass } from '../../lib/schoolLevels';
import { get } from '../../lib/saving';
import { ageOn, consentInWords, isOut, squadName, sportYear } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { together, useLoad } from '../../lib/useLoad';
import { useWanted } from '../../lib/useWanted';
import { Badge, Waiting } from '../../ui';

const HEADINGS = ['Adm. no.', 'Name', 'Class', 'Gender', 'Date of birth', 'Age', 'Squads', `Consent`];
const genderWord = { M: 'Boy', F: 'Girl' };

// Sports, Athletes: everyone who is in a squad, with their age, what their parent agreed to and
// whether they are fit.
export default function Athletes({ school, access }) {
  const year = sportYear();
  const [rows, setRows] = useState([]);
  const own = useLoad(`${school.id} ${year}`, () => get(supabase.rpc('get_sports_athletes', { p_school_id: school.id, p_year: year })), (found) => setRows(found.map((one) => ({ ...one, id: one.student_id }))));
  const [records, setRecords] = useState([]);
  const unfit = useLoad(school.id, () => get(supabase.rpc('get_sports_not_fit', { p_school_id: school.id, p_past: false })), setRecords);
  const load = together(own, unfit);
  const today = dayOf();
  const out = new Set(records.filter((one) => isOut(one, today)).map((one) => one.student_id));
  const listed = rows.map((one) => ({ ...one, out: out.has(one.student_id) }));
  const [wanted, opened] = useWanted('athlete', 'show');
  const [chosen, setChosen] = useState(null);
  const athlete = chosen || (wanted?.athlete ? wanted.athlete : null);
  const hide = () => { setChosen(null); if (wanted?.athlete) opened(); };
  const squadsOf = (one) => one.squads.map(squadName).join('; ');
  const sheet = (found) => () => ({
    title: `Athletes of ${school.schoolName}`, name: 'Athletes', headings: HEADINGS,
    rows: found.map((one) => [one.adm_no, one.name, className(one.level_id, one.stream), genderWord[one.gender] || '', one.date_of_birth ? longDate(one.date_of_birth, new Date(0)) : '', ageOn(one.date_of_birth) ?? '', squadsOf(one), consentInWords(one.consent)]),
    write: String,
  });
  const filter = {
    label: 'Show', start: wanted?.show || 'all',
    options: {
      all: { name: 'All athletes' },
      unsigned: { name: 'No consent to play', test: (one) => !one.consent?.may_play, none: 'Every athlete may play.' },
      unfit: { name: 'Not fit now', test: (one) => one.out, none: 'Nobody is marked not fit.' },
      undated: { name: 'No date of birth', test: (one) => !one.date_of_birth, none: 'Every athlete has a date of birth.' },
      several: { name: 'In two squads or more', test: (one) => one.squads.length > 1, none: 'Nobody is in two squads.' },
      classes: { name: 'In order of class', sort: byClass },
    },
  };
  return (
    <div className="ui ui-page" data-department="sports">
      <Listing
        key={wanted?.show || 'all'} title="Athletes" rows={listed} textOf={(one) => `${one.name} ${one.adm_no} ${squadsOf(one)}`} placeholder="Name, number or squad" filter={filter}
        instead={load.status !== 'ready' && <Waiting label="Loading the athletes" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The athletes did not load.</Waiting>}
        describe={(found) => count(found.length, 'athlete')}
        actions={(found) => <SheetButtons school={school} disabled={load.status !== 'ready' || !found.length} sheet={sheet(found)} />}
        empty={{ icon: Medal, title: 'No athletes yet', text: access.can('sports.see') ? 'Whoever is added to a squad shows here.' : 'The learners of your squads show here.' }}
        columns={[
          { key: 'name', label: 'Name', render: (one) => <><button type="button" className="ui-link" onClick={() => setChosen(one.student_id)}>{one.name}</button><span className="ui-small">{[one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span>{one.out && <span className="ui-small"><Badge tone="bad">Not fit</Badge></span>}<span className="ui-small ui-phone-only"><Badge tone={one.consent?.may_play ? 'good' : 'warn'}>{consentInWords(one.consent)}</Badge></span></> },
          { key: 'age', label: 'Age', align: 'right', render: (one) => ageOn(one.date_of_birth) ?? '–' },
          { key: 'squads', label: 'Squads', render: (one) => squadsOf(one) },
          { key: 'consent', label: 'Consent', isWide: true, render: (one) => <Badge tone={one.consent?.may_play ? 'good' : 'warn'}>{consentInWords(one.consent)}</Badge> },
        ]}
      />
      {athlete && <AthleteWindow key={athlete} open id={athlete} school={school} access={access} onClose={hide} onChanged={async () => { await own.reload(); await unfit.reload(); }} />}
    </div>
  );
}
