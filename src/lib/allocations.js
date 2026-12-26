// Who teaches what (teacher_assignments), for the page Teacher allocation.
//   data   { subjects, streams, given, classTeachers, learners }, all rows of the school
//   given  rows of teacher_assignments. Without a stream it is the whole class
// Every class has subjects of its own (subjects.level_category), also when the names are the same.
import { className, subjectName } from './format';
import { byClass, gradeCodesForSchool } from './schoolLevels';

const byName = (a, b) => a.localeCompare(b);

// A stream belongs to the whole school. Those of a class are the ones its learners are in,
// and all of them while it has no learners yet.
export function streamsOf(level, { learners, streams }) {
  const used = new Set(learners.filter((one) => one.level_id === level).map((one) => one.stream_id));
  const own = streams.filter((stream) => used.has(stream.id));
  return [...(own.length ? own : streams)].sort((a, b) => byName(a.name, b.name));
}

// A subject that was given for another class than the one it belongs to. The page allowed
// that before December 2026, and it does nothing: marks are kept by the class's own subject.
export const isMisfit = (one, subjects) => {
  const subject = subjects.find((row) => row.id === one.subject_id);
  return !!subject && subject.level_category !== one.level_id;
};

// What was given to one teacher, by class: [{ key, name: 'Form 3 East', subjects: ['Physics'] }]
export function lessonsOf(given, { subjects, streams }) {
  const classes = new Map();
  given.forEach((one) => {
    const stream = one.stream_id && (streams.find((row) => row.id === one.stream_id)?.name || '?');
    const key = `${one.level_id} ${stream || ''}`;
    if (!classes.has(key)) classes.set(key, { key, level_id: one.level_id, stream, name: className(one.level_id, stream), subjects: [] });
    classes.get(key).subjects.push(subjectName(subjects.find((row) => row.id === one.subject_id)?.name || '?'));
  });
  return [...classes.values()].sort(byClass).map((lesson) => ({ ...lesson, subjects: lesson.subjects.sort(byName) }));
}

// The subjects that nobody teaches, in classes that have learners: [{ key, name, subjects }].
// A class with streams has a line for each stream that misses something.
export function freeSubjects(data, schoolType) {
  const { subjects, given, learners } = data;
  return gradeCodesForSchool(schoolType).filter((level) => learners.some((one) => one.level_id === level)).flatMap((level) => {
    const own = subjects.filter((row) => row.level_category === level);
    const isFree = (row, stream) => !given.some((one) => one.subject_id === row.id && one.level_id === level && (!one.stream_id || one.stream_id === stream));
    const places = learners.some((one) => one.level_id === level && one.stream_id) ? streamsOf(level, data) : [null];
    const lines = places.map((stream) => ({ key: `${level} ${stream?.id || ''}`, name: className(level, stream?.name), subjects: own.filter((row) => isFree(row, stream?.id)).map((row) => subjectName(row.name)).sort(byName) }));
    // Streams that miss the same are one line.
    if (lines.length > 1 && lines.every((line) => String(line.subjects) === String(lines[0].subjects))) return lines[0].subjects.length ? [{ ...lines[0], name: className(level) }] : [];
    return lines.filter((line) => line.subjects.length);
  });
}

// Where a class teacher can be chosen: each stream of a class, or the class when its learners
// are in no stream. A choice that was made before stays in sight.
export function classPlaces(data, schoolType) {
  const { learners, streams, classTeachers } = data;
  return gradeCodesForSchool(schoolType).flatMap((level) => {
    const own = learners.filter((one) => one.level_id === level);
    const chosen = classTeachers.filter((row) => row.level_id === level);
    const inStreams = streams.filter((stream) => own.some((one) => one.stream_id === stream.id) || chosen.some((row) => row.stream_id === stream.id))
      .sort((a, b) => byName(a.name, b.name));
    const needsWhole = !inStreams.length || own.some((one) => !one.stream_id) || chosen.some((row) => !row.stream_id);
    return [
      ...inStreams.map((stream) => ({ key: `${level} ${stream.id}`, level_id: level, stream_id: stream.id, name: className(level, stream.name) })),
      ...(needsWhole ? [{ key: level, level_id: level, stream_id: null, name: inStreams.length ? `${className(level)}, no stream` : className(level) }] : []),
    ];
  });
}
