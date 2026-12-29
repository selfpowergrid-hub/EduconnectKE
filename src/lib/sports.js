// What the Sports pages and papers share. No database here: the print check reads this file.
import { className, dayAfter, dayOf, inWords, longDate } from './format';
import { byClass } from './schoolLevels';

export const GENDERS = { girls: 'Girls', boys: 'Boys', mixed: 'Boys and girls' };

// To tick when a school sets up, so that nobody types them. A school can add its own.
export const COMMON_SPORTS = [
  'Athletics', 'Badminton', 'Basketball', 'Chess', 'Cricket', 'Cycling', 'Darts', 'Football', 'Golf', 'Handball',
  'Hockey', 'Netball', 'Padel', 'Rugby', 'Swimming', 'Table tennis', 'Tennis', 'Volleyball',
];

// A day with its year, always: "1 September 2009".
export const fullDate = (day) => longDate(day, new Date(0));

// "Football, Under 17 girls"
export const squadName = (squad) => `${squad.sport}, ${squad.name}${squad.gender === 'mixed' ? '' : ` ${squad.gender}`}`;

// Consent is given for a year of sport. In December the schools are closed, so it is for the next one.
export const sportYear = (day = dayOf()) => Number(day.slice(0, 4)) + (day.slice(5, 7) === '12' ? 1 : 0);

// The whole years that someone has lived on a day, or null.
export function ageOn(born, day = dayOf()) {
  if (!born) return null;
  const years = Number(day.slice(0, 4)) - Number(born.slice(0, 4));
  return day.slice(5) < born.slice(5) ? years - 1 : years;
}

// Why a learner cannot play in the competitions of a squad, though they may train with it.
export const tooOld = (learner, born) => (born && learner.date_of_birth && learner.date_of_birth < born ? 'Too old for its matches' : born && !learner.date_of_birth ? 'No date of birth' : null);

// Why someone may not be picked for a team: a list of reasons, empty when nothing stands in the way.
//   born   only who was born on or after this day may play, '' when it does not matter
//   away   the team goes away from the school
//   on     the day of the match. member.not_fit: their records of not fit
export function reasonsAgainst(member, { born, away, on }) {
  const reasons = [];
  const out = on ? (member.not_fit || []).filter((one) => isOut(one, on)) : [];
  if (out.length) reasons.push(out.some((one) => !one.last_day) ? 'Not fit, until cleared' : `Not fit until ${longDate(out.map((one) => one.last_day).sort().at(-1))}`);
  if (born && !member.date_of_birth) reasons.push('No date of birth');
  else if (born && member.date_of_birth < born) reasons.push(`Born before ${fullDate(born)}`);
  if (!member.consent) reasons.push('No consent form');
  else if (!member.consent.may_play) reasons.push('Parent said no to playing');
  else if (away && !member.consent.may_travel) reasons.push('No consent to travel');
  return reasons;
}

// The words of the consent form, until a school writes its own.
export const CONSENT_WORDS = 'I have been told about the sports that my child takes part in, and I know that sport carries some risk of injury. I will tell the school about anything in my child’s health that the games teacher should know, and about any change.';

// What a parent is asked, on the form and in the window that records the answers.
export const CONSENT_QUESTIONS = [
  { id: 'may_play', label: 'Play', question: 'My child may train and play in school sports.' },
  { id: 'may_travel', label: 'Travel', question: 'My child may travel with the school to matches and meets.' },
  { id: 'may_photo', label: 'Photos', question: 'The school may use photos of my child taken at sports.' },
];

// What a consent says, in a few words.
export function consentInWords(consent) {
  if (!consent) return 'No form yet';
  if (!consent.may_play) return 'May not play';
  const no = [!consent.may_travel && 'not travel', !consent.may_photo && 'no photos'].filter(Boolean);
  return no.length ? `May play, ${no.join(', ')}` : 'Yes to all';
}

/* ---- Finding talent: tests, figures and the talent list ---- */

export const MEASURES = { speed: 'Speed', power: 'Power', agility: 'Agility', endurance: 'Endurance', flexibility: 'Flexibility', strength: 'Strength', body: 'Body measure' };
export const UNITS = { s: 'Seconds', min: 'Minutes and seconds', cm: 'Centimetres', m: 'Metres', kg: 'Kilograms', count: 'A count', level: 'A level' };

