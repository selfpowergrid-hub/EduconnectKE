import { useState } from 'react';
import { ArrowLeft, CalendarX, Check, Clock, FileCheck, PenLine, SearchX, X } from 'lucide-react';
import '../../components/sports/sports.css';
import '../Attendance.css';
import SessionWindow from '../../components/sports/SessionWindow';
import { className, count, dayOf, longDate } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { effortInWords, inSentence, loadInWords, MARKS, squadName, timeRange, untilInWords, weekdayOf } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useUnsaved } from '../../lib/useUnsaved';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Dialog, EmptyState, Notice, Section, useToast, Waiting } from '../../ui';

const LOOKS_LIKE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const SIGNS = { present: { icon: Check, tone: 'good' }, late: { icon: Clock, tone: 'warn' }, absent: { icon: X, tone: 'bad' }, excused: { icon: FileCheck, tone: 'info' } };

function Sign({ of }) {
  const Icon = SIGNS[of].icon;
  return <Icon size={18} strokeWidth={2.4} />;
}

// One training session and its register.
export default function Session({ about, ...props }) {
  return <OneSession key={about.session} id={about.session} {...props} />;
}

function OneSession({ id, school, access }) {
  const [session, setSession] = useState(undefined);
  const load = useLoad(LOOKS_LIKE_ID.test(id) ? `${school.id} ${id}` : null, () => get(supabase.rpc('get_sports_session', { p_school_id: school.id, p_session_id: id })), setSession);
  const [venues, setVenues] = useState([]);
  useLoad(session?.may_work ? school.id : null, async () => (await get(supabase.rpc('get_sports_venues', { p_school_id: school.id }))).venues, setVenues);
  const [open, setOpen] = useState(null); // 'change' | 'off'
  const back = <PageLink page={access.find('sports-training')} className="sp-back"><ArrowLeft size={18} />Training</PageLink>;

  if (session === null || !LOOKS_LIKE_ID.test(id)) {
    return (
      <div className="ui ui-page" data-department="sports">
        {back}
        <h1 className="ui-page-title" tabIndex={-1}>Training session</h1>
        <EmptyState icon={SearchX} title="This session is not here">{access.can('sports.see') ? 'The address is not complete.' : 'You see the sessions of the squads that you coach.'}</EmptyState>
      </div>
    );
  }
  if (!session) return <div className="ui ui-page" data-department="sports">{back}<h1 className="ui-page-title" tabIndex={-1}>Training session</h1><Waiting label="Loading the session" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The session did not load.</Waiting></div>;

  const today = dayOf();
  const mayWork = session.may_work && !session.cancelled;
  const facts = [`${weekdayOf(session.day)} ${longDate(session.day)}`, timeRange(session.starts, session.minutes), session.venue || 'Venue not said', effortInWords(session.effort)].join(' · ');
  return (
    <div className="ui ui-page" data-department="sports">
      {back}
      <div className="sp-head">
        <div>
          <h1 className="ui-page-title" tabIndex={-1}>{squadName(session)}</h1>
          <p>{facts}</p>
          {session.note && <p>{session.note}</p>}
        </div>
        {mayWork && (
          <div className="ui-actions">
            <Button icon={PenLine} onClick={() => setOpen('change')}>Change</Button>
            {!session.marked && <Button icon={CalendarX} onClick={() => setOpen('off')}>Call off</Button>}
          </div>
        )}
      </div>
      {session.cancelled && <Notice tone="warn">This session was called off.</Notice>}
      {!session.cancelled && session.day > today && <Notice>The register is taken on the day.</Notice>}
      <Register key={session.id} session={session} school={school} mayMark={mayWork && session.day <= today} onSaved={load.reload} />
      {open === 'change' && <SessionWindow session={session} squads={[]} venues={venues} school={school} onClose={() => { setOpen(null); load.reload(); }} onSaved={load.reload} />}
      {open === 'off' && <CallOff session={session} school={school} onClose={() => setOpen(null)} onDone={load.reload} />}
    </div>
  );
}

