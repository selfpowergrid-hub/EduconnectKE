import { nameOf } from './format';
import { changeKept } from './kept';
import { GRADE_NAME_TO_CODE } from './schoolLevels';
import { supabase } from './supabase';
import { examsIn, marksOf } from './teacherLists';
import { answerFor } from './useLoad';

// Marks typed in Mark entry, from the key press until the database has them.
//
// A typed mark is kept on this device at once and sent 4 seconds after the last key
// press. It leaves the device only when the database has answered that it has it, so
// nothing is lost when the connection drops or the page is closed. Only what somebody
// typed is ever sent, never the rest of the marks on the screen.
//
// There is one draft for each person, class, term, subject and year:
//   marks_draft_{school}~{person}_{grade}_{term}_{subject}_{year} = { learner: { exam: mark } }
// A mark is a number, X (missed the exam), Y (cheating) or '' (taken out).
//
// Beside it, under marks_was_ and the same name, is what each of them was typed over:
//   { learner: { exam: { was, at } } }
//   was    the saved mark as it was on the screen. Missing when it was not known
//   at     when it was first typed
// A mark that waited may meet one that someone else saved meanwhile. So before it is sent, the
// saved one is looked at again. If it is not what it was, this person is asked: see clash.
// The version of the app before this one had drafts without a year: see "marks from before".

const WAIT = 4000;       // from the last key press until it is sent
const TRY_AGAIN = 30000; // after a try that did not get through
const GIVE_UP = 30000;   // a request without an answer counts as not got through
const FRESH = 60000;     // for so long a mark is sent without looking at the saved one again

// ------------------------------------------------------------------ one mark

const STATUS = { X: 'missed', Y: 'cheating' };
const LETTER = { missed: 'X', cheating: 'Y' };

// A row of the marks table as it is shown in a box.
export const markIn = (row) => LETTER[row.status] ?? row.score ?? '';

// What is in a box after a key press, as a mark. null when it is more than the exam is
// out of: that key press does not count. (It used to become full marks: 45.5 gave 100.)
export function markFrom(text, outOf) {
  const typed = text.trim().toUpperCase();
  if (STATUS[typed]) return typed;
  const number = parseInt(typed.replace(/^\D+/, ''), 10);
  if (Number.isNaN(number)) return '';
  return number > outOf ? null : number;
}

// One name for one box: this subject, learner, exam and year.
export const boxOf = (subject, learner, exam, year) => `${subject} ${learner} ${exam} ${year}`;

// ------------------------------------------------------- drafts on this device

// of: whose drafts, as school~person
const start = (of) => `marks_draft_${of}_`;
const keyFor = (of, { grade, term, subject, year }) => start(of) + [grade, term, subject, year].join('_');
export const draftKey = (place) => keyFor(state.of, place);
export function placeOf(key) {
  const [grade, term, subject, year] = key.split('_').slice(3);
  return { grade, term, subject, year: Number(year) };
}

function readDraft(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}
const keysOf = (of) => Object.keys(localStorage).filter(key => key.startsWith(start(of)));
const readDrafts = (of) => Object.fromEntries(keysOf(of).filter(key => placeOf(key).year).map(key => [key, readDraft(key)]));

// Put one mark into a draft, or take it out again (undefined). The draft is read again
// each time, because another tab may have added to it.
function put(key, learner, exam, value) {
  const draft = readDraft(key);
  const marks = { ...draft[learner], [exam]: value };
  if (value === undefined) delete marks[exam];
  if (Object.keys(marks).length) draft[learner] = marks; else delete draft[learner];
  if (Object.keys(draft).length) localStorage.setItem(key, JSON.stringify(draft)); else localStorage.removeItem(key);
}
const wasKey = (key) => key.replace('marks_draft_', 'marks_was_');
function putMark(key, learner, exam, mark) {
  put(key, learner, exam, mark);
  if (mark === undefined) put(wasKey(key), learner, exam, undefined);
}

// Drafts from before they had a person in their name belong to whoever opens the app here next.
function adopt(school, of) {
  keysOf(school).forEach((from) => {
    Object.entries(readDraft(from)).forEach(([learner, marks]) => Object.entries(marks).forEach(([exam, mark]) => {
      const to = from.replace(start(school), start(of));
      if (readDraft(to)[learner]?.[exam] === undefined) put(to, learner, exam, mark);
    }));
    localStorage.removeItem(from);
  });
}

