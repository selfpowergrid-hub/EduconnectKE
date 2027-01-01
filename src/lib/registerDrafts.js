import { nameOf } from './format';
import { changeKept } from './kept';
import { supabase } from './supabase';
import { registerOf } from './teacherLists';
import { answerFor } from './useLoad';

// Registers that were saved in Attendance, from the press of the button until the database has
// them. As with marks (lib/markDrafts), they are kept on this device first and leave it when the
// database has answered. Without internet they wait here and are sent when it is back.
//
//   register_draft_{school}~{person} = { '{class} {date}': { learner: { status, was, at } } }
//   was    the saved status as it was on the screen, '' for none
//   at     when Save was pressed
// One that waited is compared with the saved one before it is sent. If someone else changed it
// meanwhile, this person is asked: see clash.

const TRY_AGAIN = 30000;
const GIVE_UP = 30000;
const FRESH = 60000; // for so long one is sent without looking at the saved one again

// waiting  what is not sent yet: [{ id, day, level, date, learner, status, was, at }]
// days     how many registers those are of, and since  when the first of them was saved here
// sent     { id: status } for those sent since the page last asked for a register
// refused  { id: reason } for those that the database did not accept
// clash    { id: { name, day, mine, theirs } } for those that someone else changed meanwhile
const nothing = { of: null, school: null, email: null, waiting: [], days: 0, since: null, sent: {}, refused: {}, clash: {}, saving: false, offline: false };
let state = nothing;
const listeners = new Set();
const sure = new Set(); // ids whose saved status had just come from the database, with no failed try since
let timer = null;
let running = null;

const keyOf = (of) => `register_draft_${of}`;
const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
export const idOf = (date, learner) => `${date} ${learner}`; // a learner is in one register a day

const listOf = (draft) => Object.entries(draft).flatMap(([day, learners]) => {
  const [level, date] = day.split(' ');
  return Object.entries(learners).map(([learner, one]) => ({ id: idOf(date, learner), day, level, date, learner, ...one }));
});

// undefined takes a learner out again. The draft is read again each time, because another tab may
// have added to it.
function put(key, day, learner, one) {
  const draft = read(key);
  const learners = { ...draft[day], [learner]: one };
  if (one === undefined) delete learners[learner];
  if (Object.keys(learners).length) draft[day] = learners; else delete draft[day];
  if (Object.keys(draft).length) localStorage.setItem(key, JSON.stringify(draft)); else localStorage.removeItem(key);
}

function set(change) {
  state = { ...state, ...change };
  const waiting = state.of ? listOf(read(keyOf(state.of))) : [];
  const now = new Map(waiting.map((one) => [one.id, one.status]));
  state.waiting = waiting;
  state.days = new Set(waiting.map((one) => one.day)).size;
  state.since = waiting.length ? Math.min(...waiting.map((one) => one.at)) : null;
  state.clash = Object.fromEntries(Object.entries(state.clash).filter(([id, one]) => now.get(id) === one.mine));
  state.refused = Object.fromEntries(Object.entries(state.refused).filter(([id]) => now.has(id)));
  listeners.forEach((tell) => tell());
}

export const getRegisters = () => state;
export function subscribeRegisters(tell) {
  listeners.add(tell);
  return () => listeners.delete(tell);
}

export function openRegisters(school, person, email) {
  const of = `${school}~${person}`;
  if (of !== state.of) state = { ...nothing, of, school, email };
  set({});
  sendRegisters();
}
export function closeRegisters() {
  clearTimeout(timer);
  sure.clear();
  state = nothing;
  set({});
}

// As in lib/markDrafts.
export const forgetSentRegisters = (before) => set({ sent: Object.fromEntries(Object.entries(state.sent).filter(([id, status]) => before[id] !== status)) });

// Save was pressed. marks: { learner: status }, saved: the same, as it was on the screen.
// isOld: that came from this device, not from the database.
export function putRegister(level, date, marks, saved, isOld) {
  const key = keyOf(state.of);
  const refused = { ...state.refused };
  Object.entries(marks).forEach(([learner, status]) => {
    const first = read(key)[`${level} ${date}`]?.[learner]; // it was waiting already, and was changed
    put(key, `${level} ${date}`, learner, { was: saved[learner] || '', at: Date.now(), ...(first && { was: first.was, at: first.at }), status });
    if (!first && !isOld) sure.add(idOf(date, learner));
    delete refused[idOf(date, learner)];
  });
  set({ refused });
}

export function dropRefusedRegisters() {
  state.waiting.filter((one) => state.refused[one.id]).forEach((one) => put(keyOf(state.of), one.day, one.learner, undefined));
  set({});
}

// Which of two is right: theirs, which is the saved one, or mine, which is then sent.
export function settleRegisters(ids, isMine) {
  const sent = { ...state.sent };
  state.waiting.filter((one) => ids.includes(one.id) && state.clash[one.id]).forEach((one) => {
    const { theirs } = state.clash[one.id];
    if (isMine) { put(keyOf(state.of), one.day, one.learner, { status: one.status, was: theirs, at: Date.now() }); sure.add(one.id); }
    else {
      put(keyOf(state.of), one.day, one.learner, undefined);
      if (theirs) sent[one.id] = theirs;
      else delete sent[one.id];
      remember([{ ...one, status: theirs }]);
    }
  });
  set({ sent, clash: Object.fromEntries(Object.entries(state.clash).filter(([id]) => !ids.includes(id))) });
  if (isMine) sendRegisters();
}

