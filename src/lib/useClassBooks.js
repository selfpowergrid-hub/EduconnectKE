import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router';
import { className } from './format';
import { get } from './saving';
import { gradeCodesForSchool } from './schoolLevels';
import { supabase } from './supabase';
import { readClass } from './textbooks';
import { together, useLoad } from './useLoad';
import { useWanted } from './useWanted';

export const EVERY = 'all';

// The class stays when someone goes from giving books to taking them back. Coming back to an
// address that names a class does not choose that one again.
const START = { level: null, stream: EVERY, order: 'name' };
let last = { school: null, picked: START, key: null };

// One class at a time, with its learners and their books: for the pages about textbooks.
//   list   the titles: useTitles
//   day    the day it is about. Who takes a subject is known for each year
//   first  'books': it opens with a class that has books, and not just learners
//
// It gives { load, refresh, klass, name, level, stream, streams, order, pick }.
//   klass   readClass() in textbooks.js, or null while it is not there
//   pick    pick({ level }), pick({ stream }) or pick({ order }): another choice
export function useClassBooks({ school, list, day, first = 'learners' }) {
  const codes = gradeCodesForSchool(school.schoolType);
  const [classes, setClasses] = useState(null);
  const [picked, setPicked] = useState(() => (last.school === school.id && (!last.picked.level || codes.includes(last.picked.level)) ? last.picked : START));
  const { key } = useLocation();
  const [seen] = useState(() => last.key);
  useEffect(() => { last = { school: school.id, picked, key }; }, [school.id, picked, key]);
  const [data, setData] = useState(null);
  const classesLoad = useLoad(school.id, () => get(supabase.rpc('get_library_classes', { p_school_id: school.id })), setClasses);

  const [wanted, opened] = useWanted('class');
  if (wanted) { opened(); if (key !== seen && codes.includes(wanted.class)) setPicked((was) => ({ ...was, level: wanted.class, stream: wanted.stream || EVERY })); }

  const opensWith = (what) => codes.find((code) => classes?.some((one) => one.level_id === code && one[what] > 0));
  const level = picked.level || opensWith(first) || opensWith('learners') || codes[0];
  const streams = (classes || []).filter((one) => one.level_id === level && one.stream_id).sort((a, b) => a.stream.localeCompare(b.stream));
  const stream = streams.some((one) => one.stream_id === picked.stream) ? picked.stream : EVERY;
  const year = Number(day?.slice(0, 4)) || new Date().getFullYear();
  const wantedKey = `${school.id} ${level} ${stream} ${year}`;
  const own = useLoad(classes ? wantedKey : null, () => get(supabase.rpc('get_library_class', { p_school_id: school.id, p_level_id: level, p_stream_id: stream === EVERY ? null : stream, p_year: year })), (answer) => setData({ key: wantedKey, answer }));

  const answer = data?.key === wantedKey ? data.answer : null;
  const klass = useMemo(() => (answer && list.titles ? readClass(answer, { titles: list.titles, level, order: picked.order }) : null), [answer, list.titles, level, picked.order]);
  return {
    load: together(list.load, classesLoad, own), refresh: () => Promise.all([list.refresh(), classesLoad.reload(), own.reload()]),
    klass, level, stream, streams, year, order: picked.order, name: className(level, streams.find((one) => one.stream_id === stream)?.stream),
    pick: (values) => setPicked((was) => ({ ...was, ...(values.level && { stream: EVERY }), ...values })),
  };
}
