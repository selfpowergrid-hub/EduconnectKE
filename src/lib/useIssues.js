import { useState } from 'react';
import { get } from './saving';
import { supabase } from './supabase';
import { useLoad } from './useLoad';

// The vouchers of some days, the newest first: { issues, status, reload }.
export function useIssues(schoolId, from, to) {
  const [issues, setIssues] = useState([]);
  const load = useLoad(`${schoolId} ${from} ${to}`, () => get(supabase.rpc('get_store_issues', { p_school_id: schoolId, p_from: from, p_to: to })), setIssues);
  return { issues, ...load };
}

export const oneIssue = async (schoolId, id) => (await get(supabase.rpc('get_store_issues', { p_school_id: schoolId, p_id: id })))[0] || null;

// Who can get something: { takers, staff, classes, buses, has_sports, kits, kit_of, status, reload }.
// isNeeded: only who gives out may ask for it
export function useTakers(schoolId, isNeeded = true) {
  const [data, setData] = useState({ takers: [], staff: [], classes: [], buses: [], has_sports: false, kits: [], kit_of: {} });
  const load = useLoad(isNeeded ? schoolId : null, () => get(supabase.rpc('get_store_people', { p_school_id: schoolId })), setData);
  return { ...data, ...load };
}
