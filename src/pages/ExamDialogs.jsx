import { useState } from 'react';
import ClassSelect from '../components/common/ClassSelect';
import { count, inWords, TERMS } from '../lib/format';
import { totalWeight, weightOf } from '../lib/results';
import { get, saveProblem } from '../lib/saving';
import { GRADE_CODE_TO_NAME, gradeCodesForSchool, levelOfClass } from '../lib/schoolLevels';
import { supabase } from '../lib/supabase';
import { Button, Choice, Dialog, Field, Notice, useToast } from '../ui';

// The windows of the Exams page.
//   of(level, term)  the exams of a class in a term, in their order
//   onSaved(rows)    the exams as the database has them now

// A whole number, or what the exam had already.
const isPercent = (text, exam) => (/^\d+$/.test(text.trim()) && Number(text) <= 100) || (!!exam && Number(text) === weightOf(exam) && text.trim() !== '');
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const nextPlace = (exams) => Math.max(0, ...exams.map((exam) => exam.display_order || 0)) + 1;

// top: the highest mark in the exam, if it has any.
export function ExamDialog({ open, onClose, exam, top, level, term, exams, of, school, onSaved }) {
  const say = useToast();
  const [form, setForm] = useState({
    name: exam?.name || '', outOf: String(exam?.total_marks || 100), level, term,
    // A new exam gets what the others leave.
    weight: String(exam ? weightOf(exam) : Math.max(0, 100 - totalWeight(exams))),
  });
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState({});
  const box = (key) => ({ value: form[key], error: wrong[key], onChange: (event) => setForm({ ...form, [key]: event.target.value }) });

  const write = async (values) => {
    if (!exam) {
      return get(supabase.from('exams').insert({
        school_id: school.id, year: new Date().getFullYear(), status: 'Upcoming', display_order: nextPlace(exams), ...values,
      }).select().single());
    }
    const isMoved = form.level !== exam.level_id || form.term !== exam.term;
    const saved = await get(supabase.from('exams').update({ ...values, ...(isMoved && { display_order: nextPlace(of(form.level, form.term)) }) }).eq('id', exam.id).select().single());
    if (top && form.term !== exam.term) {
      // Marks carry their term. Left under the old one, no page would show them right.
      const { error } = await supabase.from('marks').update({ term: form.term }).eq('exam_id', exam.id);
      if (error) {
        const { name, level: levelName, level_id, total_marks, weight, display_order } = exam;
        await get(supabase.from('exams').update({ name, term: exam.term, level: levelName, level_id, total_marks, weight, display_order }).eq('id', exam.id).select('id').single());
        throw error;
      }
    }
    return saved;
  };

  const save = async () => {
    const name = form.name.trim();
    const outOf = Number(form.outOf);
    const found = {};
    if (!name) found.name = 'Give it a name.';
    else if (of(form.level, form.term).some((one) => one.id !== exam?.id && same(one.name, name))) found.name = `${GRADE_CODE_TO_NAME[form.level]} has an exam called ${name} in ${form.term}.`;
    if (!Number.isInteger(outOf) || outOf < 1) found.outOf = 'Type a whole number from 1.';
    else if (top?.score > outOf) found.outOf = `Someone has ${Number(top.score)} marks in it already.`;
    if (!isPercent(form.weight, exam)) found.weight = 'Type a whole number from 0 to 100.';
    setWrong(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      onSaved([await write({ name, term: form.term, level: levelOfClass(form.level), level_id: form.level, total_marks: outOf, weight: Number(form.weight) })]);
      say(exam ? 'Saved.' : `${name} is added to ${GRADE_CODE_TO_NAME[level]}, ${term}.`);
      onClose();
    } catch (error) {
      setWrong({ save: saveProblem(error, { same: `Some of its marks are in ${form.term} already.` }) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open} title={exam ? `Change ${exam.name}` : `Add an exam to ${GRADE_CODE_TO_NAME[level]}, ${term}`} onClose={onClose} onSubmit={save}
      footer={<><Button type="submit" variant="primary" busy={busy}>{exam ? 'Save' : 'Add'}</Button><Button onClick={onClose}>Cancel</Button></>}
    >
      <Field label="Name" hint="For example End Term" autoComplete="off" {...box('name')} />
      <Field
        label="Out of how many marks" type="number" inputMode="numeric" {...box('outOf')}
        hint={top ? 'It has marks. They stay as they were typed, and count out of the new number' : 'The highest mark that someone can get'}
      />
      <Field label="Counts for how many %" hint="All exams of the term together make 100%" type="number" inputMode="numeric" {...box('weight')} />
      {exam && (
        <>
          <ClassSelect schoolType={school.schoolType} disabled={!!top} hint={top ? 'It has marks of this class, so it stays here' : undefined} {...box('level')} />
          <Field as="select" label="Term" hint={top ? 'Its marks move along' : undefined} {...box('term')}>
            {TERMS.map((one) => <option key={one}>{one}</option>)}
          </Field>
        </>
      )}
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
    </Dialog>
  );
}

// How much each exam counts, together, so that it is easy to reach 100%.
export function WeightsDialog({ open, onClose, level, term, exams, onSaved, onReload }) {
  const say = useToast();
  const [form, setForm] = useState(() => Object.fromEntries(exams.map((exam) => [exam.id, String(weightOf(exam))])));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const total = Math.round(exams.reduce((sum, exam) => sum + (Number(form[exam.id]) || 0), 0));

  const save = async () => {
    if (exams.some((exam) => !isPercent(form[exam.id], exam))) { setProblem('Type a whole number from 0 to 100 for each exam.'); return; }
    setBusy(true);
    setProblem('');
    try {
      const changed = exams.filter((exam) => Number(form[exam.id]) !== weightOf(exam));
      onSaved(await Promise.all(changed.map((exam) => get(supabase.from('exams').update({ weight: Number(form[exam.id]) }).eq('id', exam.id).select().single()))));
      say('Saved.');
      onClose();
    } catch (error) {
      setProblem(saveProblem(error));
      onReload(); // some may be saved, and some not
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open} title={`What counts in ${GRADE_CODE_TO_NAME[level]}, ${term}`} onClose={onClose} onSubmit={save}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button onClick={onClose}>Cancel</Button></>}
    >
      {exams.map((exam) => (
        <Field
          key={exam.id} label={`${exam.name}, in %`} type="number" inputMode="numeric"
          value={form[exam.id]} onChange={(event) => setForm({ ...form, [exam.id]: event.target.value })}
        />
      ))}
      <Notice tone={total === 100 ? 'good' : 'warn'}>Together: {total}%.{total === 100 ? '' : total < 100 ? ` ${100 - total}% is missing.` : ` That is ${total - 100}% too much.`}</Notice>
      {problem && <Notice tone="bad">{problem}</Notice>}
    </Dialog>
  );
}

// The same exams for other classes, or for another term.
export function CopyExams({ open, onClose, level, term, exams, of, school, onSaved }) {
  const say = useToast();
  const [to, setTo] = useState(term);
  const [chosen, setChosen] = useState([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const missingIn = (code) => exams.filter((exam) => !of(code, to).some((one) => same(one.name, exam.name)));
  const classes = gradeCodesForSchool(school.schoolType).filter((code) => code !== level || to !== term);
  const free = classes.filter((code) => missingIn(code).length);
  const targets = chosen.filter((code) => free.includes(code));

  const save = async () => {
    if (!targets.length) { setProblem('Choose at least one class.'); return; }
    setBusy(true);
    setProblem('');
    try {
      const rows = targets.flatMap((code) => missingIn(code).map((exam, i) => ({
        school_id: school.id, year: new Date().getFullYear(), status: 'Upcoming', name: exam.name, term: to, level: levelOfClass(code), level_id: code,
        total_marks: exam.total_marks || 100, weight: weightOf(exam), display_order: nextPlace(of(code, to)) + i,
      })));
      onSaved(await get(supabase.from('exams').insert(rows).select()));
      say(`${count(rows.length, 'exam')} added to ${count(targets.length, 'class', 'classes')}.`);
      onClose();
    } catch (error) {
      setProblem(saveProblem(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open} title={`Copy the exams of ${GRADE_CODE_TO_NAME[level]}`} onClose={onClose} onSubmit={save}
      footer={<><Button type="submit" variant="primary" busy={busy}>Copy</Button><Button onClick={onClose}>Cancel</Button></>}
    >
      <p>{inWords(exams.map((exam) => `${exam.name} (${weightOf(exam)}%)`), 6)}. No marks are copied.</p>
      <Field as="select" label="To the term" value={to} onChange={(event) => setTo(event.target.value)}>
        {TERMS.map((one) => <option key={one}>{one}</option>)}
      </Field>
      {free.length > 1 && <div><Button small onClick={() => setChosen(targets.length === free.length ? [] : free)}>{targets.length === free.length ? 'Choose none' : 'Choose every class'}</Button></div>}
      <div className="ui-choices" role="group" aria-label="Classes">
        {classes.map((code) => {
          const there = of(code, to);
          const isFull = !free.includes(code);
          return (
            <Choice
              key={code} type="checkbox" disabled={isFull} checked={targets.includes(code)} label={GRADE_CODE_TO_NAME[code]}
              note={isFull ? 'Has all of them already' : there.length ? `Has ${inWords(there.map((exam) => exam.name))}. That stays, and what is missing is added.` : 'Has no exams yet'}
              onChange={(event) => setChosen(event.target.checked ? [...targets, code] : targets.filter((one) => one !== code))}
            />
          );
        })}
      </div>
      {problem && <Notice tone="bad">{problem}</Notice>}
    </Dialog>
  );
}
