import { useState } from 'react';
import { get } from './saving';
import { supabase } from './supabase';
import { useLoad } from './useLoad';

// Every request to order, the newest first: { requests, status, reload }.
export function useRequests(schoolId) {
  const [requests, setRequests] = useState([]);
  const load = useLoad(schoolId, () => get(supabase.rpc('get_store_requests', { p_school_id: schoolId })), setRequests);
  return { requests, ...load };
}

export const oneRequest = async (schoolId, id) => (await get(supabase.rpc('get_store_requests', { p_school_id: schoolId, p_id: id })))[0] || null;
