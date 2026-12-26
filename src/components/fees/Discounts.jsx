import { useState } from 'react';
import { Ban, HandCoins, Plus } from 'lucide-react';
import { KINDS, SPONSORS } from '../../lib/feeWork';
import { count, kes, longDate, money, nameOf } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { isFoundIn } from '../../lib/useFeeList';
import { sum } from '../../modules/finance/amounts';
import { Badge, Button, Dialog, EmptyState, Field, IconButton, Notice, Section, Table, useAsk, useToast } from '../../ui';
import BursaryWindow from './BursaryWindow';
import DiscountWindow from './DiscountWindow';
import { YearSelect } from './FeeFilters';

// Finance, Discounts and bursaries: what others pay for a learner, and what is taken off.
export default function Discounts({ book, mayEdit }) {
  const say = useToast();
  const ask = useAsk();
  const { facts, year, sponsors } = book;
  const [find, setFind] = useState('');
  const [doing, setDoing] = useState({ turn: 0 }); // what: 'bursary', 'discount' or 'sponsor'
  const start = (what) => setDoing((was) => ({ turn: was.turn + 1, what }));
  const stop = () => setDoing((was) => ({ ...was, what: null }));
  const isFound = (one) => isFoundIn(find, book.learner(one.student_id), one.reason || '', one.fee_sponsors?.name || '', one.reference || '');
  const bursaries = facts.bursaries.filter(isFound);
  const discounts = facts.adjustments.filter(isFound);
  const total = (rows) => kes(sum(rows.filter((one) => one.status === 'active'), (one) => Number(one.amount)));

  const cancel = async (one, isBursary) => {
    const what = isBursary ? 'bursary' : (KINDS[one.kind] || 'discount').toLowerCase();
    const reason = await ask({ title: `Void this ${what} of ${kes(one.amount)}?`, action: `Void the ${what}`, danger: true, input: { label: 'Why' }, body: `${nameOf(book.learner(one.student_id))} will owe this amount again. It stays in the list, marked void.` });
    if (!reason) return;
    try {
      await get(isBursary ? supabase.rpc('void_fee_bursary', { p_bursary_id: one.id, p_reason: reason }) : supabase.rpc('void_fee_adjustment', { p_adjustment_id: one.id, p_reason: reason }));
      await book.refresh(one.student_id);
      say(`The ${what} is void.`);
    } catch (error) {
      say(saveProblem(error), 'bad');
    }
  };
  const columns = (isBursary) => [
    { key: 'learner', label: 'Learner', render: (one) => <>{nameOf(book.learner(one.student_id)) || 'No longer on the register'}<span className="ui-small">{book.learner(one.student_id)?.adm_no}, {longDate(one.created_at)}</span></> },
    isBursary ? { key: 'from', label: 'From', render: (one) => <>{one.fee_sponsors?.name || '–'}<span className="ui-small">{[one.term ? `Term ${one.term}` : 'Whole year', one.reference].filter(Boolean).join(', ')}</span></> }
      : { key: 'why', label: 'Why', render: (one) => <>{one.reason}<span className="ui-small">{KINDS[one.kind] || one.kind}{one.calc === 'percentage' && `, ${Number(one.value)}%`}</span></> },
    { key: 'amount', label: 'Amount', align: 'right', render: (one) => (one.status === 'voided' ? <><s>{money(one.amount)}</s> <Badge tone="bad">Void</Badge></> : <strong>{money(one.amount)}</strong>) },
    ...(mayEdit ? [{ key: 'do', label: <span className="sr-only">Void</span>, align: 'right', render: (one) => one.status !== 'voided' && <span className="ui-row-actions"><IconButton icon={Ban} label={`Void for ${nameOf(book.learner(one.student_id))}`} onClick={() => cancel(one, isBursary)} /></span> }] : []),
  ];

  return (
    <>
      <div className="ui-filters-many">
        <div className="ui-filter-long"><Field label="Find" type="search" placeholder="Name, sponsor or reason" value={find} onChange={(event) => setFind(event.target.value)} /></div>
        <YearSelect book={book} />
      </div>
      <Section title="Bursaries" description={bursaries.length > 0 ? `${count(bursaries.length, 'bursary', 'bursaries')} in ${year}, together ${total(bursaries)}.` : undefined} actions={mayEdit && sponsors.length > 0 && <Button icon={HandCoins} variant="primary" onClick={() => start('bursary')}>Give a bursary</Button>}>
        {bursaries.length ? <Table label="Bursaries" columns={columns(true)} rows={bursaries} most={20} /> : <EmptyState icon={HandCoins} title={find ? 'No bursary matches' : `No bursaries in ${year} yet`}>{!find && !sponsors.length && 'Add the sponsor first, below.'}</EmptyState>}
      </Section>
      <Section title="Discounts and waivers" description={discounts.length > 0 ? `${count(discounts.length, 'discount')} in ${year}, together ${total(discounts)}.` : 'Something taken off an invoice, with the reason.'} actions={mayEdit && <Button icon={Plus} onClick={() => start('discount')}>Give a discount</Button>}>
        {discounts.length > 0 ? <Table label="Discounts" columns={columns(false)} rows={discounts} most={20} /> : find && <p>No discount matches.</p>}
      </Section>
      <Section title="Sponsors" description="Who gives bursaries. Add each of them once." actions={mayEdit && <Button icon={Plus} onClick={() => start('sponsor')}>Add a sponsor</Button>}>
        {sponsors.length > 0 && (
          <Table label="Sponsors" rows={sponsors} most={12} columns={[
            { key: 'name', label: 'Name', render: (one) => <>{one.name}{one.contact && <span className="ui-small ui-breaks">{one.contact}</span>}</> },
            { key: 'type', label: 'Kind', render: (one) => SPONSORS[one.type] || one.type },
            { key: 'given', label: `Given in ${year}`, align: 'right', render: (one) => money(sum(facts.bursaries.filter((row) => row.sponsor_id === one.id && row.status === 'active'), (row) => Number(row.amount))) },
          ]} />
        )}
      </Section>
      {doing.turn > 0 && <BursaryWindow key={`bursary ${doing.turn}`} open={doing.what === 'bursary'} book={book} onClose={stop} />}
      {doing.turn > 0 && <DiscountWindow key={`discount ${doing.turn}`} open={doing.what === 'discount'} book={book} onClose={stop} />}
      {doing.turn > 0 && <SponsorWindow key={`sponsor ${doing.turn}`} open={doing.what === 'sponsor'} book={book} onClose={stop} />}
    </>
  );
}

