import { useState } from 'react';
import { GraduationCap, Plus } from 'lucide-react';
import '../../components/sports/sports.css';
import Listing from '../../components/common/Listing';
import SheetButtons from '../../components/common/SheetButtons';
import ScholarshipWindow from '../../components/sports/ScholarshipWindow';
import { className, count, dayAfter, dayOf, longDate } from '../../lib/format';
import { printWideList } from '../../lib/printSports';
import { shortDay } from '../../lib/printLibrary';
import { get } from '../../lib/saving';
import { averageInWords, FELL, fullDate, sportTerm, termKey, trainingInWords } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Waiting } from '../../ui';

// Sports, Scholarships: who holds one, until when, and what the school looks at when it is renewed.
export default function Scholarships({ school, access }) {
  const [data, setData] = useState(null);
  const load = useLoad(school.id, () => get(supabase.rpc('get_sports_scholarships', { p_school_id: school.id })), setData);
  const [open, setOpen] = useState(null); // 'new', or the one that is changed
  const mayEdit = access.can('sports.edit');
  const today = dayOf();
  const rows = data?.holders || [];
  const lasts = (one) => (!one.at_school ? 'Left the school' : one.from_day > today ? `From ${fullDate(one.from_day)}` : !one.until_day ? 'No last day' : one.holds ? `Until ${fullDate(one.until_day)}` : `Ended ${fullDate(one.until_day)}`);
  const tone = (one) => (!one.at_school || !one.holds ? 'neutral' : one.until_day && one.until_day <= dayAfter(today, 60) ? 'warn' : 'good');
  const filter = {
    label: 'Show', start: 'now',
    options: {
      now: { name: 'Held now', test: (one) => one.holds && one.at_school, none: 'Nobody holds one now.' },
      ending: { name: 'Ends within 60 days', test: (one) => one.holds && one.at_school && one.until_day && one.until_day <= dayAfter(today, 60), none: 'None ends in the next 60 days.' },
      fell: { name: `Average fell by ${-FELL} or more`, test: (one) => one.holds && one.at_school && one.average?.before && one.average.change <= FELL, none: 'Nobody’s average fell that much.' },
      all: { name: 'All, with those that ended' },
    },
  };
  const year = data?.year;
  const sheet = (found) => () => {
    const title = `Sports scholarships, on ${fullDate(today)}`;
    const headings = ['Adm. no.', 'Name', 'Class', 'Sport', 'Given by', 'From', 'Last day', 'It depends on', `Training in ${year}`, `Matches in ${year}`, `Medals in ${year}`, 'Average', 'Average of'];
    const rowsOf = found.map((one) => { const average = averageInWords(one.average); return [one.adm_no, one.name, className(one.level_id, one.stream), one.sport || 'Sport in general', one.given_by, shortDay(one.from_day), shortDay(one.until_day), one.note || '', trainingInWords(one.attendance), one.took_part, one.medals, average?.value || '', average?.of || '']; });
    return { name: 'Sports scholarships', headings, rows: rowsOf, onPrint: () => printWideList({ school, title, headings, rows: rowsOf }) };
  };
  return (
    <div className="ui ui-page" data-department="sports">
      <Listing
        title="Scholarships" rows={rows} textOf={(one) => `${one.name} ${one.adm_no} ${one.given_by} ${one.sport || ''}`} placeholder="Name, number or giver" filter={filter}
        instead={!data && <Waiting label="Loading the scholarships" rows={5} failed={load.status === 'failed'} onRetry={load.reload}>The scholarships did not load.</Waiting>}
        describe={(found) => count(found.length, 'scholarship')}
        actions={(found) => <>{mayEdit && <Button icon={Plus} variant="primary" disabled={!data} onClick={() => setOpen('new')}>Record a scholarship</Button>}<SheetButtons school={school} disabled={!found.length} sheet={sheet(found)} /></>}
        empty={{ icon: GraduationCap, title: 'No scholarship yet', text: 'Record who holds a sports scholarship, who gives it, and what it depends on.' }}
        columns={[
          { key: 'name', label: 'Name', render: (one) => <><PageLink page={access.find('sports-progress-athlete')} open={{ athlete: one.student_id, term: termKey(sportTerm()) }} className="ui-link">{one.name}</PageLink><span className="ui-small">{className(one.level_id, one.stream)}</span>{one.note && <span className="ui-small">{one.note}</span>}</> },
          { key: 'given', label: 'Given by', render: (one) => <>{one.given_by}<span className="ui-small">{one.sport || 'Sport in general'}</span><span className="ui-small ui-phone-only">{lasts(one)}</span>{mayEdit && <span className="ui-phone-only"><Button small aria-label={`Change the scholarship of ${one.name} from ${longDate(one.from_day)}`} onClick={() => setOpen(one)}>Change</Button></span>}</> },
          { key: 'until', label: 'Lasts', isWide: true, render: (one) => <Badge tone={tone(one)}>{lasts(one)}</Badge> },
          { key: 'did', label: `In ${year}`, isWide: true, render: (one) => <>Training: {trainingInWords(one.attendance)}<span className="ui-small">{count(one.took_part, 'match or meet', 'matches and meets')}, {count(one.medals, 'medal')}</span></> },
          { key: 'average', label: 'Average', align: 'right', render: (one) => { const average = averageInWords(one.average); return !average ? '–' : <>{average.value}<span className="ui-small ui-wide-only">{average.of}</span>{average.change && one.average.change !== 0 && <span className={one.average.change <= FELL ? 'ui-small ui-warn' : 'ui-small'}>{one.average.change > 0 ? 'Up' : 'Down'} {Math.abs(one.average.change)}</span>}</>; } },
          ...(mayEdit ? [{ key: 'act', label: 'Change', isWide: true, render: (one) => <Button small variant="quiet" aria-label={`Change the scholarship of ${one.name} from ${longDate(one.from_day)}`} onClick={() => setOpen(one)}>Change</Button> }] : []),
        ]}
      />
      {open && <ScholarshipWindow held={open === 'new' ? null : open} sports={data.sports} school={school} onClose={() => setOpen(null)} onSaved={load.reload} />}
    </div>
  );
}