function CallOff({ session, school, onClose, onDone }) {
  const say = useToast();
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const send = async () => {
    setBusy(true);
    setProblem('');
    try {
      const off = await get(supabase.rpc('cancel_sport_session', { p_school_id: school.id, p_id: session.id, p_later: later }));
      await onDone();
      say(off > 1 ? `${count(off, 'session')} called off.` : 'The session is called off.');
      onClose();
    } catch (error) {
      setProblem(saveProblem(error));
      setBusy(false);
    }
  };
  return (
    <Dialog
      open title="Call off this session?" onClose={() => !busy && onClose()} onSubmit={send}
      footer={<><Button type="submit" variant="danger" busy={busy}>Call it off</Button><Button disabled={busy} onClick={onClose}>Keep it</Button></>}
    >
      {problem && <Notice tone="bad">{problem}</Notice>}
      <p>{weekdayOf(session.day)} {longDate(session.day)}, {timeRange(session.starts, session.minutes)}. It stays in the list, marked as called off, and frees the venue.</p>
      {session.in_run && <label className="sp-tick"><input type="checkbox" checked={later} onChange={(event) => setLater(event.target.checked)} />The later weeks of this run too</label>}
    </Dialog>
  );
}

// The register: present, late, absent or excused. Only what was changed is sent.
function Register({ session, school, mayMark, onSaved }) {
  const say = useToast();
  const [marked, setMarked] = useState({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  useUnsaved(Object.keys(marked).length > 0);
  const people = session.people;
  const statusOf = (one) => marked[one.student_id] || one.status;
  const counts = Object.fromEntries(MARKS.map((mark) => [mark.id, people.filter((one) => statusOf(one) === mark.id).length]));
  const none = people.filter((one) => !statusOf(one)).length;
  const changed = Object.keys(marked);
  const rest = people.filter((one) => !statusOf(one) && !one.not_fit.length);

  // Pressed once more, a mark that is not saved yet goes away again.
  const mark = (one, status) => {
    const { [one.student_id]: now, ...others } = marked;
    setMarked(status === one.status || status === now ? others : { ...others, [one.student_id]: status });
    setProblem('');
  };
  const save = async () => {
    setBusy(true);
    setProblem('');
    try {
      await get(supabase.rpc('save_sport_register', { p_school_id: school.id, p_session_id: session.id, p_rows: changed.map((student_id) => ({ student_id, status: marked[student_id] })) }));
      await onSaved();
      setMarked({});
      say('The register is saved.');
    } catch (error) {
      setProblem(saveProblem(error));
    } finally {
      setBusy(false);
    }
  };

  if (!people.length) return <Section title="Register"><p>Nobody was in this squad on that day.</p></Section>;
  return (
    <>
      <Section
        title="Register" description={count(people.length, 'athlete')}
        actions={mayMark && rest.length > 0 && <Button icon={Check} disabled={busy} onClick={() => setMarked({ ...marked, ...Object.fromEntries(rest.map((one) => [one.student_id, 'present'])) })}>{rest.length === people.length ? 'Mark all present' : 'Mark the rest present'}</Button>}
      >
        {/* Always there: on a phone the buttons show the signs only, and this says what they mean. */}
        <p className="at-counts" role="status">
          {MARKS.map((one) => <span key={one.id} className={`ui-tone-${SIGNS[one.id].tone}`}><Sign of={one.id} />{counts[one.id]} {one.label.toLowerCase()}</span>)}
          {none > 0 && <span>{none} not marked</span>}
        </p>
        <ul className="ui-lines at-list sp-register" aria-label="Register">
          {people.map((one) => (
            <li key={one.student_id}>
              <span>
                <strong>{one.name}</strong><span className="ui-small">{[one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span>
                {one.not_fit.map((record, i) => <span key={i} className="ui-small"><Badge tone="bad">Not fit</Badge> {record.restriction} ({inSentence(untilInWords(record))})</span>)}
                {loadInWords(one.load).map((line) => <span key={line} className="ui-small ui-warn">{line}</span>)}
                {!one.consent?.may_play && <span className="ui-small ui-warn">{one.consent ? 'The parent said no to playing' : 'No consent form'}</span>}
              </span>
              <span className="at-marks" role="group" aria-label={one.name}>
                {MARKS.map((status) => (
                  <button key={status.id} type="button" className={`at-mark ui-tone-${SIGNS[status.id].tone}`} aria-pressed={statusOf(one) === status.id} disabled={busy || !mayMark} onClick={() => mark(one, status.id)}>
                    <Sign of={status.id} /><span>{status.label}</span>
                  </button>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </Section>
      {(changed.length > 0 || problem) && (
        <div className="ui-savebar">
          <Button variant="primary" busy={busy} disabled={!changed.length} onClick={save}>Save the register</Button>
          <Button disabled={busy} onClick={() => { setMarked({}); setProblem(''); }}>Undo the changes</Button>
          {problem ? <Notice tone="bad">{problem}</Notice> : <span className="ui-warn">{count(changed.length, 'mark')} not saved yet</span>}
        </div>
      )}
    </>
  );
}
