// Textbooks of a class: who needs which one, and which book each learner gets. The database
// says what there is (get_library_class in supabase/migrations/20261227100000_library_loans.sql);
// what to do with it is worked out here, before anything is saved.

import { subjectName } from './format';
import { finder, total } from './library';

const key = (text) => (text || '').trim().toLowerCase();
const groupBy = (rows, keyOf) => rows.reduce((all, row) => { const one = keyOf(row); if (all.has(one)) all.get(one).push(row); else all.set(one, [row]); return all; }, new Map());
export const ORDERS = { name: 'Name', number: 'Admission number' };
const byNumber = (a, b) => (a.adm_no || '').localeCompare(b.adm_no || '', 'en', { numeric: true });

// The answer of the database, ready to ask things of.
//   titles  every title of the library      order  how the learners stand: a key of ORDERS
export function readClass(data, { titles, level, order = 'name' }) {
  const { subjects, shelf } = data;
  const learners = order === 'number' ? [...data.learners].sort(byNumber) : data.learners; // they come by name
  // Library books have a day to come back. They are apart: nobody plans or signs for them by class.
  const [lent, texts] = [true, false].map((isLent) => data.loans.filter((one) => !!one.due_on === isLent));
  const loansOf = groupBy(texts, (one) => one.student_id);
  const sharesOf = groupBy(data.shares, (one) => one.student_id);
  const said = new Map(data.takes.map((one) => [`${one.student_id} ${one.subject_id}`, one.takes]));
  const likely = new Set(data.likely.map((one) => `${one.student_id} ${one.subject_id}`));

  // 'yes', 'no', 'likely' (their marks say so, but nobody has confirmed it), or null: not known.
  const takes = (learner, subject) => {
    if (!subject?.is_choice) return 'yes';
    const one = `${learner.id} ${subject.id}`;
    return said.has(one) ? (said.get(one) ? 'yes' : 'no') : likely.has(one) ? 'likely' : null;
  };

  const inUse = new Set([...texts, ...data.shares].map((one) => one.title_id));
  const own = titles.filter((one) => ['textbook', 'set_book'].includes(one.kind) && (inUse.has(one.id) || (one.is_active && (!one.level_ids.length || one.level_ids.includes(level)))))
    .map((title) => {
      const subject = subjects.find((one) => key(one.name) === key(title.subject));
      const numbers = shelf[title.id] || [];
      return {
        id: title.id, title, subject, numbers,
        // Two textbooks for one subject: a learner needs one of them. Of set books they need each.
        group: title.kind === 'textbook' && title.subject ? `textbook ${key(title.subject)}` : title.id,
        find: finder(numbers.map((number) => ({ number }))),
      };
    })
    .sort((a, b) => (a.title.kind === 'set_book') - (b.title.kind === 'set_book') || key(a.title.subject).localeCompare(key(b.title.subject)) || b.numbers.length - a.numbers.length || a.title.name.localeCompare(b.title.name));
  const byId = new Map(own.map((one, place) => [one.id, { ...one, place }]));
  const inPlace = (rows) => [...rows].sort((a, b) => (byId.get(a.title_id)?.place ?? 999) - (byId.get(b.title_id)?.place ?? 999)); // as the titles stand
  // "Biology" says enough where the class has one textbook for it.
  const shortName = (id) => {
    const one = byId.get(id);
    if (!one) return titles.find((title) => title.id === id)?.name || 'A book';
    return one.title.kind === 'textbook' && one.subject && own.filter((other) => other.group === one.group).length === 1 ? subjectName(one.title.subject) : one.title.name;
  };
  return {
    learners, titles: own, subjects, takes, shortName, lent, loans: inPlace(texts), shares: inPlace(data.shares),
    title: (id) => byId.get(id), learner: (id) => learners.find((one) => one.id === id),
    loansOf: (id) => inPlace(loansOf.get(id) || []), sharesOf: (id) => inPlace(sharesOf.get(id) || []),
  };
}

// The number for each of these learners, one after the other from the shelf.
//   ids    who gets a book, in their order
//   typed  { learner: what someone typed }. It stays, and the learners below it follow from there
// Gives { learner: { number } }, { number: null } when the shelf is empty, or { wrong }.
export function numbersFor(ids, typed, { numbers, find }) {
  const place = new Map(numbers.map((number, i) => [number, i]));
  const used = new Set();
  const out = {};
  ids.forEach((id) => {
    const text = typed[id]?.trim();
    if (!text) return;
    const some = find(text);
    if (some.length !== 1) out[id] = { wrong: some.length ? 'More than one book ends like this. Type all of it.' : 'No book with this number is on the shelf.' };
    else if (used.has(some[0].number)) out[id] = { wrong: 'Someone above has this one already.' };
    else { out[id] = { number: some[0].number }; used.add(some[0].number); }
  });
  let at = 0;
  let free = 0; // everything before it is used
  ids.forEach((id) => {
    if (out[id]) { if (out[id].number) at = place.get(out[id].number) + 1; return; }
    while (at < numbers.length && used.has(numbers[at])) at += 1;
    if (at >= numbers.length) { while (free < numbers.length && used.has(numbers[free])) free += 1; at = free; }
    if (at >= numbers.length) { out[id] = { number: null }; return; }
    used.add(numbers[at]);
    out[id] = { number: numbers[at] };
    at += 1;
  });
  return out;
}

