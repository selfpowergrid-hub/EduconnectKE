import { useState } from 'react';
import { get } from './saving';
import { supabase } from './supabase';
import { useLoad } from './useLoad';

// The titles of the library, each with its books, and what else the page needs with them.
//   subjects    also the subjects of the school, to choose from
//   receipts    also every delivery
//   logo        also the picture of the school, for what it prints
//
// It gives { load, titles, title(id), subjects, receipts, logo, refresh }. titles is null until it is there.
export function useTitles(schoolId, { subjects: needsSubjects = false, receipts: needsReceipts = false, logo: needsLogo = false } = {}) {
  const [data, setData] = useState(null);
  const ask = async () => {
    const [titles, subjects, receipts, info] = await Promise.all([
      get(supabase.rpc('get_library_titles', { p_school_id: schoolId })),
      needsSubjects ? get(supabase.from('subjects').select('id, name, level_category').eq('school_id', schoolId)) : [],
      needsReceipts ? get(supabase.rpc('get_library_receipts', { p_school_id: schoolId })) : [],
      needsLogo ? supabase.from('school_information').select('logo_url').eq('school_id', schoolId).maybeSingle() : {}, // the paper is good without it
    ]);
    const byId = new Map(titles.map((one) => [one.id, one]));
    return { titles, subjects, receipts, logo: info.data?.logo_url, title: (id) => byId.get(id) };
  };
  const load = useLoad(schoolId, ask, setData);
  return { load, schoolId, refresh: load.reload, titles: null, subjects: [], receipts: [], logo: null, title: () => undefined, ...data };
}
