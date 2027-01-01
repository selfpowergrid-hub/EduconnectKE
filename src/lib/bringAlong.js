import { dayOf, termNow } from './format';
import { fresh, isKeeping, readKept } from './kept';
import { examsIn, learnersOf, marksOf, registerOf, streamsOf, subjectsOf } from './teacherLists';

// Brings along what a teacher needs without internet, before they need it: the learners of
// their classes, this term's marks in their subjects, and today's registers. All of it stays
// on this device (lib/kept). Someone without classes of their own, such as the office, has only
// what they opened themselves.

const HOUR = 60 * 60 * 1000;
const AT_A_TIME = 3; // the page that is open comes first

// What is younger than an hour is not asked for again: many phones pay for each megabyte.
async function bring({ name, ask }) {
  const kept = await readKept(name);
  return kept && Date.now() - kept.at < HOUR ? kept.data : fresh(name, ask);
}

export async function bringAlong(school, access, exams) {
  if (!isKeeping() || !access.classes.length) return;
  const now = new Date();
  const levels = [...new Set(access.classes.map((one) => one.level_id))];
  const subjects = new Map(access.classes.filter((one) => one.subject_id).map((one) => [one.subject_id, one.level_id]));

  const jobs = [
    () => bring(subjectsOf(school)),
    () => bring(streamsOf(school)),
    ...levels.map((level) => async () => {
      const learners = await bring(learnersOf(school, level));
      await bring(registerOf(school, level, dayOf(now), learners.filter(access.seesClassOf).map((one) => one.id)));
    }),
    ...[...subjects].map(([subject, level]) => async () => {
      const ids = examsIn(exams, level, termNow(now)).map((exam) => exam.id);
      if (ids.length) await bring(marksOf(subject, now.getFullYear(), ids));
    }),
  ];
  const work = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await job();
  };
  // The first that gets no answer ends it. It starts again in an hour, or when the internet is back.
  try {
    await Promise.all(Array.from({ length: AT_A_TIME }, work));
  } catch (error) {
    jobs.length = 0;
    console.warn('Not everything was brought along:', error);
  }
}
