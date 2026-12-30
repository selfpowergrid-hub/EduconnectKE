import { useMemo, useState } from 'react';
import { classMarks } from './classMarks';
import { gradeScaleFor, weightOf } from './results';
import { supabase } from './supabase';
import { answer, answers, together, useLoad } from './useLoad';

// Everything that the results of one class are made from. Marksheets and Report cards use it.
//   year    the marks of that year. Left out: of all years, for a trend
// Gives
//   load         of all of it together
//   learners     of the class, as far as this person gets their marks
//   streams      the ones that these learners are in
//   subjects     of the class, and allSubjects of the school
//   exams        of all classes, with their weights as numbers
//   scale        the grades of the class, and grades: those of the whole school
//   policy       which subjects count, or null: all of them
//   marks, info  info: the row of school_information
//   isWhole      whether this person gets all the marks of the class. A teacher gets those of
//                their own subjects, and as class teacher of a stream those of the stream.
//                Positions are then among those only
//   leads        whether they get all the subjects, at least of one stream. If not, own has the
//                subjects they teach, and no policy: a mean of some subjects follows no rule
export function useClassResults({ schoolId, access, level, year = null, examsList, examsStatus, onReloadExams }) {
  const [school, setSchool] = useState({ subjects: [], grades: [], streams: [], info: null });
  const [ofClass, setOfClass] = useState({ learners: [], policy: null });
  const [marks, setMarks] = useState([]);
  const forClass = level ? `${schoolId} ${level}` : null;
  const table = (name) => supabase.from(name).select('*').eq('school_id', schoolId);

  const schoolLoad = useLoad(level ? schoolId : null, () => answers({
    subjects: table('subjects'), grades: table('grading_systems'), streams: table('streams'), info: table('school_information').single(),
  }), ({ subjects, grades, streams, info }) => setSchool({ subjects: subjects || [], grades: grades || [], streams: streams || [], info }));
  const classLoad = useLoad(forClass, () => answers({
    learners: table('learner_cards').eq('level_id', level),
    policy: table('aggregation_policies').eq('level_category', level).maybeSingle(),
  }), ({ learners, policy }) => setOfClass({ learners: (learners || []).filter(access.seesClassOf), policy: policy || null }));
  const marksLoad = useLoad(forClass && `${forClass} ${year}`, () => answer(classMarks(schoolId, level, year)), (rows) => setMarks(rows || []));

  const exams = useMemo(() => examsList.map((exam) => ({ ...exam, weight: weightOf(exam) })), [examsList]);
  const facts = useMemo(() => ({
    ...ofClass, grades: school.grades, info: school.info, allSubjects: school.subjects,
    streams: school.streams.filter((one) => ofClass.learners.some((learner) => learner.stream_id === one.id)),
    subjects: school.subjects.filter((one) => one.level_category === level),
    scale: gradeScaleFor(school.grades, level),
  }), [school, ofClass, level]);

  const isWhole = access.can('academics.see') || access.classes.some((one) => one.level_id === level && !one.subject_id && !one.stream_id);
  const leads = isWhole || access.classes.some((one) => one.level_id === level && !one.subject_id);
  const own = useMemo(() => (leads ? { subjects: facts.subjects, policy: facts.policy }
    : { subjects: facts.subjects.filter((subject) => access.classes.some((one) => one.level_id === level && one.subject_id === subject.id)), policy: null }), [leads, facts, access, level]);

  return {
    ...facts, exams, marks, isWhole, leads, own,
    load: together({ status: examsStatus, reload: onReloadExams }, schoolLoad, classLoad, marksLoad),
  };
}