// What this device keeps of a register must have what was saved from here. All are of one day.
function remember(some) {
  const [{ level, date }] = some;
  changeKept(registerOf(state.school, level, date, []).name, (rows) => [
    ...rows.filter((row) => !some.some((one) => one.learner === row.student_id)),
    ...some.filter((one) => one.status).map((one) => ({ student_id: one.learner, att_date: date, level_id: level, status: one.status })),
  ]);
}

// The database has these now. One that was changed in the meantime goes on waiting.
function settle(key, some) {
  if (!some.length) return;
  const draft = read(key);
  some.forEach((one) => {
    const now = draft[one.day]?.[one.learner];
    if (now?.status === one.status) { put(key, one.day, one.learner, undefined); sure.delete(one.id); } else if (now) { put(key, one.day, one.learner, { ...now, was: one.status, at: Date.now() }); sure.add(one.id); }
  });
  if (key !== keyOf(state.of)) return; // they signed out
  remember(some);
  set({ sent: { ...state.sent, ...Object.fromEntries(some.map((one) => [one.id, one.status])) } });
}

// The saved statuses of those that waited. null: there was no answer.
async function lookAgain(key, some) {
  const wait = () => AbortSignal.timeout(GIVE_UP);
  try {
    // Without a good sign-in the database would answer that there are none.
    if (!(await supabase.auth.getSession()).data.session) return null;
    const rows = await answerFor(some.map((one) => one.learner), (ids) => supabase.from('attendance_records').select('student_id, status').eq('att_date', some[0].date).in('student_id', ids).abortSignal(wait()));
    const saved = Object.fromEntries(rows.map((row) => [row.student_id, row.status]));
    const settled = some.filter((one) => saved[one.learner] === one.status);
    const clashing = some.filter((one) => !settled.includes(one) && (saved[one.learner] || '') !== one.was);
    const people = clashing.length ? await answerFor(clashing.map((one) => one.learner), (ids) => supabase.from('learner_cards').select('id, first_name, last_name').in('id', ids).abortSignal(wait())) : [];
    if (key !== keyOf(state.of)) return null;
    settle(key, settled);
    set({ clash: { ...state.clash, ...Object.fromEntries(clashing.map((one) => [one.id, { name: nameOf(people.find((who) => who.id === one.learner)) || 'A learner', day: one.day, mine: one.status, theirs: saved[one.learner] || '' }])) } });
    return some.filter((one) => !settled.includes(one) && !clashing.includes(one));
  } catch { return null; }
}

// The database answered, and the answer is no: asking again changes nothing.
const isNo = (status) => status >= 400 && status < 500 && ![401, 408, 429].includes(status);

// Send what was saved of one register. Gives back false when the connection failed.
async function sendDay(key, some) {
  const isSure = (one) => sure.has(one.id) && Math.abs(Date.now() - one.at) < FRESH;
  const ready = some.filter(isSure);
  const unsure = some.filter((one) => !isSure(one));
  const good = unsure.length ? await lookAgain(key, unsure) : [];
  if (!good) return false;

  const send = async (list) => {
    if (!list.length) return true;
    let answer;
    try {
      answer = await supabase.from('attendance_records').upsert(list.map((one) => ({
        school_id: state.school, student_id: one.learner, att_date: one.date, status: one.status, level_id: one.level, marked_by: state.email,
      })), { onConflict: 'student_id,att_date' }).abortSignal(AbortSignal.timeout(GIVE_UP));
    } catch (error) { answer = { error, status: 0 }; }
    if (!answer.error) { settle(key, list); return true; }
    if (!isNo(answer.status) || key !== keyOf(state.of)) return false;
    // One learner who has moved to another class must not hold back the rest.
    if (list.length > 1) return (await Promise.all(list.map((one) => send([one])))).every(Boolean);
    console.error('Not saved:', answer.error);
    set({ refused: { ...state.refused, [list[0].id]: answer.error.message } });
    return true;
  };
  return send([...ready, ...good]);
}

const toSend = (everything) => state.waiting.filter((one) => !state.clash[one.id] && (everything || !state.refused[one.id]));

// Send what is waiting. everything: also try again what the database refused before.
export function sendRegisters(everything = false) {
  clearTimeout(timer);
  if (!running && toSend(everything === true).length) running = sendAll(everything === true).finally(() => { running = null; });
  return running || Promise.resolve();
}

async function sendAll(everything) {
  const key = keyOf(state.of);
  const some = toSend(everything);
  let through = true;
  set({ saving: true });
  for (const day of new Set(some.map((one) => one.day))) through = through && await sendDay(key, some.filter((one) => one.day === day));
  if (!through) sure.clear();
  const again = (ms) => { clearTimeout(timer); timer = setTimeout(sendRegisters, ms); };
  if (key !== keyOf(state.of)) { // they signed out, and someone else may be here now
    if (state.waiting.length) again(0);
    return;
  }
  set({ saving: false, offline: !through });
  if (toSend(false).length) again(through ? 0 : TRY_AGAIN);
}

window.addEventListener('online', () => sendRegisters());
window.addEventListener('storage', () => state.of && set({}));
