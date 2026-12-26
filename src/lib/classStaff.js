import { supabase } from './supabase';
import { answer, answers } from './useLoad';

// Who teaches a class, by name: [{ subject_id, stream_id, full_name }]. Without a subject:
// the class teacher. Without a stream: for the whole class. Gives an answer as a query does.
// A class teacher may not read the staff list, but the names go on their report cards.
export async function classStaff(schoolId, classCode) {
  const rows = await answer(supabase.rpc('get_class_staff', { p_school_id: schoolId, p_level_id: classCode }));
  if (rows) return { data: rows };

  // The database does not have that function yet (migration 20261226100000): the same from
  // the tables, as far as this person may read them.
  const { teachers, lessons, staff } = await answers({
    teachers: supabase.from('class_teachers').select('stream_id, staff(full_name)').eq('school_id', schoolId).eq('level_id', classCode),
    lessons: supabase.from('teacher_assignments').select('subject_id, stream_id, teacher_staff_id').eq('school_id', schoolId).eq('level_id', classCode),
    staff: supabase.from('staff').select('id, full_name').eq('school_id', schoolId),
  });
  const names = new Map((staff || []).map((one) => [one.id, one.full_name]));
  return { data: [
    ...(teachers || []).map((one) => ({ subject_id: null, stream_id: one.stream_id, full_name: one.staff?.full_name })),
    ...(lessons || []).map((one) => ({ subject_id: one.subject_id, stream_id: one.stream_id, full_name: names.get(one.teacher_staff_id) })),
  ].filter((one) => one.full_name) };
}

// The one for a learner's stream, or else for the whole class.
export const forStream = (rows, streamId) => rows.find((row) => row.stream_id && row.stream_id === streamId) || rows.find((row) => !row.stream_id);
