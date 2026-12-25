import { useState } from 'react';
import { useLocation } from 'react-router';

// What the address asks a page to open, as in /people/learners?learner=5: search opens
// one learner or one receipt that way.
//
//   const [wanted, opened] = useWanted('learner');   { learner: '5' }, or null
//
// Call opened() when it has been shown. From then on wanted is null, until the person
// comes to such an address again.
export function useWanted(...names) {
  const { key, search } = useLocation();
  const [done, setDone] = useState(null);
  const values = Object.fromEntries(new URLSearchParams(search));
  return [done !== key && names.some((name) => values[name]) ? values : null, () => setDone(key)];
}
