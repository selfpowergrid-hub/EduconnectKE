import { useState } from 'react';
import { get } from './saving';
import { supabase } from './supabase';
import { useLoad } from './useLoad';

// The asset register, with what was written off completely too: { assets, rooms, kinds, people, status, reload }.
// rooms, kinds: [{ id, name, items }]. people: the names of the staff.
export function useAssets(schoolId) {
  const [data, setData] = useState({ assets: [], rooms: [], kinds: [], people: [] });
  const load = useLoad(schoolId, () => get(supabase.rpc('get_store_assets', { p_school_id: schoolId })), setData);
  return { ...data, ...load };
}
// What happened to one of them, the newest first: { past, status, reload }.
export function useAssetPast(schoolId, id) {
  const [past, setPast] = useState([]);
  const load = useLoad(id, () => get(supabase.rpc('get_store_asset_past', { p_school_id: schoolId, p_id: id })), setPast);
  return { past, ...load };
}

// Every check of the register, the newest first and without its lines: { checks, status, reload }.
export function useAssetChecks(schoolId) {
  const [checks, setChecks] = useState([]);
  const load = useLoad(schoolId, () => get(supabase.rpc('get_store_asset_checks', { p_school_id: schoolId })), setChecks);
  return { checks, ...load };
}
export const oneAssetCheck = async (schoolId, id) => (await get(supabase.rpc('get_store_asset_checks', { p_school_id: schoolId, p_id: id })))[0] || null;
