import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { FileUp, Pencil, Plus, Printer, SearchX, Users } from 'lucide-react';
import ClassSelect from '../components/common/ClassSelect';
import Face from '../components/students/Face';
import ImportLearners from '../components/students/ImportLearners';
import LearnerForm from '../components/students/LearnerForm';
import { isBoarder } from '../lib/feeBalance';
import { className, count, genderOf, nameOf } from '../lib/format';
import { byAdmission, byLearnerName, isFoundBy } from '../lib/learners';
import { getPlanLimits } from '../lib/planConfig';
import { printLearners } from '../lib/printPeople';
import { firstClassFor, gradeCodesForSchool, levelNamesForSchool, levelOfClass } from '../lib/schoolLevels';
import { supabase } from '../lib/supabase';
import { answers, useLoad } from '../lib/useLoad';
import { useWanted } from '../lib/useWanted';
import { addressOf } from '../modules';
import { PageLink } from '../shell/Menus';
import { Badge, Button, EmptyState, Field, IconButton, Notice, Section, Table, Waiting } from '../ui';

// People, Learners: the register. Teachers see their own classes and change nothing.

const EVERY = 'all';
const LEVEL = 'level '; // in front of the name of a level, in the list of classes
const AT_ONCE = 50; // learners on one page
const START = { stream: EVERY, boarding: EVERY, find: '', sort: 'adm', page: 1 };

