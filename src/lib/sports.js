// What the Sports pages and papers share. No database here: the print check reads this file.
import { dayOf, longDate } from './format';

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
export function reasonsAgainst(member, { born, away }) {
  const reasons = [];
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
