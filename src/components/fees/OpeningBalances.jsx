import { useState } from 'react';
import { FileUp, SearchX, Users } from 'lucide-react';
import { amountOf, saveOpening } from '../../lib/feeWork';
import { count, inWords, kes, money, nameOf } from '../../lib/format';
import { byAdmission } from '../../lib/learners';
import { saveProblem } from '../../lib/saving';
import { classOf, onPage, ORDERS, pageOf } from '../../lib/useFeeList';
import { useUnsaved } from '../../lib/useUnsaved';
import { sum } from '../../modules/finance/amounts';
import { Button, EmptyState, Field, Notice, Section, Table, useToast } from '../../ui';
import Pager from '../common/Pager';
import FeeFilters, { LookEverywhere } from './FeeFilters';
import ImportBalances from './ImportBalances';

const MODES = { add: 'On top of the fees', replace: 'In place of the fees' };

// Finance, Opening balances: what learners owed, or had paid ahead, before the school used this
// app. What is typed stays while someone looks at other classes, and is saved in one go. Only
// what was changed is saved.
export default function OpeningBalances({ school, book, list, mayEdit }) {
  const say = useToast();
  const { facts, fees, year } = book;
  const voteheads = Object.values(facts.voteheads).filter((one) => one.is_active !== false).sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999));
  const [picked, setPicked] = useState(null);
  const inUse = voteheads.find((one) => facts.openingBalances.some((row) => row.votehead_id === one.id));
  const votehead = voteheads.find((one) => one.id === picked) || inUse || voteheads[0];
  const here = new Map(facts.openingBalances.filter((row) => row.votehead_id === votehead?.id).map((row) => [row.student_id, row]));
  const credits = new Map(facts.openingCredits.map((row) => [row.student_id, row]));

  const [chosenMode, setChosenMode] = useState(null);
  const mode = chosenMode || [...here.values()][0]?.mode || 'replace'; // of the ones that are new
  const [typed, setTyped] = useState({}); // learner id -> { text, mode }: only what was touched
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [bringing, setBringing] = useState({ turn: 0 });

  // Before anything is typed: the balance under this votehead, or below 0 what was paid ahead.
  const savedOf = (id) => ({ amount: here.has(id) ? Number(here.get(id).amount) : credits.has(id) ? -Number(credits.get(id).amount) : 0, mode: here.get(id)?.mode });
  const nowOf = (id) => {
    const saved = savedOf(id);
    const text = typed[id]?.text ?? (saved.amount ? String(saved.amount) : '');
    return { text, amount: amountOf(text) || (Number.isNaN(amountOf(text)) ? NaN : 0), mode: typed[id]?.mode || saved.mode || mode };
  };
  const changes = Object.keys(typed).map((id) => ({ learnerId: id, ...nowOf(id) })).filter((one) => {
    const saved = savedOf(one.learnerId);
    return Number.isNaN(one.amount) || one.amount !== saved.amount || (one.amount > 0 && one.mode !== saved.mode);
  });
  const isChanged = changes.length > 0;
  const mayLeave = useUnsaved(isChanged);
  const start = () => { setTyped({}); setProblem(''); };
  const type = (id, text) => { setTyped((was) => ({ ...was, [id]: { ...was[id], text } })); setProblem(''); };
  const guarded = { ...book, setYear: async (next) => { if (await mayLeave()) { start(); setChosenMode(null); book.setYear(next); } } };
  const changeVotehead = async (id) => { if (await mayLeave()) { start(); setChosenMode(null); setPicked(id); } };

  const owing = book.students.map((one) => ({ id: one.id, ...nowOf(one.id) })).filter((one) => one.amount > 0);
  const ahead = book.students.map((one) => nowOf(one.id)).filter((one) => one.amount < 0);
  const others = owing.filter((one) => one.mode !== mode);
  const changeOthers = () => setTyped((was) => ({ ...was, ...Object.fromEntries(others.map(({ id, text }) => [id, { text, mode }])) }));

  const save = async () => {
    const bad = changes.filter((one) => Number.isNaN(one.amount)).map((one) => nameOf(book.learner(one.learnerId)));
    if (bad.length) { setProblem(`Not an amount yet: ${inWords(bad, 4)}. Type a number, such as 4200, or -1500 for what was paid ahead.`); return; }
    setBusy(true);
    setProblem('');
    try {
      await saveOpening({ schoolId: book.schoolId, year, voteheadId: votehead.id, changes, balances: facts.openingBalances, credits: facts.openingCredits });
      await book.refresh(changes.length === 1 ? changes[0].learnerId : undefined);
      start();
      say(`${count(changes.length, 'opening balance is', 'opening balances are')} saved.`);
    } catch (error) {
      setProblem(saveProblem(error)); // what was typed is still there: saving again puts all of it in
    } finally {
      setBusy(false);
    }
  };

  const page = pageOf(list.show.page, list.rows);
  const elsewhereOf = (id) => facts.openingBalances.filter((row) => row.student_id === id && row.votehead_id !== votehead.id);
  if (!votehead) return <EmptyState icon={Users} title="There are no voteheads yet">A balance goes under a votehead, such as Tuition or Arrears. Add them in Fee structure.</EmptyState>;

  return (
    <>
      <FeeFilters {...{ school, list }} book={guarded} orders={ORDERS} />
      <Section title="How they count">
        <div className="ui-filters">
          <Field as="select" label="Under the votehead" value={votehead.id} disabled={busy} onChange={(event) => changeVotehead(event.target.value)}>
            {voteheads.map((one) => <option key={one.id} value={one.id}>{one.code} {one.description}</option>)}
          </Field>
          {mayEdit && (
            <Field as="select" label="New balances count" value={mode} disabled={busy} onChange={(event) => setChosenMode(event.target.value)}>
              {Object.entries(MODES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </Field>
          )}
        </div>
        <p>{mode === 'replace' ? `A learner with a balance owes only that amount for ${year}, and nothing from the fee structure.` : `A learner with a balance owes that amount for ${year}, and the fees of the class too.`} What was paid ahead has a minus, such as -1500.</p>
        {mayEdit && others.length > 0 && (
          <Notice tone="warn">
            {count(others.length, 'balance counts', 'balances count')} {MODES[mode === 'add' ? 'replace' : 'add'].toLowerCase()} now. <button type="button" className="ui-link" disabled={busy} onClick={changeOthers}>{others.length === 1 ? 'Count it' : 'Count all of them'} {MODES[mode].toLowerCase()}</button>
          </Notice>
        )}
      </Section>
      <Section
        title={list.where} actions={mayEdit && <Button icon={FileUp} disabled={busy} onClick={() => setBringing((was) => ({ turn: was.turn + 1, isOpen: true }))}>Import from Excel</Button>}
        description={`In the whole school ${owing.length ? `${count(owing.length, 'learner owes', 'learners owe')} ${kes(sum(owing, (one) => one.amount))}` : 'nobody owes anything'} from before${ahead.length ? `, and ${count(ahead.length, 'learner has', 'learners have')} paid ${kes(-sum(ahead, (one) => one.amount))} ahead` : ''}.`}
      >
        {!list.rows.length ? <EmptyState icon={list.find ? SearchX : Users} title={list.find ? `Nobody here matches “${list.find}”` : 'There are no learners here'} action={<LookEverywhere list={list} />} /> : (
          <>
            <Table label="Opening balances" rows={onPage(page, list.rows)} columns={[
              { key: 'name', label: 'Learner', render: (learner) => <>{nameOf(learner)}<span className="ui-small">{learner.adm_no}, {classOf(learner, book)}</span>{elsewhereOf(learner.id).map((row) => <span key={row.id} className="ui-small">{kes(row.amount)} is under {facts.voteheads[row.votehead_id]?.description || 'another votehead'}</span>)}</> },
              { key: 'billed', label: `Fees of ${year}`, align: 'right', isWide: true, render: (learner) => money(fees.billedFor(learner)) },
              {
                key: 'amount', label: 'From before', align: 'right',
                render: (learner) => {
                  const now = nowOf(learner.id);
                  const note = Number.isNaN(now.amount) ? 'Not an amount' : now.amount < 0 ? 'Paid ahead' : now.amount > 0 ? MODES[now.mode] : '';
                  const isNew = changes.some((one) => one.learnerId === learner.id);
                  return (
                    <span className="fe-before">
                      {mayEdit ? <input className="ui-input" inputMode="decimal" autoComplete="off" aria-label={`Balance of ${nameOf(learner)}`} aria-invalid={Number.isNaN(now.amount) || undefined} placeholder="0" disabled={busy} value={now.text} onChange={(event) => type(learner.id, event.target.value)} /> : <strong>{money(now.amount)}</strong>}
                      {(note || isNew) && <span className={`ui-small${isNew ? ' ui-warn' : ''}`}>{[note, isNew && 'not saved'].filter(Boolean).join(', ')}</span>}
                      {/* The number keys of some phones have no minus. */}
                      {isNew && now.amount !== 0 && !Number.isNaN(now.amount) && <button type="button" className="ui-link ui-small" disabled={busy} onClick={() => type(learner.id, String(-now.amount))}>{now.amount < 0 ? 'No, they owe it' : 'No, paid ahead'}</button>}
                    </span>
                  );
                },
              },
            ]} />
            <Pager page={page} atOnce={50} of={list.rows.length} onPage={(next) => list.change({ page: next })} />
          </>
        )}
      </Section>
      {(isChanged || problem) && (
        <div className="ui-savebar">
          <Button variant="primary" busy={busy} disabled={!isChanged} onClick={save}>Save the balances</Button>
          <Button disabled={busy} onClick={start}>Undo the changes</Button>
          {problem ? <Notice tone="bad">{problem}</Notice> : <span className="ui-warn">{count(changes.length, 'learner')} not saved yet</span>}
        </div>
      )}
      {bringing.turn > 0 && (
        <ImportBalances
          key={bringing.turn} open={!!bringing.isOpen} learners={[...book.students].sort(byAdmission)} listed={list.rows} where={list.where} onClose={() => setBringing((was) => ({ ...was, isOpen: false }))}
          onUse={(found) => { setTyped((was) => ({ ...was, ...Object.fromEntries(found.map(({ learner, amount }) => [learner.id, { ...was[learner.id], text: String(amount) }])) })); setProblem(''); }}
        />
      )}
    </>
  );
}
