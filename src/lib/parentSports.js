import { dayOf, longDate } from './format';
import { timeRange, weekdayOf } from './sports';

// What a parent sees of Sports.   sports: from sport_for_parent(), through the server function parent-portal

// "Friday 17 July"
export const dayInWords = (day) => `${weekdayOf(day)} ${longDate(day)}`;
// "09:00 to 11:00". A fixture may have no time yet.
export const timeInWords = ({ starts, minutes }) => (starts ? timeRange(starts, minutes) : 'time not set yet');

// What is still to come. The page may have been left open since yesterday.
export const toCome = (rows, today = dayOf()) => rows.filter((one) => one.day >= today);

// What the tile says: the next match, else the next training.
export function sportsTile({ fixtures, sessions, squads }) {
  const [match] = toCome(fixtures);
  if (match) return { value: longDate(match.day), note: `Next: ${match.title}` };
  const [training] = toCome(sessions);
  if (training) return { value: longDate(training.day), note: `Next training, ${squads.find((one) => one.id === training.squad_id)?.sport || ''}` };
  return { value: null, note: squads.length ? 'Nothing planned yet' : 'Not in a squad now' };
}
