import { useState } from 'react';
import { Users } from 'lucide-react';
import { classPlaces, freeSubjects, isMisfit, lessonsOf } from '../lib/allocations';
import { count, inWords } from '../lib/format';
import { get, saveProblem } from '../lib/saving';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { roleNames } from '../modules/roles';
import { Button, EmptyState, Field, Notice, Section, Table, useToast, Waiting } from '../ui';
import TeacherLessons from './TeacherLessons';

// Academics, Teacher allocation: who teaches what, and the teacher of each class.
export default function TeacherAllocations({ school, access, go }) {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState({ turn: 0 }); // teacher: the id of the one to change
  const [showsAll, setShowsAll] = useState(false);
  const from = (table, what = '*') => get(supabase.from(table).select(what).eq('school_id', school.id));
  const load = useLoad(school.id, async () => {
    const [staff, subjects, streams, given, classTeachers, learners] = await Promise.all([
      get(supabase.from('staff_cards').select('*').eq('school_id', school.id).order('full_name')),
      from('subjects'), from('streams'), from('teacher_assignments'), from('class_teachers'), from('learner_cards', 'id, level_id, stream_id'),
    ]);
    return { staff, subjects, streams, given, classTeachers, learners };
  }, setData);

  if (load.status !== 'ready') {
    return <div className="ui"><Waiting label="Loading who teaches what" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>Who teaches what did not load.</Waiting></div>;
  }
  const { staff, given } = data;
  if (!staff.length) {
    return (
      <div className="ui">
        <EmptyState icon={Users} title="Nobody is on the staff list yet" action={access.find('teachers') && <Button variant="primary" onClick={() => go('teachers')}>Open Staff</Button>}>
          Add your teachers there first.
        </EmptyState>
      </div>
    );
  }

  const givenTo = (person) => given.filter((one) => one.teacher_staff_id === person.id);
  const isTeacher = (person) => person.type !== 'Non-Teaching' || givenTo(person).length > 0;
  const others = staff.filter((person) => !isTeacher(person));
  const shown = showsAll ? staff : staff.filter(isTeacher);
  const free = freeSubjects(data, school.schoolType);
  const misfits = given.filter((one) => isMisfit(one, data.subjects));
  const show = (person) => setOpen((was) => ({ turn: was.turn + 1, isOpen: true, id: person.id }));

  const columns = [
    { key: 'full_name', label: 'Name', render: (person) => <>{person.full_name}{person.role && <span className="ui-small">{person.role}</span>}</> },
    {
      key: 'lessons', label: 'Teaches',
      render: (person) => {
        const lessons = lessonsOf(givenTo(person), data);
        if (!lessons.length) return <span className="ui-small">Nothing yet</span>;
        return lessons.map((lesson) => <div key={lesson.key}><strong>{lesson.name}</strong> {lesson.subjects.join(', ')}</div>);
      },
    },
    { key: 'roles', label: 'Sign-in', isWide: true, render: (person) => (person.app_roles?.length ? roleNames(person.app_roles) : <span className="ui-warn">None</span>) },
    { key: 'actions', label: <span className="sr-only">Change</span>, align: 'right', render: (person) => <Button small onClick={() => show(person)}>Change<span className="sr-only"> what {person.full_name} teaches</span></Button> },
  ];
  const chosen = staff.find((person) => person.id === open.id);

  return (
    <div className="ui ui-page" data-department="academics">
      {misfits.length > 0 && (
        <Notice tone="warn">
          {count(misfits.length, 'subject')} of {inWords([...new Set(misfits.map((one) => staff.find((person) => person.id === one.teacher_staff_id)?.full_name).filter(Boolean))])} {misfits.length === 1 ? 'belongs' : 'belong'} to another class than the one it was given for, so no marks can be entered for it. Press Change beside the name, and give the subject again.
        </Notice>
      )}
      <Section
        title="Who teaches what"
        actions={others.length > 0 && <Button variant="quiet" onClick={() => setShowsAll(!showsAll)}>{showsAll ? 'Show only teachers' : `Show the ${count(others.length, 'other')} on the staff`}</Button>}
      >
        <Table label="Who teaches what" columns={columns} rows={shown} />
        {shown.some((person) => !person.app_roles?.length) && (
          <Notice tone="info" action={access.find('access') && <Button small onClick={() => go('access')}>Users and access</Button>}>
            Someone without a sign-in cannot enter marks. {access.find('access') ? 'Give them one in Users and access.' : 'An administrator gives them one, in Settings.'}
          </Notice>
        )}
      </Section>
      {free.length > 0 && (
        <Section title="Subjects without a teacher" description="Nobody but the office can enter their marks.">
          <Table
            label="Subjects without a teacher" rows={free} rowKey={(row) => row.key} most={8}
            columns={[{ key: 'name', label: 'Class', width: '30%' }, { key: 'subjects', label: 'Subjects', render: (row) => row.subjects.join(', ') }]}
          />
        </Section>
      )}
      <ClassTeachers data={data} school={school} onSaved={(classTeachers) => setData((was) => ({ ...was, classTeachers }))} />
      {chosen && (
        <TeacherLessons
          key={open.turn} open={!!open.isOpen} onClose={() => setOpen((was) => ({ ...was, isOpen: false }))}
          teacher={chosen} data={data} school={school} onChange={(work) => setData((was) => ({ ...was, given: work(was.given) }))}
        />
      )}
    </div>
  );
}

// One for each class or stream. Their name is on the report cards.
function ClassTeachers({ data, school, onSaved }) {
  const say = useToast();
  const [busy, setBusy] = useState(null);
  const { staff, classTeachers } = data;
  const places = classPlaces(data, school.schoolType);
  const rowOf = (place) => classTeachers.find((row) => row.level_id === place.level_id && (row.stream_id || null) === place.stream_id);

  const choose = async (place, staffId) => {
    setBusy(place.key);
    try {
      const row = rowOf(place);
      const query = supabase.from('class_teachers');
      if (!staffId) {
        await get(query.delete().eq('id', row.id).select('id').single());
        onSaved(classTeachers.filter((one) => one !== row));
      } else {
        const saved = await get((row
          ? query.update({ staff_id: staffId }).eq('id', row.id)
          : query.insert({ school_id: school.id, level_id: place.level_id, stream_id: place.stream_id, staff_id: staffId })).select().single());
        onSaved([...classTeachers.filter((one) => one !== row), saved]);
      }
      say(staffId ? `${staff.find((person) => person.id === staffId).full_name} is the class teacher of ${place.name}.` : `${place.name} has no class teacher now.`);
    } catch (error) {
      say(saveProblem(error), 'bad');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section title="Class teachers" description="Their name is on the report cards of the class, and they see all its marks. A choice is saved at once.">
      <div className="ui-form">
        {places.map((place) => (
          <Field key={place.key} as="select" label={place.name} value={rowOf(place)?.staff_id || ''} disabled={busy === place.key} onChange={(event) => choose(place, event.target.value)}>
            <option value="">Nobody</option>
            {staff.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
          </Field>
        ))}
      </div>
    </Section>
  );
}
