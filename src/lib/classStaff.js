import { supabase } from './supabase';
import { answer } from './useLoad';

// Who teaches a class, by name: [{ subject_id, stream_id, full_name }]. Without a subject:
// the class teacher. Without a stream: for the whole class. Gives an answer as a query does.
// A class teacher may not read the staff list, but the names go on their report cards.
export const classStaff = async (schoolId, classCode) => ({ data: await answer(supabase.rpc('get_class_staff', { p_school_id: schoolId, p_level_id: classCode })) || [] });

// The one for a learner's stream, or else for the whole class.
export const forStream = (rows, streamId) => rows.find((row) => row.stream_id && row.stream_id === streamId) || rows.find((row) => !row.stream_id);
