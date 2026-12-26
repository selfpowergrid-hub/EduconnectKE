import { useState } from 'react';
import { BedDouble, Pencil, Plus, Split, Trash2 } from 'lucide-react';
import { count } from '../lib/format';
import { get, saveProblem } from '../lib/saving';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { Button, Dialog, EmptyState, Field, IconButton, Notice, Section, Table, useAsk, useToast, Waiting } from '../ui';

// The two lists of this page. holds: the learners who are in one.
const STREAMS = {
  table: 'streams', holds: 'stream_id', one: 'stream', title: 'Streams', icon: Split, usual: 45,
  about: 'They split a class into parts, such as Grade 8 East and Grade 8 West.', example: 'East',
};
const DORMS = {
  table: 'dorms', holds: 'dorm_id', one: 'dorm', title: 'Dorms', icon: BedDouble, usual: 60, gender: true,
  about: 'The boarding houses. A day school leaves this empty.', example: 'Kilimanjaro',
};

// People, Streams and dorms.
export default function Streams({ school }) {
  return (
    <div className="ui ui-page">
      <Rooms kind={STREAMS} school={school} />
      <Rooms kind={DORMS} school={school} />
    </div>
  );
}

function Rooms({ kind, school }) {
  const say = useToast();
  const ask = useAsk();
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState({ turn: 0 }); // row: the one to change, or none for a new one
  const [busy, setBusy] = useState(null);
  const load = useLoad(school.id, () => get(supabase.from(kind.table).select('*').eq('school_id', school.id).order('created_at')), setRows);
  const show = (row) => setOpen((was) => ({ turn: was.turn + 1, isOpen: true, row }));

  const remove = async (row) => {
    setBusy(row.id);
    try {
      const { count: learners, error } = await supabase.from('students').select('id', { count: 'exact', head: true }).eq(kind.holds, row.id);
      if (error) throw error;
      if (kind === STREAMS && learners) {
        say(`${row.name} has ${count(learners, 'learner')}. Move them to another stream first, in Learners.`, 'bad');
        return;
      }
      const sure = await ask({
        title: `Remove ${row.name}?`, action: 'Remove', danger: true,
        body: kind === STREAMS
          ? 'No learner is in it. A teacher who was given only this stream of a class no longer has that class.'
          : learners ? `${count(learners, 'learner')} will have no dorm.` : 'No learner is in it.',
      });
      if (!sure) return;
      await get(supabase.from(kind.table).delete().eq('id', row.id).select('id').single());
      setRows((was) => was.filter((one) => one.id !== row.id));
      say(`${row.name} is removed.`);
    } catch (error) {
      say(saveProblem(error), 'bad');
    } finally {
      setBusy(null);
    }
  };

  const add = <Button icon={Plus} variant={rows.length ? 'secondary' : 'primary'} onClick={() => show(null)}>Add a {kind.one}</Button>;
  const columns = [
    { key: 'name', label: 'Name' },
    ...(kind.gender ? [{ key: 'gender', label: 'For' }] : []),
    { key: 'capacity', label: 'Room for', align: 'right' },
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

  return (
    <Section title={kind.title} description={kind.about} actions={load.status === 'ready' && rows.length > 0 && add}>
      {load.status !== 'ready'
        ? <Waiting label={`Loading the ${kind.one}s`} failed={load.status === 'failed'} onRetry={load.reload}>The {kind.one}s did not load.</Waiting>
        : rows.length ? <Table label={kind.title} columns={columns} rows={rows} /> : <EmptyState icon={kind.icon} title={`No ${kind.one}s yet`} action={add} />}
      {open.turn > 0 && (
        <RoomDialog
          key={open.turn} open={!!open.isOpen} onClose={() => setOpen((was) => ({ ...was, isOpen: false }))}
          {...{ kind, school, rows, row: open.row }}
          onSaved={(saved) => setRows((was) => (open.row ? was.map((one) => (one.id === saved.id ? saved : one)) : [...was, saved]))}
        />
      )}
    </Section>
  );
}

function RoomDialog({ open, onClose, kind, school, rows, row, onSaved }) {
  const say = useToast();
  const [form, setForm] = useState({ name: row?.name || '', capacity: String(row?.capacity ?? kind.usual), gender: row?.gender || 'Mixed' });
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState({}); // name, capacity: beside the box. save: at the end
  const box = (key) => ({ value: form[key], error: wrong[key], onChange: (event) => setForm({ ...form, [key]: event.target.value }) });

  const save = async () => {
    const name = form.name.trim();
    const capacity = Number(form.capacity);
    const found = {};
    if (!name) found.name = 'Give it a name.';
    else if (rows.some((one) => one.id !== row?.id && one.name.trim().toLowerCase() === name.toLowerCase())) found.name = `There is a ${kind.one} called ${name} already.`;
    if (!Number.isInteger(capacity) || capacity < 1) found.capacity = 'Type a number from 1.';
    setWrong(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      const values = { name, capacity, ...(kind.gender && { gender: form.gender }) };
      const saved = await get(row
        ? supabase.from(kind.table).update(values).eq('id', row.id).select().single()
        : supabase.from(kind.table).insert({ school_id: school.id, ...values }).select().single());
      onSaved(saved);
      say(row ? 'Saved.' : `${name} is added.`);
      onClose();
    } catch (error) {
      setWrong({ save: saveProblem(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open} title={row ? `Change ${row.name}` : `Add a ${kind.one}`} onClose={onClose} onSubmit={save}
      footer={<><Button type="submit" variant="primary" busy={busy}>{row ? 'Save' : 'Add'}</Button><Button onClick={onClose}>Cancel</Button></>}
    >
      <Field label="Name" hint={`For example ${kind.example}`} autoComplete="off" {...box('name')} />
      {kind.gender && (
        <Field as="select" label="For" {...box('gender')}>
          {['Boys', 'Girls', 'Mixed'].map((one) => <option key={one}>{one}</option>)}
        </Field>
      )}
      <Field label="Room for how many learners" type="number" min="1" inputMode="numeric" {...box('capacity')} />
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
    </Dialog>
  );
}