const marksIn = (key, draft) => {
  const { subject, year } = placeOf(key);
  return Object.entries(draft).flatMap(([learner, marks]) => Object.entries(marks).map(
    ([exam, mark]) => ({ box: boxOf(subject, learner, exam, year), learner, exam, mark })
  ));
};

// ------------------------------------------- what the page shows (useSyncExternalStore)

// drafts   the drafts on this device, by key
// waiting  the keys of those that can be saved. A mark for an exam that is no longer in
//          the list has nowhere to go: it stays on the device and is not counted
// count    how many marks those are, and since  when the first of them was typed
// sent     marks saved since the page last asked for the marks of a class
// refused  marks that the database did not accept, with its reason
// clash    marks that someone else changed meanwhile: { key, learner, exam, name, mine, theirs }
// offline  the last try did not get through
// old      marks from before that differ from the saved ones
const nothing = { of: null, exams: [], drafts: {}, waiting: [], count: 0, since: null, sent: {}, refused: {}, clash: {}, saving: false, offline: false, old: [] };
let state = nothing;
const listeners = new Set();
const sending = new Set(); // boxes that are on their way now
const blind = new Set();   // boxes typed in before their saved mark was on the screen
const sure = new Set();    // boxes whose saved mark had just come from the database, with no failed try since
let timer = null;
let running = null;        // the save that is going on

function set(change) {
  state = { ...state, ...change };
  const known = new Set(state.exams.map(e => e.id));
  const some = Object.keys(state.drafts).map(key => [key, marksIn(key, state.drafts[key]).filter(m => known.has(m.exam))]).filter(([, marks]) => marks.length);
  state.waiting = some.map(([key]) => key);
  state.count = some.reduce((n, [, marks]) => n + marks.length, 0);
  const times = some.flatMap(([key, marks]) => { const was = readDraft(wasKey(key)); return marks.map(m => was[m.learner]?.[m.exam]?.at).filter(Boolean); });
  state.since = times.length ? Math.min(...times) : null;
  listeners.forEach(tell => tell());
}

export const getDrafts = () => state;
export function subscribe(tell) {
  listeners.add(tell);
  return () => listeners.delete(tell);
}

// Look at the device again. A mark that was waiting and is gone has been saved.
function refresh() {
  if (!state.of) return;
  const drafts = readDrafts(state.of);
  const gone = Object.keys(state.drafts).flatMap(key => marksIn(key, state.drafts[key])
    .filter(m => drafts[key]?.[m.learner]?.[m.exam] === undefined).map(m => [m.box, m.mark]));
  const clash = Object.fromEntries(Object.entries(state.clash).filter(([, m]) => drafts[m.key]?.[m.learner]?.[m.exam] === m.mine));
  set({ drafts, clash, sent: { ...state.sent, ...Object.fromEntries(gone) } });
}

// The exam list has arrived: whatever is left on this device from another day is saved too.
export function openDrafts(school, person, exams) {
  const of = `${school}~${person}`;
  if (of !== state.of) state = { ...nothing, of };
  state = { ...state, exams };
  adopt(school, of);
  refresh();
  findOld();
  if (state.waiting.length) later(WAIT);
}

// They signed out. What is not sent yet stays on this device, for when they sign in again.
export function closeDrafts() {
  clearTimeout(timer);
  blind.clear();
  sure.clear();
  state = nothing;
  set({});
}

// The saved marks of a class have arrived. before: what was sent when they were asked for. The
// answer has all that.
export const forgetSent = (before) => set({ sent: Object.fromEntries(Object.entries(state.sent).filter(([box, mark]) => before[box] !== mark)) });

