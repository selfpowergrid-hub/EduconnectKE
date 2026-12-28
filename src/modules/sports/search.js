import { className } from '../../lib/format';
import { squadName } from '../../lib/sports';
import { supabase } from '../../lib/supabase';

// Athletes, by any part of their name or admission number. A coach finds those of their squads.
export const athletes = {
  needs: 'sports.own',
  finds: 'athlete',
  type: 'a name',
  async find(text, { schoolId }) {
    if (text.trim().length < 2) return [];
    const { data, error } = await supabase.rpc('find_in_sports', { p_school_id: schoolId, p_text: text });
    if (error) throw error;
    return data.map((one) => ({
      key: `athlete ${one.student_id}`, label: one.name, hint: [one.squads.map(squadName).join('; '), className(one.level_id, one.stream)].filter(Boolean).join(', '),
      page: 'sports-athletes', open: { athlete: one.student_id },
    }));
  },
};
