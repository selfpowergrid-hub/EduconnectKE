import { supabase } from './supabase';
import { GRADE_NAME_TO_CODE } from './schoolLevels';

// Marks typed in Exam Entries, from the key press until the database has them.
//
// A typed mark is kept on this device at once and sent 4 seconds after the last key
// press. It leaves the device only when the database has answered that it has it, so
// nothing is lost when the connection drops or the page is closed. Only what somebody
// typed is ever sent, never the rest of the marks on the screen.
//
// There is one draft for each class, term, subject and year:
//   marks_draft_{school}_{grade}_{term}_{subject}_{year} = { learner: { exam: mark } }
// A mark is a number, X (missed the exam), Y (cheating) or '' (taken out).
// The version of the app before this one had drafts without a year: see "marks from before".

const WAIT = 4000;       // from the last key press until it is sent
const TRY_AGAIN = 30000; // after a try that did not get through
const GIVE_UP = 30000;   // a request without an answer counts as not got through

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

const start = (school) => `marks_draft_${school}_`;
export const draftKey = (school, { grade, term, subject, year }) => start(school) + [grade, term, subject, year].join('_');
export function placeOf(key) {
  const [grade, term, subject, year] = key.split('_').slice(3);
  return { grade, term, subject, year: Number(year) };
}

function readDraft(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}
const keysOf = (school) => Object.keys(localStorage).filter(key => key.startsWith(start(school)));
const readDrafts = (school) => Object.fromEntries(keysOf(school).filter(key => placeOf(key).year).map(key => [key, readDraft(key)]));