// Somebody typed in a box.
//   was    the saved mark that was on the screen. undefined: it was not known
//   isOld  that came from this device, not from the database
export function typeMark(place, learner, exam, mark, { was, isOld }) {
  const box = boxOf(place.subject, learner, exam, place.year);
  if (was === undefined) blind.add(box);
  // Emptied again without ever having seen the saved mark: that is not "take it out".
  const neverMind = mark === '' && blind.has(box) && !(box in state.sent) && !sending.has(box);
  if (neverMind) blind.delete(box);
  const key = draftKey(place);
  const isFirst = readDraft(key)[learner]?.[exam] === undefined;
  putMark(key, learner, exam, neverMind ? undefined : mark);
  if (isFirst && !neverMind) {
    put(wasKey(key), learner, exam, { was, at: Date.now() });
    if (was === undefined || isOld) sure.delete(box); else sure.add(box);
  }
  putMark(oldKey(state.of, place), learner, exam, undefined);
  const refused = { ...state.refused };
  const clash = { ...state.clash };
  delete refused[box];
  delete clash[box];
  set({ drafts: readDrafts(state.of), refused, clash, old: state.old.filter(m => m.box !== box) });
  later(WAIT);
}

// Take the marks that the database did not accept off this device.
export function dropRefused() {
  Object.entries(state.refused).forEach(([box, { key }]) => {
    const [, learner, exam] = box.split(' ');
    putMark(key, learner, exam, undefined);
  });
  set({ drafts: readDrafts(state.of), refused: {} });
}

// Which of two marks is right: theirs, which is the saved one, or mine, which is then sent.
export function settleClash(boxes, isMine) {
  const sent = { ...state.sent };
  const clash = { ...state.clash };
  boxes.forEach((box) => {
    const { key, learner, exam, theirs } = clash[box];
    delete clash[box];
    if (isMine) { put(wasKey(key), learner, exam, { was: theirs, at: Date.now() }); sure.add(box); }
    else {
      putMark(key, learner, exam, undefined);
      sent[box] = theirs;
      remember(key, [{ learner, exam, mark: theirs }]);
    }
  });
  set({ drafts: readDrafts(state.of), clash, sent });
  if (isMine) saveMarks();
}

// ------------------------------------------------------------- marks from before

// The version before this one kept the whole class as it was on the screen, sometimes with
// the marks of another subject in it, and could not send a class with an X or a Y. So what
// it left on this device may be out of date or wrong. It is not sent: marks that are the
// same as the saved ones are dropped, and the page asks what to do with the others.
const oldKey = (of, { grade, term, subject }) => start(of) + [grade, term, subject].join('_');

const readOld = () => keysOf(state.of).filter(key => !placeOf(key).year).flatMap(from => (
  marksIn(from, readDraft(from)).flatMap(({ learner, exam, mark }) => {
    const known = state.exams.find(e => e.id === exam);
    if (!known) return [];
    const place = { ...placeOf(from), year: known.year || new Date().getFullYear() };
    return { from, key: draftKey(place), box: boxOf(place.subject, learner, exam, place.year), learner, exam, mark };
  })
));

async function findOld() {
  const { of } = state;
  const columns = [...new Map(readOld().map(m => [m.key + m.exam, m])).values()];
  if (!columns.length) return;
  const answers = await Promise.all(columns.map(({ key, exam }) => {
    const { subject, year } = placeOf(key);
    return supabase.from('marks').select('*').eq('subject_id', subject).eq('exam_id', exam).eq('year', year);
  }));
  // No connection: this is asked again the next time the page opens.
  if (of !== state.of || answers.some(a => a.error)) return;
  const saved = Object.fromEntries(answers.flatMap(a => a.data).map(row => [boxOf(row.subject_id, row.student_id, row.exam_id, row.year), markIn(row)]));
  const isSaved = (m) => m.mark === null || String(saved[m.box] ?? '') === String(m.mark);
  const old = readOld();
  old.filter(isSaved).forEach(m => putMark(m.from, m.learner, m.exam, undefined));
  set({ old: old.filter(m => !isSaved(m)) });
}

// What to do with the marks from before in one class: save them, or take them off this device.
export function settleOld(key, save) {
  state.old.filter(m => m.key === key).forEach(m => {
    // They have just looked at it, and chosen.
    if (save) { putMark(key, m.learner, m.exam, m.mark); put(wasKey(key), m.learner, m.exam, { was: '', at: Date.now() }); sure.add(m.box); }
    putMark(m.from, m.learner, m.exam, undefined);
  });
  set({ drafts: readDrafts(state.of), old: state.old.filter(m => m.key !== key) });
  if (save) saveMarks();
}

