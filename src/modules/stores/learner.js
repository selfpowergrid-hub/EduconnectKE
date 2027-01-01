import { count, kes, longDate } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { answer } from '../../lib/useLoad';
import LearnerStores from './LearnerStores';

/* ---- Stores: what this learner got, and what the family brought in place of fees ---- */

const given = {
  id: 'stores',
  place: 7,
  label: 'Stores',

  // Most learners get nothing from the store themselves. Then nothing is shown.
  async ask({ learner, schoolId }) {
    const [lines, brought] = await Promise.all(['get_store_learner', 'get_store_brought'].map((name) => answer(supabase.rpc(name, { p_school_id: schoolId, p_student_id: learner.id }))));
    return lines?.length || brought?.length ? { lines: lines || [], brought: brought || [] } : null;
  },

  tile: ({ lines: [last, ...others], brought: [came] }) => (!last ? { value: came.amount ? kes(came.amount) : 'Brought', note: `${came.what}, ${longDate(came.day)}` } : { value: count(others.length + 1, 'thing'), note: `${others.length ? 'last ' : ''}${last.name}, ${longDate(last.day)}` }),

  Panel: LearnerStores,
};

export default [given];
