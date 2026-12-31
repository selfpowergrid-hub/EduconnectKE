import { useMemo, useState } from 'react';
import { BriefcaseBusiness, Pencil, Plus, Printer, SearchX } from 'lucide-react';
import { STAFF_ROLES } from '../data/schoolDefaults';
import { count } from '../lib/format';
import { printStaff } from '../lib/printPeople';
import { get, saveProblem } from '../lib/saving';
import { supabase } from '../lib/supabase';
import { answer, useLoad } from '../lib/useLoad';
import { useUnsaved } from '../lib/useUnsaved';
import { PageLink } from '../shell/Menus';
import { Badge, Button, Dialog, EmptyState, Field, IconButton, Notice, Section, Table, useToast, Waiting } from '../ui';

// People, Staff: everyone who works at the school.

const EVERY = 'All';
const NO_SUBJECT = 'General';
const subjectsOf = (one) => (one.subjects || []).join(', ');
const roleOf = (one) => one.role || (one.type === 'Teaching' ? 'Teacher' : 'Staff');
const ORDERS = { name: (one) => one.full_name, role: roleOf, subject: (one) => subjectsOf(one) || '\uffff' }; // those without one come last
const sorted = (rows, by) => [...rows].sort((a, b) => (ORDERS[by](a) || '').localeCompare(ORDERS[by](b) || '') || (a.full_name || '').localeCompare(b.full_name || ''));

export default function Staff({ school, access }) {
  const mayEdit = access.can('people.setup');
  const accessPage = access.find('access');
  const [staff, setStaff] = useState([]);
  const [show, setShow] = useState({ type: EVERY, find: '', sort: 'name' });
  const [form, setForm] = useState({ turn: 0 }); // person: the one to change, or none for a new one
  const load = useLoad(school.id, () => answer(supabase.from('staff').select('*').eq('school_id', school.id)), (rows) => setStaff(rows || []));
  const open = (person) => setForm((was) => ({ turn: was.turn + 1, isOpen: true, person }));
  const box = (key) => ({ value: show[key], onChange: (event) => setShow({ ...show, [key]: event.target.value }) });

  const rows = useMemo(() => {
    const words = show.find.toLowerCase().split(/\s+/).filter(Boolean);
    const isFound = (one) => { const all = [one.full_name, roleOf(one), subjectsOf(one), one.tsc_no, one.phone, one.email].join(' ').toLowerCase(); return words.every((word) => all.includes(word)); };
    return sorted(staff.filter((one) => (show.type === EVERY || one.type === show.type) && isFound(one)), show.sort);
  }, [staff, show]);

  const print = () => {
    if (show.sort !== 'subject') return printStaff({ school, title: `${show.type} Staff Report`, groups: [{ staff: rows }] });
    const groups = new Map();
    rows.forEach((one) => { const name = subjectsOf(one) || NO_SUBJECT; groups.set(name, [...(groups.get(name) || []), one]); });
    return printStaff({ school, title: 'Staff Report (By Department)', groups: [...groups].map(([name, all]) => ({ name, staff: all })) });
  };

  const add = mayEdit && <Button icon={Plus} variant="primary" onClick={() => open(null)}>Add a person</Button>;
  const columns = [
    { key: 'name', label: 'Name', render: (one) => <>{one.full_name}<span className="ui-small">{roleOf(one)}</span></> },
    { key: 'subject', label: 'Subject or department', isWide: true, render: (one) => subjectsOf(one) || '–' },
    { key: 'tsc', label: 'TSC or ID number', isWide: true, render: (one) => one.tsc_no || '–' },
    {
      key: 'reach', label: 'Phone and email',
      render: (one) => (
        <>
          {one.phone ? <a className="ui-nowrap" href={`tel:${one.phone.replace(/[^\d+]/g, '')}`}>{one.phone}</a> : <span className="ui-warn">No phone</span>}
          {one.email && <span className="ui-small ui-breaks">{one.email}</span>}
        </>
      ),
    },
    ...(mayEdit ? [
      { key: 'signin', label: 'Signs in', isWide: true, render: (one) => (one.auth_user_id ? <Badge tone="good">Yes</Badge> : '–') },
      {
        key: 'change', label: <span className="sr-only">Change</span>, align: 'right',
        render: (one) => <span className="ui-row-actions"><IconButton icon={Pencil} label={`Change ${one.full_name}`} onClick={() => open(one)} /></span>,
      },
    ] : []),
  ];

  const kinds = ['Teaching', 'Non-Teaching'].map((type) => staff.filter((one) => one.type === type).length);
  return (
    <div className="ui ui-page" data-department="people">
      <div className="ui-filters-many">
        <div className="ui-filter-long"><Field label="Find" type="search" placeholder="Name, role, subject or phone" {...box('find')} /></div>
        <Field as="select" label="Who" {...box('type')}>
          <option value={EVERY}>Everyone</option>
          <option value="Teaching">Teaching</option>
          <option value="Non-Teaching">Not teaching</option>
        </Field>
        <Field as="select" label="In order of" {...box('sort')}>
          <option value="name">Name</option>
          <option value="role">Role</option>
          <option value="subject">Subject or department</option>
        </Field>
      </div>
      {load.status !== 'ready' ? <Waiting label="Loading the staff" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The staff did not load.</Waiting>
        : !staff.length ? <EmptyState icon={BriefcaseBusiness} title="No staff yet" action={add}>{mayEdit && 'A person must be here before they can get a sign-in.'}</EmptyState>
        : (
          <Section
            title={{ Teaching: 'Teaching staff', 'Non-Teaching': 'Staff who do not teach' }[show.type] || 'Staff'}
            description={<>{count(staff.length, 'person', 'people')}, {kinds[0]} teaching and {kinds[1]} not.{accessPage && <> Who may sign in, and what they may do, is set in <PageLink page={accessPage}>Users and access</PageLink>.</>}</>}
            actions={<>{rows.length > 0 && <Button icon={Printer} onClick={print}>Print</Button>}{add}</>}
          >
            {rows.length ? <Table label="Staff" columns={columns} rows={rows} most={100} /> : <EmptyState icon={SearchX} title={show.find.trim() ? `Nobody here matches “${show.find.trim()}”` : 'Nobody here'} />}
          </Section>
        )}
      {form.turn > 0 && (
        <StaffForm
          key={form.turn} open={!!form.isOpen} onClose={() => setForm((was) => ({ ...was, isOpen: false }))} person={form.person} {...{ school, staff }}
          onSaved={(saved) => setStaff((was) => (was.some((one) => one.id === saved.id) ? was.map((one) => (one.id === saved.id ? saved : one)) : [...was, saved]))}
        />
      )}
    </div>
  );
}

