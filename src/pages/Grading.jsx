import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import ClassSelect from '../components/common/ClassSelect';
import { count } from '../lib/format';
import { gradeScaleFor } from '../lib/results';
import { get, saveProblem } from '../lib/saving';
import { GRADE_CODE_TO_NAME, GRADE_NAME_TO_CODE, gradesByLevelForSchool, levelNamesForSchool, levelOfClass } from '../lib/schoolLevels';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { Button, Dialog, Field, IconButton, Notice, Section, Table, useAsk, useToast, Waiting } from '../ui';

const highestFirst = (a, b) => (b.min_score || 0) - (a.min_score || 0);
const isWholeLevel = (row) => row.school_grade === 'All' || !row.school_grade;

// What belongs to the choice on the page: a level, or one class such as 'f3'. Report cards look
// for a class by its name (gradeScaleFor in lib/results.js), so that is how it is saved.
function scopeOf(chosen, rows) {
  const isClass = !!GRADE_CODE_TO_NAME[chosen];
  const level = isClass ? levelOfClass(chosen) : chosen;
  const name = isClass ? GRADE_CODE_TO_NAME[chosen] : chosen;
  const own = rows.filter((row) => (isClass ? row.school_grade === name : row.school_level === level && isWholeLevel(row)));
  // Before December 2026 this page saved the grades of one class under its code, where no
  // report card looks for them. See Misfiled.
  const unused = isClass ? rows.filter((row) => row.school_grade === chosen) : [];
  // Without grades of its own, a class or level uses others.
  const used = own.length ? own : gradeScaleFor(rows, isClass ? chosen : GRADE_NAME_TO_CODE[gradesByLevelForSchool()[level][0]]);
  return {
    isClass, level, name, own, unused, used: [...used].sort(highestFirst),
    isUsed: used.some((row) => unused.includes(row)), // the ones that are only there by mistake
    saveAs: { school_level: level, school_grade: isClass ? name : 'All' },
  };
}

