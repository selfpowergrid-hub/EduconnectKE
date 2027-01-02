// How amounts, dates and names are written on the new pages.

import { GRADE_CODE_TO_NAME } from './schoolLevels';

/* ---- Amounts ---- */

// 45000 -> "45,000", and cents only when there are any: 45000.5 -> "45,000.50"
export function money(amount) {
  const value = Math.round((Number(amount) || 0) * 100) / 100 || 0; // || 0: never "-0"
  return value.toLocaleString('en-KE', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 });
}

export const kes = (amount) => `KES ${money(amount)}`;

// For a tile: from a million on only the first figures count. 2483600 -> "KES 2.48M"
export function shortKes(amount) {
  const value = Number(amount) || 0;
  return Math.abs(value) < 1e6 ? kes(Math.round(value)) : `KES ${Number((value / 1e6).toPrecision(3)).toLocaleString('en-KE')}M`;
}

// count(1, 'list') -> "1 list", count(1200, 'list') -> "1,200 lists", count(2, 'class', 'classes')
export const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en-KE')} ${n === 1 ? one : many}`;

// ['a', 'b', 'c'] -> "a, b and c", and a longer list -> "a, b, c and 4 more"
export function inWords(names, most = 3) {
  const all = names.length > most ? [...names.slice(0, most), `${names.length - most} more`] : names;
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all.join('');
}

// "100%" only when nothing is left, and "0%" only when there is nothing.
export function percent(part, whole) {
  if (!(whole > 0) || !(part > 0)) return '0%';
  return `${part >= whole ? 100 : Math.min(99, Math.max(1, Math.round((part / whole) * 100)))}%`;
}

/* ---- Dates ---- */

// "2026-07-15", on this device's calendar. (toISOString() still says yesterday early in
// the morning in Kenya.)
export function dayOf(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

// The day n days after "2026-07-15"; before it when n is negative.
export function dayAfter(day, n) {
  const date = new Date(`${day}T00:00`);
  date.setDate(date.getDate() + n);
  return dayOf(date);
}

// "15 July", and the year when it is not this one. day: "2026-07-15", or a time.
export function longDate(day, now = new Date()) {
  const date = new Date(day.length === 10 ? `${day}T00:00` : day);
  const year = date.getFullYear() === now.getFullYear() ? undefined : 'numeric';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year });
}

// "15 July, 14:05"
export const dayAndTime = (at) => `${longDate(at)}, ${new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;

// "10:20" today, and "15 July" before that. at: a time in milliseconds
export function asOf(at) {
  const then = new Date(at);
  return dayOf(then) === dayOf() ? then.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : longDate(dayOf(then));
}

export function ago(at, now = new Date()) {
  const then = new Date(at);
  const minutes = Math.floor((now - then) / 60000);
  if (minutes < 1) return 'Just now'; // also when the clock of this device is behind
  if (minutes < 60) return `${count(minutes, 'minute')} ago`;
  if (dayOf(then) === dayOf(now)) return `${count(Math.floor(minutes / 60), 'hour')} ago`;
  return dayOf(then) === dayAfter(dayOf(now), -1) ? 'Yesterday' : longDate(at, now);
}

export const TERMS = ['Term 1', 'Term 2', 'Term 3'];

// Which term it is now is not saved for exams and marks, so it goes by the calendar, as on
// the fee pages: January to April, May to August, September to December.
export const termNow = (now = new Date()) => TERMS[Math.floor(now.getMonth() / 4)];
export const termStart = (now = new Date()) => dayOf(new Date(now.getFullYear(), Math.floor(now.getMonth() / 4) * 4, 1));

/* ---- Names ---- */

// 'M', 'F', or null when it is not on record. Older lists have words in it.
export const genderOf = (person) => ({ M: 'M', B: 'M', F: 'F', G: 'F' }[(person.gender || '').trim()[0]?.toUpperCase()] || null);

export const nameOf = (person) => `${person?.first_name || ''} ${person?.last_name || ''}`.trim();

// ('g8', 'East') -> "Grade 8 East". Form 1 and Form 2 are no longer in the list of classes,
// but older marks are from them.
export const className = (levelId, stream) => [GRADE_CODE_TO_NAME[levelId] || levelId?.replace(/^f(?=\d$)/, 'Form '), stream].filter(Boolean).join(' ');

// Subjects are saved in capitals. "HOME SCIENCE" -> "Home Science", but CRE, ICT and PE
// stay as they are. What someone wrote in small letters is left alone.
const SMALL = new Set(['AND', 'IN', 'OF', 'THE', 'FOR', 'WITH', 'YA', 'NA']);
const WORDS = new Set(['ART', 'LAW', 'PRE']);
export function subjectName(name) {
  if (!name || name !== name.toUpperCase()) return name || '';
  return name.replace(/\p{L}+/gu, (word, at) => {
    if (SMALL.has(word)) return at ? word.toLowerCase() : word[0] + word.slice(1).toLowerCase();
    return word.length < 4 && !WORDS.has(word) ? word : word[0] + word.slice(1).toLowerCase();
  });
}
