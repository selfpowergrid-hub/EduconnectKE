import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { books as booksIn } from './library';
import { get, saveProblem } from './saving';
import { keepWaiting, openRows, waitingIn } from './stockCount';
import { supabase } from './supabase';
import { useLoad } from './useLoad';

const SOON = 700;         // after the last book, until they are sent together
const TRY_AGAIN = 10000;  // when they did not get through
const AT_ONCE = 400;
const GIVE_UP = 30000;    // no answer for so long counts as not got through
const OLD = 60000;        // others may have counted in the meantime

// One stock count, while it is open and after that. What is counted here is on the screen at once,
// is kept on this device, and is sent a moment later.
//
//   list   the titles: useTitles
//
// It gives { load, count, rows, special, add, refresh, flush, waiting, isOffline, problem, change }.
//   count    get_library_count(), without the lines. null until it is there. isGone: there is none.
//            changed: once it is finished, every book that it changed
//   rows     the lines with their titles and figures
//   special  number -> who has it, or how it had left
//   add      ([{ number, here }]): books that were seen, or were not after all
//   flush    sends what waits, and gives whether everything has arrived
//   change   (id of a title, values): what the database answered about one line
export function useStockCount({ school, id, list }) {
  const [data, setData] = useState(null);
  const [own, setOwn] = useState(() => new Map(Object.entries(waitingIn(id)).map(([number, one]) => [number, one.here]))); // counted here since the figures came
  const [waiting, setWaiting] = useState(() => Object.keys(waitingIn(id)).length);
  const [isOffline, setIsOffline] = useState(false);
  const [problem, setProblem] = useState('');
  const [turn, setTurn] = useState(0); // asks for another try
  const sent = useRef([]); // [number, here] in the order in which they arrived
  const busy = useRef(null);
  const timer = useRef(null);
  const loadedAt = useRef(0);

  const load = useLoad(`${school.id} ${id}`, async () => {
    const from = sent.current.length;
    return { answer: await get(supabase.rpc('get_library_count', { p_school_id: school.id, p_count_id: id })), from };
  }, ({ answer, from }) => {
    loadedAt.current = Date.now();
    // What arrived while the answer was on its way may not be in it.
    setOwn(new Map([...sent.current.slice(from), ...Object.entries(waitingIn(id)).map(([number, one]) => [number, one.here])]));
    setData(answer ? { ...answer, changed: answer.special, special: new Map(answer.special.map((one) => [one.number, one])) } : { isGone: true });
  });
  const { reload } = load;

  // Sends everything that waits. Only one at a time: whoever comes later waits for the same.
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const run = async () => {
      let isUndone = false;
      for (let all = Object.entries(waitingIn(id)); all.length; all = Object.entries(waitingIn(id))) {
        const some = all.slice(0, AT_ONCE);
        const stop = new AbortController();
        const limit = setTimeout(() => stop.abort(), GIVE_UP);
        try {
          const rows = some.map(([number, one]) => ({ number, here: one.here, age: Math.max(0, Math.round((Date.now() - one.at) / 1000)) }));
          const answer = await get(supabase.rpc('count_library_books', { p_school_id: school.id, p_count_id: id, p_rows: rows }).abortSignal(stop.signal));
          const left = waitingIn(id);
          some.forEach(([number, one]) => { if (left[number]?.at === one.at) delete left[number]; });
          keepWaiting(id, left);
          setWaiting(Object.keys(left).length);
          sent.current.push(...some.map(([number, one]) => [number, one.here]));
          isUndone = isUndone || some.some(([, one]) => !one.here);
          if (answer.special.length) setData((was) => (was?.special ? { ...was, special: new Map([...was.special, ...answer.special.map((one) => [one.number, one])]) } : was));
          if (answer.wrong.length) { setProblem(`${answer.wrong.slice(0, 5).join(', ')} ${answer.wrong.length === 1 ? 'was' : 'were'} not counted, because ${answer.wrong.length === 1 ? 'the number is' : 'these numbers are'} not in this count any more.`); isUndone = true; }
          setIsOffline(false);
        } catch (error) {
          if (!error.code || stop.signal.aborted) { // no answer
            setIsOffline(true);
            timer.current = setTimeout(() => setTurn((was) => was + 1), TRY_AGAIN);
            return false;
          }
          // The database said no, for example because someone has finished the count.
          if (error.hint === 'closed') { keepWaiting(id, {}); setWaiting(0); setOwn(new Map()); reload(); }
          setProblem(`${saveProblem(error)}${error.hint === 'closed' ? ` ${booksIn(all.length)} of this device ${all.length === 1 ? 'was' : 'were'} not counted.` : ''}`);
          return false;
        } finally { clearTimeout(limit); }
      }
      if (isUndone) reload(); // only the database knows how such a book stands now
      return true;
    };
    busy.current = (busy.current || Promise.resolve()).then(run);
    return busy.current;
  }, [school.id, id, reload]);

  const add = useCallback((rows) => {
    const all = waitingIn(id);
    rows.forEach(({ number, here }) => { all[number] = { here, at: Date.now() }; });
    keepWaiting(id, all);
    setWaiting(Object.keys(all).length);
    setOwn((was) => new Map([...was, ...rows.map(({ number, here }) => [number, here])]));
    setProblem('');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setTurn((was) => was + 1), rows.length > 1 ? 0 : SOON);
  }, [id]);

  // Whatever waits from before is sent when the page opens, and the rest when it closes.
  useEffect(() => { flush(); }, [flush, turn]);
  useEffect(() => () => { flush(); }, [flush]);
  useEffect(() => {
    const seen = () => {
      if (document.visibilityState === 'hidden') flush();
      else if (Date.now() - loadedAt.current > OLD) flush().then((isDone) => { if (isDone) reload(); });
    };
    window.addEventListener('online', flush);
    document.addEventListener('visibilitychange', seen);
    return () => { window.removeEventListener('online', flush); document.removeEventListener('visibilitychange', seen); };
  }, [flush, reload]);

  const { title } = list;
  const rows = useMemo(() => {
    if (!data?.lines || !list.titles) return null;
    return data.books ? openRows(data, own, title) : data.lines.map((line) => ({ ...line, id: line.title_id, title: title(line.title_id) })).filter((row) => row.title);
  }, [data, own, list.titles, title]);
  const isTurned = !waiting && !!data?.books && !!rows?.some((row) => row.isTurned);
  useEffect(() => { if (isTurned) reload(); }, [isTurned, reload]);
  const change = (titleId, values) => setData((was) => ({ ...was, lines: was.lines.map((line) => (line.title_id === titleId ? { ...line, ...values } : line)) }));
  return { load, count: data, rows, special: data?.special, add, flush, refresh: reload, waiting, isOffline, problem, change };
}
