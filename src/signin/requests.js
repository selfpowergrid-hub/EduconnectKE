import { supabase } from '../lib/supabase';
import { keepSignedIn, knownSchool, startUse } from './device';
import { accept, isPasswordHere } from './passwordHere';

// Everything the sign-in pages ask of the server. When it does not work, each throws a
// Problem, with a message that can be shown to the person as it is.
// code says which, for a page that does something about it.
export class Problem extends Error {
  constructor(text, code) {
    super(text);
    this.code = code;
  }
}

export const SUPPORT = 'support@logiq.co.ke';

// What to say when something in the parent portal did not work. Only a Problem says it itself.
export const wordsOf = (error) => { if (error instanceof Problem) return error.message; console.error(error); return UNKNOWN; };

export const NO_ANSWER = 'No answer from the server. Check your internet connection, then try again.';
export const UNKNOWN = 'Something went wrong on our side. Try again in a moment.';
const WORDS = {
  invalid_credentials: 'These do not match. Check your email or phone number, and type the password again. Capital letters count.',
  email_not_confirmed: 'Your email address is not confirmed yet. Open the message we sent you and press the link in it.',
  user_banned: 'This sign-in is blocked. Ask your school’s admin.',
  user_already_exists: 'There is already a sign-in with this email address. Go back and sign in with it.',
  email_address_invalid: 'This email address does not work. Check it, or use another one.',
  weak_password: 'This password is too easy to guess. Choose a longer one.',
  otp_expired: 'This link has been used already, or it is too old.',
  busy: 'Many people are signing in with a phone number right now. Use your email address, or wait five minutes.',
  no_child: 'These do not match the school’s records. Check the phone number and the admission number, or ask the school office.',
  too_many: 'Too many wrong tries with this phone number or admission number. Try again later, or ask the school office.',
  no_school: 'There is no school with this code. Check it, or ask the school office.',
  email_address_not_authorized: 'This email address does not work. Check it, or use another one.',
  not_set_up: `Links by email are not switched on yet. Ask your school’s admin for a new password. If you are the admin, write to ${SUPPORT}.`,
};
WORDS.email_exists = WORDS.user_already_exists;

// On a bad line an answer may never come. If it does after all, what was asked for still
// happens: the app opens, for example.
export const inTime = (work) => Promise.race([
  work, new Promise((_, reject) => { setTimeout(() => reject(new Problem(NO_ANSWER)), 30000); }),
]);

const isNoAnswer = (error) => !!error && !error.code && (!error.status || error.name === 'AuthRetryableFetchError');

function problem({ code, status, name }, words) {
  const text = { ...WORDS, ...words }[code]
    || (status === 429 && 'Too many tries in a short time. Wait five minutes, then try again.')
    || ((!status || name === 'AuthRetryableFetchError') && NO_ANSWER)
    || UNKNOWN;
  return new Problem(text, code);
}

// Give back the data, or throw what went wrong.
function check({ data, error }, words) {
  if (!error) return data;
  console.error('The server refused:', error.code || error.name, error.status);
  throw problem(error, words);
}

// codes: what a status means, for a function that does not send a code itself.
async function callFunction(name, body, codes = {}, words = {}) {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data;
  // A refusal comes with an answer that is still to be read. Without one it never got there.
  const status = error.context?.status;
  const answer = status ? await error.context.json().catch(() => ({})) : {};
  console.error('The server refused:', name, status, answer);
  if (answer.code === 'not_saved' && answer.error) throw new Problem(answer.error, 'not_saved'); // it says why itself
  throw problem({ code: answer.code || codes[status], status }, words);
}

// ---- Staff ----

// What someone typed as their email address or phone number, or null if it is neither.
export function whoIs(text) {
  const typed = text.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) return { email: typed };
  if (/^[\d\s()+./-]+$/.test(typed) && typed.replace(/\D/g, '').length >= 9) return { phone: typed };
  return null;
}