// Put one mark into a draft, or take it out again (undefined). The draft is read again
// each time, because another tab may have added to it.
function putMark(key, learner, exam, mark) {
  const draft = readDraft(key);
  const marks = { ...draft[learner], [exam]: mark };
  if (mark === undefined) delete marks[exam];
  if (Object.keys(marks).length) draft[learner] = marks; else delete draft[learner];
  if (Object.keys(draft).length) localStorage.setItem(key, JSON.stringify(draft)); else localStorage.removeItem(key);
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
// sent     marks saved since the page last asked for the marks of a class
// refused  marks that the database did not accept, with its reason
// offline  the last try did not get through
// old      marks from before that differ from the saved ones
const nothing = { school: null, exams: [], drafts: {}, waiting: [], sent: {}, refused: {}, saving: false, offline: false, old: [] };
let state = nothing;
const listeners = new Set();
const sending = new Set(); // boxes that are on their way now
const blind = new Set();   // boxes typed in before their saved mark was on the screen
let timer = null;

function set(change) {
  state = { ...state, ...change };
  const known = new Set(state.exams.map(e => e.id));
  state.waiting = Object.keys(state.drafts).filter(key => marksIn(key, state.drafts[key]).some(m => known.has(m.exam)));
  listeners.forEach(tell => tell());
}

export const getDrafts = () => state;
export function subscribe(tell) {
  listeners.add(tell);
  return () => listeners.delete(tell);
}

// Look at the device again. A mark that was waiting and is gone has been saved.
function refresh() {
  if (!state.school) return;
  const drafts = readDrafts(state.school);
  const gone = Object.keys(state.drafts).flatMap(key => marksIn(key, state.drafts[key])
    .filter(m => drafts[key]?.[m.learner]?.[m.exam] === undefined).map(m => [m.box, m.mark]));
  set({ drafts, sent: { ...state.sent, ...Object.fromEntries(gone) } });
}

// The exam list has arrived: whatever is left on this device from another day is saved too.
export function openDrafts(school, exams) {
  if (school !== state.school) state = { ...nothing, school };
  state = { ...state, exams };
  refresh();
  findOld();
  if (state.waiting.length) later(WAIT);
}

// The marks of a class are being asked for: the answer will have everything sent so far.
export const forgetSent = () => set({ sent: {} });

// Somebody typed in a box. seen: its saved mark was on the screen.
export function typeMark(place, learner, exam, mark, seen) {
  const box = boxOf(place.subject, learner, exam, place.year);
  if (!seen) blind.add(box);
  // Emptied again without ever having seen the saved mark: that is not "take it out".
  const neverMind = mark === '' && blind.has(box) && !(box in state.sent) && !sending.has(box);
  if (neverMind) blind.delete(box);
  putMark(draftKey(state.school, place), learner, exam, neverMind ? undefined : mark);
  putMark(oldKey(state.school, place), learner, exam, undefined);
  const refused = { ...state.refused };
  delete refused[box];
  set({ drafts: readDrafts(state.school), refused, old: state.old.filter(m => m.box !== box) });
  later(WAIT);
}

// Take the marks that the database did not accept off this device.
export function dropRefused() {
  Object.entries(state.refused).forEach(([box, { key }]) => {
    const [, learner, exam] = box.split(' ');
    putMark(key, learner, exam, undefined);
  });
  set({ drafts: readDrafts(state.school), refused: {} });
}

// ------------------------------------------------------------- marks from before

// The version before this one kept the whole class as it was on the screen, sometimes with
// the marks of another subject in it, and could not send a class with an X or a Y. So what
// it left on this device may be out of date or wrong. It is not sent: marks that are the
// same as the saved ones are dropped, and the page asks what to do with the others.
const oldKey = (school, { grade, term, subject }) => start(school) + [grade, term, subject].join('_');

const readOld = () => keysOf(state.school).filter(key => !placeOf(key).year).flatMap(from => (
  marksIn(from, readDraft(from)).flatMap(({ learner, exam, mark }) => {
    const known = state.exams.find(e => e.id === exam);
    if (!known) return [];
    const place = { ...placeOf(from), year: known.year || new Date().getFullYear() };
    return { from, key: draftKey(state.school, place), box: boxOf(place.subject, learner, exam, place.year), learner, exam, mark };
  })
));

async function findOld() {
  const { school } = state;
  const columns = [...new Map(readOld().map(m => [m.key + m.exam, m])).values()];
  if (!columns.length) return;
  const answers = await Promise.all(columns.map(({ key, exam }) => {
    const { subject, year } = placeOf(key);
    return supabase.from('marks').select('*').eq('subject_id', subject).eq('exam_id', exam).eq('year', year);
  }));
  // No connection: this is asked again the next time the page opens.
  if (school !== state.school || answers.some(a => a.error)) return;
  const saved = Object.fromEntries(answers.flatMap(a => a.data).map(row => [boxOf(row.subject_id, row.student_id, row.exam_id, row.year), markIn(row)]));
  const isSaved = (m) => m.mark === null || String(saved[m.box] ?? '') === String(m.mark);
  const old = readOld();
  old.filter(isSaved).forEach(m => putMark(m.from, m.learner, m.exam, undefined));
  set({ old: old.filter(m => !isSaved(m)) });
}

// What to do with the marks from before in one class: save them, or take them off this device.
export function settleOld(key, save) {
  state.old.filter(m => m.key === key).forEach(m => {
    if (save) putMark(key, m.learner, m.exam, m.mark);
    putMark(m.from, m.learner, m.exam, undefined);
  });
  set({ drafts: readDrafts(state.school), old: state.old.filter(m => m.key !== key) });
  if (save) saveMarks();
}

// -------------------------------------------------------------------- saving

function later(ms) {
  clearTimeout(timer);
  timer = setTimeout(saveMarks, ms);
}

// The database answered, and the answer is no: asking again changes nothing.
const isNo = (status) => status >= 400 && status < 500 && ![401, 408, 429].includes(status);

// Save one draft. Gives back false when the connection failed.
async function saveDraft(key, everything) {
  const { grade, term, subject, year } = placeOf(key);
  const examOf = (id) => state.exams.find(e => e.id === id);
  const marks = marksIn(key, readDraft(key)).filter(m => examOf(m.exam) && (everything || state.refused[m.box]?.mark !== m.mark));
  let through = true;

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
      // The database has them now. One that was typed over in the meantime goes on waiting.
      const draft = readDraft(key);
      some.filter(m => draft[m.learner]?.[m.exam] === m.mark).forEach(m => putMark(key, m.learner, m.exam, undefined));
      const refused = { ...state.refused };
      some.forEach(m => { delete refused[m.box]; blind.delete(m.box); });
      state = { ...state, refused, sent: { ...state.sent, ...Object.fromEntries(some.map(m => [m.box, m.mark])) } };
      refresh();
      return;
    }
    if (!isNo(answer.status)) { through = false; return; }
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
export async function saveMarks(everything = false) {
  clearTimeout(timer);
  if (state.saving || !state.waiting.length) return;
  let through = true;
  set({ saving: true });
  for (const key of state.waiting) through = through && await saveDraft(key, everything === true);
  set({ saving: false, offline: !through });
  // More was typed during the save, or it did not get through: there will be another try.
  const more = state.waiting.some(key => marksIn(key, state.drafts[key]).some(m => state.refused[m.box]?.mark !== m.mark));
  if (more && (through || listeners.size)) later(through ? WAIT : TRY_AGAIN);
}

window.addEventListener('online', () => saveMarks());
window.addEventListener('storage', refresh);
// A phone may close the page soon after it goes out of sight.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveMarks(); });
