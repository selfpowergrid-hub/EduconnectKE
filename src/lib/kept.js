import { supabase } from './supabase';

// What this device keeps, so that a teacher can go on without internet: who they are, their
// classes, their mark lists and registers. It belongs to one person. It goes when they sign out,
// when someone else signs in, and when it is a month old. What somebody typed and is not sent yet
// is not here but in lib/markDrafts and lib/registerDrafts.
//
// It is kept in the browser's own database (IndexedDB), because the browser gives localStorage too
// little room. Where there is none, such as in a private window, nothing is kept and the
// app works as it does with internet.

const MONTH = 30 * 24 * 60 * 60 * 1000;
const LONGEST = 5000; // a kept copy shows when there is no answer by then
const AT_ONCE = 800;  // the same, when there was no answer just before, or the browser says there is no internet

let owner = null; // the id of the person for whom it is kept, or null: keep nothing
let opening = null;
let isDead = false; // the last thing that was asked got no answer

const done = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

function shelf() {
  opening ||= new Promise((resolve, reject) => {
    const request = indexedDB.open('taaluma-kept', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('kept');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opening;
}
const on = async (mode) => (await shelf()).transaction('kept', mode).objectStore('kept');

// Keeping is never worth an error on the page.
const quietly = async (work) => {
  try { return await work(); } catch (error) { console.warn('Not kept on this device:', error); return null; }
};

// For this person from now on. What belongs to anyone else, and what is too old, goes.
export function startKeeping(person) {
  if (owner === person) return null;
  owner = person;
  return quietly(async () => {
    const store = await on('readwrite');
    const [keys, all] = await Promise.all([done(store.getAllKeys()), done(store.getAll())]);
    keys.forEach((key, i) => { if (!key.startsWith(`${person} `) || !(Date.now() - all[i].at < MONTH)) store.delete(key); });
  });
}

export function stopKeeping() {
  owner = null;
  return quietly(async () => done((await on('readwrite')).clear()));
}

export const isKeeping = () => owner !== null;

// { at, data }, or null
export const readKept = (name) => (owner ? quietly(async () => (await done((await on('readonly')).get(`${owner} ${name}`))) || null) : Promise.resolve(null));

export const putKept = (name, data, at = Date.now()) => (owner ? quietly(async () => done((await on('readwrite')).put({ at, data }, `${owner} ${name}`))) : Promise.resolve());

// Something that is kept has changed in the database too, because it was sent from here.
export const changeKept = (name, change) => (owner ? quietly(async () => {
  const key = `${owner} ${name}`;
  const store = await on('readwrite');
  const kept = await done(store.get(key));
  if (kept) store.put({ at: kept.at, data: change(kept.data) }, key);
}) : Promise.resolve());

// Something else got no answer: do not wait long for the next.
export const noAnswer = () => { isDead = true; };

// Ask the database, and keep the answer.
export async function fresh(name, ask) {
  // When a sign-in could not be renewed, Supabase asks as a stranger and gets empty lists. Those
  // must not take the place of what is kept.
  if (owner && !(await supabase.auth.getSession()).data.session) throw new Error('The sign-in could not be renewed.');
  const data = await ask();
  isDead = false;
  await putKept(name, data);
  return data;
}

// Ask the database; without an answer, what is kept. Gives { data, at }, where at is null for an answer
// from the database, and otherwise the time that the copy is from.
export async function keep(name, ask) {
  const kept = await readKept(name);
  const asked = fresh(name, ask).then((data) => ({ data, at: null }));
  if (!kept) return asked;
  const old = { data: kept.data, at: kept.at };
  let timer;
  const late = new Promise((show) => { timer = setTimeout(() => { noAnswer(); show(old); }, navigator.onLine && !isDead ? LONGEST : AT_ONCE); });
  try {
    return await Promise.race([asked, late]);
  } catch (error) {
    if (error.code && error.name !== 'AbortError') throw error; // the database did answer
    noAnswer();
    return old;
  } finally {
    clearTimeout(timer);
  }
}
