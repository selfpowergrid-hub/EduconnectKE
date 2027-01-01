import { useState } from 'react';
import { get } from './saving';
import { supabase } from './supabase';
import { useLoad } from './useLoad';

// Every item of the store with what there is of it, and the names of the kinds and the places:
// { items, kinds, places, term, has_terms, status, reload }.
//   term  the term that it is now, or the next one. has_terms: whether its dates are in the app
//   day  what there was at the end of that day. Without it: now
export function useStores(schoolId, day = null) {
  const [data, setData] = useState({ items: [], kinds: [], places: [], term: null, has_terms: false });
  const load = useLoad(`${schoolId} ${day}`, () => get(supabase.rpc('get_store_items', { p_school_id: schoolId, p_day: day })), setData);
  return { ...data, ...load };
}
