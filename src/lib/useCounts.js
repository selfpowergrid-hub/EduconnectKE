import { useState } from 'react';
import { get } from './saving';
import { supabase } from './supabase';
import { useLoad } from './useLoad';

const counts = (schoolId, values) => get(supabase.rpc('get_store_counts', { p_school_id: schoolId, ...values }));

// Every stock count of the store, the newest first and without its lines: { counts, status, reload }.
// from, to: only what was finished of these days, each with its lines.
export function useCounts(schoolId, from = null, to = null) {
  const [rows, setRows] = useState([]);
  const load = useLoad(`${schoolId} ${from} ${to}`, () => counts(schoolId, { p_from: from, p_to: to }), setRows);
  return { counts: rows, ...load };
}
export const oneCount = async (schoolId, id) => (await counts(schoolId, { p_id: id }))[0] || null;

// What was written off in some days, the newest first, and whatever waits for a yes.
export function useWriteOffs(schoolId, from = null, to = null) {
  const [offs, setOffs] = useState([]);
  const load = useLoad(`${schoolId} ${from} ${to}`, () => get(supabase.rpc('get_store_write_offs', { p_school_id: schoolId, p_from: from, p_to: to })), setOffs);
  return { offs, ...load };
}
export const oneWriteOff = async (schoolId, id) => (await get(supabase.rpc('get_store_write_offs', { p_school_id: schoolId, p_id: id })))[0] || null;