const lastDigits = (phone) => (phone || '').replace(/\D/g, '').slice(-9); // 0712... and +254712... are the same number

function StaffForm({ open, onClose, person, school, staff, onSaved }) {
  const say = useToast();
  const [first] = useState(() => ({
    id: person?.id || crypto.randomUUID(), // made here, so that saving again after a dropped line does not add them twice
    form: {
      full_name: person?.full_name || '', type: person?.type || 'Teaching', role: person ? person.role || '' : 'Subject Teacher', tsc_no: person?.tsc_no || '',
      subjects: person ? subjectsOf(person) : '', phone: person?.phone || '', email: person?.email || '',
    },
  }));
  const [form, setForm] = useState(first.form);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState({});
  const mayLeave = useUnsaved(open && JSON.stringify(form) !== JSON.stringify(first.form));
  const close = async () => { if (!busy && await mayLeave()) onClose(); };
  const box = (key) => ({ value: form[key], error: wrong[key], autoComplete: 'off', onChange: (event) => setForm({ ...form, [key]: event.target.value }) });

  const digits = lastDigits(form.phone);
  const twin = digits.length === 9 && staff.find((one) => one.id !== first.id && lastDigits(one.phone) === digits);
  const signsIn = !!person?.auth_user_id;

  const save = async () => {
    if (!form.full_name.trim()) { setWrong({ full_name: 'Type the full name.' }); return; }
    setWrong({});
    setBusy(true);
    try {
      const values = {
        full_name: form.full_name.trim(), type: form.type, role: form.role, tsc_no: form.tsc_no.trim(),
        subjects: form.subjects.split(',').map((one) => one.trim()).filter(Boolean), phone: form.phone.trim(), email: form.email.trim(),
      };
      const table = supabase.from('staff');
      onSaved(await get((person ? table.update(values).eq('id', first.id) : table.upsert({ id: first.id, school_id: school.id, status: 'Active', ...values })).select().single()));
      say(person ? `${values.full_name} is saved.` : `${values.full_name} is added.`);
      onClose();
    } catch (error) {
      setWrong({ save: saveProblem(error) });
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open} className="ui-dialog-wide" title={person ? person.full_name : 'Add a person'} onClose={close} onSubmit={save}
      footer={<><Button type="submit" variant="primary" busy={busy}>{person ? 'Save' : 'Add'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <div className="ui-form-wide"><Field label="Full name" {...box('full_name')} /></div>
        <Field as="select" label="Kind of work" {...box('type')}>
          <option value="Teaching">Teaching</option>
          <option value="Non-Teaching">Not teaching</option>
        </Field>
        <Field as="select" label="Role" {...box('role')}>
          {!STAFF_ROLES.includes(first.form.role) && <option value={first.form.role}>{first.form.role || 'Not filled in'}</option>}
          {STAFF_ROLES.map((role) => <option key={role}>{role}</option>)}
        </Field>
        <Field label="Subject or department" hint="Several with a comma between them." {...box('subjects')} />
        <Field label="TSC or ID number" {...box('tsc_no')} />
        <Field label="Phone" type="tel" hint={signsIn ? 'They sign in with this number.' : undefined} {...box('phone')} />
        <Field label="Email" type="email" hint={signsIn ? 'To sign in they keep the address from Users and access.' : undefined} {...box('email')} />
      </div>
      {twin && <Notice tone="warn">{twin.full_name} has this phone number too. Correct it if that is a mistake.</Notice>}
      {!person && <p className="ui-lead">This does not let them sign in yet. An administrator does that in Users and access, under Settings.</p>}
    </Dialog>
  );
}
