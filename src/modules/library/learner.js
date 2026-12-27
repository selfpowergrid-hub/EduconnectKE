import { count } from '../../lib/format';
import { isClear, unsettledOf } from '../../lib/followUp';
import { daysLate } from '../../lib/lending';
import { books } from '../../lib/library';
import { supabase } from '../../lib/supabase';
import { answer } from '../../lib/useLoad';
import Books from './LearnerBooks';

/* ---- Books: what this learner has, and what became of those they lost ---- */

const own = {
  id: 'books',
  place: 4,
  label: 'Library',

  async ask({ learner, schoolId }) {
    const found = await answer(supabase.rpc('get_library_standing', { p_school_id: schoolId, p_level_id: null, p_stream_id: null, p_student_id: learner.id, p_only: null }));
    return found?.[0] || null;
  },

  tile: (standing) => {
    const lost = unsettledOf(standing).length;
    const has = standing.out.length;
    const late = standing.out.filter((one) => daysLate(one)).length;
    return { value: has ? books(has) : isClear(standing) ? 'Clear' : count(lost, 'lost book'), note: has && lost ? `and ${count(lost, 'lost book')} not settled` : late ? `${late} of them late` : has ? 'not returned' : lost ? 'not settled' : 'No books of the school' };
  },

  Panel: Books,
};

export default [own];
