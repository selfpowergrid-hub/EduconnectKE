import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardCheck, Plus } from 'lucide-react';
import '../../components/sports/sports.css';
import SheetButtons from '../../components/common/SheetButtons';
import AthleteWindow from '../../components/sports/AthleteWindow';
import SessionWindow from '../../components/sports/SessionWindow';
import { className, count, dayAfter, dayOf, longDate, termStart } from '../../lib/format';
import { get } from '../../lib/saving';
import { effortInWords, loadInWords, mondayOf, squadName, timeRange, weekdayOf } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useWanted } from '../../lib/useWanted';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Field, IconButton, Notice, Section, Table, Tabs, Waiting } from '../../ui';

const TABS = [{ id: 'sessions', label: 'Sessions' }, { id: 'attendance', label: 'Attendance' }];
const ALL = 'all';

// Sports, Training: the sessions of a week, with their registers, and how often each athlete came.
export default function Training({ school, access }) {
  const [tab, setTab] = useState('sessions');
  const [squad, setSquad] = useState(ALL);
  const [wanted, opened] = useWanted('squad');
  if (wanted) {
    opened();
    setSquad(wanted.squad);
  }
  return (
    <div className="ui ui-page" data-department="sports">
      <Tabs label="What to show" tabs={TABS} value={tab} onChange={setTab}>
        {tab === 'sessions' ? <Sessions {...{ school, access, squad, setSquad }} /> : <Came {...{ school, squad, setSquad }} />}
      </Tabs>
    </div>
  );
}

