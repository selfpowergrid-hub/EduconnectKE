import { useState } from 'react';
import { className, nameOf } from './format';
import { byAdmission, byLearnerName, isFoundBy } from './learners';
import { gradeCodesForSchool, levelNamesForSchool, levelOfClass } from './schoolLevels';

// Which learners a fee page shows: every class, a level or one class, a stream, and what is
// typed in Find. The choice stays when someone goes from one fee page to the next.

export const EVERY = 'all';
export const LEVEL = 'level '; // in front of the name of a level, in the list of classes
export const ORDERS = { adm: 'Adm number', name: 'Name' };
export const AT_ONCE = 50; // rows on one page
const START = { classes: EVERY, stream: EVERY, term: EVERY, find: '', sort: 'adm', page: 1 };

// sort: the order at the start.
export function useFeeList({ school, students, streams, sort = START.sort }) {
  const [show, setShow] = useState({ ...START, sort });
  const change = (values) => setShow((was) => ({ ...was, page: 1, ...values }));
  const order = gradeCodesForSchool(school.schoolType);
  const levels = levelNamesForSchool(school.schoolType);

  // What an address asks for, as in ?class=f3&stream=…&find=…
  const open = (wanted) => setShow({
    ...START, classes: order.includes(wanted.class) ? wanted.class : levels.includes(wanted.level) ? LEVEL + wanted.level : EVERY,
    stream: wanted.stream || EVERY, term: wanted.term || EVERY, find: wanted.find || '', sort: wanted.sort?.split(' ')[0] || 'adm', page: Number(wanted.at) || 1,
  });

  const isClass = order.includes(show.classes);
  const isHere = (code) => show.classes === EVERY || code === show.classes || (show.classes.startsWith(LEVEL) && levelOfClass(code) === show.classes.slice(LEVEL.length));
  const streamsHere = streams.filter((one) => students.some((learner) => learner.stream_id === one.id && isHere(learner.level_id)));
  const stream = streamsHere.find((one) => one.id === show.stream);
  const isFound = isFoundBy(show.find);
  const rows = students.filter((one) => isHere(one.level_id) && (!stream || one.stream_id === stream.id) && isFound(one)).sort(show.sort === 'name' ? byLearnerName : byAdmission);

  return {
    show, change, open, levels, streamsHere, stream, rows,
    where: [show.classes === EVERY ? 'Every class' : isClass ? className(show.classes) : show.classes.slice(LEVEL.length), stream?.name].filter(Boolean).join(isClass ? ' ' : ', '),
    find: show.find.trim(),
    elsewhere: !rows.length && show.find.trim() ? students.filter(isFound).length : 0,
    address: {
      level: isClass ? null : show.classes === EVERY ? EVERY : show.classes.slice(LEVEL.length), class: isClass ? show.classes : null, stream: stream?.id,
      term: show.term === EVERY ? null : show.term, find: show.find || null, sort: show.sort, at: show.page > 1 ? show.page : null,
    },
  };
}

// The page that is there: a shorter list may have fewer than the one that was chosen.
export const pageOf = (page, rows) => Math.min(page, Math.max(1, Math.ceil(rows.length / AT_ONCE)));
export const onPage = (page, rows) => rows.slice((page - 1) * AT_ONCE, page * AT_ONCE);

export const classOf = (learner, book) => className(learner?.level_id, book.streamOf(learner));
export const isFoundIn = (text, learner, ...more) => { const all = [nameOf(learner), learner?.adm_no, ...more].join(' ').toLowerCase(); return text.toLowerCase().split(/\s+/).filter(Boolean).every((word) => all.includes(word)); };