// Academics, Grading: the marks that make each grade.
export default function Grading({ school }) {
  const say = useToast();
  const ask = useAsk();
  const levels = levelNamesForSchool(school.schoolType);
  const [chosen, setChosen] = useState(levels[levels.length - 1]);
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState({ turn: 0 }); // row: the grade to change, or none for a new one
  const [busy, setBusy] = useState(null);
  const load = useLoad(school.id, () => get(supabase.from('grading_systems').select('*').eq('school_id', school.id)), setRows);

  const scope = scopeOf(chosen, rows);
  const { isClass, level, name, own, unused, used, isUsed, saveAs } = scope;
  const isOwn = own.length > 0;
  const lowest = used[used.length - 1]?.min_score || 0;
  const show = (row) => setOpen((was) => ({ turn: was.turn + 1, isOpen: true, row }));

  const doing = async (what, work) => {
    setBusy(what);
    try {
      await work();
    } catch (error) {
      say(saveProblem(error), 'bad');
    } finally {
      setBusy(null);
    }
  };
  const take = (gone) => setRows((was) => was.filter((one) => !gone.some((row) => row.id === one.id)));
  const deleteAll = (some) => get(supabase.from('grading_systems').delete().in('id', some.map((row) => row.id)).select('id'));

  // All of them at once. A scale with a single grade would take the place of the whole one.
  const makeOwn = () => doing('own', async () => {
    const added = await get(supabase.from('grading_systems').insert(used.map((row) => ({
      school_id: school.id, ...saveAs, grade: row.grade, description: row.description, min_score: row.min_score, max_score: row.max_score, points: row.points,
    }))).select());
    setRows((was) => [...was, ...added]);
    say(`${name} has its own grades now. Change what is different.`);
  });

  const dropOwn = () => doing('drop', async () => {
    const sure = await ask({
      title: `Remove the grades of ${name}?`, action: 'Remove them', danger: true,
      body: `${name} then uses ${isClass ? `the grades of ${level}` : 'the grades that come with the app'}, also on report cards of earlier terms that are printed again.`,
    });
    if (!sure) return;
    await deleteAll(own);
    take(own);
    say(`The grades of ${name} are removed.`);
  });

  const remove = (row) => doing(row.id, async () => {
    const sure = await ask({ title: `Remove grade ${row.grade}?`, action: 'Remove', danger: true, body: 'Marks from this grade then get the next one below it.' });
    if (!sure) return;
    await deleteAll([row]);
    take([row]);
    say(`Grade ${row.grade} is removed.`);
  });

  const useThem = () => doing('unused', async () => {
    const saved = await get(supabase.from('grading_systems').update({ school_grade: name }).in('id', unused.map((row) => row.id)).select());
    setRows((was) => was.map((one) => saved.find((row) => row.id === one.id) || one));
    say(`${name} uses these grades now.`);
  });
  const dropUnused = () => doing('unused', async () => {
    await deleteAll(unused);
    take(unused);
    say('They are deleted. Nothing used them.');
  });

  const columns = [
    { key: 'grade', label: 'Grade' },
    { key: 'marks', label: 'Marks', render: (row) => `${row.min_score || 0} – ${row.top}%` },
    { key: 'points', label: 'Points', align: 'right', render: (row) => row.points ?? '–' },
    { key: 'description', label: 'Remark', isWide: true },
    ...(isOwn ? [{
      key: 'actions', label: <span className="sr-only">Change</span>, align: 'right',
      render: (row) => (
        <span className="ui-row-actions">
          <IconButton icon={Pencil} label={`Change ${row.grade}`} onClick={() => show(row)} />
          {own.length > 1 && <IconButton icon={Trash2} label={`Remove ${row.grade}`} disabled={busy === row.id} onClick={() => remove(row)} />}
        </span>
      ),
    }] : []),
  ];
  // A grade reaches up to the next one.
  const withTops = used.map((row, i) => ({ ...row, top: i ? (used[i - 1].min_score || 0) - 1 : 100 }));

  let from = 'These are the grades that come with the app.';
  if (isOwn) from = isClass ? `Only ${name} uses these.` : 'Every class of this level uses these, unless it has its own.';
  else if (isUsed) from = '';
  else if (used[0]?.id) from = isClass && isWholeLevel(used[0]) ? `These are the grades of ${level}.` : `${name} has none of its own, so it uses those of another class of its level.`;

  return (
    <div className="ui ui-page" data-department="academics">
      <div className="ui-filters">
        <ClassSelect schoolType={school.schoolType} label="Level or class" value={chosen} onChange={(event) => setChosen(event.target.value)}>
          {levels.map((one) => <option key={one} value={one}>All of {one}</option>)}
        </ClassSelect>
      </div>
      {load.status !== 'ready' ? (
        <Waiting label="Loading the grades" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The grades did not load.</Waiting>
      ) : (
        <>
          {unused.length > 0 && <Misfiled {...{ scope, busy: busy === 'unused', onUse: useThem, onDelete: dropUnused }} />}
          <Section
            title={`Grades of ${name}`} description={from}
            actions={isOwn
              ? <><Button variant="quiet" busy={busy === 'drop'} onClick={dropOwn}>Remove all</Button><Button icon={Plus} onClick={() => show(null)}>Add a grade</Button></>
              : !isUsed && <Button variant="primary" busy={busy === 'own'} onClick={makeOwn}>Change them for {name}</Button>}
          >
            {lowest > 0 && <Notice tone="warn">Marks below {lowest}% get no grade. Let the lowest grade start at 0.</Notice>}
            <Table label={`Grades of ${name}`} columns={columns} rows={withTops} rowKey={(row) => row.id || row.grade} />
          </Section>
        </>
      )}
      {open.turn > 0 && (
        <GradeDialog
          key={open.turn} open={!!open.isOpen} onClose={() => setOpen((was) => ({ ...was, isOpen: false }))}
          {...{ own, school, saveAs, name, row: open.row }}
          onSaved={(saved) => setRows((was) => (open.row ? was.map((one) => (one.id === saved.id ? saved : one)) : [...was, saved]))}
        />
      )}
    </div>
  );
}

