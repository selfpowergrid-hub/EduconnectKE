import { useCallback, useEffect, useRef, useState } from 'react';

// Loading the figures on a page, and knowing whether they have arrived.
//
// Pages used to start loading and leave the Print button on. Pressed a moment too
// early, it printed zeros, or the class that was chosen before. So a page asks for
// its figures here and keeps its print and download buttons off until they
// are there.

// Errors where the database did answer and asking again changes nothing: no such row,
// table, column or permission for this person. The page goes on without that part.
// After any other error, such as a lost connection, the figures are missing.
const nothingThere = ({ error, status }) => status !== 401 && /^(PGRST116|PGRST2|42)/.test(error.code || '');

// Wait for one query and give back its rows.
export async function answer(query) {
  const result = await query;
  if (result.error && !nothingThere(result)) throw result.error;
  return result.data;
}

// The same for a list of ids: answerFor(ids, some => query.in('id', some)). A few
// hundred ids do not fit in one request, so it asks in groups and joins the answers.
export async function answerFor(ids, query) {
  const groups = [];
  for (let i = 0; i < ids.length; i += 100) groups.push(ids.slice(i, i + 100));
  const rows = await Promise.all(groups.map(some => answer(query(some))));
  return rows.flatMap(part => part || []);
}

// The same for several at once, by name: answers({ students: query, marks: query }).
export async function answers(queries) {
  const rows = await Promise.all(Object.values(queries).map(answer));
  return Object.fromEntries(Object.keys(queries).map((name, i) => [name, rows[i]]));
}

// key   what is wanted, as text: the class, the term, the year. When it changes,
//       the figures are asked for again. null: there is nothing to ask for yet.
// ask   asks for the figures, and throws if they do not arrive
// show  puts them on the page
//
// status is 'ready' only while the page shows what key asks for; otherwise it is
// 'loading' or 'failed'. An answer to an earlier choice is dropped, however late it
// comes. reload() asks again, for example after a save.
export function useLoad(key, ask, show) {
  const [state, setState] = useState({ key, status: 'loading', error: null });
  // A new choice: what is on the page is no longer what is wanted.
  if (state.key !== key) setState({ key, status: 'loading', error: null });

  const latest = useRef(null);
  const turn = useRef(0);
  useEffect(() => { latest.current = { key, ask, show }; });

  const run = useCallback(async () => {
    const wanted = latest.current;
    turn.current += 1;
    const mine = turn.current;
    let figures;
    let error = null;
    try {
      figures = await wanted.ask();
    } catch (err) {
      console.error('The figures did not load:', err);
      error = err;
    }
    if (mine !== turn.current) return;
    if (!error) latest.current.show(figures);
    setState({ key: wanted.key, status: error ? 'failed' : 'ready', error });
  }, []);

  useEffect(() => {
    if (key === null) return undefined;
    run();
    return () => { turn.current += 1; };
  }, [key, run]);

  const reload = useCallback(async () => {
    if (latest.current.key === null) return;
    setState(now => ({ ...now, status: 'loading', error: null }));
    await run();
  }, [run]);

  // What did not load is asked for again by itself when the internet comes back. Also what is still
  // on its way: on a line that was dead, that answer may never come.
  const isMissing = state.status !== 'ready';
  useEffect(() => {
    if (!isMissing) return undefined;
    window.addEventListener('online', reload);
    return () => window.removeEventListener('online', reload);
  }, [isMissing, reload]);

  return { status: state.key === key ? state.status : 'loading', error: state.error, reload };
}

// Several loads as one: ready when all of them are, failed as soon as one is.
export function together(...loads) {
  const failed = loads.filter(load => load.status === 'failed');
  return {
    status: failed.length ? 'failed' : loads.every(load => load.status === 'ready') ? 'ready' : 'loading',
    reload: () => Promise.all(failed.map(load => load.reload())),
  };
}
