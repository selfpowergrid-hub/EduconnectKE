import { supabase } from './supabase';
import { answer, answerFor } from './useLoad';

// Every mark of the learners who are in a class now: of one year, or of all their years in
// any class when there is no year. Gives an answer as a query does, for answer() and
// answers(). The database checks once who asks, and sends everything in one go.
export async function classMarks(schoolId, classCode, year = null) {
  const marks = await answer(supabase.rpc('get_class_marks', { p_school_id: schoolId, p_level_id: classCode, p_year: year }));
  if (marks) return { data: marks };

  // The database does not have that function yet (migration 20261225110000): the same from
  // the table, which takes longer.
  const learners = await answer(supabase.from('learner_cards').select('id').eq('school_id', schoolId).eq('level_id', classCode));
  return { data: await answerFor((learners || []).map((s) => s.id), (some) => {
    const query = supabase.from('marks').select('*').in('student_id', some);
    return year === null ? query : query.eq('year', year);
  }) };
}
