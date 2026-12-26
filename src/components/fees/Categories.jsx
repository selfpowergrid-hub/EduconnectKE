import { useState } from 'react';
import { Pencil, SearchX, Users } from 'lucide-react';
import { isBoarder } from '../../lib/feeBalance';
import { categoryOf, saveCategory, termsInWords, termsOfCategory } from '../../lib/feeWork';
import { count, money, nameOf } from '../../lib/format';
import { saveProblem } from '../../lib/saving';
import { classOf, EVERY, onPage, ORDERS, pageOf } from '../../lib/useFeeList';
import { Button, Choice, Dialog, EmptyState, Field, IconButton, Notice, Section, Table, useToast } from '../../ui';
import Pager from '../common/Pager';
import FeeFilters, { LookEverywhere } from './FeeFilters';

const NORMAL = 'normal';

// Finance, Fee categories: who pays the ordinary fees of their class, and who another fee
// structure.
export default function Categories({ school, book, list, mayEdit }) {
  const { facts, fees, year } = book;
  const special = facts.categories.filter((one) => one.kind === 'special').sort((a, b) => a.name.localeCompare(b.name));
  const [only, setOnly] = useState(EVERY);
  const [doing, setDoing] = useState({ turn: 0 }); // learners: who gets another category
  const start = (learners) => setDoing((was) => ({ turn: was.turn + 1, isOpen: true, learners }));
  const all = list.rows.map((learner) => ({ id: learner.id, learner, category: categoryOf(learner, facts, isBoarder(learner)) }));
  const rows = all.filter(({ category }) => only === EVERY || (category.id || NORMAL) === only);
  const page = pageOf(list.show.page, rows);

  return (
    <>
      <FeeFilters {...{ school, book, list }} orders={ORDERS}>
        {special.length > 0 && (
          <Field as="select" label="Who pay" value={only} onChange={(event) => { setOnly(event.target.value); list.change({}); }}>
            <option value={EVERY}>Any fees</option>
            <option value={NORMAL}>The ordinary fees</option>
            {special.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </Field>
        )}
      </FeeFilters>
      {!special.length && <Notice>There are no special categories yet. Make one in Fee structure and give it its prices, then choose here who pays them.</Notice>}
      <Section
        title={list.where} description={rows.length > 0 && `${count(rows.length, 'learner')}, ${rows.filter((row) => row.category.id).length} of them in a special category in ${year}.`}
        actions={mayEdit && special.length > 0 && rows.length > 1 && <Button onClick={() => start(rows.map((row) => row.learner))}>Change all {rows.length}</Button>}
      >
        {!rows.length ? <EmptyState icon={list.find ? SearchX : Users} title={list.find ? `Nobody here matches “${list.find}”` : 'Nobody here'} action={<LookEverywhere list={list} />} /> : (
          <>
            <Table label="Fee categories" rows={onPage(page, rows)} columns={[
              { key: 'name', label: 'Learner', render: ({ learner }) => <>{nameOf(learner)}<span className="ui-small">{learner.adm_no}, {classOf(learner, book)}</span></> },
              { key: 'category', label: 'Pays as', render: ({ category }) => (category.id ? <><strong>{category.name}</strong>{category.terms && <span className="ui-small">For {termsInWords(category.terms)}</span>}</> : category.name) },
              { key: 'billed', label: `Fees of ${year}`, align: 'right', isWide: true, render: ({ learner }) => money(fees.billedFor(learner)) },
              ...(mayEdit && special.length > 0 ? [{ key: 'change', label: <span className="sr-only">Change</span>, align: 'right', render: ({ learner }) => <span className="ui-row-actions"><IconButton icon={Pencil} label={`Change the category of ${nameOf(learner)}`} onClick={() => start([learner])} /></span> }] : []),
            ]} />
            <Pager page={page} atOnce={50} of={rows.length} onPage={(next) => list.change({ page: next })} />
          </>
        )}
      </Section>
      {doing.turn > 0 && <CategoryWindow key={doing.turn} open={!!doing.isOpen} learners={doing.learners} where={[list.where, list.find && `“${list.find}”`].filter(Boolean).join(', ')} {...{ book, special }} onClose={() => setDoing((was) => ({ ...was, isOpen: false }))} />}
    </>
  );
}

function CategoryWindow({ open, learners, where, book, special, onClose }) {
  const say = useToast();
  const { facts, year } = book;
  const one = learners.length === 1 ? learners[0] : null;
  const [choice, setChoice] = useState(() => (one ? categoryOf(one, facts, false).id || NORMAL : ''));
  const [wrong, setWrong] = useState('');
  const [busy, setBusy] = useState(false);
  const who = one ? nameOf(one) : count(learners.length, 'learner');

  const save = async () => {
    if (!choice) { setWrong('Choose what they pay.'); return; }
    setBusy(true);
    try {
      await saveCategory({ schoolId: book.schoolId, learnerIds: learners.map((learner) => learner.id), year, categoryId: choice === NORMAL ? null : choice, terms: termsOfCategory(choice, facts) });
      await book.refresh(one?.id);
      say(choice === NORMAL ? `${who} ${one ? 'pays' : 'pay'} the ordinary fees.` : `${who} ${one ? 'pays' : 'pay'} the fees of ${special.find((row) => row.id === choice).name}.`);
      onClose();
    } catch (error) {
      setWrong(saveProblem(error));
      setBusy(false);
      if (!one) book.refresh(); // some of them may be in
    }
  };
  const pick = (value, label, note, disabled) => <Choice key={value} type="radio" name="category" value={value} label={label} note={note} disabled={disabled} checked={choice === value} onChange={() => { setChoice(value); setWrong(''); }} />;
  return (
    <Dialog open={open} title={`What ${one ? `${who} pays` : `${who} pay`}`} onClose={() => { if (!busy) onClose(); }} onSubmit={save} footer={<><Button type="submit" variant="primary" busy={busy}>{one ? 'Save' : `Change ${who}`}</Button><Button disabled={busy} onClick={onClose}>Cancel</Button></>}>
      {wrong && <Notice tone="bad">{wrong}</Notice>}
      <p>{one ? `${one.adm_no}, ${classOf(one, book)}. ` : `Everyone in the list now: ${where}. `}It counts for {year}. Invoices that are made already stay as they are.</p>
      <div className="ui-choices" role="group" aria-label="Fee category">
        {pick(NORMAL, 'The ordinary fees', 'Those of their class, as a boarder or a day scholar')}
        {special.map((row) => {
          const terms = termsOfCategory(row.id, facts);
          return pick(row.id, row.name, terms.length ? `For ${termsInWords(terms)}${terms.length < 3 ? ', and the ordinary fees in the other terms' : ''}` : `No prices published for ${year} yet. Set them in Fee structure.`, !terms.length);
        })}
      </div>
    </Dialog>
  );
}
