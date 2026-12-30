import { useEffect, useState } from 'react';
import { busCodeOf, rememberBusCode, rememberSchool, rememberTab } from './device';
import { askBus, findChild, inTime, Problem, UNKNOWN } from './requests';

// A parent has no account. What the server finds for their phone number and the admission
// number of their child is kept in this browser tab, and takes the whole screen.
//
//   { shown, children: [{ creds, at, found }] }
//     creds   what was typed, for asking again: { school_code, phone, adm_no, bus_code }
//     at      when the server answered
//     found   what it said, for this one child. null: the details do not match any more
//
// A second child gets a place of its own, after its own admission number was checked too.
const KEY = 'parent_session';

function read() {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY));
    if (kept?._creds) return { shown: 0, children: [{ creds: kept._creds, at: 0, found: kept }] }; // from the earlier portal
    return kept?.children?.[0]?.creds ? kept : null;
  } catch { return null; }
}

export const childIn = (one) => one.found?.children[0];
// Someone may type the same number in small letters, or with a space.
const isSame = (creds, other) => creds.adm_no.toUpperCase() === other.adm_no.toUpperCase();

export function useParent() {
  const [kept, setKept] = useState(read);

  useEffect(() => {
    if (!kept) { sessionStorage.removeItem(KEY); return; }
    try { sessionStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* no room: they sign in again after a reload */ }
  }, [kept]);

  // Puts in what the server says now. isNew: they signed in, or added this child.
  const put = (creds, found, isNew = false) => setKept((was) => {
    const children = was?.children || [];
    if (!isNew && !children.some((one) => isSame(one.creds, creds))) return was; // signed out meanwhile
    const next = { creds, at: Date.now(), found };
    const at = children.findIndex((one) => isSame(one.creds, creds) || (found && childIn(one)?.id === found.children[0].id));
    // They gave the bus code while this question was under way: it did not have it yet.
    if (!isNew && found?.children[0].transport?.locked === 'locked' && children[at]?.creds.bus_code) {
      next.creds = children[at].creds;
      next.found = { ...found, children: [{ ...found.children[0], transport: childIn(children[at])?.transport }] };
    }
    return at < 0
      ? { shown: children.length, children: [...children, next] }
      : { shown: isNew ? at : was.shown, children: children.map((one, i) => (i === at ? next : one)) };
  });

  // A bus code that does not work any more is forgotten: each try with it would count as wrong.
  const checkCode = (creds, bus) => {
    if (!creds.bus_code || bus?.locked !== 'wrong') return creds;
    rememberBusCode(creds, null);
    return { ...creds, bus_code: undefined };
  };

  const signIn = async (typed) => {
    const creds = { ...typed, bus_code: busCodeOf(typed) };
    const found = await findChild(creds);
    rememberSchool({ code: found.school.school_code || creds.school_code, name: found.school.name || '' });
    rememberTab('parent');
    put(checkCode(creds, found.children[0].transport), found, true);
  };

  // Asks again about a child, or for the fees of another year. Throws when no answer came.
  const refresh = async (creds, year) => {
    try {
      const found = await inTime(findChild(year ? { ...creds, year } : creds));
      put(checkCode(creds, found.children[0].transport), found);
    } catch (error) {
      // The school changed the phone number, for example. Then nothing stays on the screen.
      if (error.code !== 'no_child' && error.code !== 'no_school') throw error;
      put(creds, null);
    }
  };

  // Only the school bus, which is asked for often while it is under way. action and more: what the
  // parent says about it (requests.js). Gives what the page shows now, or throws.
  const askAboutBus = async (creds, action = 'bus', more = {}) => {
    let bus;
    try {
      bus = await inTime(askBus(creds, action, more));
    } catch (error) {
      if (error.code === 'no_child' || error.code === 'no_school') put(creds, null);
      throw error;
    }
    if (bus?.failed) throw new Problem(UNKNOWN);
    const next = checkCode(creds, bus);
    setKept((was) => was && {
      ...was,
      children: was.children.map((one) => (one.found && isSame(one.creds, creds) ? { ...one, creds: next, found: { ...one.found, children: [{ ...childIn(one), transport: bus }] } } : one)),
    });
    return bus;
  };

  return {
    kept,
    signIn,
    refresh,
    askAboutBus,
    // Opens the page of the bus. keep: this phone remembers the code. Gives whether it was right.
    openBus: async (creds, code, keep) => {
      const withCode = { ...creds, bus_code: code };
      const bus = await askAboutBus(withCode);
      if (keep && bus && !bus.locked) rememberBusCode(creds, code);
      return bus;
    },
    addChild: (admNo) => signIn({ ...kept.children[0].creds, adm_no: admNo }),
    show: (shown) => setKept((was) => ({ ...was, shown })),
    signOut: () => setKept(null),
  };
}
