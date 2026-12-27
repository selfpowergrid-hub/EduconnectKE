// Choosing a class, or a class with all its streams, in one box: components/library/ClassChoice.jsx.
//   classes  get_library_classes()
//   key      'f3|' for all of Form 3, or 'f3|(id of the stream)'

import { className } from './format';
import { byClass } from './schoolLevels';

const keyOf = (one) => `${one.level_id}|${one.stream_id || ''}`;
const sorted = (classes) => classes.filter((one) => one.level_id && one.learners).sort(byClass);

// [{ level, options: [{ key, name }] }]. Only classes that have learners.
export function choicesFrom(classes) {
  const all = sorted(classes);
  return [...new Set(all.map((one) => one.level_id))].map((level) => {
    const streams = all.filter((one) => one.level_id === level && one.stream_id);
    return { level, options: [{ key: `${level}|`, name: streams.length ? `${className(level)}, all streams` : className(level) }, ...streams.map((one) => ({ key: keyOf(one), name: className(level, one.stream) }))] };
  });
}
const optionsOf = (classes) => choicesFrom(classes).flatMap((one) => one.options);

export const hasClass = (classes, key) => optionsOf(classes).some((option) => option.key === key);
export const firstClass = (classes) => { const [first] = sorted(classes); return first ? keyOf(first) : null; };
export const nameOfClass = (classes, key) => optionsOf(classes).find((option) => option.key === key)?.name || '';
// What to ask the database for.
export const classAsked = (key) => { const [level, stream] = key.split('|'); return { p_level_id: level || null, p_stream_id: stream || null }; };
