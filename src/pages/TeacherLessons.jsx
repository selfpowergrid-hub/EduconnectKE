import { useState } from 'react';
import { X } from 'lucide-react';
import ClassSelect from '../components/common/ClassSelect';
import { isMisfit, streamsOf } from '../lib/allocations';
import { className, count, inWords, subjectName } from '../lib/format';
import { get, saveProblem } from '../lib/saving';
import { byClass, firstClassFor } from '../lib/schoolLevels';
import { supabase } from '../lib/supabase';
import { Button, Choice, Drawer, Field, IconButton, Notice, Section, useToast } from '../ui';

// What one teacher teaches. Each change is saved at once.
//   onChange(work)   work gets the list of what was given, and returns the new one
export default function TeacherLessons({ open, onClose, teacher, data, school, onChange }) {
  const say = useToast();
  const { subjects, streams, staff, given } = data;
  const own = given.filter((one) => one.teacher_staff_id === teacher.id);
  const [level, setLevel] = useState(() => firstClassFor(school.schoolType, own));
  const [stream, setStream] = useState('');
  const [chosen, setChosen] = useState([]);
  const [busy, setBusy] = useState(null);
  const [problem, setProblem] = useState('');

  const nameOf = (one) => subjectName(subjects.find((row) => row.id === one.subject_id)?.name || '?');
  const placeOf = (one) => className(one.level_id, one.stream_id ? streams.find((row) => row.id === one.stream_id)?.name : null);
  const mine = own.map((one) => ({ ...one, name: nameOf(one), place: placeOf(one) })).sort((a, b) => byClass(a, b) || a.place.localeCompare(b.place) || a.name.localeCompare(b.name));
  // Whoever has the subject for the whole class has it for every stream.
  const covers = (one, subject) => one.subject_id === subject.id && one.level_id === level && (!one.stream_id || !stream || one.stream_id === stream);
  const isMine = (subject) => own.some((one) => one.subject_id === subject.id && one.level_id === level && (!one.stream_id || one.stream_id === stream));
  const othersWith = (subject) => [...new Set(given.filter((one) => one.teacher_staff_id !== teacher.id && covers(one, subject)).map((one) => staff.find((person) => person.id === one.teacher_staff_id)?.full_name).filter(Boolean))];
  const toChoose = subjects.filter((row) => row.level_category === level).sort((a, b) => a.name.localeCompare(b.name));
  const start = () => { setChosen([]); setProblem(''); };

  const doing = async (id, work) => {
    setBusy(id);
    setProblem('');
    try {
      await work();
    } catch (error) {
      setProblem(saveProblem(error, { same: 'It was given already. Close this window and open it again.' }));
    } finally {
      setBusy(null);
    }
  };
  const add = () => {
    if (!chosen.length) { setProblem('Choose at least one subject.'); return; }
    doing('add', async () => {
      const added = await get(supabase.from('teacher_assignments').insert(chosen.map((subject_id) => ({
        school_id: school.id, teacher_staff_id: teacher.id, subject_id, level_id: level, stream_id: stream || null,
      }))).select());
      onChange((was) => [...was, ...added]);
      setChosen([]);
      say(`${count(added.length, 'subject')} given to ${teacher.full_name}.`);
    });
  };
  const remove = (one) => doing(one.id, async () => {
    await get(supabase.from('teacher_assignments').delete().eq('id', one.id).select('id').single());
    onChange((was) => was.filter((row) => row.id !== one.id));
  });

  return (
    <Drawer open={open} title={teacher.full_name} onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <Section level={3} title="Teaches">
        {!mine.length && <p className="ui-lead">Nothing yet. Choose a class below, and then the subjects.</p>}
        {mine.length > 0 && (
          <ul className="ui-lines">
            {mine.map((one) => (
              <li key={one.id}>
                <span>
                  <strong>{one.name}</strong><span className="ui-small">{one.place}</span>
                  {isMisfit(one, subjects) && <span className="ui-small ui-warn">This is the subject of {className(subjects.find((row) => row.id === one.subject_id).level_category)}. Remove it, and give the one of {className(one.level_id)}.</span>}
                </span>
                <IconButton icon={X} label={`Remove ${one.name}, ${one.place}`} disabled={busy === one.id} onClick={() => remove(one)} />
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section level={3} title="Give more">
        <ClassSelect schoolType={school.schoolType} value={level} onChange={(event) => { setLevel(event.target.value); setStream(''); start(); }} />
        {streams.length > 0 && (
          <Field as="select" label="Stream" value={stream} onChange={(event) => { setStream(event.target.value); start(); }}>
            <option value="">The whole class</option>
            {streamsOf(level, data).map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </Field>
        )}
        {toChoose.length ? (
          <div className="ui-choices" role="group" aria-label={`Subjects of ${className(level)}`}>
            {toChoose.map((subject) => {
              const has = isMine(subject);
              const others = othersWith(subject);
              return (
                <Choice
                  key={subject.id} type="checkbox" label={subjectName(subject.name)} disabled={has} checked={has || chosen.includes(subject.id)}
                  note={has ? 'Has it already' : others.length ? `${inWords(others)} ${others.length === 1 ? 'has' : 'have'} it` : 'Nobody has it yet'}
                  onChange={(event) => { setProblem(''); setChosen(event.target.checked ? [...chosen, subject.id] : chosen.filter((id) => id !== subject.id)); }}
                />
              );
            })}
          </div>
        ) : <Notice tone="info">{className(level)} has no subjects yet. Add them in Subjects first.</Notice>}
        {problem && <Notice tone="bad">{problem}</Notice>}
        {toChoose.length > 0 && <div><Button busy={busy === 'add'} onClick={add}>{chosen.length ? `Give ${count(chosen.length, 'subject')}` : 'Give the subjects'}</Button></div>}
      </Section>
    </Drawer>
  );
}
