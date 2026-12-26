import { useState } from 'react';
import { GraduationCap, Users } from 'lucide-react';
import '../../components/library/library.css';
import ClassPick from '../../components/library/ClassPick';
import TakersWindow from '../../components/library/TakersWindow';
import { count, dayOf, inWords, subjectName } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useClassBooks } from '../../lib/useClassBooks';
import { useTitles } from '../../lib/useTitles';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Notice, Section, Table, useAsk, useToast, Waiting } from '../../ui';

// Library, Who takes what: the subjects that not everyone in a class takes. The Library needs it
// to know how many books a class needs.
export default function Takers({ school, access }) {
  const say = useToast();
  const ask = useAsk();
  const list = useTitles(school.id);
  const books = useClassBooks({ school, list, day: dayOf() });
  const { klass, name, load, year } = books;
  const [window, setWindow] = useState({ turn: 0 });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const show = (subject) => setWindow((was) => ({ turn: was.turn + 1, subject, isOpen: true }));

  const everyone = klass ? klass.subjects.filter((one) => !one.is_choice) : [];
  const rows = klass ? klass.subjects.filter((one) => one.is_choice).map((subject) => {
    const of = (answer) => klass.learners.filter((one) => klass.takes(one, subject) === answer).length;
    return { id: subject.id, subject, yes: of('yes'), likely: of('likely'), unknown: of(null) };
  }) : [];
  const likely = rows.flatMap(({ subject }) => klass.learners.filter((one) => klass.takes(one, subject) === 'likely').map((one) => ({ student_id: one.id, subject_id: subject.id, takes: true })));
  const learners = new Set(likely.map((one) => one.student_id)).size;
  const confirm = async () => {
    if (!await ask({ title: 'Is it what the marks show?', action: 'Confirm it all', body: `${count(learners, 'learner')} of ${name} will take the subjects in which they have marks this year, or that they took last year. You can change it afterwards.` })) return;
    setBusy(true);
    setProblem('');
    try {
      await get(supabase.rpc('save_library_takers', { p_school_id: school.id, p_year: year, p_rows: likely }));
      await books.refresh();
      say('Saved. Look through the subjects to see whether it is right.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };
  const page = access.find('subjects');
  return (
    <div className="ui ui-page" data-department="library">
      <ClassPick {...{ school, books }} onPick={(values) => { setProblem(''); books.pick(values); }} />
      {problem && <Notice tone="bad">{problem}</Notice>}
      {!klass ? <Waiting label="Loading the class" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The class did not load.</Waiting>
        : !klass.learners.length ? <EmptyState icon={Users} title={`${name} has no learners`}>Choose another class.</EmptyState>
        : !klass.subjects.length ? <EmptyState icon={GraduationCap} title={`${name} has no subjects yet`} action={page && <PageLink page={page} className="ui-button ui-button-primary">Open the subjects</PageLink>}>They are added in Academics, Subjects. Until then every textbook of the class is for everyone.</EmptyState>
        : !rows.length ? <EmptyState icon={GraduationCap} title={`Everyone in ${name} takes every subject`}>So there is nothing to say here.</EmptyState> : (
          <>
            {likely.length > 0 && (
              <Notice action={<Button small busy={busy} onClick={confirm}>Confirm it all</Button>}>
                {count(learners, 'learner has', 'learners have')} marks this year, or took a subject last year. The app goes by that until you confirm it here.
              </Notice>
            )}
            <Section title={`${name}, ${year}`} description={everyone.length > 0 ? `Everyone takes ${inWords(everyone.map((one) => subjectName(one.name)), 12)}. These are chosen:` : 'These subjects are chosen:'}>
              <Table
                label={`Subjects of ${name} that are chosen`} rows={rows}
                columns={[
                  { key: 'subject', label: 'Subject', render: (one) => <button type="button" className="ui-link" onClick={() => show(one.subject)}>{subjectName(one.subject.name)}</button> },
                  { key: 'yes', label: 'Take it', align: 'right', render: (one) => <><strong>{one.yes + one.likely || '–'}</strong>{one.likely > 0 && <span className="ui-small lb-wrap">{one.yes ? `${one.likely} from the marks` : 'from the marks'}</span>}</> },
                  { key: 'state', label: 'Confirmed', render: (one) => { const open = one.likely + one.unknown; return open ? <Badge tone="warn">{open === klass.learners.length ? 'No' : `${open} open`}</Badge> : <Badge tone="good">All</Badge>; } },
                ]}
              />
            </Section>
          </>
        )}
      {window.subject && klass && <TakersWindow key={window.turn} open={window.isOpen} {...{ school, klass, name, year }} subject={window.subject} onClose={() => setWindow((was) => ({ ...was, isOpen: false }))} onSaved={books.refresh} />}
    </div>
  );
}
