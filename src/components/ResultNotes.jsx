import { useMemo } from 'react';
import { CalendarDays, Users } from 'lucide-react';
import { className, inWords } from '../lib/format';
import { addsUp, totalWeight } from '../lib/results';
import { PageLink } from '../shell/Menus';
import { EmptyState, Notice } from '../ui';

// What someone has to know before they give out the results of a class.
//   exams    of this class and term
//   marks    of the class in this year
//   isWhole  from useClassResults()
export function ResultNotes({ access, level, term, exams, marks, isWhole }) {
  const without = useMemo(() => {
    const begun = new Set(marks.filter((mark) => mark.score !== null).map((mark) => mark.exam_id));
    return begun.size ? exams.filter((exam) => exam.weight && !begun.has(exam.id)) : [];
  }, [exams, marks]);
  const page = access.can('academics.setup') && access.find('exams');
  const isPartOf = without.length && without.length < exams.length;
  return (
    <>
      {!addsUp(exams) && (
        <Notice tone="warn" action={page && <PageLink page={page} open={{ grade: className(level), term }} className="ui-button ui-button-secondary ui-button-small">Set the weights</PageLink>}>
          The exams of {className(level)} in {term} count for {totalWeight(exams)}% together. They should make 100%, or every total here is wrong.
        </Notice>
      )}
      {isPartOf > 0 && (
        <Notice tone="warn">{inWords(without.map((exam) => exam.name))} {without.length > 1 ? 'have' : 'has'} no marks yet, but {without.length > 1 ? 'count' : 'counts'} for {totalWeight(without)}%. Until the marks are in, every total for the term is too low.</Notice>
      )}
      {!isWhole && <Notice>You see the marks of the subjects you teach, and all marks where you are the class teacher. Positions here are among those.</Notice>}
    </>
  );
}

// In place of the results, when there is nothing to make them from. Gives null when there is.
export function NoResults({ access, level, term, subjects, learners }) {
  const name = className(level);
  const link = (id, label, open) => access.can('academics.setup') && access.find(id)
    && <PageLink page={access.find(id)} open={open} className="ui-button ui-button-secondary">{label}</PageLink>;
  if (!learners.length) return <EmptyState icon={Users} title={`${name} has no learners`} />;
  if (!subjects.length) return <EmptyState icon={CalendarDays} title={`${name} has no subjects yet`} action={link('subjects', 'Open Subjects')} />;
  return <EmptyState icon={CalendarDays} title={`${name} has no exams in ${term} yet`} action={link('exams', 'Open Exams', { grade: name, term })} />;
}
