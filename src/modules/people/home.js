import { supabase } from '../../lib/supabase';
import { className, count, dayOf, nameOf } from '../../lib/format';

/* ---- How many learners and staff there are ---- */

const everyone = {
  id: 'everyone',
  needs: 'people.see',
  tiles: [
    { id: 'learners', label: 'Learners', page: 'students' },
    { id: 'staff', label: 'Staff', page: 'teachers' },
  ],
  async ask({ schoolId }) {
    const [learners, staff] = await Promise.all(['students', 'staff'].map(async (table) => {
      const { count: all, error } = await supabase.from(table).select('id', { count: 'exact', head: true }).eq('school_id', schoolId);
      if (error) throw error;
      return all;
    }));
    return {
      tiles: { learners: { value: learners, note: 'on the register' }, staff: { value: staff, note: 'teaching and non-teaching' } },
      needs: [],
    };
  },
};

/* ---- Who joined the school in the last week ---- */

const MOST = 100;
const admitted = {
  id: 'admitted',
  needs: 'people.see',
  async ask({ schoolId, weekAgo }) {
    const { data: rows, count: all, error } = await supabase.from('students')
      .select('id, first_name, last_name, level_id, created_at, streams(name)', { count: 'exact' })
      .eq('school_id', schoolId).gte('created_at', weekAgo).order('created_at', { ascending: false }).limit(MOST);
    if (error) throw error;
    // A whole list from Excel is one line, not hundreds.
    if (all > MOST) return { needs: [], news: [{ id: 'many', at: rows[0].created_at, title: `${count(all, 'learner')} admitted`, page: 'students' }] };

    const groups = new Map(); // by day and class
    rows.forEach((row) => {
      const key = `${dayOf(new Date(row.created_at))} ${row.level_id} ${row.streams?.name}`;
      groups.set(key, [...(groups.get(key) || []), row]);
    });
    return {
      needs: [],
      news: [...groups.values()].map((group) => {
        const [{ id, created_at: at, level_id: level, streams }] = group;
        return {
          id, at, open: { learner: id },
          title: `${group.length === 1 ? nameOf(group[0]) : `${group.length} learners`} admitted to ${className(level, streams?.name)}`,
          page: group.length === 1 ? 'learner' : 'students',
        };
      }),
    };
  },
};

export default [everyone, admitted];
