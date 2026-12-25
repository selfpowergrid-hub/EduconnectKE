import { useState } from 'react';
import { rememberSchool, rememberTab } from './device';
import { findChild } from './requests';

const KEY = 'parent_session';

// A parent has no account. What the server finds for their phone number and their child's
// admission number is kept in this browser tab, and takes the whole screen.
export function useParent() {
  const [data, setData] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; }
  });

  // creds are kept too, for asking about another year without signing in again.
  const signIn = async (creds, year) => {
    const found = await findChild(year ? { ...creds, year } : creds);
    const next = { ...found, _creds: creds };
    sessionStorage.setItem(KEY, JSON.stringify(next));
    if (found.school) rememberSchool({ code: found.school.school_code || creds.school_code, name: found.school.name || '' });
    rememberTab('parent');
    setData(next);
  };

  // Results stay the same; only the fees go by year. Gives back whether it worked.
  const openYear = (year) => signIn(data._creds, year).then(() => true, () => false);

  const signOut = () => {
    sessionStorage.removeItem(KEY);
    setData(null);
  };

  return { data, signIn, openYear, signOut };
}
