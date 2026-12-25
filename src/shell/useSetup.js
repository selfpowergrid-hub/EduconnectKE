import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';

// How far the school has got with the setup guide. A step is done once its table has a
// row for this school. steps: from setupSteps(). schoolId: null for someone who does not
// set the school up; then nothing is asked.
export function useSetup(schoolId, steps) {
  const [counted, setCounted] = useState(null); // step id -> is it done
  const key = `onboarding_dismissed_${schoolId}`;
  const [isHidden, setIsHidden] = useState(() => localStorage.getItem(key) === '1');

  const load = useLoad(schoolId, () => Promise.all(steps.map(async ({ id, table, only = {} }) => {
    let query = supabase.from(table).select('*', { count: 'exact', head: true }).eq('school_id', schoolId);
    Object.entries(only).forEach(([column, value]) => { query = query.eq(column, value); });
    const { count, error } = await query;
    if (error) throw error;
    return [id, count > 0];
  })), (rows) => setCounted(Object.fromEntries(rows)));

  const all = steps.map((step) => ({ ...step, done: !!counted?.[step.id] }));
  const needed = all.filter((step) => !step.optional);
  const done = needed.filter((step) => step.done).length;
  const unfinished = !!counted && done < needed.length;
  return {
    steps: all,
    done,
    total: needed.length,
    next: needed.find((step) => !step.done) || null,
    known: !!counted,
    unfinished,
    // Home and the top bar bring it up until it is done, or until someone has hidden it.
    remind: unfinished && !isHidden,
    stopReminding: () => { localStorage.setItem(key, '1'); setIsHidden(true); },
    load,
  };
}
