import { get } from './saving';
import { supabase } from './supabase';
import { answer, answerFor, answers } from './useLoad';

// What Mark entry and Attendance ask for. Each is { name, ask } for useKept(), which keeps the
// answer on this device under that name. lib/bringAlong asks for the same ones ahead.

export const examsOf = (school) => ({
  name: `${school} exams`,
  ask: () => get(supabase.from('exams').select('*').eq('school_id', school)
    .order('display_order', { ascending: true, nullsFirst: false }).order('created_at', { ascending: true })),
});

export const streamsOf = (school) => ({
  name: `${school} streams`,
  ask: async () => await answer(supabase.from('streams').select('*').eq('school_id', school)) || [],
});

export const subjectsOf = (school) => ({
  name: `${school} subjects`,
  ask: () => answers({
    subjects: supabase.from('subjects').select('*').eq('school_id', school),
    scales: supabase.from('grading_systems').select('*').eq('school_id', school),
  }),
});

export const learnersOf = (school, level) => ({
  name: `${school} learners ${level}`,
  ask: async () => await answer(supabase.from('learner_cards').select('id, adm_no, first_name, last_name, level_id, stream_id').eq('school_id', school).eq('level_id', level)) || [],
});

// The exams of one class in one term, out of all the exams of the school.
export const examsIn = (exams, level, term) => exams.filter((exam) => exam.term === term && exam.level_id === level);

// The saved marks of a class in one subject. One question for each exam: together, the exams of a
// big class are too many rows for one answer.
export const marksOf = (subject, year, exams) => ({
  name: ['marks', subject, year, ...exams].join(' '),
  ask: async () => {
    const parts = await Promise.all(exams.map((exam) => answer(supabase.from('marks').select('*').eq('year', year).eq('subject_id', subject).eq('exam_id', exam))));
    return parts.flatMap((rows) => rows || []);
  },
});

// The register of a class on one day. learners: the ids of those this person may see
export const registerOf = (school, level, date, learners) => ({
  name: `${school} register ${level} ${date}`,
  ask: () => answerFor(learners, (some) => supabase.from('attendance_records').select('*').eq('school_id', school).eq('att_date', date).in('student_id', some)),
});