// What someone changed about a title, before it is given:
//   picks    { learner: gets one or not }, where that is not what the app chose
//   typed    { learner: number }
//   isShared those for whom there is no book share one.   partners  { learner: with whom }
const NOTHING = { picks: {}, typed: {}, partners: {}, isShared: false };

// For every title: who has it, who gets it now and with which number, and who gets none.
//   ticked  the titles that are given now. They come first, so that another textbook of the
//           same subject is only for those who are left
export function planClass(klass, { ticked = new Set(), drafts = {} } = {}) {
  const served = new Map(); // the learners who get a book of a group already
  const plan = new Map();
  [...klass.titles].sort((a, b) => ticked.has(b.id) - ticked.has(a.id)).forEach((one) => {
    const draft = { ...NOTHING, ...drafts[one.id] };
    const got = served.get(one.group) || new Map();
    const isThis = (row) => row.title_id === one.id;
    const isOther = (row) => row.title_id !== one.id && klass.title(row.title_id)?.group === one.group;
    const rows = klass.learners.map((learner) => {
      const [loans, shares] = [klass.loansOf(learner.id), klass.sharesOf(learner.id)];
      const row = { learner, loan: loans.find(isThis), share: shares.find(isThis), other: loans.find(isOther) || shares.find(isOther), getsOther: got.get(learner.id), takes: klass.takes(learner, one.subject) };
      const needs = !row.loan && !row.share && !row.other && !row.getsOther && (row.takes === 'yes' || row.takes === 'likely');
      return { ...row, needs, isIn: !row.loan && (draft.picks[learner.id] ?? needs) };
    });
    const getting = rows.filter((row) => row.isIn);
    const numbers = numbersFor(getting.map((row) => row.learner.id), draft.typed, one);
    getting.forEach((row) => Object.assign(row, numbers[row.learner.id]));
    const short = getting.filter((row) => row.number === null);

    // Who shares: with someone who has the book, or gets it now. First each with another one.
    const holders = rows.filter((row) => row.loan || row.number);
    if (draft.isShared && holders.length) {
      const isHolder = new Set(holders.map((row) => row.learner.id));
      const chosen = new Map(short.filter((row) => isHolder.has(draft.partners[row.learner.id])).map((row) => [row.learner.id, draft.partners[row.learner.id]]));
      const many = new Map();
      klass.shares.filter(isThis).forEach((share) => many.set(share.with_id, (many.get(share.with_id) || 0) + 1));
      chosen.forEach((id) => many.set(id, (many.get(id) || 0) + 1));
      short.forEach((row) => {
        let id = chosen.get(row.learner.id);
        if (!id) {
          id = holders.reduce((best, holder) => ((many.get(holder.learner.id) || 0) < (many.get(best.learner.id) || 0) ? holder : best)).learner.id;
          many.set(id, (many.get(id) || 0) + 1);
        }
        row.withId = id;
      });
    }

    const lines = getting.filter((row) => row.number);
    lines.forEach((row) => got.set(row.learner.id, one.id));
    getting.filter((row) => row.withId).forEach((row) => got.set(row.learner.id, one.id));
    served.set(one.group, got);
    plan.set(one.id, {
      ...one, rows, holders, lines, shares: short.filter((row) => row.withId), without: short.filter((row) => !row.withId), wrong: getting.filter((row) => row.wrong),
      have: rows.filter((row) => row.loan).length, sharing: rows.filter((row) => row.share).length,
      takers: rows.filter((row) => row.takes === 'yes').length, likely: rows.filter((row) => row.takes === 'likely').length, unknown: rows.filter((row) => row.takes === null).length,
    });
  });
  // Too few of one textbook is no trouble when another one of the subject has enough.
  plan.forEach((one) => {
    const left = new Set(one.without.map((row) => row.learner.id));
    [...plan.values()].filter((other) => other !== one && other.group === one.group && ticked.has(other.id) === ticked.has(one.id)).forEach((other) => other.lines.forEach((row) => left.delete(row.learner.id)));
    one.short = left.size;
  });
  return plan;
}

// What is sent to the database for these titles.
export const linesOf = (rows) => ({
  lines: rows.flatMap((one) => one.lines.map((row) => ({ student_id: row.learner.id, title_id: one.id, number: row.number }))),
  shares: rows.flatMap((one) => one.shares.map((row) => ({ student_id: row.learner.id, title_id: one.id, with_id: row.withId }))),
});
export const givenBy = (rows) => total(rows, (one) => one.lines.length);