// -------------------------------------------------------------------- saving

function later(ms) {
  clearTimeout(timer);
  timer = setTimeout(saveMarks, ms);
}

// The database answered, and the answer is no: asking again changes nothing.
const isNo = (status) => status >= 400 && status < 500 && ![401, 408, 429].includes(status);

const isSame = (a, b) => String(a ?? '') === String(b ?? '');
const isOurs = (key) => key.startsWith(start(state.of)); // not of someone who signed out meanwhile
const isHeld = (m) => state.clash[m.box]?.mine === m.mark; // it waits for an answer

// What this device keeps of a mark list must have the marks that were saved from here.
function remember(key, marks) {
  const { grade, term, subject, year } = placeOf(key);
  const exams = examsIn(state.exams, GRADE_NAME_TO_CODE[grade], term).map(e => e.id);
  changeKept(marksOf(subject, year, exams).name, (rows) => [
    ...rows.filter(row => !marks.some(m => m.learner === row.student_id && m.exam === row.exam_id)),
    ...marks.filter(m => m.mark !== '').map(({ learner, exam, mark }) => ({ subject_id: subject, student_id: learner, exam_id: exam, year, score: STATUS[mark] ? null : mark, status: STATUS[mark] || null })),
  ]);
}

// Look at the saved marks again, for those that waited. Gives back the ones to send. Those that are
// saved already leave this device, and those that someone else changed go to clash.
// null: there was no answer.
async function lookAgain(key, marks) {
  const { of } = state;
  const { subject, year } = placeOf(key);
  const typedOver = readDraft(wasKey(key));
  const wait = () => AbortSignal.timeout(GIVE_UP);
  let saved;
  const names = {};
  try {
    // Without a good sign-in the database would answer that there are no marks.
    if (!(await supabase.auth.getSession()).data.session) return null;
    const parts = await Promise.all([...new Set(marks.map(m => m.exam))].map(exam => answerFor(
      marks.filter(m => m.exam === exam).map(m => m.learner),
      (some) => supabase.from('marks').select('*').eq('subject_id', subject).eq('exam_id', exam).eq('year', year).in('student_id', some).abortSignal(wait()),
    )));
    saved = Object.fromEntries(parts.flat().map(row => [boxOf(subject, row.student_id, row.exam_id, year), markIn(row)]));
  } catch { return null; }

  const settled = marks.filter(m => isSame(saved[m.box], m.mark));
  const isAsWas = (m) => { const base = typedOver[m.learner]?.[m.exam]; return isSame(saved[m.box], base && 'was' in base ? base.was : ''); };
  const clashing = marks.filter(m => !settled.includes(m) && !isAsWas(m));
  if (clashing.length) {
    try {
      const rows = await answerFor([...new Set(clashing.map(m => m.learner))], (some) => supabase.from('learner_cards').select('id, first_name, last_name').in('id', some).abortSignal(wait()));
      rows.forEach(row => { names[row.id] = nameOf(row); });
    } catch { return null; }
  }
  if (of !== state.of) return null; // they signed out
  settle(key, settled);
  const now = readDraft(key); // what was typed over in the meantime is looked at the next time
  set({ clash: { ...state.clash, ...Object.fromEntries(clashing.filter(m => now[m.learner]?.[m.exam] === m.mark).map(m => [m.box, { key, learner: m.learner, exam: m.exam, name: names[m.learner] || 'A learner', mine: m.mark, theirs: saved[m.box] ?? '' }])) } });
  return marks.filter(m => !settled.includes(m) && !clashing.includes(m));
}

// The database has these now. One that was typed over in the meantime goes on waiting.
function settle(key, marks) {
  if (!marks.length) return;
  const draft = readDraft(key);
  const typedOver = { ...readDraft(wasKey(key)) };
  marks.forEach(m => {
    if (draft[m.learner]?.[m.exam] === m.mark) putMark(key, m.learner, m.exam, undefined);
    else if (typedOver[m.learner]?.[m.exam]) { put(wasKey(key), m.learner, m.exam, { was: m.mark, at: Date.now() }); sure.add(m.box); }
  });
  const refused = { ...state.refused };
  marks.forEach(m => { delete refused[m.box]; blind.delete(m.box); });
  if (!isOurs(key)) return;
  state = { ...state, refused, sent: { ...state.sent, ...Object.fromEntries(marks.map(m => [m.box, m.mark])) } };
  remember(key, marks);
  refresh();
}

