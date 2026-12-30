import { useState } from 'react';
import { termKey } from './busFares';
import { get } from './saving';
import { supabase } from './supabase';
import { useLoad } from './useLoad';
import { useUnsaved } from './useUnsaved';

// The prices and the fares of a term, from get_transport_fares(). data stays there while it is asked for
// again; for another term it is null until that one has arrived. leave(what) does something that takes the
// prices off the screen, once they are saved or may be lost. setDirty: whether some are typed and not saved.
export function useBusFares(schoolId) {
  const [term, setTerm] = useState(null); // { year, term }, or null: the one of the invoices now
  const [found, setFound] = useState(null);
  const [isDirty, setDirty] = useState(false);
  const mayLeave = useUnsaved(isDirty);
  const load = useLoad(`${schoolId} ${term ? termKey(term) : ''}`, () => get(supabase.rpc('get_transport_fares', { p_school_id: schoolId, p_year: term?.year ?? null, p_term: term?.term ?? null })), setFound);
  const data = found && (!term || termKey(term) === termKey(found)) ? found : null;
  const leave = async (what) => { if (await mayLeave()) { setDirty(false); what(); } };
  return { data, setDirty, leave, setTerm: (next) => leave(() => setTerm(next)), status: load.status, reload: load.reload };
}
