import { useState } from 'react';
import { Star } from 'lucide-react';
import '../../components/sports/sports.css';
import Listing from '../../components/common/Listing';
import SheetButtons from '../../components/common/SheetButtons';
import TalentWindow from '../../components/sports/TalentWindow';
import { className, count } from '../../lib/format';
import { get } from '../../lib/saving';
import { fullDate, reasonInWords, sportYear, STATUS_TONES, STATUSES } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useWanted } from '../../lib/useWanted';
import { PageLink } from '../../shell/Menus';
import { Badge, Field, Notice, Waiting } from '../../ui';

const born = (learner) => (learner.date_of_birth ? fullDate(learner.date_of_birth).replace(/^\d+ /, '') : '');
const slotsInWords = (slots) => slots.filter((one) => one.sport).map((one) => `${one.sport}: ${STATUSES[one.status].toLowerCase()}`).join('; ');

// Sports, Talent list: who stands out, why, and what was decided. A coach sees it for their sports.
export default function Talent({ school, access }) {
  const year = sportYear();
  const [data, setData] = useState(null);
  const load = useLoad(`${school.id} ${year}`, () => get(supabase.rpc('get_sports_talent', { p_school_id: school.id, p_year: year })), setData);
  const [sport, setSport] = useState('');
  const [wanted, opened] = useWanted('learner', 'show');
  const [chosen, setChosen] = useState(null);
  const learner = chosen || wanted?.learner || null;
  const hide = () => { setChosen(null); if (wanted?.learner) opened(); };

  // With a sport chosen, only those it concerns, and where they stand in it.
  const rows = (data?.learners || []).filter((one) => !sport || one.slots.some((slot) => slot.sport_id === sport)).map((one) => {
    const slots = sport ? one.slots.filter((slot) => slot.sport_id === sport) : one.slots;
    return { ...one, id: one.student_id, slots, status: sport ? slots[0].status : one.status };
  });
  const has = (status) => ({ name: STATUSES[status], test: (one) => one.status === status, none: `Nobody is ${status === 'new' ? 'waiting to be looked at' : status === 'trial' ? 'on trial' : status === 'watch' ? 'being watched' : status === 'squad' ? 'in a squad already' : 'set aside'}.` });
  const filter = {
    label: 'Show', start: wanted?.show || (rows.some((one) => one.status === 'new') ? 'new' : 'all'),
    options: { new: has('new'), trial: has('trial'), watch: has('watch'), squad: has('squad'), not_now: has('not_now'), all: { name: 'Everyone on the list' } },
  };
  const why = (one) => (one.reasons.length ? one.reasons.map(reasonInWords) : ['Decided before']);
  const sheet = (found) => () => ({
    title: `Talent list ${year}, ${school.schoolName}`, name: `Talent list ${year}`,
    headings: ['Adm. no.', 'Name', 'Class', 'Born', 'Why', 'Sports', 'Stands'],
    rows: found.map((one) => [one.adm_no, one.name, className(one.level_id, one.stream), born(one), why(one).join('. '), slotsInWords(one.slots), STATUSES[one.status]]),
    write: String,
  });
  const rule = data?.rule;
  const noSquad = data && !data.all && !data.sports.length;

  return (
    <div className="ui ui-page" data-department="sports">
      {data?.unranked > 0 && data.all && <Notice tone="warn">{count(data.unranked, 'learner tested has', 'learners tested have')} no date of birth, or no Boy or Girl, so they are not compared. Add it in the learner’s details, under People.</Notice>}
      <Listing
        key={data ? 'ready' : 'loading'} title="Talent list" rows={rows} textOf={(one) => `${one.name} ${one.adm_no} ${slotsInWords(one.slots)}`} placeholder="Name, number or sport" filter={filter}
        first={data && data.sports.length > 1 && (
          <Field as="select" label="Sport" value={sport} onChange={(event) => setSport(event.target.value)}>
            <option value="">{data.all ? 'All sports' : 'All my sports'}</option>
            {data.sports.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </Field>
        )}
        instead={load.status !== 'ready' && !data && <Waiting label="Loading the talent list" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The talent list did not load.</Waiting>}
        describe={(found) => count(found.length, 'learner')}
        actions={(found) => <SheetButtons school={school} disabled={load.status !== 'ready' || !found.length} sheet={sheet(found)} />}
        empty={noSquad ? { icon: Star, title: 'You do not coach a squad yet', text: 'The list shows the learners who may suit the sports of your squads.' }
          : { icon: Star, title: 'Nobody is on the list yet', text: data?.all ? 'Learners come onto it from testing days, and when a teacher names them.' : 'Learners who may suit your sports show here.' }}
        columns={[
          {
            key: 'name', label: 'Learner',
            render: (one) => <><button type="button" className="ui-link" onClick={() => setChosen(one.student_id)}>{one.name}</button><span className="ui-small">{[one.adm_no, className(one.level_id, one.stream), born(one) && `born ${born(one)}`].filter(Boolean).join(', ')}</span><span className="ui-small ui-phone-only">{why(one)[0]}</span></>,
          },
          { key: 'why', label: 'Why', isWide: true, render: (one) => { const all = why(one); return <>{all.slice(0, 2).map((text, i) => <span key={i} className="sp-reason">{text}</span>)}{all.length > 2 && <span className="ui-small">and {all.length - 2} more</span>}</>; } },
          { key: 'sports', label: 'Sports', isWide: true, render: (one) => one.slots.filter((slot) => slot.sport).map((slot) => <span key={slot.sport_id} className="sp-reason">{slot.sport}<span className="ui-small">{STATUSES[slot.status]}</span></span>) },
          { key: 'status', label: 'Stands', render: (one) => <span className="sp-status"><Badge tone={STATUS_TONES[one.status]}>{STATUSES[one.status]}</Badge></span> },
        ]}
      />
      {rule && data.learners.length > 0 && (
        <p className="ui-small">
          On the list for a test: the best {rule.percent} in 100 or the first {rule.places} of their age and sex, where at least {rule.least} did it, and those who improved the most.
          {access.find('sports-settings') && <> <PageLink page={access.find('sports-settings')} className="ui-link">Change this</PageLink></>}
        </p>
      )}
      {learner && <TalentWindow key={learner} id={learner} school={school} access={access} year={year} onClose={hide} onChanged={load.reload} />}
    </div>
  );
}
