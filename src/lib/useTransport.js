import { useState } from 'react';
import { get } from './saving';
import { supabase } from './supabase';
import { useLoad } from './useLoad';

// The buses, routes and crew of the school, and with withWays every day scholar with how they come
// and go: { setup, learners, status, reload }.
export function useTransport(schoolId, { withWays = false } = {}) {
  const [data, setData] = useState({ setup: { buses: [], routes: [], crew: [] }, learners: [] });
  const { status, reload } = useLoad(`${schoolId} ${withWays}`, async () => {
    const ask = (name) => get(supabase.rpc(name, { p_school_id: schoolId }));
    const [setup, learners] = await Promise.all([ask('get_transport_setup'), withWays ? ask('get_transport_ways') : []]);
    return { setup, learners };
  }, setData);
  return { ...data, status, reload };
}

// For paper: the logo of the school. A school without one, or a lost connection, still prints.
export function useLogo(schoolId) {
  const [logo, setLogo] = useState(null);
  const load = useLoad(schoolId, async () => (await supabase.from('school_information').select('logo_url').eq('school_id', schoolId).maybeSingle()).data?.logo_url || null, setLogo);
  return { logo, isReady: load.status !== 'loading' };
}
