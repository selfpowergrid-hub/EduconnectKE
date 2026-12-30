import { useState } from 'react';
import { ScrollText } from 'lucide-react';
import '../components/finance/finance.css';
import Paper, { Facts } from '../components/common/Paper';
import { ACTIONS, GROUPS, namesFrom, PARTS, readEntry, timeOf } from '../lib/auditLog';
import { dayAfter, dayOf } from '../lib/format';
import { get } from '../lib/saving';
import { supabase } from '../lib/supabase';
import { answerFor, answers, useLoad } from '../lib/useLoad';
import { roleNames } from '../modules/roles';
import { Button, EmptyState, Field, Section, Table, Waiting } from '../ui';

const AT_ONCE = 50;
const ANY = 'any';
const START = { record: 'main', action: ANY, person: ANY, from: '', to: '', page: 1 };
const start = (day) => new Date(`${day}T00:00`).toISOString();

// Finance, Audit log: who changed what, and what was there before. It has hundreds of thousands
// of lines in a large school, so the database looks through them, and sends 50 at a time.
export default function FeeAuditLog({ school }) {
  const [show, setShow] = useState(START);
  const [lists, setLists] = useState(null);
  const [got, setGot] = useState({ rows: [], students: [] });
  const [window, setWindow] = useState({ turn: 0 });
  const { record, action, person, from, to, page } = show;
  const change = (values) => setShow((was) => ({ ...was, page: 1, ...values }));
  const box = (key) => ({ value: show[key], onChange: (event) => change({ [key]: event.target.value }) });

  // The names behind the ids. Without them the log is still of use, so nothing waits for them.
  useLoad(school.id, () => {
    const of = (table, columns) => supabase.from(table).select(columns).eq('school_id', school.id);
    return answers({
      staff: of('staff_cards', 'id, auth_user_id, full_name, app_roles'), suppliers: of('suppliers', 'id, name'), voteheads: of('voteheads', 'id, description'), sponsors: of('fee_sponsors', 'id, name'),
      categories: of('fee_categories', 'id, name'), banks: of('bank_accounts', 'id, name'), accounts: of('gl_accounts', 'id, name'),
    });
  }, setLists);

  const load = useLoad([school.id, ...Object.values(show)].join(' '), async () => {
    let query = supabase.from('fee_audit_logs').select('id, actor_id, action, entity, before, after, created_at').eq('school_id', school.id);
    if (record === 'main') query = query.not('entity', 'in', `(${PARTS.join()})`);
    else if (record !== 'every') query = query.eq('entity', record);
    if (action !== ANY) query = query.eq('action', action);
    if (person !== ANY) query = query.eq('actor_id', person);
    if (from) query = query.gte('created_at', start(from));
    if (to) query = query.lt('created_at', start(dayAfter(to, 1)));
    const first = (page - 1) * AT_ONCE;
    const rows = await get(query.order('created_at', { ascending: false }).order('id').range(first, first + AT_ONCE)); // one more than is shown: are there others?
    const learners = [...new Set(rows.map((row) => (row.after || row.before)?.student_id).filter(Boolean))];
    return { rows, students: await answerFor(learners, (some) => supabase.from('learner_cards').select('id, first_name, last_name').in('id', some)) };
  }, setGot);

  const names = namesFrom({ ...lists, students: got.students });
  const people = (lists?.staff || []).filter((one) => one.auth_user_id).sort((a, b) => a.full_name.localeCompare(b.full_name));
  const who = (id) => {
    const one = people.find((each) => each.auth_user_id === id);
    return one ? one.full_name : id ? (lists?.staff ? 'The account of the school' : 'Someone of the school') : 'The app itself';
  };
  const rolesOf = (id) => roleNames(people.find((one) => one.auth_user_id === id)?.app_roles || []);
  const rows = got.rows.slice(0, AT_ONCE);
  const isAll = show.record === 'main' && action === ANY && person === ANY && !from && !to;
  const { entry } = window;
  const read = entry && readEntry(entry, names);

  return (
    <div className="ui ui-page" data-department="finance">
      <div className="ui-filters-many">
        <div className="ui-filter-long">
          <Field as="select" label="Records" {...box('record')}>
            <option value="main">All records</option>
            <option value="every">All, with every line</option>
            {Object.entries(GROUPS).map(([group, records]) => <optgroup key={group} label={group}>{Object.entries(records).map(([key, one]) => <option key={key} value={key}>{one.many}</option>)}</optgroup>)}
          </Field>
        </div>
        <Field as="select" label="What was done" {...box('action')}><option value={ANY}>Anything</option>{Object.entries(ACTIONS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>
        <Field as="select" label="By" {...box('person')}><option value={ANY}>Anyone</option>{people.map((one) => <option key={one.id} value={one.auth_user_id}>{one.full_name}</option>)}</Field>
        <Field label="From" type="date" max={to || dayOf()} {...box('from')} />
        <Field label="To" type="date" min={from} max={dayOf()} {...box('to')} />
      </div>
      <Section title="Changes" description={record === 'main' ? 'The latest first. The lines of invoices, bills and payslips are left out: choose them under Records.' : 'The latest first.'}>
        {load.status !== 'ready' ? <Waiting label="Loading the log" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The log did not load.</Waiting> : !rows.length ? (
          <EmptyState icon={ScrollText} title={isAll ? 'Nothing was changed yet' : 'Nothing matches'}>{isAll ? 'Every change to a money record comes here by itself.' : 'Choose other records, another person or other days.'}</EmptyState>
        ) : (
          <>
            <Table label="Changes" rows={rows} columns={[
              { key: 'what', label: 'What', render: (row) => { const { title, about } = readEntry(row, names); return <><button type="button" className="ui-link" onClick={() => setWindow((was) => ({ turn: was.turn + 1, entry: row, isOpen: true }))}>{title}</button><span className="ui-small ui-breaks">{about}</span><span className="ui-small ui-phone-only">{who(row.actor_id)}</span></>; } },
              { key: 'who', label: 'Who', isWide: true, render: (row) => <>{who(row.actor_id)}<span className="ui-small">{rolesOf(row.actor_id)}</span></> },
              { key: 'when', label: 'When', align: 'right', render: (row) => { const [day, time] = timeOf(row.created_at).split(', '); return <>{day}<span className="ui-small">{time}</span></>; } },
            ]} />
            {(page > 1 || got.rows.length > AT_ONCE) && (
              <nav className="ui-pages" aria-label="Pages of the list">
                <span>{(page - 1) * AT_ONCE + 1} to {(page - 1) * AT_ONCE + rows.length}</span>
                <span className="ui-actions">
                  <Button small disabled={page === 1} onClick={() => change({ page: page - 1 })}>Previous</Button>
                  <Button small disabled={got.rows.length <= AT_ONCE} onClick={() => change({ page: page + 1 })}>Next</Button>
                </span>
              </nav>
            )}
          </>
        )}
      </Section>
      {entry && (
        <Paper key={window.turn} open={window.isOpen} title={read.title} className="ui-dialog-wide" onClose={() => setWindow((was) => ({ ...was, isOpen: false }))}>
          <Facts facts={[['Record', read.about], ['By', [who(entry.actor_id), rolesOf(entry.actor_id)].filter(Boolean).join(', ')], ['When', timeOf(entry.created_at)]]} />
          {!read.changes.length ? <p>Only something changed that the app keeps for itself.</p> : (
            <Table label="What changed" rows={read.changes} rowKey={(one) => one.key} columns={[
              { key: 'name', label: read.isChange ? 'What changed' : 'What it had' },
              ...(read.isChange ? [{ key: 'from', label: 'Before', render: (one) => <span className="ui-breaks">{one.from}</span> }, { key: 'to', label: 'After', render: (one) => <strong className="ui-breaks">{one.to}</strong> }]
                : [{ key: 'value', label: 'Value', render: (one) => <span className="ui-breaks">{entry.action === 'delete' ? one.from : one.to}</span> }]),
            ]} />
          )}
        </Paper>
      )}
    </div>
  );
}
