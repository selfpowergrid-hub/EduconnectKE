import { className, nameOf } from './format';
import { supabase } from './supabase';

// What the search window needs to find learners, by any part of their name or their admission
// number. Each module that has learners has its own: it opens the module's own page.
//   table  where to look: the register, or learner_cards for who does not have People. The
//          database gives a teacher only the learners in their own classes
export const findLearners = ({ needs, table, page }) => ({
  needs,
  finds: 'learner',
  type: 'a name',
  async find(text, { schoolId }) {
    // Taken out: signs that mean something to the database in a search.
    const words = text.replace(/[%*"\\]/g, ' ').split(/\s+/).filter(Boolean);
    if (words.join('').length < 2) return [];

    let query = supabase.from(table)
      .select('id, adm_no, first_name, last_name, level_id, streams(name)')
      .eq('school_id', schoolId);
    // Every word has to be found, in any order: "kamau brian" finds Brian Kamau.
    words.forEach((word) => {
      query = query.or(['first_name', 'last_name', 'adm_no'].map((column) => `${column}.ilike."%${word}%"`).join(','));
    });
    const { data, error } = await query.order('first_name').limit(8);
    if (error) throw error;

    return data.map((learner) => ({
      key: `learner ${learner.id}`,
      label: nameOf(learner),
      hint: [`Adm ${learner.adm_no}`, className(learner.level_id, learner.streams?.name)].filter(Boolean).join(', '),
      page,
      open: { learner: learner.id },
    }));
  },
});
