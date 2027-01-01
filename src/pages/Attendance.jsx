import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { CalendarCheck, Check, Clock, Printer, Users, X } from 'lucide-react';
import Clashes from '../components/common/Clashes';
import ClassSelect from '../components/common/ClassSelect';
import Folded from '../components/common/Folded';
import PrintDialog from '../components/PrintDialog';
import { usePageEstimate } from '../components/PrintSizer';
import { asOf, className, count, dayAfter, dayOf, longDate, nameOf, termStart } from '../lib/format';
import { PAPER, printAttendance } from '../lib/printAttendance';
import { dropRefusedRegisters, forgetSentRegisters, getRegisters, idOf, putRegister, sendRegisters, settleRegisters, subscribeRegisters } from '../lib/registerDrafts';
import { codesFor, firstClassFor } from '../lib/schoolLevels';
import { supabase } from '../lib/supabase';
import { learnersOf, registerOf, streamsOf } from '../lib/teacherLists';
import { useKept } from '../lib/useKept';
import { answerFor, together, useLoad } from '../lib/useLoad';
import { usePrintSettings } from '../lib/usePrintSettings';
import { useUnsaved } from '../lib/useUnsaved';
import { useWanted } from '../lib/useWanted';
import { PageLink } from '../shell/Menus';
import { Button, EmptyState, Field, Notice, Section, Table, Tabs, useAsk, useToast, Waiting } from '../ui';
import { RegisterPaper, SummaryPaper } from './AttendancePaper';
import './Attendance.css';

// Academics, Attendance: the register of a class for one day, and a summary of many days.
// There is one row for each learner and day in attendance_records. A register that is saved goes to
// lib/registerDrafts, which keeps it on this device until the database has it.

const TABS = [{ id: 'register', label: 'Daily register' }, { id: 'summary', label: 'Summary' }];
const STATUSES = [
  { key: 'present', label: 'Present', icon: Check, tone: 'good' },
  { key: 'late', label: 'Late', icon: Clock, tone: 'warn' },
  { key: 'absent', label: 'Absent', icon: X, tone: 'bad' },
];
const EVERY = 'all';
const LONGEST = 6000; // without an answer by then, it says that the register is kept here
const labelOf = (status) => STATUSES.find((one) => one.key === status)?.label || 'Not marked';

function Sign({ of }) {
  const Icon = of.icon;
  return <Icon size={18} strokeWidth={2.4} />;
}

const tally = (list) => Object.fromEntries([...STATUSES.map(({ key }) => [key, list.filter((one) => one === key).length]), ['none', list.filter((one) => !one).length]]);

