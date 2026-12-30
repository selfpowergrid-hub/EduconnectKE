// What this device remembers: whether to stay signed in, when the app was last used, and
// the school. Nothing in this file may import supabase.js, which needs it to start.

const read = (key) => localStorage.getItem(key);
const write = (key, value) => (value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value));

// ---- Staying signed in ----
// Supabase keeps a sign-in until someone signs out. Without the tick in "Keep me signed
// in" it has to end when the browser is closed. A cookie without a date is gone by then,
// so when it is missing, the browser was closed.
const UNTIL_CLOSED = 'taaluma-until-closed';
const STILL_OPEN = 'taaluma-open=1';

export function keepSignedIn(keep) {
  write(UNTIL_CLOSED, keep ? null : '1');
  if (!keep) document.cookie = `${STILL_OPEN}; path=/; SameSite=Lax`;
}

export const isKept = () => !read(UNTIL_CLOSED);

export function forgetIfClosed() {
  if (isKept() || document.cookie.includes(STILL_OPEN)) return;
  Object.keys(localStorage).filter((key) => key.startsWith('sb-')).forEach((key) => write(key, null));
}

// ---- The lock ----
// All tabs share the time of the last use, so working in one keeps the others open, and
// one password opens them all. No time, one that is too old, or one in the future (the
// clock was changed) all mean: locked.
export const LOCK_AFTER = 15 * 60 * 1000;
const USED = 'taaluma-used';
const CHANGED = 'taaluma-lock';

export function isLocked() {
  const idle = Date.now() - Number(read(USED));
  return !(idle > -60000 && idle < LOCK_AFTER);
}

const setUsed = (time) => { write(USED, String(time)); window.dispatchEvent(new Event(CHANGED)); };

// Call these two only for a person who has just given the right password, or asked to lock.
export const startUse = () => setUsed(Date.now());
export const lockNow = () => setUsed(0);

// Keeps the time of the last use, and calls onChange whenever the lock may have changed.
export function watchLock(onChange) {
  let looked = 0;
  const use = () => {
    const now = Date.now();
    if (Math.abs(now - looked) < 1000) return;
    looked = now;
    // Someone who comes back after too long has to give the password first.
    if (isLocked()) onChange();
    else write(USED, String(now));
  };
  const uses = ['pointermove', 'pointerdown', 'wheel', 'keydown'];
  uses.forEach((name) => window.addEventListener(name, use, { capture: true, passive: true }));
  // 'storage': another tab was used, locked or opened again.
  const looks = ['focus', 'pageshow', 'storage', CHANGED];
  looks.forEach((name) => window.addEventListener(name, onChange));
  document.addEventListener('visibilitychange', onChange);
  const timer = setInterval(onChange, 10000);
  return () => {
    uses.forEach((name) => window.removeEventListener(name, use, { capture: true }));
    looks.forEach((name) => window.removeEventListener(name, onChange));
    document.removeEventListener('visibilitychange', onChange);
    clearInterval(timer);
  };
}

// ---- The school, and whether staff or parents sign in here ----
const SCHOOL = 'taaluma-school';
const TAB = 'taaluma-tab';

// { code, name }, or null. Parents who used the earlier sign-in page have a code only.
export function knownSchool() {
  try {
    const school = JSON.parse(read(SCHOOL));
    if (school?.code) return school;
  } catch { /* not readable: as if there were none */ }
  const code = read('parent_school_code');
  return code ? { code, name: '' } : null;
}

export function rememberSchool(school) {
  write(SCHOOL, school ? JSON.stringify(school) : null);
  write('parent_school_code', null);
}

// Where parents sign in. A school gives them this address with its own code in it.
export const PARENTS = '/parents';
export const linkForParents = (code) => `${window.location.origin}${PARENTS}?school=${encodeURIComponent(code)}`;

// The school that such a link is for: as knownSchool().
export function schoolInLink(search) {
  const code = (new URLSearchParams(search).get('school') || '').trim().toUpperCase();
  if (!/^[A-Z0-9-]{3,32}$/.test(code)) return null;
  const known = knownSchool();
  return known?.code.toUpperCase() === code ? known : { code, name: '' };
}

// ---- The bus codes of a parent's children, when they asked to keep them on this phone ----
const BUS_CODES = 'taaluma-bus-codes';
const childKey = ({ school_code: school, adm_no: adm }) => `${school} ${adm}`.toUpperCase();
const busCodes = () => { try { return JSON.parse(read(BUS_CODES)) || {}; } catch { return {}; } };

export const busCodeOf = (creds) => busCodes()[childKey(creds)];
// code: null forgets it.
export function rememberBusCode(creds, code) {
  const { [childKey(creds)]: old, ...others } = busCodes();
  if (code || old) write(BUS_CODES, JSON.stringify(code ? { ...others, [childKey(creds)]: code } : others));
}

export const lastTab = () => (read(TAB) === 'parent' ? 'parent' : 'staff');
export const rememberTab = (tab) => write(TAB, tab);
