import { useState } from 'react';
import { get } from './saving';
import { supabase } from './supabase';
import { useLoad } from './useLoad';

// The menu, and what there is to know for the food of one day: { data, status, reload }. data: of
// get_store_kitchen(), or null while it is not there.
export function useKitchen(schoolId, day = null) {
  const [data, setData] = useState(null);
  const load = useLoad(`${schoolId} ${day}`, () => get(supabase.rpc('get_store_kitchen', { p_school_id: schoolId, p_day: day })), setData);
  return { data: day === null || data?.day === day ? data : null, ...load };
}

// What the food of a time was and what it cost: { food, status, reload }
export function useFood(schoolId, from, to) {
  const [food, setFood] = useState({ servings: [], items: [], besides: { vouchers: 0, cost: 0, unpriced: false } });
  const load = useLoad(`${schoolId} ${from} ${to}`, () => get(supabase.rpc('get_store_food', { p_school_id: schoolId, p_from: from, p_to: to })), setFood);
  return { food, ...load };
}