function Sessions({ school, access, squad, setSquad }) {
  const today = dayOf();
  const [monday, setMonday] = useState(() => mondayOf(today));
  const isThisWeek = monday === mondayOf(today);
  const [data, setData] = useState(null);
  const load = useLoad(`${school.id} ${monday}`, async () => ({ ...(await get(supabase.rpc('get_sports_training', { p_school_id: school.id, p_from: monday, p_to: dayAfter(monday, 6) }))), monday }), setData);
  // The week that is shown stays on the screen while it is asked for again, so nothing jumps.
  const here = data?.monday === monday ? data : null;
  // Who to look out for in that week, as it stands today or on its Monday.
  const [watch, setWatch] = useState(null);
  const warnings = useLoad(`${school.id} ${isThisWeek ? today : monday}`, async () => ({ monday, list: await get(supabase.rpc('get_sports_load_warnings', { p_school_id: school.id, p_day: isThisWeek ? today : monday })) }), setWatch);
  const [booking, setBooking] = useState(false);
  const [athlete, setAthlete] = useState(null);
  const reload = async () => { await load.reload(); warnings.reload(); };

  const squads = data?.squads || [];
  const mayBook = squads.some((one) => one.may_work);
  const shown = (here?.sessions || []).filter((one) => squad === ALL || one.squad_id === squad);
  const days = [...new Set(shown.map((one) => one.day))];
  const flags = watch?.monday === monday ? watch.list : [];

  const statusOf = (one) => {
    if (one.cancelled) return <Badge>Called off</Badge>;
    if (one.marked) return <Badge tone="good">{one.there} of {one.members} there</Badge>;
    if (one.day > today) return null;
    if (!one.may_work) return <span className="ui-small">No register</span>;
    return <PageLink page={access.find('sports-session')} open={{ session: one.id }} className="ui-button ui-button-small ui-button-secondary">Take the register</PageLink>;
  };

  return (
    <>
      <div className="ui-filters">
        <Field as="select" label="Squad" value={squad} onChange={(event) => setSquad(event.target.value)}>
          <option value={ALL}>All squads</option>
          {squads.map((one) => <option key={one.id} value={one.id}>{squadName(one)}</option>)}
        </Field>
        <div className="sp-week">
          <IconButton icon={ChevronLeft} label="The week before" onClick={() => setMonday(dayAfter(monday, -7))} />
          <p aria-live="polite">{longDate(monday)} to {longDate(dayAfter(monday, 6))}</p>
          <IconButton icon={ChevronRight} label="The week after" onClick={() => setMonday(dayAfter(monday, 7))} />
          {!isThisWeek && <Button small variant="quiet" onClick={() => setMonday(mondayOf(today))}>This week</Button>}
        </div>
        {mayBook && <Button icon={Plus} variant="primary" onClick={() => setBooking(true)}>New session</Button>}
      </div>

      {flags.length > 0 && (
        <Section title="Look out for" description="From the training of this week.">
          <ul className="sp-rows" aria-label="Look out for">
            {flags.map((one) => (
              <li key={one.student_id}>
                <span>
                  <button type="button" className="ui-link" onClick={() => setAthlete(one.student_id)}>{one.name}</button>
                  <span className="ui-small">{[one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span>
                  {loadInWords(one).map((line) => <span key={line} className="ui-small ui-warn">{line}</span>)}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {here && load.status === 'failed' && <Notice tone="bad" action={<Button small onClick={load.reload}>Try again</Button>}>This may be out of date. Check your internet connection.</Notice>}
      {!here ? <Waiting label="Loading the training" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The training did not load.</Waiting>
        : !days.length ? (
          <EmptyState icon={CalendarDays} title={squads.length ? `No training ${isThisWeek ? 'this week' : 'in this week'}` : 'No squad to train yet'}>
            {squads.length ? (mayBook ? 'Press “New session” to book one. It can repeat every week.' : 'The coaches book it here.') : 'Make a squad first, then book its training.'}
          </EmptyState>
        ) : days.map((day) => (
          <div key={day} className="sp-part">
            <h3>{weekdayOf(day)} {longDate(day)}{day === today && ' · today'}</h3>
            <ul className="sp-rows" aria-label={`${weekdayOf(day)} ${longDate(day)}`}>
              {shown.filter((one) => one.day === day).map((one) => (
                <li key={one.id} className={one.cancelled ? 'sp-off' : undefined}>
                  <span>
                    <PageLink page={access.find('sports-session')} open={{ session: one.id }} className="ui-link">{timeRange(one.starts, one.minutes)} · {squadName(one)}</PageLink>
                    <span className="ui-small">{[one.venue || 'Venue not said', effortInWords(one.effort), one.note].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="sp-state">{statusOf(one)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}

      {booking && <SessionWindow squads={squads} venues={data.venues} school={school} squad={squad === ALL ? '' : squad} day={isThisWeek ? today : monday} onClose={() => { setBooking(false); reload(); }} onSaved={reload} />}
      {athlete && <AthleteWindow key={athlete} open id={athlete} school={school} access={access} onClose={() => setAthlete(null)} onChanged={reload} />}
    </>
  );
}

const HEADINGS = ['Adm. no.', 'Name', 'Class', 'Marked', 'Present', 'Late', 'Absent', 'Excused', 'Attended'];

// How often each athlete of a squad came. Excused days do not count against them.
function Came({ school, squad, setSquad }) {
  const today = dayOf();
  const [from, setFrom] = useState(() => dayAfter(today, -30));
  const [to, setTo] = useState(today);
  const [squads, setSquads] = useState(null);
  const list = useLoad(school.id, async () => (await get(supabase.rpc('get_sports_training', { p_school_id: school.id, p_from: today, p_to: today }))).squads, setSquads);
  const chosen = squads?.find((one) => one.id === squad) || squads?.[0];
  const isRange = !!from && !!to && from <= to;
  const [found, setFound] = useState(null);
  const load = useLoad(chosen && isRange ? `${chosen.id} ${from} ${to}` : null, () => get(supabase.rpc('get_sports_attendance', { p_school_id: school.id, p_squad_id: chosen.id, p_from: from, p_to: to })), setFound);

  if (list.status !== 'ready') return <Waiting label="Loading the squads" rows={4} failed={list.status === 'failed'} onRetry={list.reload}>The squads did not load.</Waiting>;
  if (!squads.length) return <EmptyState icon={ClipboardCheck} title="No squad to show">The registers of squads show here.</EmptyState>;

  const rows = (load.status === 'ready' && found?.people ? found.people : []).map((one) => {
    const counted = one.present + one.late + one.absent;
    return { ...one, id: one.student_id, marked: counted + one.excused, rate: counted ? Math.round(((one.present + one.late) * 100) / counted) : null };
  }).sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101) || a.name.localeCompare(b.name));
  const sheet = () => ({
    title: `Training of ${squadName(chosen)}, ${longDate(from)} to ${longDate(to)}`, name: 'Training attendance', headings: HEADINGS,
    rows: rows.map((one) => [one.adm_no, one.name, className(one.level_id, one.stream), one.marked, one.present, one.late, one.absent, one.excused, one.rate === null ? '' : `${one.rate}%`]),
    write: String,
  });
  return (
    <>
      <div className="ui-filters-many">
        <Field as="select" label="Squad" value={chosen.id} onChange={(event) => setSquad(event.target.value)}>
          {squads.map((one) => <option key={one.id} value={one.id}>{squadName(one)}</option>)}
        </Field>
        <Field label="From" type="date" max={today} value={from} onChange={(event) => setFrom(event.target.value)} />
        <Field label="To" type="date" max={today} value={to} onChange={(event) => setTo(event.target.value)} />
        <Button onClick={() => { setFrom(termStart()); setTo(today); }}>This term</Button>
      </div>
      {!isRange ? <p className="ui-warn">Choose a first day, and a last day that is not before it.</p>
        : load.status !== 'ready' ? <Waiting label="Loading the registers" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The registers did not load.</Waiting>
        : !found?.sessions ? <EmptyState icon={ClipboardCheck} title={`No register of ${squadName(chosen)} on these days`}>Choose other days, or take a register first.</EmptyState>
        : (
          <Section title={squadName(chosen)} description={`${count(found.sessions, 'session')} with a register. The lowest attendance comes first. Excused days are not counted against anyone.`} actions={<SheetButtons school={school} disabled={!rows.length} sheet={sheet} />}>
            <Table
              label={`Training attendance of ${squadName(chosen)}`} rows={rows}
              columns={[
                { key: 'name', label: 'Athlete', render: (one) => <>{one.name}<span className="ui-small">{[one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span></> },
                { key: 'marked', label: 'Marked', align: 'right', isWide: true },
                { key: 'present', label: 'Present', align: 'right' },
                { key: 'late', label: 'Late', align: 'right', isWide: true },
                { key: 'absent', label: 'Absent', align: 'right' },
                { key: 'excused', label: 'Excused', align: 'right', isWide: true },
                { key: 'rate', label: 'Attended', align: 'right', render: ({ rate }) => (rate === null ? '–' : `${rate}%`) },
              ]}
            />
          </Section>
        )}
    </>
  );
}