function SponsorWindow({ open, book, onClose }) {
  const say = useToast();
  const [form, setForm] = useState({ id: crypto.randomUUID(), name: '', type: 'cdf', contact: '' });
  const [wrong, setWrong] = useState({});
  const [busy, setBusy] = useState(false);
  const box = (key) => ({ value: form[key], error: wrong[key], autoComplete: 'off', onChange: (event) => { setForm({ ...form, [key]: event.target.value }); setWrong({}); } });
  const save = async () => {
    const name = form.name.trim();
    if (!name) { setWrong({ name: 'Type the name.' }); return; }
    if (book.sponsors.some((one) => one.name.trim().toLowerCase() === name.toLowerCase())) { setWrong({ name: 'This sponsor is in the list already.' }); return; }
    setBusy(true);
    try {
      book.addSponsor(await get(supabase.from('fee_sponsors').upsert({ id: form.id, school_id: book.schoolId, name, type: form.type, contact: form.contact.trim() || null }).select().single()));
      say(`${name} is added.`);
      onClose();
    } catch (error) {
      setWrong({ save: saveProblem(error) });
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} title="Add a sponsor" onClose={() => { if (!busy) onClose(); }} onSubmit={save} footer={<><Button type="submit" variant="primary" busy={busy}>Add</Button><Button disabled={busy} onClick={onClose}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <Field label="Name" placeholder="Such as NG-CDF Turbo" {...box('name')} />
      <Field as="select" label="Kind" {...box('type')}>{Object.entries(SPONSORS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>
      <Field label="Phone or email, if you want" {...box('contact')} />
    </Dialog>
  );
}