// Grades that were saved for one class under its code. Report cards do not find them for the
// class. They only use them, for every class, while the level has none.
function Misfiled({ scope: { own, unused, isUsed, name, level }, busy, onUse, onDelete }) {
  const list = [...unused].sort(highestFirst).map((row) => `${row.grade} from ${row.min_score || 0}%`).join(', ');
  return (
    <Notice
      tone="warn"
      action={(
        <div className="ui-actions">
          {!own.length && <Button small busy={busy} onClick={onUse}>{isUsed ? `Keep them for ${name}` : 'Use them'}</Button>}
          {!isUsed && <Button small disabled={busy} onClick={onDelete}>Delete them</Button>}
        </div>
      )}
    >
      {isUsed
        ? `The grades below were saved for ${name}, but because of a fault they count for every class of ${level} that has none of its own. Once ${level} gets grades, ${name} would lose these.`
        : `Because of a fault, report cards never used the ${count(unused.length, 'grade')} that ${unused.length === 1 ? 'was' : 'were'} saved for ${name}: ${list}.`}
    </Notice>
  );
}

function GradeDialog({ open, onClose, own, school, saveAs, name, row, onSaved }) {
  const say = useToast();
  const [form, setForm] = useState({ grade: row?.grade || '', from: String(row?.min_score ?? ''), points: String(row?.points ?? ''), description: row?.description || '' });
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState({});
  const box = (key) => ({ value: form[key], error: wrong[key], onChange: (event) => setForm({ ...form, [key]: event.target.value }) });

  const save = async () => {
    const grade = form.grade.trim();
    const from = Number(form.from);
    const points = Number(form.points || 0);
    const others = own.filter((one) => one.id !== row?.id);
    const found = {};
    if (!grade) found.grade = 'Type the grade.';
    else if (others.some((one) => one.grade.trim().toLowerCase() === grade.toLowerCase())) found.grade = `There is a grade ${grade} already.`;
    if (form.from.trim() === '' || !Number.isInteger(from) || from < 0 || from > 100) found.from = 'Type a whole number from 0 to 100.';
    else if (others.some((one) => (one.min_score || 0) === from)) found.from = `Grade ${others.find((one) => (one.min_score || 0) === from).grade} starts at ${from} already.`;
    if (!Number.isInteger(points) || points < 0) found.points = 'Type a whole number.';
    setWrong(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      // Only min_score decides. max_score is kept for the older lists that show it.
      const next = others.map((one) => one.min_score || 0).filter((min) => min > from);
      const values = { grade, description: form.description.trim(), min_score: from, max_score: next.length ? Math.min(...next) - 1 : 100, points };
      const saved = await get(row
        ? supabase.from('grading_systems').update(values).eq('id', row.id).select().single()
        : supabase.from('grading_systems').insert({ school_id: school.id, ...saveAs, ...values }).select().single());
      onSaved(saved);
      say(row ? 'Saved.' : `Grade ${grade} is added to ${name}.`);
      onClose();
    } catch (error) {
      setWrong({ save: saveProblem(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open} title={row ? `Change grade ${row.grade}` : `Add a grade to ${name}`} onClose={onClose} onSubmit={save}
      footer={<><Button type="submit" variant="primary" busy={busy}>{row ? 'Save' : 'Add'}</Button><Button onClick={onClose}>Cancel</Button></>}
    >
      <Field label="Grade" autoComplete="off" {...box('grade')} />
      <Field label="From how many %" hint="It reaches up to the next grade" type="number" min="0" max="100" inputMode="numeric" {...box('from')} />
      <Field label="Points" type="number" min="0" inputMode="numeric" {...box('points')} />
      <Field label="Remark" hint="Printed beside the subject on a report card" autoComplete="off" {...box('description')} />
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
    </Dialog>
  );
}
