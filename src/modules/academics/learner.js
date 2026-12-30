import { CalendarCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { answer, answerFor, answers } from '../../lib/useLoad';
import { count, percent } from '../../lib/format';
import { isMark, resultsOf, rounded, termsWith, tileOf, whatOf } from '../../lib/termResults';
import { Attendance, Marks } from './LearnerPanels';

/* ---- Marks: the latest terms in which this learner has any ---- */

const marks = {
  id: 'marks',
  place: 2,
  label: 'Marks',
  isWide: true,

  async ask({ learner, schoolId }) {
    const got = await answer(supabase.from('marks').select('*').eq('student_id', learner.id).order('year', { ascending: false }));
    if (!got) return null;
    // A mark whose subject was removed belongs nowhere. The report cards leave it out too.
    const all = got.filter((mark) => isMark(mark) && mark.subject_id);
    const terms = termsWith(all);
    if (!terms.length) return [];
    const levels = [...new Set(terms.map((t) => t.level))];
    // The database knows the class means of the class that someone is in now.
    const years = [...new Set(terms.filter((t) => t.level === learner.level_id).map((t) => t.year))];
    const [rows, subjects, ...means] = await Promise.all([
      answers({
        exams: supabase.from('exams').select('*').eq('school_id', schoolId).in('level_id', levels)
          .order('display_order', { ascending: true, nullsFirst: false }).order('created_at', { ascending: true }),
        grades: supabase.from('grading_systems').select('*').eq('school_id', schoolId),
        policies: supabase.from('aggregation_policies').select('*').eq('school_id', schoolId).in('level_category', levels),
      }),
      answerFor([...new Set(all.map((m) => m.subject_id))], (some) => supabase.from('subjects').select('*').in('id', some)),
      ...years.map((year) => answer(supabase.rpc('get_class_means', { p_school_id: schoolId, p_year: year, p_level_id: learner.level_id }))),
    ]);
    const facts = {
      marks: all, subjects,
      exams: rows.exams || [],
      grades: rows.grades || [],
      policies: rows.policies || [],
      means: Object.fromEntries(years.map((year, i) => [`${year} ${learner.level_id}`, means[i]])),
    };
    return resultsOf(terms, facts);
  },

  tile([latest], { seesAll, year, term }) {
    if (!latest) return { value: null, note: 'No marks yet' };
    if (seesAll) return tileOf(latest, { year, term });
    // A teacher has the marks of their own subjects only, so an average of those says little.
    const what = whatOf(latest, { year, term });
    const own = latest.rows.filter((row) => row.score !== null);
    if (!own.length) return { value: null, note: `No scores in ${what}` };
    if (own.length > 2) return { value: count(own.length, 'subject'), note: `that you teach have marks, ${what}` };
    return { value: own.map((row) => rounded(row.score)).join(' and '), note: `${own.map((row) => row.name).join(' and ')}, ${what}` };
  },

  Panel: Marks,
};

/* ---- Attendance: this term, which goes by the calendar ---- */

const attendance = {
  id: 'attendance',
  place: 3,
  label: 'Attendance',
  icon: CalendarCheck,

  async ask({ learner, termStart, today }) {
    const rows = await answer(supabase.from('attendance_records').select('att_date, status')
      .eq('student_id', learner.id).gte('att_date', termStart).lte('att_date', today).order('att_date', { ascending: false }));
    if (!rows) return null;
    const days = (status) => rows.filter((row) => row.status === status).map((row) => row.att_date);
    return { marked: rows.length, present: days('present'), late: days('late'), absent: days('absent') };
  },

  tile({ marked, absent }) {
    if (!marked) return { value: null, note: 'No register yet this term' };
    const here = marked - absent.length;
    return { value: percent(here, marked), note: absent.length ? `here on ${here} of ${count(marked, 'day')} this term` : `here on all ${count(marked, 'day')} this term` };
  },

  Panel: Attendance,
};

export default [marks, attendance];
