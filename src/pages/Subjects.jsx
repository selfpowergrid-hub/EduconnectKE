import { useState } from 'react';
import { BookOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import ClassSelect from '../components/common/ClassSelect';
import { defaultSubjectsFor } from '../data/schoolDefaults';
import { count } from '../lib/format';
import { get, saveProblem } from '../lib/saving';
import { firstClassFor, GRADE_CODE_TO_NAME, levelOfClass } from '../lib/schoolLevels';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { Button, Dialog, EmptyState, Field, IconButton, Notice, Section, Table, useAsk, useToast, Waiting } from '../ui';
import SubjectTotal from './SubjectTotal';

const typesFor = (level) => (levelOfClass(level) === 'Senior Secondary' ? ['Compulsory', 'Elective'] : ['Core', 'Optional']);
const same = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
const isLike = (a, b) => same(a.name, b.name) || (!!a.code && same(a.code, b.code));
const inOrder = (a, b) => (a.subject_group || 1) - (b.subject_group || 1) || a.name.localeCompare(b.name);

// Academics, Subjects: what each class is taught, and which subjects count in its total.
export default function Subjects({ school }) {
  const say = useToast();
  const ask = useAsk();
  const [level, setLevel] = useState(() => firstClassFor(school.schoolType, []));
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState({ turn: 0 }); // row: the subject to change, or none for a new one
  const [busy, setBusy] = useState(null);
  const load = useLoad(school.id, () => get(supabase.from('subjects').select('*').eq('school_id', school.id)), setRows);

  const className = GRADE_CODE_TO_NAME[level];
  const own = rows.filter((row) => row.level_category === level).sort(inOrder);
  const usual = defaultSubjectsFor(level).filter((one) => !own.some((row) => isLike(row, one)));
  const show = (row) => setOpen((was) => ({ turn: was.turn + 1, isOpen: true, row }));

  // Only what is missing. Taking the others away and adding them again, as this page once
  // did, cut them off from their marks and their teachers.
  const addUsual = async () => {
    const sure = await ask({
      title: `Add ${count(usual.length, 'usual subject')} to ${className}?`, action: 'Add them',
      body: `${usual.map((one) => one.name).join(', ')}. ${own.length ? 'The subjects that are there already stay as they are.' : 'You can change or remove them afterwards.'}`,
    });
    if (!sure) return;
    setBusy('usual');
    try {
      const added = await get(supabase.from('subjects').insert(usual.map((one) => ({
        school_id: school.id, level_category: level, code: one.code, name: one.name.toUpperCase(), type: one.type, subject_group: one.subject_group || 1,
      }))).select());
      setRows((was) => [...was, ...added]);
      say(`${count(added.length, 'subject')} added to ${className}.`);
    } catch (error) {
      say(saveProblem(error), 'bad');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (row) => {
    setBusy(row.id);
    try {
      const [marks, given] = await Promise.all([
        get(supabase.from('marks').select('id').eq('subject_id', row.id).limit(1)),
        get(supabase.from('teacher_assignments').select('id').eq('subject_id', row.id).limit(1)),
      ]);
      if (marks.length) {
        say(`${row.name} has marks, so it stays. Without it, those marks could not be shown any more.`, 'bad');
        return;
      }
      const sure = await ask({
        title: `Remove ${row.name} from ${className}?`, action: 'Remove', danger: true,
        body: `It has no marks. ${given.length ? 'It is also taken from whoever teaches it.' : 'No teacher has it.'}`,
      });
      if (!sure) return;
      await get(supabase.from('subjects').delete().eq('id', row.id).select('id').single());
      setRows((was) => was.filter((one) => one.id !== row.id));
      say(`${row.name} is removed.`);
    } catch (error) {
      say(saveProblem(error), 'bad');
    } finally {
      setBusy(null);
    }
  };

  const columns = [
    { key: 'name', label: 'Subject' },
    { key: 'code', label: 'Code', isWide: true, render: (row) => row.code || '–' },
    { key: 'type', label: 'Type' },
    { key: 'group', label: 'Group', align: 'right', render: (row) => row.subject_group || 1 },
    {
      key: 'actions', label: <span className="sr-only">Change</span>, align: 'right',
      render: (row) => (
        <span className="ui-row-actions">
          <IconButton icon={Pencil} label={`Change ${row.name}`} onClick={() => show(row)} />
          <IconButton icon={Trash2} label={`Remove ${row.name}`} disabled={busy === row.id} onClick={() => remove(row)} />
        </span>
      ),
    },
  ];
  const addsUsual = usual.length > 0 && <Button variant={own.length ? 'secondary' : 'primary'} busy={busy === 'usual'} onClick={addUsual}>Add the usual subjects</Button>;

  return (
    <div className="ui ui-page" data-department="academics">
      <div className="ui-filters">
        <ClassSelect schoolType={school.schoolType} value={level} onChange={(event) => setLevel(event.target.value)} />
      </div>
      {load.status !== 'ready' ? (
        <Waiting label="Loading the subjects" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The subjects did not load.</Waiting>
      ) : (
        <>
          <Section
            title={`${count(own.length, 'subject')} in ${className}`}
            actions={own.length > 0 && <>{addsUsual}<Button icon={Plus} onClick={() => show(null)}>Add a subject</Button></>}
          >
            {own.length
              ? <Table label={`Subjects of ${className}`} columns={columns} rows={own} />
              : (
                <EmptyState
                  icon={BookOpen} title={`${className} has no subjects yet`}
                  action={<div className="ui-actions">{addsUsual}<Button icon={Plus} onClick={() => show(null)}>Add a subject</Button></div>}
                >
                  Exams and marks are kept for each subject. Start with the usual ones, then change what is different at your school.
                </EmptyState>
              )}
          </Section>
          {own.length > 0 && <SubjectTotal key={level} level={level} subjects={own} school={school} />}
        </>
      )}
      {open.turn > 0 && (
        <SubjectDialog
          key={open.turn} open={!!open.isOpen} onClose={() => setOpen((was) => ({ ...was, isOpen: false }))}
          {...{ level, own, school, row: open.row }}
          onSaved={(saved) => setRows((was) => (open.row ? was.map((one) => (one.id === saved.id ? saved : one)) : [...was, saved]))}
        />
      )}
    </div>
  );
}

function SubjectDialog({ open, onClose, level, own, school, row, onSaved }) {
  const say = useToast();
  const types = typesFor(level);
  const [form, setForm] = useState({ name: row?.name || '', code: row?.code || '', type: row?.type || types[0], group: String(row?.subject_group || 1) });
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState({});
  const box = (key) => ({ value: form[key], error: wrong[key], onChange: (event) => setForm({ ...form, [key]: event.target.value }) });

  const save = async () => {
    // Report cards and marksheets print them as they are.
    const values = { name: form.name.trim().toUpperCase(), code: form.code.trim().toUpperCase(), type: form.type, subject_group: Number(form.group) };
    const others = own.filter((one) => one.id !== row?.id);
    const found = {};
    if (!values.name) found.name = 'Give it a name.';
    else if (others.some((one) => same(one.name, values.name))) found.name = 'This class has a subject with that name.';
    if (values.code && others.some((one) => same(one.code, values.code))) found.code = 'Another subject of this class has that code.';
    setWrong(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      const saved = await get(row
        ? supabase.from('subjects').update(values).eq('id', row.id).select().single()
        : supabase.from('subjects').insert({ school_id: school.id, level_category: level, ...values }).select().single());
      onSaved(saved);
      say(row ? 'Saved.' : `${values.name} is added to ${GRADE_CODE_TO_NAME[level]}.`);
      onClose();
    } catch (error) {
      setWrong({ save: saveProblem(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open} title={row ? `Change ${row.name}` : `Add a subject to ${GRADE_CODE_TO_NAME[level]}`} onClose={onClose} onSubmit={save}
      footer={<><Button type="submit" variant="primary" busy={busy}>{row ? 'Save' : 'Add'}</Button><Button onClick={onClose}>Cancel</Button></>}
    >
      <Field label="Name" autoComplete="off" {...box('name')} />
      <Field label="Code" hint="Short, for the top of a column. For example MATH" autoComplete="off" {...box('code')} />
      <Field as="select" label="Type" {...box('type')}>
        {[...new Set([...types, form.type])].map((one) => <option key={one}>{one}</option>)}
      </Field>
      <Field as="select" label="Group" hint="Only matters when not every subject counts in the total" {...box('group')}>
        {[1, 2, 3, 4, 5].map((one) => <option key={one} value={one}>Group {one}</option>)}
      </Field>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
    </Dialog>
  );
}
