import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ChevronLeft, ChevronRight, CircleCheck, Maximize2, Minimize2, PenLine } from 'lucide-react';
import ClassSelect from '../components/common/ClassSelect';
import Folded from '../components/common/Folded';
import { className, count, nameOf, subjectName, TERMS, termNow } from '../lib/format';
import { boxOf, draftKey, dropRefused, forgetSent, getDrafts, markIn, openDrafts, placeOf, saveMarks, settleOld, subscribe, typeMark } from '../lib/markDrafts';
import { gradeFor, gradeScaleFor, termScore } from '../lib/results';
import { gradeCodesForSchool, GRADE_CODE_TO_NAME, GRADE_NAME_TO_CODE } from '../lib/schoolLevels';
import { supabase } from '../lib/supabase';
import { useIsPhone } from '../lib/useIsPhone';
import { answer, answers, together, useLoad } from '../lib/useLoad';
import { useWanted } from '../lib/useWanted';
import { Button, Choice, EmptyState, Field, IconButton, Notice, Section, Tabs, useAsk, useToast, Waiting } from '../ui';
import MarkList from './MarkList';
import MarkTable from './MarkTable';
import './ExamEntries.css';

const TABS = [{ id: 'class', label: 'A whole class' }, { id: 'learner', label: 'One learner' }];
const EVERY = 'All'; // streams
const GOES_ON = 'marks_go_on'; // on this phone: a complete mark leads to the next learner

// By admission number or by name, so that the page can follow the order of a teacher's
// own mark sheet.
const byNumber = (a, b) => String(a.adm_no ?? '').localeCompare(String(b.adm_no ?? ''), undefined, { numeric: true });
const byName = (a, b) => nameOf(a).localeCompare(nameOf(b));