// A figure as it is typed and listed: 5.2, or 2:05.3 for minutes and seconds.
export function figure(value, unit) {
  if (value === null || value === undefined) return '';
  if (unit !== 'min') return String(value);
  const minutes = Math.floor(value / 60);
  const seconds = Math.round((value - minutes * 60) * 100) / 100;
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}

// With what it is measured in: "5.2 s", "2:05", "182 cm", "level 9".
export function figureWithUnit(value, unit) {
  if (value === null || value === undefined) return '';
  if (unit === 'min' || unit === 'count') return figure(value, unit);
  return unit === 'level' ? `level ${value}` : `${value} ${unit}`;
}

// What was typed for a figure of a test: { value } (null for nothing), or { error }.
export function readFigure(text, test) {
  const typed = String(text).trim().replace(',', '.');
  if (!typed) return { value: null };
  let value;
  if (test.unit === 'min') {
    // "2:05" and "2:05.3". With a point, "2.05" is the same; a number of seconds is 60 or more.
    const parts = /^(\d{1,2}):([0-5]\d)(\.\d{1,2})?$/.exec(typed) || /^(1?\d)\.([0-5]\d)(\.\d{1,2})?$/.exec(typed);
    if (parts) value = Number(parts[1]) * 60 + Number(parts[2] + (parts[3] || ''));
    else if (/^\d+(\.\d+)?$/.test(typed) && Number(typed) >= 60) value = Number(typed);
    else return { error: 'Type minutes and seconds, such as 2:05' };
  } else if (/^-?(\d+(\.\d*)?|\.\d+)$/.test(typed)) value = Number(typed);
  else return { error: 'Type a number' };
  value = Math.round(value * 100) / 100;
  if (value < test.lowest || value > test.highest) return { value, error: `From ${figureWithUnit(test.lowest, test.unit)} to ${figureWithUnit(test.highest, test.unit)}` };
  return { value };
}

// 1st, 2nd, 3rd, 4th, 11th, 22nd
export const ordinal = (n) => `${n}${(n % 100 >= 11 && n % 100 <= 13 ? null : ['st', 'nd', 'rd'][(n % 10) - 1]) || 'th'}`;

// "girls aged 13". sex: 'F' or 'M'
export const groupInWords = (sex, age, of = 2) => `${sex === 'F' ? (of === 1 ? 'girl' : 'girls') : of === 1 ? 'boy' : 'boys'} aged ${age}`;
export const placeInWords = ({ place, of, sex, age }) => (of === 1 ? `the only ${groupInWords(sex, age, 1)}` : `${ordinal(place)} of ${of} ${groupInWords(sex, age)}`);

// Why a learner is on the talent list, in a sentence.
export function reasonInWords(reason) {
  if (reason.kind === 'nomination') return `${reason.by || 'The school'}${reason.sport ? `, for ${reason.sport}` : ''}: “${reason.said}”`;
  if (reason.kind === 'watched') return 'Tested again since being watched';
  if (reason.kind === 'medal') return `${ordinal(reason.place)} ${reason.event ? `in ${reason.event}` : `with the ${reason.sport.toLowerCase()} team`}, ${reason.competition}`;
  if (reason.kind === 'best') return `${placeInWords(reason)} in ${reason.test}: ${figureWithUnit(reason.value, reason.unit)}`;
  const how = reason.place === 1 ? 'Improved the most' : `${ordinal(reason.place)} most improved`;
  return `${how} of ${reason.of} ${groupInWords(reason.sex, reason.age)} in ${reason.test}: ${figureWithUnit(reason.from, reason.unit)} to ${figureWithUnit(reason.to, reason.unit)}`;
}

export const STATUSES = { new: 'To look at', trial: 'On trial', watch: 'Watching', squad: 'In a squad', not_now: 'Not now', left: 'Left the school' };
export const STATUS_TONES = { new: 'info', trial: 'good', watch: 'neutral', squad: 'good', not_now: 'neutral', left: 'neutral' };
export const DECISIONS = [{ id: 'trial', label: 'Trial' }, { id: 'watch', label: 'Watch' }, { id: 'not_now', label: 'Not now' }];

// The classes of a testing day: "Grade 7, Grade 8 and Form 3".
export const classesOf = (testing) => inWords(testing.level_ids.map((level_id) => ({ level_id })).sort(byClass).map((one) => className(one.level_id)), 4);

// The last testing day of one learner, in a line. form: from get_sports_form. Null: not tested.
export function lastTesting(form) {
  const day = form.days[0];
  if (!day) return null;
  return { day, text: form.tests.filter((test) => test.results[day.id]).map((test) => `${test.name} ${figureWithUnit(test.results[day.id].value, test.unit)}`).join(', ') };
}

