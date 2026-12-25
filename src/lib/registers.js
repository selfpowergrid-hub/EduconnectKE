// What the database function get_registers() gives for one day: { date, last, classes }.
// A row of classes is a grade and a stream; its learners who are not present, late or
// absent have not been marked. last: the latest day before this one with any register.

import { dayAfter } from './format';

export const hereIn = (row) => row.present + row.late;
export const markedIn = (row) => hereIn(row) + row.absent;

// Registers are missed on a school day only: not at the weekend, and not in a school that
// took none for a week, because it is on holiday or keeps them on paper.
export function isSchoolDay({ date, last }) {
  const day = new Date(`${date}T00:00`).getDay();
  return day > 0 && day < 6 && !!last && last > dayAfter(date, -7);
}
