import { useEffect, useRef, useState } from 'react';
import { fresh, keep } from './kept';
import { useLoad } from './useLoad';

const AGAIN = 20000;

// useLoad for what a teacher needs without internet too. Without an answer it shows what this device
// kept, and puts the answer in its place, without a flicker, when there is one.
//
//   name   what it is, as in lib/teacherLists: also the name under which it is kept
//   show   gets the figures, and the time they are from, or null when the database just gave them
//   keptAt the same time, for the page to say
export function useKept(name, ask, show) {
  const [keptAt, setKeptAt] = useState(null);
  const load = useLoad(name, () => keep(name, ask), ({ data, at }) => { show(data, at); setKeptAt(at); });
  const latest = useRef(null);
  useEffect(() => { latest.current = { ask, show }; });

  const isOld = keptAt !== null && name !== null && load.status === 'ready';
  useEffect(() => {
    if (!isOld) return undefined;
    let wanted = true;
    let busy = false;
    const again = async () => {
      if (busy) return;
      busy = true;
      try {
        const data = await fresh(name, latest.current.ask);
        if (wanted) { latest.current.show(data, null); setKeptAt(null); }
      } catch { /* still no answer */ }
      busy = false;
    };
    window.addEventListener('online', again);
    const timer = setInterval(again, AGAIN);
    return () => {
      wanted = false;
      clearInterval(timer);
      window.removeEventListener('online', again);
    };
  }, [isOld, name]);

  return { ...load, keptAt: isOld ? keptAt : null };
}
