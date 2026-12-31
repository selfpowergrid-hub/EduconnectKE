import { count, longDate } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { answer } from '../../lib/useLoad';
import LearnerStores from './LearnerStores';

/* ---- Stores: what this learner got ---- */

const given = {
  id: 'stores',
  place: 7,
  label: 'Stores',

  // Most learners get nothing from the store themselves. Then nothing is shown.
  async ask({ learner, schoolId }) {
    const lines = await answer(supabase.rpc('get_store_learner', { p_school_id: schoolId, p_student_id: learner.id }));
    return lines?.length ? { lines } : null;
  },

  tile: ({ lines: [last, ...others] }) => ({ value: count(others.length + 1, 'thing'), note: `${others.length ? 'last ' : ''}${last.name}, ${longDate(last.day)}` }),

  Panel: LearnerStores,
};

export default [given];
