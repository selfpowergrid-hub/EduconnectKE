import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { noAnswer, putKept, readKept, startKeeping, stopKeeping } from '../lib/kept';
import { supabase } from '../lib/supabase';
import { findAccount } from '../signin/account';
import { isKept, isLocked, rememberSchool, watchLock } from '../signin/device';
import { forgetPassword, keepPassword } from '../signin/passwordHere';

const AuthContext = createContext(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}

const SAVED = supabase.auth.storageKey;
const NO_ANSWER = { status: 'failed' };
const SLOW = 4000; // without an answer by then, what this device kept will do

// Who can work without internet: whoever has classes or marks to do, on a device where they stay
// signed in.
const worksOffline = (account) => account.status === 'ready' && account.abilities.includes('academics.own') && isKept();

// The person whose sign-in is saved on this device.
function savedPerson() {
  try { return JSON.parse(localStorage.getItem(SAVED))?.user || null; } catch { return null; }
}

// Who is signed in, their school, and the lock.
//
//   person    undefined until it is known, null when nobody is signed in. At the start it is
//             whoever's sign-in is saved here. Whether that is still good comes out when their
//             school is looked up
//   account   what findAccount (src/signin/account.js) found, or { status: 'failed' } while
//             there is no answer. null at first, and as long as the lock is on. fromDevice:
//             there is no answer, and this is what was found the last time (src/lib/kept.js)
//   leaving   Sign out was pressed
//   ended     nobody pressed Sign out in this tab, but the sign-in is over
export function AuthProvider({ children }) {
  const [person, setPerson] = useState(() => savedPerson() || undefined);
  const [account, setAccount] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [ended, setEnded] = useState(false);
  const latest = useRef({ person, leaving }); // for take(), which is not made anew

  const take = useCallback((event, session) => {
    let next = session?.user || null;
    // Nobody, but a sign-in is saved: it could not be renewed. The look-up below will say so.
    if (!next && savedPerson()) return;
    const was = latest.current.person;
    // Supabase tries for half a minute to renew a sign-in, and then saves it, even if the
    // person has signed out meanwhile. That must not let them, or the next person, back in.
    if (event === 'TOKEN_REFRESHED' && was !== undefined && was?.id !== next.id) {
      localStorage.removeItem(SAVED);
      next = null;
    }
    // The same person again: they came back to the tab, or the sign-in was renewed (about
    // once an hour). Leave the page, and anything half typed on it, alone.
    if (was !== undefined && was?.id === next?.id) return;
    latest.current.person = next;
    setPerson(next);
    setAccount(null);
    setEnded(!next && !!was && !latest.current.leaving);
  }, []);

  useEffect(() => {
    // Supabase calls take() while holding its sign-in lock and waits for it, and every
    // request needs that lock. So take() must never wait for a request: that froze the
    // whole app for 15 seconds each time someone came back to the tab.
    const { data: { subscription } } = supabase.auth.onAuthStateChange(take);
    // Signed out in another tab while there was no internet: Supabase does not say so.
    const removed = (event) => { if (event.key === SAVED && !event.newValue) take('SIGNED_OUT', null); };
    window.addEventListener('storage', removed);
    return () => { subscription.unsubscribe(); window.removeEventListener('storage', removed); };
  }, [take]);

  const locked = useSyncExternalStore(watchLock, isLocked) && !!person;

  // Look up the school of whoever is signed in, but not before the lock is open. Without an
  // answer, go on trying: when the browser says that the internet is back, and every 10
  // seconds, because it says nothing on Wi-Fi that has no internet.
  const lookUp = (!account || account.status === 'failed' || account.fromDevice) && !locked && !leaving && person ? person : null;
  useEffect(() => {
    if (!lookUp) return undefined;
    let wanted = true;
    let timer;
    const again = () => setAttempt((n) => n + 1);
    window.addEventListener('online', again);
    startKeeping(lookUp.id);
    const kept = readKept('account');
    const goOn = (copy) => {
      noAnswer();
      if (wanted) setAccount((was) => (was?.fromDevice ? was : copy ? { ...copy.data, fromDevice: true } : NO_ANSWER));
    };
    // A browser that says it is offline may be wrong. So go on at once, but look up all the same.
    let slow;
    kept.then((copy) => {
      if (!navigator.onLine) goOn(copy);
      else if (copy && wanted) slow = setTimeout(goOn, SLOW, copy);
    });
    findAccount(lookUp).then((found) => {
      if (!wanted) return;
      if (found.school?.schoolCode) rememberSchool({ code: found.school.schoolCode, name: found.school.schoolName });
      setAccount(found);
    }, async (error) => {
      console.error('The school was not found out:', error);
      goOn(await kept);
      if (wanted) timer = setTimeout(again, 10000);
    });
    return () => {
      wanted = false;
      clearTimeout(timer);
      clearTimeout(slow);
      window.removeEventListener('online', again);
    };
  }, [lookUp, attempt]);

  // There is an answer again. On Wi-Fi the browser may not have noticed, so tell the pages that
  // wait for the internet.
  const isFromDevice = !!account?.fromDevice;
  const wasFromDevice = useRef(false);
  useEffect(() => {
    if (account && !isFromDevice && wasFromDevice.current) window.dispatchEvent(new Event('online'));
    wasFromDevice.current = isFromDevice;
  }, [account, isFromDevice]);

  // Keep what this person needs without internet, or nothing. Also after the lock was opened:
  // the password may be a new one.
  useEffect(() => {
    if (person === null) {
      stopKeeping();
      forgetPassword();
    }
    if (!person || locked || !account || account.status === 'failed' || account.fromDevice) return;
    if (worksOffline(account)) {
      startKeeping(person.id);
      putKept('account', account);
      keepPassword(person.email).catch((error) => console.warn('The lock will need the internet:', error));
    } else {
      stopKeeping();
      forgetPassword();
    }
  }, [person, locked, account]);

  const tryAgain = useCallback(() => {
    // "No answer" stays on the screen until there is one.
    setAccount((was) => (was?.status === 'failed' || was?.fromDevice ? was : null));
    setAttempt((n) => n + 1);
  }, []);

  // Only on this device: whoever is signed in on a phone as well stays signed in there.
  const signOut = useCallback(async () => {
    latest.current.leaving = true;
    setLeaving(true);
    const done = await Promise.race([
      supabase.auth.signOut({ scope: 'local' }).then(({ error }) => !error, () => false),
      new Promise((late) => { setTimeout(late, 4000, false); }),
    ]);
    // Without an answer Supabase keeps the saved sign-in, and the next person here would be
    // let straight back in. So remove it.
    if (!done) {
      localStorage.removeItem(SAVED);
      take('SIGNED_OUT', null);
    }
    latest.current.leaving = false;
    setLeaving(false);
  }, [take]);

  // After a change to what this person can open, such as a department that was switched on.
  // What is open stays open. If there is no answer, it shows at the next sign-in.
  const refresh = useCallback(async () => {
    const who = latest.current.person;
    const found = await findAccount(who).catch((error) => console.error('Not refreshed:', error));
    if (found && latest.current.person === who) setAccount(found);
  }, []);

  const value = useMemo(
    () => ({ person, account, locked, leaving, ended, tryAgain, refresh, signOut }),
    [person, account, locked, leaving, ended, tryAgain, refresh, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