/* ---- Training and care ---- */

export const EFFORTS = [{ id: 'light', label: 'Light' }, { id: 'moderate', label: 'Moderate' }, { id: 'hard', label: 'Hard' }];
export const effortInWords = (id) => EFFORTS.find((one) => one.id === id)?.label || '';
export const LENGTHS = [30, 45, 60, 75, 90, 105, 120, 150, 180, 240];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const weekdayOf = (day) => WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()];
// The Monday of the week of a day.
export const mondayOf = (day) => dayAfter(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

// "45 minutes", "1 hour 30 minutes"
export function lengthInWords(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} ${hours === 1 ? 'hour' : 'hours'}`, rest && `${rest} minutes`].filter(Boolean).join(' ');
}

// "16:00 to 17:30"
export function timeRange(starts, minutes) {
  const end = Number(starts.slice(0, 2)) * 60 + Number(starts.slice(3, 5)) + minutes;
  return `${starts} to ${String(Math.floor(end / 60) % 24).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
}

// The marks of a training register.
export const MARKS = [{ id: 'present', label: 'Present' }, { id: 'late', label: 'Late' }, { id: 'absent', label: 'Absent' }, { id: 'excused', label: 'Excused' }];

export const KINDS = [{ id: 'injury', label: 'Injury' }, { id: 'head', label: 'Knock to the head' }, { id: 'illness', label: 'Illness' }, { id: 'other', label: 'Something else' }];
export const kindInWords = (id) => KINDS.find((one) => one.id === id)?.label || '';
// What they must not do, to start from. A head knock: nothing until someone has looked.
export const HEAD_RESTRICTION = 'No sport until a health worker has seen them. No matches or contact training until cleared.';

// Whether a record keeps someone out on a day.
export const isOut = (record, day) => record.from_day <= day && (!record.last_day || record.last_day >= day);
// Whether it holds today or on a day to come.
export const isOpen = (record, day = dayOf()) => !record.last_day || record.last_day >= day;

// The same words in the middle of a sentence: "until 22 July".
export const inSentence = (words) => words.charAt(0).toLowerCase() + words.slice(1);

// The registers of the last 30 days of one athlete, in a sentence.
export function attendanceInWords({ present, late, absent, excused }) {
  const counted = present + late + absent;
  if (!counted) return excused ? `Last 30 days: excused from ${excused}.` : 'No training register of theirs in the last 30 days.';
  return `Last 30 days: at ${present + late} of ${counted} ${counted === 1 ? 'session' : 'sessions'}${excused ? `, excused from ${excused}` : ''}.`;
}

// How long a record lasts, in a few words.
export function untilInWords({ cleared_on, cleared_name, last_day, earliest_back }) {
  if (cleared_on) return `Fit again from ${longDate(cleared_on)}${cleared_name ? `, cleared by ${cleared_name}` : ''}`;
  if (last_day) return `Until ${longDate(last_day)}`;
  return earliest_back ? `Until cleared, not before ${longDate(earliest_back)}` : 'Until cleared';
}

const hoursInWords = (hours) => `${Number(hours)} ${Number(hours) === 1 ? 'hour' : 'hours'}`;

// Why someone is worth a look this week, from how much they train. A list, empty when all is well.
export function loadInWords(load) {
  if (!load) return [];
  const { hours, usual, age, cap, over, jump, missed } = load;
  return [
    over && `${hoursInWords(hours)} this week: more than ${age !== null && age !== undefined && age < cap ? `their age, ${age}` : cap}`,
    jump && `Up from about ${hoursInWords(usual)} a week to ${Number(hours)}`,
    missed && 'Missed the last three sessions',
  ].filter(Boolean);
}

/* ---- Competitions ---- */

export const STAGES = [
  { id: 'friendly', label: 'Friendly' }, { id: 'league', label: 'League match' }, { id: 'sports_day', label: 'Sports day' }, { id: 'tournament', label: 'Tournament' },
  { id: 'zone', label: 'Zone games' }, { id: 'sub_county', label: 'Sub-county games' }, { id: 'county', label: 'County games' }, { id: 'regional', label: 'Regional games' }, { id: 'national', label: 'National games' },
];
export const stageInWords = (id) => STAGES.find((one) => one.id === id)?.label || '';
// A friendly and a league match end without a place, so without medals.
export const hasPlaces = (stage) => stage !== 'friendly' && stage !== 'league';
export const RESULTS_BY = { match: 'A score for the team, and who scored', events: 'Times, distances or scores in events' };
export const MEASURED = { time: 'A time', distance: 'A distance or height, in metres', score: 'A score' };
export const OUTCOMES = [{ id: 'dns', label: 'Did not start' }, { id: 'dnf', label: 'Did not finish' }, { id: 'dq', label: 'Disqualified' }];
export const outcomeInWords = (id) => OUTCOMES.find((one) => one.id === id)?.label || '';
// How long a match or a meet takes. A meet can take the whole day.
export const FIXTURE_LENGTHS = [...LENGTHS, 360, 480];

// A result of an event as it is written: "11.24 s", "2:05.3", "1:02:05", "4.52 m", "72".
export function markInWords(value, measured) {
  if (value === null || value === undefined) return '';
  const n = Number(value);
  if (measured === 'distance') return `${Math.abs(n * 100 - Math.round(n * 100)) < 1e-6 ? n.toFixed(2) : n} m`; // to the centimetre
  if (measured === 'score') return String(n);
  if (n < 60) return `${n} s`;
  const hours = Math.floor(n / 3600);
  const minutes = Math.floor(n / 60) - hours * 60;
  const seconds = Math.round((n - Math.floor(n / 60) * 60) * 1000) / 1000;
  return `${hours ? `${hours}:${String(minutes).padStart(2, '0')}` : minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}

// What was typed for a result of an event: { value } (null for nothing), or { error }. A time may be
// typed as 11.24, 1:02.3, 1:02:05, or 2.05 for two minutes five, where 2.05 seconds cannot be meant.
export function readMark(text, event) {
  const typed = String(text).trim().replace(',', '.').replace(/\s*(s|sec|secs|m|metres)$/i, '');
  if (!typed) return { value: null };
  const inRange = (v) => v >= event.lowest && v <= event.highest;
  let value;
  if (event.measured === 'time') {
    const clock = /^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d(?:\.\d{1,3})?)$/.exec(typed);
    const dotted = /^(\d{1,2})\.([0-5]\d(?:\.\d{1,3})?)$/.exec(typed);
    if (clock) value = Number(clock[1] || 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
    else if (/^\d+(\.\d{1,3})?$/.test(typed) && (inRange(Number(typed)) || !dotted)) value = Number(typed);
    else if (dotted) value = Number(dotted[1]) * 60 + Number(dotted[2]);
    else return { error: 'Type a time, such as 12.4 or 2:05.3' };
  } else if (/^(\d+(\.\d*)?|\.\d+)$/.test(typed)) value = Number(typed);
  else return { error: 'Type a number' };
  value = Math.round(value * 1000) / 1000;
  if (!inRange(value)) return { value, error: `From ${markInWords(event.lowest, event.measured)} to ${markInWords(event.highest, event.measured)}` };
  return { value };
}

// "Won 3–1", "Lost 0–2", "Drew 1–1", or '' when no score was typed.
export function matchInWords({ our_score: us, their_score: them }) {
  if (us === null || us === undefined) return '';
  return `${us > them ? 'Won' : us < them ? 'Lost' : 'Drew'} ${us}–${them}`;
}

// Where a fixture is, and whose it is, in a few words.
export const whereInWords = (fixture) => (fixture.is_away ? `Away${fixture.location ? ` at ${fixture.location}` : ''}` : fixture.venue || 'At school');
export const whoseInWords = (fixture) => fixture.squad || `All of ${fixture.sport}`;

/* ---- A term of sport ---- */

// { year, term }. By the calendar, as everywhere in the app; December belongs to the first term
// of the year that follows, as for consent. sport_term() in the database does the same.
export function sportTerm(day = dayOf()) {
  const month = Number(day.slice(5, 7));
  return { year: sportYear(day), term: month === 12 || month <= 4 ? 1 : month <= 8 ? 2 : 3 };
}
export const termAfter = ({ year, term }, n = 1) => {
  const at = year * 3 + term - 1 + n;
  return { year: Math.floor(at / 3), term: (at % 3) + 1 };
};
export const termKey = ({ year, term }) => `${year}-${term}`;
export const termInWords = ({ year, term }) => `Term ${term} ${year}`;
// "2026-2" from an address. Anything else is the term of today.
export function readTerm(text) {
  const [, year, term] = /^(20\d\d)-([123])$/.exec(text || '') || [];
  return year ? { year: Number(year), term: Number(term) } : sportTerm();
}
// To choose from: the next term, this one, and the four before.
export const termsToChoose = (now = sportTerm()) => [1, 0, -1, -2, -3, -4].map((n) => termAfter(now, n));

// How often someone trained: { present, late, absent, excused }. Days excused do not count against them.
export function trainingInWords({ present, late, absent, excused }) {
  const counted = present + late + absent;
  if (!counted) return excused ? `Excused from ${excused}` : 'No register yet';
  return `${present + late} of ${counted}${excused ? `, excused from ${excused}` : ''}`;
}

export const GOAL_OUTCOMES = [{ id: 'met', label: 'Met' }, { id: 'partly', label: 'Partly' }, { id: 'not_met', label: 'Not met' }];
const goFigure = (goal, left) => {
  if (goal.unit === 'level') return `${left} ${left === 1 ? 'level' : 'levels'}`;
  return goal.unit === 'min' && left < 60 ? `${left} s` : goalFigure(goal, left);
};
const goalFigure = (goal, value) => (goal.measured ? markInWords(value, goal.measured) : figureWithUnit(value, goal.unit));

// How a goal stands: { label, tone }. The results decide one in figures, the coach one in words.
export function goalState(goal, now = sportTerm()) {
  const isOver = termKey(goal) < termKey(now);
  if (goal.words) {
    const said = GOAL_OUTCOMES.find((one) => one.id === goal.outcome);
    return said ? { label: said.label, tone: goal.outcome === 'met' ? 'good' : goal.outcome === 'partly' ? 'warn' : 'neutral' } : { label: isOver ? 'Not said' : 'Going on', tone: 'neutral' };
  }
  if (goal.reached) return { label: 'Reached', tone: 'good' };
  return { label: isOver ? 'Not reached' : goal.now === null ? 'No result yet' : 'Not yet', tone: isOver ? 'neutral' : 'info' };
}

// "Best this term 12.95 s, before that 13.4 s. 0.15 s to go." Empty for a goal in words.
export function goalProgress(goal) {
  if (goal.words) return '';
  const best = [goal.now !== null && `best this term ${goalFigure(goal, goal.now)}`, goal.before !== null && `${goal.now === null ? 'best so far' : 'before that'} ${goalFigure(goal, goal.before)}`].filter(Boolean).join(', ');
  const from = goal.now ?? goal.before;
  const left = from === null || goal.reached ? null : Math.round(Math.abs(from - goal.target) * 1000) / 1000;
  // Before the term someone may have done better than the goal. Then there is nothing to go.
  const isAhead = goal.now === null && from !== null && (goal.best === 'less' ? from <= goal.target : from >= goal.target);
  return [best && `${best.charAt(0).toUpperCase()}${best.slice(1)}.`, left > 0 && !isAhead && `${goFigure(goal, left)} to go.`].filter(Boolean).join(' ');
}
export const goalFigures = (goal) => ({ before: goal.words || goal.before === null ? '' : goalFigure(goal, goal.before), now: goal.words || goal.now === null ? '' : goalFigure(goal, goal.now) });

// The average in class, beside the sport: { value: '56%', of: 'Exam 1, Term 2', change: 'Down 9 from Term 1' }
export function averageInWords(average, year = Number(dayOf().slice(0, 4))) {
  if (!average) return null;
  const of = (one) => [one.exam, one.year === year ? one.term : `${one.term} ${one.year}`].filter(Boolean).join(', ');
  const { before, change } = average;
  return { value: `${average.value}%`, of: of(average), change: !before ? '' : change ? `${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)} from ${of(before)}` : `As in ${of(before)}` };
}
export const FELL = -5; // points of the average: from here the school is told

// The two or three words of a result of one athlete: "12.7 s, 1st place", "Won 21–18, scored 9".
export function ownResult(one) {
  if (one.results_by === 'events') {
    const mark = one.value !== null ? markInWords(one.value, one.measured) : outcomeInWords(one.outcome);
    return [mark, one.place && `${ordinal(one.place)} place`].filter(Boolean).join(', ') || 'No result yet';
  }
  const team = [matchInWords(one), one.team_place && `${ordinal(one.team_place)} place`].filter(Boolean).join(', ');
  const own = one.played === false ? 'Did not play' : one.scored > 0 ? `scored ${one.scored}` : '';
  return [team, own].filter(Boolean).join(', ') || 'No result yet';
}
