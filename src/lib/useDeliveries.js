import { useState } from 'react';
import { get } from './saving';
import { supabase } from './supabase';
import { useLoad } from './useLoad';

// The orders that are on their way, the suppliers by name, and the committee:
// { orders, suppliers, settings, status, reload }.
export function useStoreOrders(schoolId) {
  const [data, setData] = useState({ orders: [], suppliers: [], settings: { chair: null, members: [], needs_goods: false } });
  const load = useLoad(schoolId, () => get(supabase.rpc('get_store_orders', { p_school_id: schoolId })), setData);
  return { ...data, ...load };
}

// What came in on some days, the newest first: { deliveries, status, reload }.
export function useDeliveries(schoolId, from, to) {
  const [deliveries, setDeliveries] = useState([]);
  const load = useLoad(`${schoolId} ${from} ${to}`, () => get(supabase.rpc('get_store_deliveries', { p_school_id: schoolId, p_from: from, p_to: to })), setDeliveries);
  return { deliveries, ...load };
}

export const oneDelivery = async (schoolId, id) => (await get(supabase.rpc('get_store_deliveries', { p_school_id: schoolId, p_id: id })))[0] || null;
