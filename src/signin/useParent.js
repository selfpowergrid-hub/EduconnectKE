import { useEffect, useState } from 'react';
import { rememberSchool, rememberTab } from './device';
import { findChild, inTime } from './requests';

// A parent has no account. What the server finds for their phone number and the admission
// number of their child is kept in this browser tab, and takes the whole screen.
//
//   { shown, children: [{ creds, at, found }] }
//     creds   what was typed, for asking again: { school_code, phone, adm_no }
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
    return at < 0
      ? { shown: children.length, children: [...children, next] }
      : { shown: isNew ? at : was.shown, children: children.map((one, i) => (i === at ? next : one)) };
  });

  const signIn = async (creds) => {
    const found = await findChild(creds);
    rememberSchool({ code: found.school.school_code || creds.school_code, name: found.school.name || '' });
    rememberTab('parent');
    put(creds, found, true);
  };

  // Asks again about a child, or for the fees of another year. Throws when no answer came.
  const refresh = async (creds, year) => {
    try {
      const found = await inTime(findChild(year ? { ...creds, year } : creds));
      put(creds, found);
    } catch (error) {
      // The school changed the phone number, for example. Then nothing stays on the screen.
      if (error.code !== 'no_child' && error.code !== 'no_school') throw error;
      put(creds, null);
    }
  };

  return {
    kept,
    signIn,
    refresh,
    addChild: (admNo) => signIn({ ...kept.children[0].creds, adm_no: admNo }),
    show: (shown) => setKept((was) => ({ ...was, shown })),
    signOut: () => setKept(null),
  };
}