export default function Attendance({ school, access }) {
  const seesAll = access.can('academics.see');
  // A teacher has the classes given to them. Everyone else has all of the school.
  const codes = useMemo(() => codesFor(school.schoolType, access), [access, school.schoolType]);

  const [level, setLevel] = useState(() => { const first = firstClassFor(school.schoolType, access.classes); return codes.includes(first) ? first : codes[0]; });
  const [stream, setStream] = useState(EVERY);
  const [tab, setTab] = useState('register');
  const [today] = useState(() => dayOf());
  const [date, setDate] = useState(today);
  const [from, setFrom] = useState(() => dayAfter(today, -30));
  const [to, setTo] = useState(today);

  const [classLearners, setClassLearners] = useState([]);
  const [allStreams, setAllStreams] = useState([]);
  const [saved, setSaved] = useState({}); // learner: status, on the day that is shown
  const [marked, setMarked] = useState({}); // the same, for what is changed here and not saved yet
  const [records, setRecords] = useState([]); // all days of the summary
  const mayLeave = useUnsaved(Object.keys(marked).length > 0);

  // The register of one class for today, opened from Home, the overview or a learner's page.
  const [wanted, opened] = useWanted('class');
  if (wanted) {
    opened();
    if (codes.includes(wanted.class)) {
      setLevel(wanted.class);
      setStream(wanted.stream || EVERY);
      setTab('register');
      setDate(today);
      setMarked({});
    }
  }

  const id = level ? school.id : null;
  const forClass = id && `${id} ${level}`;
  const ofLearners = learnersOf(school.id, level);
  const ofStreams = streamsOf(school.id);
  const classLoad = together(
    useKept(id && ofLearners.name, ofLearners.ask, (rows) => setClassLearners(rows.filter(access.seesClassOf).sort((a, b) => (a.first_name || '').localeCompare(b.first_name || '')))),
    useKept(id && ofStreams.name, ofStreams.ask, setAllStreams),
  );
  const loaded = classLoad.status === 'ready' ? forClass : null;
  const ids = classLearners.map((one) => one.id);
  const recordsOf = (only) => answerFor(ids, (some) => only(supabase.from('attendance_records').select('*').eq('school_id', id)).in('student_id', some));

  const isDay = !!date && date <= today;
  const isRange = !!from && !!to && from <= to;
  const ofDay = registerOf(school.id, level, date, ids);
  const sentBefore = useRef({});
  const dayLoad = useKept(loaded && isDay ? ofDay.name : null, () => {
    sentBefore.current = getRegisters().sent;
    return ofDay.ask();
  }, (rows, keptAt) => {
    if (!keptAt) forgetSentRegisters(sentBefore.current);
    setSaved(Object.fromEntries(rows.map((row) => [row.student_id, row.status])));
  });
  const rangeLoad = useLoad(tab === 'summary' && loaded && isRange ? `${loaded} ${from} ${to}` : null, () => recordsOf((query) => query.gte('att_date', from).lte('att_date', to)), setRecords);
  const load = together(classLoad, tab === 'register' ? dayLoad : rangeLoad);

  if (!level) {
    return (
      <div className="ui">
        <EmptyState icon={Users} title="No classes are given to you yet">The school office can do that, in Teacher allocation.</EmptyState>
      </div>
    );
  }

  // Streams belong to the whole school. The ones of this class are those its learners are in.
  const streams = allStreams.filter((one) => classLearners.some((learner) => learner.stream_id === one.id));
  const learners = classLearners.filter((one) => stream === EVERY || one.stream_id === stream);
  const name = className(level, streams.find((one) => one.id === stream)?.name);
  // Another class or day: what is marked here would go with it.
  const choose = async (change) => {
    if (!await mayLeave()) return;
    setMarked({});
    change();
  };

  const shared = { load, learners, name, school, level };
  return (
    <div className="ui ui-page" data-department="academics">
      <Tabs label="What to show" tabs={TABS} value={tab} onChange={(next) => choose(() => setTab(next))}>
        <Folded chosen={[name, tab === 'summary' ? `${from && longDate(from)} to ${to && longDate(to)}` : date === today ? `Today, ${longDate(date)}` : date && longDate(date)]}>
          <div className="ui-filters-many at-filters">
            <ClassSelect schoolType={seesAll ? school.schoolType : null} only={codes} value={level} onChange={(event) => { const next = event.target.value; choose(() => { setLevel(next); setStream(EVERY); }); }} />
            {(streams.length > 0 || stream !== EVERY) && (
              <Field as="select" label="Stream" value={stream} onChange={(event) => { const next = event.target.value; choose(() => setStream(next)); }}>
                <option value={EVERY}>All streams</option>
                {streams.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
              </Field>
            )}
            {tab === 'register' ? (
              <Field label="Date" type="date" max={today} value={date} onChange={(event) => { const next = event.target.value; choose(() => setDate(next)); }} />
            ) : (
              <>
                <Field label="From" type="date" max={today} value={from} onChange={(event) => setFrom(event.target.value)} />
                <Field label="To" type="date" max={today} value={to} onChange={(event) => setTo(event.target.value)} />
                <Button onClick={() => { setFrom(termStart()); setTo(today); }}>This term</Button>
              </>
            )}
          </div>
        </Folded>
        {tab === 'register' && !isDay ? <Notice tone="warn">Choose today, or a day before it.</Notice>
          : tab === 'summary' && !isRange ? <Notice tone="warn">Choose a first day, and a last day that is not before it.</Notice>
          : load.status !== 'ready' ? <Waiting label="Loading the register" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The register did not load.</Waiting>
          : !learners.length ? <EmptyState icon={Users} title={`${name} has no learners`} />
          : tab === 'register' ? <Register {...shared} {...{ access, date, saved, marked, setMarked }} keptAt={dayLoad.keptAt} />
          : <Summary {...shared} {...{ access, from, to, records }} />}
      </Tabs>
    </div>
  );
}

// The Print button, its window, and the paper that it prints.
function PrintAttendance({ title, label, load, school, level, disabled, children }) {
  const [isOpen, setIsOpen] = useState(false);
  const [settings, change] = usePrintSettings();
  const pages = usePageEstimate({ containerId: PAPER, scale: settings.scale, font: settings.font, deps: [children] });
  return (
    <>
      <Button icon={Printer} disabled={disabled || load.status !== 'ready'} title={disabled ? 'Save the register first' : undefined} onClick={() => setIsOpen(true)}>Print</Button>
      <PrintDialog
        open={isOpen} onClose={() => setIsOpen(false)} {...{ title, settings, pages }} onChange={change}
        onPrint={() => printAttendance({ schoolName: school.schoolName, label, className: className(level), settings })}
      />
      <div className="paper" aria-hidden="true"><div id={PAPER}>{children}</div></div>
    </>
  );
}

//   keptAt   the time that this register is from, when the database gave no answer
function Register({ load, learners, name, school, level, access, date, saved: loaded, marked, setMarked, keptAt }) {
  const say = useToast();
  const ask = useAsk();
  const [busy, setBusy] = useState(false);
  const { waiting, sent, refused, clash, offline } = useSyncExternalStore(subscribeRegisters, getRegisters);
  // The database has base. What was saved here and waits to be sent comes on top of it.
  const base = { ...loaded };
  learners.forEach(({ id }) => { base[id] = sent[idOf(date, id)] ?? base[id]; });
  const here = new Map(waiting.filter((one) => one.date === date).map((one) => [one.learner, one]));
  const held = learners.filter(({ id }) => here.has(id));
  const saved = { ...base, ...Object.fromEntries(held.map(({ id }) => [id, here.get(id).status])) };
  // Someone who sees every class may take only the registers of their own.
  const mayMark = (learner) => access.can('academics.edit') || access.teaches(learner);
  const isTheirs = learners.some(mayMark);
  const statusOf = ({ id }) => marked[id] || saved[id];
  const counts = tally(learners.map(statusOf));
  const changed = Object.keys(marked);

  // Pressed once more, a mark that is not saved yet goes away again.
  const mark = ({ id }, status) => {
    const { [id]: now, ...rest } = marked;
    setMarked(status === saved[id] || status === now ? rest : { ...rest, [id]: status });
  };
  const markTheRest = () => setMarked({ ...marked, ...Object.fromEntries(learners.filter((one) => mayMark(one) && !statusOf(one)).map((one) => [one.id, 'present'])) });

  // Only what was changed here: a colleague may be busy with the same register.
  const save = async () => {
    setBusy(true);
    putRegister(level, date, marked, base, !!keptAt);
    setMarked({});
    const send = async () => {
      await sendRegisters(); // another one may be on its way: then this one goes after it
      if (!getRegisters().offline) await sendRegisters();
    };
    await Promise.race([send(), new Promise((late) => { setTimeout(late, LONGEST); })]);
    setBusy(false);
    const now = getRegisters();
    const left = now.waiting.filter((one) => one.date === date && changed.includes(one.learner));
    if (left.some((one) => now.refused[one.id] || now.clash[one.id])) return; // that is on the page
    if (left.length) say(`The register of ${name} is kept on this device. It is sent when there is internet.`);
    else say(`The register of ${name} is saved.${counts.none ? ` ${count(counts.none, 'learner is', 'learners are')} not marked yet.` : ''}`);
  };
  const sendNow = async () => {
    setBusy(true);
    await Promise.race([sendRegisters(true), new Promise((late) => { setTimeout(late, LONGEST); })]);
    setBusy(false);
    if (getRegisters().offline) say('The register could not be sent. It stays on this device, and the app tries again by itself.', 'bad');
  };
  const reasons = [...new Set(Object.values(refused))];
  const removeRefused = async () => {
    const title = `Remove ${count(Object.keys(refused).length, 'learner')} from the register on this device?`;
    if (await ask({ title, action: 'Remove', danger: true, body: 'What you marked for them is not saved anywhere else.' })) dropRefusedRegisters();
  };
  const clashes = Object.entries(clash).map(([id, one]) => {
    const [itsLevel, itsDate] = one.day.split(' ');
    return { id, name: one.name, where: `${className(itsLevel)}, ${longDate(itsDate)}`, mine: labelOf(one.mine), theirs: labelOf(one.theirs) };
  });

  return (
    <>
      <Clashes title={`${count(clashes.length, 'learner was', 'learners were')} marked differently by someone else`} items={clashes} onChoose={settleRegisters} />
      {reasons.length > 0 && (
        <Notice tone="bad" action={<span className="ui-actions"><Button small busy={busy} onClick={sendNow}>Try again</Button><Button small disabled={busy} onClick={removeRefused}>Remove</Button></span>}>
          {count(Object.keys(refused).length, 'learner')} could not be saved. {reasons.join('. ')}. The learner may have changed class.
        </Notice>
      )}
      <Section
        title={`${name}, ${longDate(date)}`}
        actions={(
          <>
            {isTheirs && counts.none > 0 && <Button icon={Check} disabled={busy} onClick={markTheRest}>{counts.none === learners.length ? 'Mark all present' : 'Mark the rest present'}</Button>}
            <PrintAttendance title="Print the register" label={`Class Register — ${date}`} disabled={changed.length > 0} {...{ load, school, level }}>
              <RegisterPaper {...{ date, learners, statusOf, counts }} />
            </PrintAttendance>
          </>
        )}
      >
        {!isTheirs && <Notice>You can look at this register, but not change it.</Notice>}
        {held.length > 0 && !busy && !reasons.length && !clashes.length ? (
          <Notice tone="warn" action={<Button small onClick={sendNow}>Send now</Button>}>{offline ? 'No connection. ' : ''}{count(held.length, 'learner')} kept on this device. The app sends them by itself.</Notice>
        ) : keptAt && <Notice tone="warn">No connection. This is the register as of {asOf(keptAt)}. You can take it, and it is sent later.</Notice>}
        <p className="at-counts" role="status">
          {STATUSES.map((status) => <span key={status.key} className={`ui-tone-${status.tone}`}><Sign of={status} />{counts[status.key]} {status.label.toLowerCase()}</span>)}
          {counts.none > 0 && <span>{counts.none} not marked</span>}
        </p>
        <ul className="ui-lines at-list">
          {learners.map((learner) => (
            <li key={learner.id}>
              <span><strong>{nameOf(learner)}</strong><span className="ui-small">{learner.adm_no}</span></span>
              <span className="at-marks" role="group" aria-label={nameOf(learner)}>
                {STATUSES.map((status) => (
                  <button key={status.key} type="button" className={`at-mark ui-tone-${status.tone}`} aria-pressed={statusOf(learner) === status.key} disabled={busy || !mayMark(learner)} onClick={() => mark(learner, status.key)}>
                    <Sign of={status} /><span>{status.label}</span>
                  </button>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </Section>
      {(changed.length > 0 || busy) && (
        <div className="ui-savebar">
          <Button variant="primary" busy={busy} disabled={!changed.length} onClick={save}>Save the register</Button>
          <Button disabled={busy} onClick={() => setMarked({})}>Undo the changes</Button>
          {changed.length > 0 && <span className="ui-warn">{count(changed.length, 'learner')} not saved yet</span>}
        </div>
      )}
    </>
  );
}

function Summary({ load, learners, name, school, level, access, from, to, records }) {
  const { rows, days } = useMemo(() => {
    const byLearner = new Map(learners.map((one) => [one.id, []]));
    records.forEach((row) => byLearner.get(row.student_id)?.push(row));
    const all = learners.map((learner) => {
      const own = byLearner.get(learner.id);
      const { present, late, absent } = tally(own.map((row) => row.status));
      return { id: learner.id, learner, present, late, absent, marked: own.length, rate: own.length ? Math.round(((present + late) / own.length) * 100) : null };
    });
    return { rows: all.sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101)), days: new Set(records.map((row) => row.att_date)).size };
  }, [records, learners]);
  const learnerPage = access.find('learner');
  const columns = [
    { key: 'name', label: 'Learner', render: ({ learner }) => <>{learnerPage ? <PageLink page={learnerPage} open={{ learner: learner.id }}>{nameOf(learner)}</PageLink> : nameOf(learner)}<span className="ui-small">{learner.adm_no}</span></> },
    { key: 'present', label: 'Present', align: 'right' },
    { key: 'late', label: 'Late', align: 'right', isWide: true },
    { key: 'absent', label: 'Absent', align: 'right' },
    { key: 'marked', label: 'Days marked', align: 'right', isWide: true },
    { key: 'rate', label: <>Attended<span className="ui-wide-only">, late included</span></>, align: 'right', render: ({ rate }) => (rate === null ? '–' : rate < 75 ? <strong className="at-low">{rate}%</strong> : `${rate}%`) },
  ];

  if (!days) return <EmptyState icon={CalendarCheck} title={`No registers of ${name} on these days`}>Choose other days, or take today’s register first.</EmptyState>;
  return (
    <Section
      title={`${name}, ${longDate(from)} to ${longDate(to)}`}
      description={`${count(days, 'day')} with a register. The lowest attendance comes first.`}
      actions={(
        <PrintAttendance title="Print the summary" label={`Attendance Summary — ${from} to ${to}`} {...{ load, school, level }}>
          <SummaryPaper {...{ from, to, rows, days }} />
        </PrintAttendance>
      )}
    >
      <Table label={`Attendance of ${name}`} columns={columns} rows={rows} />
    </Section>
  );
}