export async function signIn(who, password, keep) {
  keepSignedIn(keep);
  startUse(); // now, because the app opens as soon as the sign-in is there
  let person;
  if (who.email) ({ user: person } = check(await supabase.auth.signInWithPassword({ email: who.email, password })));
  else {
    // Whose number it is, only the server may know. It signs them in and sends the result.
    const tokens = await callFunction('staff-sign-in', { action: 'sign-in', phone: who.phone, password, school_code: knownSchool()?.code });
    ({ user: person } = check(await supabase.auth.setSession(tokens)));
  }
  if (person?.email) accept(person.email, password);
}

const WRONG = 'This is not the right password. Capital letters count.';
export async function unlock(email, password) {
  // Without internet, or on a line where no answer comes, this device may know the password.
  const asked = supabase.auth.signInWithPassword({ email, password });
  const late = new Promise((done) => { setTimeout(done, navigator.onLine ? 6000 : 500, null); });
  let answer = await Promise.race([asked, late]);
  if (!answer || isNoAnswer(answer.error)) {
    const isRight = await isPasswordHere(email, password);
    if (isRight === false) throw new Problem(WRONG, 'invalid_credentials');
    if (isRight) {
      startUse();
      return;
    }
    answer = await asked;
  }
  check(answer, { invalid_credentials: WRONG });
  accept(email, password);
  startUse();
}

export const sendLink = (who) => callFunction('staff-sign-in', { action: 'forgot', ...who, school_code: knownSchool()?.code });

// The link from the email signs them in. It works once.
export async function openLink(token) {
  check(await supabase.auth.verifyOtp({ token_hash: token, type: 'recovery' }));
}

export async function changePassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  // Choosing the password they already have is fine too.
  if (error && error.code !== 'same_password') throw problem(error);
  startUse();
}

// For an administrator, about the sign-in of someone on the staff:
//   staffAccount('create', { staff_id, email, password, roles })
//   staffAccount('password', { staff_id, password }) and staffAccount('email', { staff_id, email })
export const staffAccount = (action, about) => callFunction('staff-account', { action, ...about }, {}, {
  email_exists: 'Someone already signs in with this email address. Use another one.',
  has_sign_in: 'They have a sign-in already. Close this and open the page again.',
  no_sign_in: 'They have no sign-in yet. Close this and open the page again.',
  runs_a_school: 'They also run another school with this sign-in, so only they can change it.',
  not_allowed: 'Only an administrator of the school can do this.',
  password_length: 'The password needs 8 to 72 characters.',
  no_role: 'Choose at least one role.',
});

// ---- A new school ----

// Gives back whether they have to confirm their email address first.
export async function register(school, email, password) {
  startUse();
  const { user, session } = check(await supabase.auth.signUp({ email, password, options: { data: { school_name: school } } }));
  // Supabase does not say so when the address is taken: it sends back a person without any
  // way of signing in.
  if (user?.identities?.length === 0) throw problem({ code: 'user_already_exists' });
  return !session;
}

// Adds the school. Never changes one that is there: when it was added meanwhile, in another
// tab for example, that one counts.
export async function addSchool(row) {
  const { error } = await supabase.from('school_registrations').insert(row).abortSignal(AbortSignal.timeout(30000));
  if (!error || (error.code === '23505' && /\(email\)/.test(error.details))) return;
  console.error('The school was not saved:', error);
  throw new Problem(error.code
    ? `The database did not take the school’s details: ${error.message}. If it happens again, write to ${SUPPORT}.`
    : `The school is not saved yet. ${NO_ANSWER}`);
}

// ---- Parents ----

const PORTAL = { 400: 'no_child', 401: 'no_child', 404: 'no_school' };

// what: { school_code, phone, adm_no }, the bus code when they gave it, and the year of the fees
// when it is not the one that the school works in.
export async function findChild(what) {
  const found = await callFunction('parent-portal', what, PORTAL);
  if (!found?.children?.length) throw problem({ code: 'no_child' });
  return found;
}

// The school bus of a child, and what a parent says about it: action is 'bus', 'bus-away' or 'bus-back'.
// Gives what the page shows then.
export const askBus = async (what, action, more) => (await callFunction('parent-portal', { ...what, ...more, action }, PORTAL))?.transport ?? null;