// Academics, Mark entry. What is typed goes to lib/markDrafts, which keeps it on this
// device until the database has it.
export default function ExamEntries({ school, examsList, examsStatus, onReloadExams, access, focusMode, setFocusMode }) {
  const say = useToast();
  // A teacher has only what is given to them. The office has every class.
  const isTeacher = !access.can('academics.edit');
  const given = useMemo(() => access.classes.filter((one) => one.subject_id), [access]);
  const codes = useMemo(() => gradeCodesForSchool(isTeacher ? null : school.schoolType).filter((code) => !isTeacher || given.some((one) => one.level_id === code)), [isTeacher, given, school.schoolType]);
  const schoolId = school.id;
  const { drafts, waiting, sent, refused, saving, offline, old } = useSyncExternalStore(subscribe, getDrafts);

  // What was picked. If a class does not have it, such as a subject of another class,
  // the first one it does have is used.
  const [thisYear] = useState(() => new Date().getFullYear());
  const [picked, setPicked] = useState(() => ({ stream: EVERY, term: termNow(), year: thisYear }));
  const pick = (choice) => setPicked((now) => ({ ...now, ...choice }));
  const { term, year } = picked;
  const [tab, setTab] = useState('class');
  const [order, setOrder] = useState('number');
  const [learnerId, setLearnerId] = useState('');
  const isPhone = useIsPhone();
  const [goesOn, setGoesOn] = useState(() => localStorage.getItem(GOES_ON) === 'yes');
  // On a phone the choices are folded away, but for a teacher who has yet to say which list.
  const [isChoosing, setIsChoosing] = useState(isTeacher && given.length > 1);

  // One mark list, opened from Home, the overview or Exams.
  const [wanted, opened] = useWanted('grade');
  if (wanted) {
    opened();
    setTab('class');
    setIsChoosing(false);
    pick({ level: GRADE_NAME_TO_CODE[wanted.grade], subject: wanted.subject, stream: wanted.stream || EVERY, term: wanted.term || term });
  }

  // ------------------------------------------------- the class and the subject

  const level = codes.includes(picked.level) ? picked.level : codes[0];
  const exams = examsList.filter((exam) => exam.term === term && exam.level_id === level);

  const [setUp, setSetUp] = useState({ subjects: [], scales: [], streams: [] });
  const setUpLoad = useLoad(schoolId, () => answers({
    subjects: supabase.from('subjects').select('*').eq('school_id', schoolId),
    scales: supabase.from('grading_systems').select('*').eq('school_id', schoolId),
    streams: supabase.from('streams').select('*').eq('school_id', schoolId),
  }), ({ subjects, scales, streams }) => setSetUp({ subjects: subjects || [], scales: scales || [], streams: streams || [] }));

  const [learners, setLearners] = useState([]);
  const learnersLoad = useLoad(level ? `${schoolId} ${level}` : null, () => answer(
    supabase.from('learner_cards').select('id, adm_no, first_name, last_name, stream_id').eq('school_id', schoolId).eq('level_id', level),
  ), (rows) => setLearners(rows || []));
  const classLoad = together(setUpLoad, learnersLoad);

  // The same subject name exists in several classes, so a subject always goes with its class.
  const own = isTeacher ? given.filter((one) => one.level_id === level) : null;
  const subjects = setUp.subjects.filter((one) => one.level_category === level && (!own || own.some((mine) => mine.subject_id === one.id)));
  const subject = subjects.find((one) => one.name === picked.subject) || subjects[0] || null;

  // A teacher may have this subject in some streams only. The database refuses marks for
  // the others, so those learners are not shown. No stream in an allocation means all of them.
  const ownHere = own?.filter((one) => one.subject_id === subject?.id);
  const hasEvery = !own || ownHere.some((one) => !one.stream_id);
  const streams = setUp.streams.filter((one) => (hasEvery ? learners.some((learner) => learner.stream_id === one.id) : ownHere.some((mine) => mine.stream_id === one.id)));
  const offersAll = hasEvery || streams.length > 1;
  const stream = streams.some((one) => one.id === picked.stream) ? picked.stream : offersAll ? EVERY : streams[0]?.id;

  // Until the learners of this class have arrived, the list still has those of the last one.
  const inOrder = useMemo(() => [...learners].sort(order === 'name' ? byName : byNumber), [learners, order]);
  const shown = (learnersLoad.status === 'ready' ? inOrder : [])
    .filter((one) => (stream === EVERY ? hasEvery || streams.some((mine) => mine.id === one.stream_id) : one.stream_id === stream));
  const at = shown.findIndex((one) => one.id === learnerId);
  const learner = tab === 'learner' ? shown[at] : null;

  // ------------------------------------------------------------------ the marks

  // The saved marks of the class in one subject, or of one learner in all subjects.
  const [saved, setSaved] = useState({}); // by boxOf()
  const examIds = exams.map((exam) => exam.id);
  const asked = tab === 'learner' ? learner && `learner ${learner.id}` : subject && `subject ${subject.id}`;
  const marksKey = asked && examIds.length ? [asked, year, ...examIds].join(' ') : null;
  const marksLoad = useLoad(marksKey, async () => {
    forgetSent();
    const marks = () => supabase.from('marks').select('*').eq('year', year);
    if (learner) return answer(marks().eq('student_id', learner.id).in('exam_id', examIds));
    // One question for each exam: together, the exams of a big class are too many rows for one answer.
    const parts = await Promise.all(examIds.map((id) => answer(marks().eq('subject_id', subject.id).eq('exam_id', id))));
    return parts.flatMap((rows) => rows || []);
  }, (rows) => setSaved(Object.fromEntries((rows || []).map((mark) => [boxOf(mark.subject_id, mark.student_id, mark.exam_id, year), markIn(mark)]))));
  const loaded = marksLoad.status === 'ready';

  const placeFor = (subjectId) => ({ grade: GRADE_CODE_TO_NAME[level], term, subject: subjectId, year });
  const before = useMemo(() => Object.fromEntries(old.map((one) => [one.box, one.mark])), [old]);
  // The mark in a box: typed, else just saved, else from before, else loaded. undefined: not known (yet).
  const markAt = ({ subjectId, learnerId: id }, exam) => {
    const box = boxOf(subjectId, id, exam.id, year);
    return drafts[draftKey(schoolId, placeFor(subjectId))]?.[id]?.[exam.id] ?? sent[box] ?? before[box] ?? (loaded ? saved[box] ?? '' : undefined);
  };
  const needsLook = ({ subjectId, learnerId: id }, exam) => {
    const box = boxOf(subjectId, id, exam.id, year);
    return !!refused[box] || box in before;
  };

  useEffect(() => {
    if (examsStatus === 'ready') openDrafts(schoolId, examsList);
  }, [examsStatus, schoolId, examsList]);

  // Going to another class, or leaving the page: save now instead of in a few seconds.
  useEffect(() => () => { saveMarks(); }, [marksKey]);

  const unsaved = waiting.length > 0;
  useEffect(() => {
    if (!unsaved) return undefined;
    const ask = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [unsaved]);

  const saveNow = async () => {
    await saveMarks(true);
    const now = getDrafts();
    if (now.offline) say('The marks could not be sent. They stay on this device, and the app tries again by itself.', 'bad');
    else if (Object.keys(now.refused).length) say('Some marks could not be saved. Above the list it says which.', 'bad');
    else say('The marks are saved.');
  };

  // The weighted average with its grade, or null while there is no mark to work with. X and Y
  // are not marks: they add nothing.
  const scale = useMemo(() => gradeScaleFor(setUp.scales, level), [setUp.scales, level]);
  const resultOf = (row) => {
    const score = loaded ? termScore(exams, (exam) => { const mark = markAt(row, exam); return typeof mark === 'number' ? { score: mark } : undefined; }) : null;
    return score === null ? null : { average: Math.round(score), grade: gradeFor(scale, score).grade };
  };

  // ------------------------------------------------------------------ on screen

  if (examsStatus !== 'ready') return <div className="ui"><Waiting label="Loading the exams" rows={6} failed={examsStatus === 'failed'} onRetry={onReloadExams}>The exams did not load.</Waiting></div>;
  if (!level) {
    return (
      <div className="ui">
        <EmptyState icon={PenLine} title="No subjects are given to you yet">The school office can do that, in Teacher allocation.</EmptyState>
      </div>
    );
  }

  const step = (by) => <IconButton icon={by < 0 ? ChevronLeft : ChevronRight} label={by < 0 ? 'The learner before' : 'The next learner'} disabled={!shown[at + by]} onClick={() => setLearnerId(shown[at + by].id)} />;
  const missing = !subjects.length ? { title: `${className(level)} has no subjects yet`, where: 'subjects' }
    : !exams.length ? { title: `${className(level)} has no exams in ${term} yet`, where: 'exams' }
    : !shown.length ? { title: 'There are no learners here' } : null;
  const rows = tab === 'learner'
    ? subjects.map((one) => ({ key: one.id, subjectId: one.id, learnerId: learner?.id, name: subjectName(one.name) }))
    : shown.map((one) => ({ key: one.id, subjectId: subject?.id, learnerId: one.id, name: nameOf(one), number: one.adm_no }));

  const streamName = streams.find((one) => one.id === stream)?.name;
  const title = learner ? nameOf(learner) : `${className(level, streamName)}${subject ? `, ${subjectName(subject.name)}` : ''}`;
  // What is given to this teacher, each to open with one press.
  const lists = isPhone && isTeacher ? given.map((one) => ({
    ...one, subject: setUp.subjects.find((mine) => mine.id === one.subject_id)?.name, streamName: setUp.streams.find((mine) => mine.id === one.stream_id)?.name,
  })).filter((one) => one.subject) : [];
  const phoneState = saving ? { text: 'Saving…', tone: 'ui-warn' }
    : offline && unsaved ? { text: 'No connection. Kept on this phone', tone: 'ui-warn' }
    : unsaved ? { text: 'Not saved yet', tone: 'ui-warn' }
    : marksLoad.status === 'loading' ? { text: 'Loading the saved marks…', tone: 'me-quiet' }
    : { text: 'All marks are saved', tone: 'me-good' };

  const List = isPhone ? 'section' : Section; // a phone has the name of the list just above
  const table = {
    label: learner ? `Marks of ${title}` : `Marks in ${subjectName(subject?.name)}`, what: learner ? 'Subject' : 'Learner',
    rows, exams, markAt, needsLook, resultOf, unknown: marksLoad.status === 'failed' ? '?' : '…',
    onType: (row, exam, mark) => typeMark(placeFor(row.subjectId), row.learnerId, exam.id, mark, loaded),
  };

  const content = (
    <>
      <div className="me-top">
        <Folded chosen={[title, `${term} ${year}`]} isOpen={isChoosing} setIsOpen={setIsChoosing}>
          {lists.length > 1 && (
            <div className="me-lists" role="group" aria-label="Your mark lists">
              {lists.map((one) => (
                <button
                  key={one.id ?? `${one.level_id} ${one.subject_id} ${one.stream_id}`} type="button"
                  aria-pressed={one.level_id === level && one.subject_id === subject?.id && (one.stream_id || EVERY) === stream}
                  onClick={() => { pick({ level: one.level_id, subject: one.subject, stream: one.stream_id || EVERY }); setIsChoosing(false); }}
                >
                  <strong>{subjectName(one.subject)}</strong><span>{className(one.level_id, one.streamName)}</span>
                </button>
              ))}
            </div>
          )}
          <div className="ui-filters-many">
            {lists.length < 2 && <ClassSelect schoolType={isTeacher ? null : school.schoolType} only={codes} value={level} onChange={(event) => pick({ level: event.target.value })} />}
            {streams.length > 0 && (
              <Field as="select" label="Stream" value={stream} onChange={(event) => pick({ stream: event.target.value })}>
                {offersAll && <option value={EVERY}>All streams</option>}
                {streams.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
              </Field>
            )}
            {tab === 'class' && lists.length < 2 && (
              <Field as="select" label="Subject" value={subject?.name} onChange={(event) => pick({ subject: event.target.value })}>
                {subjects.map((one) => <option key={one.id} value={one.name}>{subjectName(one.name)}</option>)}
              </Field>
            )}
            <Field as="select" label="Term" value={term} onChange={(event) => pick({ term: event.target.value })}>{TERMS.map((one) => <option key={one}>{one}</option>)}</Field>
            <Field as="select" label="Year" value={year} onChange={(event) => pick({ year: Number(event.target.value) })}>{Array.from({ length: thisYear - 2023 }, (_, i) => 2024 + i).map((one) => <option key={one}>{one}</option>)}</Field>
            <Field as="select" label="Order" value={order} onChange={(event) => setOrder(event.target.value)}>
              <option value="number">Number</option>
              <option value="name">Name</option>
            </Field>
          </div>
          {isPhone && (
            <Choice
              type="checkbox" checked={goesOn} label="Go to the next one by itself" note="As soon as a mark is complete, such as 45 out of 100."
              onChange={(event) => { setGoesOn(event.target.checked); localStorage.setItem(GOES_ON, event.target.checked ? 'yes' : 'no'); }}
            />
          )}
          {isPhone && <Button variant="primary" onClick={() => setIsChoosing(false)}>Show the list</Button>}
        </Folded>
        {tab === 'learner' && classLoad.status === 'ready' && (
          <div className="me-learner">
            <Field as="select" label="Learner" value={learner?.id || ''} onChange={(event) => setLearnerId(event.target.value)}>
              <option value="">Choose a learner</option>
              {shown.map((one) => <option key={one.id} value={one.id}>{order === 'name' ? `${nameOf(one)}, ${one.adm_no}` : `${one.adm_no}, ${nameOf(one)}`}</option>)}
            </Field>
            {step(-1)}{step(1)}
          </div>
        )}
      </div>

      <Troubles {...{ school: setUp, refused, old, saving, saveNow }} />
      {classLoad.status !== 'ready' ? (
        <Waiting label="Loading the class" rows={8} failed={classLoad.status === 'failed'} onRetry={classLoad.reload}>The class did not load.</Waiting>
      ) : missing ? (
        <EmptyState icon={PenLine} title={missing.title}>{missing.where && (isTeacher ? 'The school office can add them.' : `Add them in ${missing.where === 'exams' ? 'Exams' : 'Subjects'}.`)}</EmptyState>
      ) : tab === 'learner' && !learner ? (
        <EmptyState icon={PenLine} title="Choose a learner">Then all their subjects are here on one page.</EmptyState>
      ) : (
        <List {...(isPhone ? { className: 'ui-section', 'aria-label': title } : { title: learner ? `${title}, ${term} ${year}` : title })}>
          {marksLoad.status === 'failed' && (
            <Notice tone="warn" action={<Button small onClick={marksLoad.reload}>Try again</Button>}>The saved marks did not load. You can still type, and what you type is saved. A box with ? may already have a mark.</Notice>
          )}
          {isPhone ? <MarkList key={marksKey} {...table} isLoaded={loaded} state={phoneState} goesOn={goesOn} /> : (
            <>
              {/* One line that is always there, so the boxes do not move under someone's fingers. */}
              <div className="me-state">
                <span role="status" className={unsaved ? 'ui-warn' : 'me-good'}>
                  {saving ? 'Saving…'
                    : offline && unsaved ? `No connection. ${count(waiting.length, 'mark list')} kept on this device until it is back.`
                    : unsaved ? 'Not saved yet'
                    : marksLoad.status === 'loading' ? <span className="me-quiet">Loading the saved marks…</span>
                    : <><CircleCheck size={18} />All marks are saved</>}
                </span>
                {unsaved && <Button small disabled={saving} onClick={saveNow}>Save now</Button>}
                <Button small icon={focusMode ? Minimize2 : Maximize2} onClick={() => setFocusMode(!focusMode)}>{focusMode ? 'Show the menu' : 'Hide the menu'}</Button>
              </div>
              <MarkTable key={marksKey} {...table} />
              <p className="me-quiet">X is a missed exam and Y a cheating case. They do not count in the average, and Analysis lists them.</p>
            </>
          )}
        </List>
      )}
    </>
  );
  // All subjects of one learner: not for a teacher, who has only some of them.
  return (
    <div className="ui ui-page" data-department="academics">
      {isTeacher ? content : <Tabs label="Marks of" tabs={TABS} value={tab} onChange={setTab}>{content}</Tabs>}
    </div>
  );
}

// Marks that need a decision: those that the database refused, and those that an older
// version of the app left on this device.
function Troubles({ school, refused, old, saving, saveNow }) {
  const ask = useAsk();
  const listOf = (key) => {
    const { grade, subject, term, year } = placeOf(key);
    return `${grade} ${subjectName(school.subjects.find((one) => one.id === subject)?.name)}, ${term} ${year}`;
  };
  const remove = async (marks, act) => {
    if (await ask({ title: `Remove ${count(marks.length, 'mark')} from this device?`, action: 'Remove', danger: true, body: 'What was typed is not saved anywhere else.' })) act();
  };
  const refusals = Object.values(refused);
  return (
    <>
      {refusals.length > 0 && (
        <Notice tone="bad" action={<span className="ui-actions"><Button small busy={saving} onClick={saveNow}>Try again</Button><Button small disabled={saving} onClick={() => remove(refusals, dropRefused)}>Remove</Button></span>}>
          {count(refusals.length, 'mark')} could not be saved: {[...new Set(refusals.map((one) => listOf(one.key)))].join('; ')}. The learner may have changed class, or the subject may have been given to someone else.
        </Notice>
      )}
      {[...new Set(old.map((one) => one.key))].map((key) => {
        const marks = old.filter((one) => one.key === key);
        return (
          <Notice key={key} tone="warn" action={<span className="ui-actions"><Button small busy={saving} onClick={() => settleOld(key, true)}>Save</Button><Button small disabled={saving} onClick={() => remove(marks, () => settleOld(key, false))}>Remove</Button></span>}>
            {listOf(key)}: {count(marks.length, 'mark')} typed on this device before the app was updated {marks.length === 1 ? 'was' : 'were'} never saved. Check the red boxes in that list, then choose.
          </Notice>
        );
      })}
    </>
  );
}
