import { useCallback, useEffect, useRef, useState } from 'react';

const SLOW = 4000; // after this long, a page no longer waits for every part
const OLD = 5 * 60 * 1000; // figures older than this are asked for again

// For a tile whose figure comes from a database function that is not there yet.
export const NOT_YET = { value: null, note: 'Waits for a database update' };

// The figures of the parts that modules add to their front page and to a learner's page.
// Every part is asked for by itself, so one that is slow or fails holds up no other.
//   parts    [{ id, ask(about) }]. ask gives back the figures and throws if they do not
//            arrive. null: the database has no answer, for example because it has not
//            been updated yet; the part itself knows what to say then
//   aboutNow () => what the parts need to ask: the school, the person, and today's date
//   isOpen   false while the page is not on the screen. The last figures are kept, shown
//            at once when it opens again, and asked for again then
//   refresh  ask again now and then, for a page that stays open all day
//
// of(id) gives { status, figures, about, failed }. status is 'waiting' or 'failed' when
// there are no figures, otherwise 'ready'; failed: the last time did not work, so figures
// that are there are older ones. about: what they were asked with.
export function useParts(parts, aboutNow, { isOpen = true, refresh = false } = {}) {
  const [got, setGot] = useState({}); // part -> { figures, about, failed }
  const [isSlow, setIsSlow] = useState(false);
  const latest = useRef(null);
  const turns = useRef({}); // part -> how often it was asked for: only the last answer counts
  const askedAt = useRef(0);
  useEffect(() => { latest.current = { parts, aboutNow, got }; });

  const ask = useCallback((which = () => true) => {
    const about = latest.current.aboutNow();
    const wanted = latest.current.parts.filter(which);
    askedAt.current = Date.now();
    // Yesterday's figures say "today" as well, so they go when a new day has begun.
    setGot((was) => Object.fromEntries(Object.entries(was)
      .filter(([, part]) => !part.about || part.about.today === about.today)
      .map(([id, part]) => [id, wanted.some((w) => w.id === id) ? { ...part, failed: false } : part])));
    wanted.forEach(async (part) => {
      const turn = (turns.current[part.id] || 0) + 1;
      turns.current[part.id] = turn;
      let answer;
      try {
        answer = { figures: (await part.ask(about)) ?? null, about };
      } catch (error) {
        console.error(`This part did not load (${part.id}):`, error);
        answer = { failed: true };
      }
      if (turns.current[part.id] === turn) setGot((was) => ({ ...was, [part.id]: { ...was[part.id], ...answer } }));
    });
  }, []);

  const of = (id) => {
    const { figures, about = null, failed = false } = got[id] || {};
    return { status: figures !== undefined ? 'ready' : failed ? 'failed' : 'waiting', figures, about, failed };
  };
  const isWaiting = parts.some((part) => of(part.id).status === 'waiting');
  const hasFailed = parts.some((part) => of(part.id).failed);

  useEffect(() => { if (isOpen) ask(); }, [isOpen, ask]);

  useEffect(() => {
    if (!isOpen || !isWaiting) return undefined;
    const timer = setTimeout(() => setIsSlow(true), SLOW);
    return () => { clearTimeout(timer); setIsSlow(false); };
  }, [isOpen, isWaiting]);

  // Someone comes back to the window, or it stays open all day.
  useEffect(() => {
    if (!isOpen || !refresh) return undefined;
    const check = () => { if (document.visibilityState === 'visible' && Date.now() - askedAt.current > OLD) ask(); };
    check();
    const timer = setInterval(check, 60 * 1000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check); };
  }, [isOpen, refresh, ask]);

  // What did not load is asked for again by itself when the internet comes back.
  const retry = useCallback(() => ask((part) => latest.current.got[part.id]?.failed), [ask]);
  useEffect(() => {
    if (!isOpen || !hasFailed) return undefined;
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [isOpen, hasFailed, retry]);

  return { of, isWaiting, isSlow, hasFailed, retry };
}