export default function Students({ school, currentPlan, access, onNavigateTo }) {
  const mayEdit = access.can('people.edit');
  const order = useMemo(() => gradeCodesForSchool(school.schoolType), [school.schoolType]);
  const levels = levelNamesForSchool(school.schoolType);
  const [got, setGot] = useState({ learners: [], streams: [], dorms: [], logo: null });
  const { learners, streams, dorms } = got;
  const table = (name) => supabase.from(name).select('*').eq('school_id', school.id);
  const load = useLoad(school.id, () => answers({
    learners: supabase.from('students').select('*, streams(name)').eq('school_id', school.id), streams: table('streams').order('name'), dorms: table('dorms').order('name'),
    info: supabase.from('school_information').select('logo_url').eq('school_id', school.id).maybeSingle(),
  }), (rows) => setGot({ learners: rows.learners || [], streams: rows.streams || [], dorms: rows.dorms || [], logo: rows.info?.logo_url }));

  // classes: every class, one level or one class.
  const [show, setShow] = useState(() => ({ ...START, classes: firstClassFor(school.schoolType, access.classes) }));
  const [notListed, setNotListed] = useState(false); // the learner that the address asks for
  const change = (values) => { setShow((was) => ({ ...was, page: 1, ...values })); setNotListed(false); };
  const [form, setForm] = useState({ turn: 0 }); // learner: the one to change, or none for a new one. from: the page it was opened from
  const [bringing, setBringing] = useState({ turn: 0 });
  const edit = (learner, from) => setForm((was) => ({ turn: was.turn + 1, isOpen: true, learner, from }));

  // What the address asks for: one learner, one learner to change, or the list as it was when
  // someone went on from it to the page of a learner.
  const { key: visit } = useLocation();
  const navigate = useNavigate();
  const [wanted, opened] = useWanted('learner', 'edit', 'class', 'level');
  if (wanted && load.status === 'ready') {
    const id = wanted.learner || wanted.edit;
    const learner = id && learners.find((one) => one.id === id);
    opened();
    setNotListed(!!id && !learner);
    if (learner) {
      setShow({ ...START, classes: order.includes(learner.level_id) ? learner.level_id : EVERY, find: learner.adm_no || nameOf(learner) });
      if (wanted.edit && mayEdit) edit(learner, learner.id);
    } else if (!id) {
      const classes = order.includes(wanted.class) ? wanted.class : levels.includes(wanted.level) ? LEVEL + wanted.level : EVERY;
      setShow({ classes, stream: wanted.stream || EVERY, boarding: wanted.boarding || EVERY, find: wanted.find || '', sort: wanted.sort === 'name' ? 'name' : 'adm', page: Number(wanted.at) || 1 });
    }
  }

  const isClass = order.includes(show.classes);
  // A stream belongs to a class when one of its learners is in it.
  const streamsHere = streams.filter((one) => learners.some((learner) => learner.stream_id === one.id && (!isClass || learner.level_id === show.classes)));
  const stream = streamsHere.find((one) => one.id === show.stream);
  const isHere = (code) => show.classes === EVERY || code === show.classes || (show.classes.startsWith(LEVEL) && levelOfClass(code) === show.classes.slice(LEVEL.length));
  const isFound = isFoundBy(show.find);
  const rows = learners.filter((one) => isHere(one.level_id) && (!stream || one.stream_id === stream.id) && (show.boarding === EVERY || isBoarder(one) === (show.boarding === 'boarder')) && isFound(one))
    .sort(show.sort === 'name' ? byLearnerName : byAdmission);
  const elsewhere = !rows.length && show.find.trim() ? learners.filter(isFound).length : 0;
  const pages = Math.max(1, Math.ceil(rows.length / AT_ONCE));
  const page = Math.min(show.page, pages);
  const from = (page - 1) * AT_ONCE;

  const where = show.classes === EVERY ? 'Every class' : isClass ? className(show.classes, stream?.name) : show.classes.slice(LEVEL.length);
  const boards = { boarder: 'boarders', day: 'day learners' }[show.boarding];
  const scope = [show.classes === EVERY ? 'All Grades' : where, !isClass && stream?.name, boards && boards[0].toUpperCase() + boards.slice(1), show.find.trim() && `"${show.find.trim()}"`].filter(Boolean).join(' · ');
  const number = (gender) => rows.filter((one) => genderOf(one) === gender).length;
  const about = [
    rows.length > 0 && `${count(rows.length, 'learner')}${boards ? `, only ${boards}` : ''}: ${count(number('F'), 'girl')} and ${count(number('M'), 'boy')}`,
    rows.length > number('F') + number('M') && `${rows.length - number('F') - number('M')} without a gender on record`,
  ].filter(Boolean).join(', ');

  // The address that shows this list again.
  const thisList = addressOf(access.find('students'), {
    level: isClass ? null : show.classes === EVERY ? EVERY : show.classes.slice(LEVEL.length), class: isClass ? show.classes : null,
    stream: stream?.id, boarding: boards && show.boarding, find: show.find || null, sort: show.sort, at: page > 1 ? page : null,
  });

  const put = (row) => setGot((was) => ({ ...was, learners: was.learners.some((one) => one.id === row.id) ? was.learners.map((one) => (one.id === row.id ? row : one)) : [...was.learners, row] }));
  const closeForm = () => {
    setForm((was) => ({ ...was, isOpen: false, from: null }));
    if (!form.from) return;
    if (visit === 'default') onNavigateTo('learner', { learner: form.from }); // opened in a new tab
    else navigate(-1);
  };
  const removed = (learner) => {
    setGot((was) => ({ ...was, learners: was.learners.filter((one) => one.id !== learner.id) }));
    setForm((was) => ({ ...was, isOpen: false, from: null }));
    change({ find: '' });
  };

  const isReady = load.status === 'ready';
  const most = getPlanLimits(currentPlan || 'starter').maxStudents;
  const isFull = learners.length >= most;
  const add = mayEdit && (
    <>
      <Button icon={FileUp} disabled={isFull} onClick={() => setBringing((was) => ({ turn: was.turn + 1, isOpen: true }))}>Import from Excel</Button>
      <Button icon={Plus} variant="primary" disabled={isFull} onClick={() => edit(null)}>Admit a learner</Button>
    </>
  );

  const learnerPage = access.find('learner');
  const columns = [
    {
      key: 'name', label: 'Learner',
      render: (one) => (
        <span className="ln-who">
          <Face learner={one} name={nameOf(one)} />
          <span>
            <PageLink page={learnerPage} open={{ learner: one.id }} state={{ list: thisList }} onClick={() => navigate(thisList, { replace: true })}>{nameOf(one)}</PageLink>
            <span className="ui-small">{one.adm_no}</span>
          </span>
        </span>
      ),
    },
    { key: 'class', label: 'Class', render: (one) => className(one.level_id, one.streams?.name) },
    { key: 'boarding', label: 'Boarding', isWide: true, render: (one) => (isBoarder(one) ? 'Boarder' : 'Day') },
    ...(rows.some((one) => one.status && one.status !== 'Active') ? [{ key: 'status', label: 'Status', isWide: true, render: (one) => one.status !== 'Active' && <Badge>{one.status}</Badge> }] : []),
    ...(mayEdit ? [{
      key: 'change', label: <span className="sr-only">Change</span>, align: 'right',
      render: (one) => <span className="ui-row-actions"><IconButton icon={Pencil} label={`Change ${nameOf(one)}`} onClick={() => edit(one)} /></span>,
    }] : []),
  ];

  return (
    <div className="ui ui-page" data-department="people">
      <div className="ui-filters-many">
        <div className="ui-filter-long"><Field label="Find" type="search" placeholder="Name or admission number" value={show.find} onChange={(event) => change({ find: event.target.value })} /></div>
        <ClassSelect schoolType={school.schoolType} label="Classes" value={show.classes} onChange={(event) => change({ classes: event.target.value, stream: EVERY })}>
          <option value={EVERY}>Every class</option>
          {levels.length > 1 && levels.map((one) => <option key={one} value={LEVEL + one}>All of {one}</option>)}
        </ClassSelect>
        {streamsHere.length > 0 && (
          <Field as="select" label="Stream" value={stream?.id || EVERY} onChange={(event) => change({ stream: event.target.value })}>
            <option value={EVERY}>All streams</option>
            {streamsHere.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </Field>
        )}
        {learners.some(isBoarder) && (
          <Field as="select" label="Boarding" value={show.boarding} onChange={(event) => change({ boarding: event.target.value })}>
            <option value={EVERY}>Everyone</option>
            <option value="boarder">Boarders</option>
            <option value="day">Day learners</option>
          </Field>
        )}
        <Field as="select" label="In order of" value={show.sort} onChange={(event) => change({ sort: event.target.value })}>
          <option value="adm">Adm number</option>
          <option value="name">Name</option>
        </Field>
      </div>

      {notListed && <Notice tone="warn">That learner is not on the register, or you may not see them.</Notice>}
      {isReady && mayEdit && isFull && <Notice tone="warn">Your plan is for {count(most, 'learner')}, and there are {learners.length} on the register. Choose a larger plan to add more.</Notice>}

      {!isReady ? <Waiting label="Loading the learners" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The learners did not load.</Waiting>
        : !learners.length ? (
          <EmptyState icon={Users} title={mayEdit || access.can('people.see') ? 'No learners yet' : 'No learners in your classes yet'} action={add && <div className="ui-actions">{add}</div>}>
            {mayEdit && 'Bring in the list that you have in Excel, or admit them one by one.'}
          </EmptyState>
        ) : (
          <Section
            title={where} description={about}
            actions={<>{rows.length > 0 && <Button icon={Printer} onClick={() => printLearners({ school, logo: got.logo, scope, learners: rows })}>Print</Button>}{add}</>}
          >
            {!rows.length ? (
              <EmptyState
                icon={show.find.trim() ? SearchX : Users} title={show.find.trim() ? `Nobody here matches “${show.find.trim()}”` : boards ? `There are no ${boards} here` : 'There are no learners here'}
                action={elsewhere > 0 && <Button onClick={() => change({ classes: EVERY, stream: EVERY, boarding: EVERY })}>Look in the whole school ({elsewhere})</Button>}
              >
                {elsewhere > 0 && 'Only the classes chosen above are searched.'}
              </EmptyState>
            ) : (
              <>
                <Table label="Learners" columns={columns} rows={rows.slice(from, from + AT_ONCE)} />
                {pages > 1 && (
                  <nav className="ln-pages" aria-label="Pages of the list">
                    <span>{from + 1} to {Math.min(from + AT_ONCE, rows.length)} of {rows.length.toLocaleString('en-KE')}</span>
                    <span className="ui-actions">
                      <Button small disabled={page === 1} onClick={() => change({ page: page - 1 })}>Previous</Button>
                      <Button small disabled={page === pages} onClick={() => change({ page: page + 1 })}>Next</Button>
                    </span>
                  </nav>
                )}
              </>
            )}
          </Section>
        )}

      {form.turn > 0 && (
        <LearnerForm
          key={form.turn} open={!!form.isOpen} onClose={closeForm} learner={form.learner} {...{ school, streams, dorms }} mayRemove={access.can('people.setup')}
          start={{ level: isClass ? show.classes : '', stream: stream?.id }} others={learners} onKept={put} onRemoved={removed}
        />
      )}
      {bringing.turn > 0 && (
        <ImportLearners key={`import ${bringing.turn}`} open={!!bringing.isOpen} onClose={() => setBringing((was) => ({ ...was, isOpen: false }))} {...{ school, streams, dorms, learners }} room={Math.max(0, most - learners.length)} onAdded={load.reload} />
      )}
    </div>
  );
}