// Save one draft. Gives back false when the connection failed.
async function saveDraft(key, everything) {
  const { grade, term, subject, year } = placeOf(key);
  const examOf = (id) => state.exams.find(e => e.id === id);
  let marks = marksIn(key, readDraft(key)).filter(m => examOf(m.exam) && !isHeld(m) && (everything || state.refused[m.box]?.mark !== m.mark));
  let through = true;

  const typedOver = readDraft(wasKey(key));
  const isSure = (m) => sure.has(m.box) && Math.abs(Date.now() - typedOver[m.learner]?.[m.exam]?.at) < FRESH;
  const unsure = marks.filter(m => !isSure(m));
  if (unsure.length) {
    const good = await lookAgain(key, unsure);
    if (!good) return false;
    marks = marks.filter(m => isSure(m) || good.includes(m));
  }

  const send = async (some, request) => {
    if (!some.length || !through) return;
    some.forEach(m => sending.add(m.box));
    const stop = new AbortController();
    const limit = setTimeout(() => stop.abort(), GIVE_UP);
    let answer;
    try { answer = await request(some).abortSignal(stop.signal); } catch (error) { answer = { error, status: 0 }; }
    clearTimeout(limit);
    some.forEach(m => sending.delete(m.box));

    if (!answer.error) {
      settle(key, some);
      return;
    }
    if (!isNo(answer.status) || !isOurs(key)) { through = false; return; }
    // One learner who has moved to another class must not hold back the rest.
    const learners = [...new Set(some.map(m => m.learner))];
    if (learners.length > 1) {
      await Promise.all(learners.map(id => send(some.filter(m => m.learner === id), request)));
      return;
    }
    set({ refused: { ...state.refused, ...Object.fromEntries(some.map(m => [m.box, { key, mark: m.mark, reason: answer.error.message }])) } });
  };

  await send(marks.filter(m => m.mark !== ''), (some) => supabase.from('marks').upsert(some.map(({ learner, exam, mark }) => ({
    student_id: learner, exam_id: exam, subject_id: subject, level_id: GRADE_NAME_TO_CODE[grade], term: examOf(exam)?.term || term, year,
    score: STATUS[mark] ? null : mark, status: STATUS[mark] || null,
  })), { onConflict: 'exam_id,student_id,subject_id,level_id,term,year' }));

  const takenOut = marks.filter(m => m.mark === '');
  for (const exam of new Set(takenOut.map(m => m.exam))) {
    await send(takenOut.filter(m => m.exam === exam), (some) => supabase.from('marks').delete()
      .eq('exam_id', exam).eq('subject_id', subject).eq('year', year).in('student_id', some.map(m => m.learner)));
  }
  return through;
}

// Save what is waiting. everything: also try again what the database refused before.
export function saveMarks(everything = false) {
  clearTimeout(timer);
  if (!running && state.waiting.length) running = saveAll(everything === true).finally(() => { running = null; });
  return running || Promise.resolve();
}

async function saveAll(everything) {
  const { of } = state;
  let through = true;
  set({ saving: true });
  for (const key of state.waiting) through = through && await saveDraft(key, everything);
  if (!through) sure.clear();
  if (of !== state.of) { // they signed out, and someone else may be here now
    if (state.waiting.length) later(WAIT);
    return;
  }
  set({ saving: false, offline: !through });
  // More was typed during the save, or it did not get through: there will be another try.
  const more = state.waiting.some(key => marksIn(key, state.drafts[key]).some(m => !isHeld(m) && state.refused[m.box]?.mark !== m.mark));
  if (more && (through || listeners.size)) later(through ? WAIT : TRY_AGAIN);
}

window.addEventListener('online', () => saveMarks());
window.addEventListener('storage', refresh);
// A phone may close the page soon after it goes out of sight.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveMarks(); });
