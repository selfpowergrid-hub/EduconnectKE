import { className } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { wayInWords } from '../../lib/transport';

// Day scholars, by any part of their name or admission number.
export const riders = {
  needs: 'transport.see',
  finds: 'day scholar',
  type: 'a name',
  async find(text, { schoolId }) {
    if (text.trim().length < 2) return [];
    const { data, error } = await supabase.rpc('find_in_transport', { p_school_id: schoolId, p_text: text });
    if (error) throw error;
    return data.map((one) => ({
      key: `rider ${one.id}`, label: one.name, hint: [one.bus || wayInWords(one), className(one.level_id, one.stream)].filter(Boolean).join(', '),
      page: 'transport-ways', open: { learner: one.id },
    }));
  },
};
