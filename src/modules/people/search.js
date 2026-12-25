import { supabase } from '../../lib/supabase';
import { GRADE_CODE_TO_NAME } from '../../lib/schoolLevels';

// Learners, by any part of their name or their admission number. The database gives a
// teacher only the learners in their own classes.
export default {
  roles: ['teacher', 'exams_officer', 'accountant', 'bursar', 'auditor'],
  async find(text, { schoolId, department, canOpen }) {
    // Taken out: signs that mean something to the database in a search.
    const words = text.replace(/[%*"\\]/g, ' ').split(/\s+/).filter(Boolean);
    if (words.join('').length < 2) return [];

    let query = supabase.from('students')
      .select('id, adm_no, first_name, last_name, level_id, streams(name)')
      .eq('school_id', schoolId);
    // Every word has to be found, in any order: "kamau brian" finds Brian Kamau.
    words.forEach((word) => {
      query = query.or(['first_name', 'last_name', 'adm_no'].map((column) => `${column}.ilike."%${word}%"`).join(','));
    });
    const { data, error } = await query.order('first_name').limit(8);
    if (error) throw error;

    // Someone working in Finance wants the learner's fees; anyone else wants the learner.
    const fees = canOpen('fees') && (department === 'finance' || !canOpen('students'));
    return data.map((learner) => ({
      key: `learner ${learner.id}`,
      label: `${learner.first_name || ''} ${learner.last_name || ''}`.trim(),
      hint: [`Adm ${learner.adm_no}`, [GRADE_CODE_TO_NAME[learner.level_id], learner.streams?.name].filter(Boolean).join(' '), fees && 'Fees'].filter(Boolean).join(', '),
      page: fees ? 'fees' : 'students',
      open: { learner: learner.id },
    }));
  },
};
