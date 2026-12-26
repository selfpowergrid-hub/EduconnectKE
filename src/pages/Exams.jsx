import { useState } from 'react';
import { ArrowDown, ArrowUp, ClipboardList, Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import ClassSelect from '../components/common/ClassSelect';
import { count, TERMS, termNow } from '../lib/format';
import { addsUp, totalWeight, weightOf } from '../lib/results';
import { get, saveProblem } from '../lib/saving';
import { firstClassFor, GRADE_CODE_TO_NAME, GRADE_NAME_TO_CODE } from '../lib/schoolLevels';
import { supabase } from '../lib/supabase';
import { useWanted } from '../lib/useWanted';
import { PageLink } from '../shell/Menus';
import { Button, EmptyState, IconButton, Notice, Section, Table, Tabs, useAsk, useToast, Waiting } from '../ui';
import { CopyExams, ExamDialog, WeightsDialog } from './ExamDialogs';

const TERM_TABS = TERMS.map((id) => ({ id, label: id }));
const inOrder = (a, b) => (a.display_order ?? Infinity) - (b.display_order ?? Infinity) || (a.created_at || '').localeCompare(b.created_at || '');

// The mark in this exam that has the highest score, or none.
const topMark = async (exam) => (await get(
  supabase.from('marks').select('id, score').eq('exam_id', exam.id).order('score', { ascending: false, nullsFirst: false }).limit(1),
))[0];

// Academics, Exams: the exams of each class and term, and how much each one counts.
export default function Exams({ school, access, examsList, setExamsList, examsStatus, onReloadExams }) {
  const say = useToast();
  const ask = useAsk();
  const [level, setLevel] = useState(() => firstClassFor(school.schoolType, []));
  const [term, setTerm] = useState(() => termNow());
  const [open, setOpen] = useState({ turn: 0 }); // what: 'exam' (exam, top), 'weights' or 'copy'
  const [busy, setBusy] = useState(null);

  // The exams of one class and term, opened from Home.
  const [wanted, opened] = useWanted('grade');
  if (wanted) {
    opened();
    if (GRADE_NAME_TO_CODE[wanted.grade]) setLevel(GRADE_NAME_TO_CODE[wanted.grade]);
    if (TERMS.includes(wanted.term)) setTerm(wanted.term);
  }

  const className = GRADE_CODE_TO_NAME[level];
  const of = (code, when) => examsList.filter((exam) => exam.level_id === code && exam.term === when).sort(inOrder);
  const exams = of(level, term);
  const marksPage = access.find('exam-entries');
  // Puts what was saved in the list that all pages share.
  const put = (saved) => setExamsList((was) => [...was.filter((exam) => !saved.some((one) => one.id === exam.id)), ...saved].sort(inOrder));
  const show = (what, more) => setOpen((was) => ({ turn: was.turn + 1, isOpen: true, what, ...more }));

  const doing = async (id, work) => {
    setBusy(id);
    try {
      await work();
    } catch (error) {
      say(saveProblem(error), 'bad');
    } finally {
      setBusy(null);
    }
  };

  const change = (exam) => doing(exam.id, async () => show('exam', { exam, top: await topMark(exam) }));

  const remove = (exam) => doing(exam.id, async () => {
    if (await topMark(exam)) {
      say(`${exam.name} has marks, so it stays. To remove it, first clear its marks in Mark entry.`, 'bad');
      return;
    }
    const sure = await ask({ title: `Remove ${exam.name}?`, action: 'Remove', danger: true, body: `It is an exam of ${className} in ${exam.term}, and has no marks.` });
    if (!sure) return;
    await get(supabase.from('exams').delete().eq('id', exam.id).select('id').single());
    setExamsList((was) => was.filter((one) => one.id !== exam.id));
    say(`${exam.name} is removed.`);
  });

  // The whole term is numbered again: older exams can have the same number, or none.
  const move = (at, by) => doing('order', async () => {
    const next = [...exams];
    [next[at], next[at + by]] = [next[at + by], next[at]];
    const moved = next.map((exam, i) => ({ exam, order: i + 1 })).filter(({ exam, order }) => exam.display_order !== order);
    try {
      put(await Promise.all(moved.map(({ exam, order }) => get(supabase.from('exams').update({ display_order: order }).eq('id', exam.id).select().single()))));
    } catch (error) {
      onReloadExams(); // some may be saved, and some not
      throw error;
    }
  });

  const add = <Button icon={Plus} variant={exams.length ? 'secondary' : 'primary'} onClick={() => show('exam', {})}>Add an exam</Button>;
  const columns = [
    {
      key: 'name', label: 'Exam',
      render: (exam) => (exam.id && marksPage ? <PageLink page={marksPage} open={{ grade: className, term }}>{exam.name}</PageLink> : exam.name),
    },
    { key: 'total_marks', label: 'Out of', align: 'right', render: (exam) => (exam.id ? exam.total_marks || 100 : '') },
    { key: 'weight', label: 'Counts for', align: 'right', render: (exam) => `${weightOf(exam)}%` },
    {
      key: 'order', label: <span className="sr-only">Order</span>, align: 'right', isWide: true,
      render: (exam) => {
        const at = exams.indexOf(exam);
        return exam.id && exams.length > 1 && (
          <span className="ui-row-actions">
            <IconButton icon={ArrowUp} label={`Move ${exam.name} up`} disabled={at === 0 || busy === 'order'} onClick={() => move(at, -1)} />
            <IconButton icon={ArrowDown} label={`Move ${exam.name} down`} disabled={at === exams.length - 1 || busy === 'order'} onClick={() => move(at, 1)} />
          </span>
        );
      },
    },
    {
      key: 'actions', label: <span className="sr-only">Change</span>, align: 'right',
      render: (exam) => exam.id && (
        <span className="ui-row-actions">
          <IconButton icon={Pencil} label={`Change ${exam.name}`} disabled={busy === exam.id} onClick={() => change(exam)} />
          <IconButton icon={Trash2} label={`Remove ${exam.name}`} disabled={busy === exam.id} onClick={() => remove(exam)} />
        </span>
      ),
    },
  ];
  const shared = { open: !!open.isOpen, onClose: () => setOpen((was) => ({ ...was, isOpen: false })), level, term, exams, of, school, onSaved: put };

  return (
    <div className="ui ui-page" data-department="academics">
      <div className="ui-filters">
        <ClassSelect schoolType={school.schoolType} value={level} onChange={(event) => setLevel(event.target.value)} />
      </div>
      <Tabs label="Term" tabs={TERM_TABS} value={term} onChange={setTerm}>
        {examsStatus !== 'ready' ? (
          <Waiting label="Loading the exams" failed={examsStatus === 'failed'} onRetry={onReloadExams}>The exams did not load.</Waiting>
        ) : !exams.length ? (
          <EmptyState icon={ClipboardList} title={`${className} has no exams in ${term} yet`} action={add}>
            Teachers can enter marks once an exam is here. You can also copy the exams of another class or term: open them, and press Copy.
          </EmptyState>
        ) : (
          <Section
            title={`${count(exams.length, 'exam')} of ${className} in ${term}`}
            actions={<><Button icon={Copy} onClick={() => show('copy')}>Copy</Button><Button onClick={() => show('weights')}>Set the weights</Button>{add}</>}
          >
            {!addsUp(exams) && (
              <Notice tone="warn" action={<Button small onClick={() => show('weights')}>Set the weights</Button>}>
                Together they count for {totalWeight(exams)}%. Report cards are only right when it is 100%.
              </Notice>
            )}
            <Table label={`Exams of ${className} in ${term}`} columns={columns} rows={exams} total={exams.length > 1 ? { name: 'Together', weight: totalWeight(exams) } : undefined} />
          </Section>
        )}
      </Tabs>
      {open.what === 'exam' && <ExamDialog key={open.turn} {...shared} exam={open.exam} top={open.top} />}
      {open.what === 'weights' && <WeightsDialog key={open.turn} {...shared} onReload={onReloadExams} />}
      {open.what === 'copy' && <CopyExams key={open.turn} {...shared} />}
    </div>
  );
}
