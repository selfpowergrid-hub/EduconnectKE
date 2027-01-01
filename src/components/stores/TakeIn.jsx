import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import '../sports/sports.css';
import './stores.css';
import { againOf, allOf, besideOrder, changeTaken, COMMITTEE, committeeOf, inspectorsOf, isEmptyTaken, isKnown, newTaken, NOT_KEPT, orderedOf, sizeOf, sumOfTaken, takenOf, takenRow, toComeOf, wrongInTaken } from '../../lib/deliveries';
import { count, dayAfter, dayOf, kes, longDate } from '../../lib/format';
import { get } from '../../lib/saving';
import { amountInWords, inUnits, many, measureOf, packInWords, SOURCES } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { oneDelivery } from '../../lib/useDeliveries';
import { useWindow } from '../../lib/useWindow';
import FindLearner from '../sports/FindLearner';
import { Button, Choice, Dialog, Field, IconButton, Notice, useToast } from '../../ui';
import ItemWindow from './ItemWindow';
import NameField from './NameField';

const NEW = ' new';
const FROM = { bought: 'Shop or person', given: 'Who gave it', supplier: 'Supplier' };

// The window to take in a delivery.
//   coming      { orders, suppliers, settings } of useStoreOrders()
//   store       { items, kinds, places, reload } of useStores()
//   orderId     the order that it is on, when that is known
//   again       a delivery that was taken back, to be typed again
//   deliveries  what came lately, to notice a delivery note that is there already
export default function TakeIn({ coming, store, school, access, orderId, again, deliveries, onClose, onSaved }) {
  const say = useToast();
  const { orders, suppliers, settings } = coming;
  const { items } = store;
  const [id] = useState(() => crypto.randomUUID()); // saving twice then makes one
  const committee = committeeOf(settings);
  const { form, box, set, wrong, busy, isOpen, close, save } = useWindow({
    open: true, onClose,
    start: () => {
      const order = orders.find((one) => one.id === (again?.order_id || orderId));
      const names = again?.inspected_by || [];
      return {
        from: order?.id || again?.source || 'supplier', name: again && !again.order_id ? again.from || '' : '', day: again?.day || dayOf(), note_no: again?.note_no || '', note: again?.note || '', learner: again?.source === 'fees' && again.student_id ? { student_id: again.student_id, name: again.from } : null,
        present: committee.filter((one) => names.includes(one)), others: names.filter((one) => !committee.includes(one)).join(', '),
        lines: again ? againOf(again, order, items) : order ? takenOf(order, items) : [newTaken()],
      };
    },
  });
  const [wrongLines, setWrongLines] = useState({});
  const [adding, setAdding] = useState(null); // the line that waits for a new item
  const order = orders.find((one) => one.id === form.from);
  const source = order ? 'supplier' : form.from;
  const isFees = source === 'fees'; // a family brought it, and Finance counts it as fees
  const isNamed = !order && source !== 'farm' && !isFees; // someone else, by name
  const itemOf = (line) => items.find((one) => one.id === line.item);
  const filled = form.lines.filter((line) => !isEmptyTaken(line));
  const setLines = (lines) => { set({ lines }); setWrongLines({}); };
  const change = (line, values, made) => setLines(form.lines.map((one) => (one.id === line.id ? changeTaken(one, values, made ? [...items, made] : items) : one)));
  const supplierId = order?.supplier_id || suppliers.find((one) => one.name === form.name)?.id || null;
  const isNew = source === 'supplier' && !order && !supplierId && !!form.name.trim();
  const inspectors = inspectorsOf(form);
  const noteNo = form.note_no.trim().toLowerCase();
  const same = noteNo && deliveries.find((one) => !one.is_void && one.note_no?.toLowerCase() === noteNo && (one.supplier_id || one.from) === (supplierId || form.name.trim()));

  const send = () => {
    const inLines = Object.fromEntries((filled.length ? filled : form.lines.slice(0, 1)).map((line) => [line.id, wrongInTaken(line, itemOf(line))]).filter(([, found]) => Object.keys(found).length));
    setWrongLines(inLines);
    const found = {
      ...(isFees && !form.learner && { learner: 'Choose the learner whose family brought it.' }),
      ...(isNamed && !form.name.trim() && { name: source === 'supplier' ? 'Choose the supplier.' : 'Say who it comes from.' }),
      ...(!(form.day && form.day <= dayOf()) && { day: 'Today, or an earlier day.' }),
      ...(Object.keys(inLines).length && { lines: filled.length ? 'Look at the lines again.' : 'Type how much came.' }),
    };
    return save({
      found,
      send: () => get(supabase.rpc('save_store_delivery', {
        p_school_id: school.id, p_id: id,
        p_delivery: { day: form.day, source, supplier_id: supplierId, from_name: supplierId || isFees ? null : form.name, student_id: isFees ? form.learner.student_id : null, order_id: order?.id || null, note_no: form.note_no, inspected_by: inspectors, note: form.note },
        p_lines: filled.map((line) => takenRow(line, itemOf(line))),
      })),
      find: () => oneDelivery(school.id, id),
      done: async ({ answer, found: there }) => {
        await onSaved(id);
        say(`${(there || answer).grn_no} is saved.`);
      },
    });
  };

  return (
    <>
      <Dialog
        open className="ui-dialog-wide" title={again ? `Enter ${again.grn_no} again` : 'Take in a delivery'} onClose={close} onSubmit={send}
        footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'Save'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
      >
        {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
        {again && !order && again.order_id && <Notice tone="warn">Nothing is expected any more on {again.lpo_no}, so this is saved without it.</Notice>}
        <div className="ui-form">
          <Field as="select" label="Where it comes from" value={form.from} onChange={(event) => { const next = orders.find((one) => one.id === event.target.value); set({ from: event.target.value, name: '', learner: null, lines: next ? takenOf(next, items) : order ? [newTaken()] : form.lines }); setWrongLines({}); }}>
            {orders.length > 0 && <optgroup label="On an order">{orders.map((one) => <option key={one.id} value={one.id}>{one.supplier}, {one.lpo_no}</option>)}</optgroup>}
            <optgroup label={orders.length ? 'Without an order' : 'From'}>{Object.entries(SOURCES).filter(([key]) => key !== 'fees' || access.uses('finance')).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</optgroup>
          </Field>
          {!order && source === 'supplier' && suppliers.length > 0 && <NameField label="Supplier" other="Another supplier" maxLength={120} options={suppliers.map((one) => one.name)} value={form.name} error={wrong.name} onChange={(name) => set({ name })} />}
          {isNamed && !(source === 'supplier' && suppliers.length) && <Field label={FROM[source]} maxLength={120} {...box('name')} />}
          <Field label="It came on" type="date" min={dayAfter(dayOf(), -365)} max={dayOf()} {...box('day')} />
          <Field label={source === 'bought' ? 'Number of the receipt' : 'Number of the delivery note'} maxLength={60} {...box('note_no')} />
        </div>
        {isFees && <FindLearner who={form.learner} schoolId={school.id} error={wrong.learner} by="find_store_learners" onChoose={(learner) => set({ learner })} />}
        {isFees && <p className="ui-note">Finance says what it is worth and makes the receipt. If a price was agreed, type it below.</p>}
        {isNew && suppliers.length > 0 && <p className="ui-note">Finance does not have this supplier yet. When a bill comes, they add the supplier first.</p>}
        {same && <Notice tone="warn">Delivery note {form.note_no.trim()} is there already: {same.grn_no} of {longDate(same.day)}. Go on only if this is another one.</Notice>}

        <ol className="st-taken" aria-label="What came">
          {form.lines.map((line, i) => <Line key={line.id} {...{ line, items, busy, isFees }} item={itemOf(line)} number={i + 1} wrong={wrongLines[line.id] || {}} onChange={(values) => (values.item === NEW ? setAdding(line) : change(line, values))} onRemove={!line.order && form.lines.length > 1 ? () => setLines(form.lines.filter((one) => one.id !== line.id)) : null} />)}
        </ol>
        <div className="ui-actions"><Button small icon={Plus} onClick={() => setLines([...form.lines, newTaken()])}>{order ? 'Something that was not ordered' : 'Add a line'}</Button></div>
        {wrong.lines && <Notice tone="bad">{wrong.lines}</Notice>}

        <fieldset className="st-start">
          <legend>Who inspected it</legend>
          {committee.length > 0 && <div className="st-present" role="group" aria-label="The committee">{committee.map((name, i) => <Choice key={name} type="checkbox" label={name} note={i === 0 && settings.chair ? 'Chairperson' : ''} checked={form.present.includes(name)} onChange={(event) => set({ present: committee.filter((one) => (one === name ? event.target.checked : form.present.includes(one))) })} />)}</div>}
          <Field label={committee.length ? 'Others, with a comma between them' : 'Their names, with a comma between them'} maxLength={300} {...box('others')} />
          {inspectors.length < COMMITTEE && <p className="ui-note">{inspectors.length ? `${count(inspectors.length, 'person', 'people')} so far. ` : ''}The Ministry’s manual asks for a chairperson and at least two others.</p>}
        </fieldset>
        <Field label="Note" maxLength={500} {...box('note')} />
      </Dialog>
      {adding && <ItemWindow item={null} isBare {...{ store, school, access }} onClose={() => setAdding(null)} onSaved={async (made) => { await store.reload(); change(adding, { item: made.id, before: '0' }, made); }} />}
    </>
  );
}

// One thing that came.
function Line({ line, item, items, number, wrong, busy, isFees, onChange, onRemove }) {
  const { order } = line;
  const box = (key) => ({ value: line[key], error: wrong[key], disabled: busy, autoComplete: 'off', onChange: (event) => onChange({ [key]: event.target.value }) });
  const isKept = line.item !== NOT_KEPT;
  const name = order?.description || item?.name || `Line ${number}`;
  const { delivered, rejected, accepted, cost } = sumOfTaken(line, item);
  const beside = delivered > 0 && !Object.keys(wrong).length ? besideOrder(line, item) : null;
  const inWords = (n) => (item ? amountInWords(item, n) : n.toLocaleString('en-KE'));
  return (
    <li aria-label={name} className={delivered > 0 ? 'is-typed' : undefined}>
      {order && (
        <div className="st-taken-head">
          <div><strong>{order.description}</strong><span className="ui-small">Ordered {orderedOf({ ordered: order.quantity, word: order.word })}{order.accepted > 0 && `, ${toComeOf(order)} still to come`}</span></div>
          {!delivered && line.item && (!isKept || sizeOf(line) > 0) && <button type="button" className="ui-link" disabled={busy} onClick={() => onChange(allOf(line, item))}>All of it came</button>}
        </div>
      )}
      <div className="st-taken-boxes">
        {order && order.accepted > 0 ? item && <p className="st-taken-item">{item.name}<span className="ui-small">{packInWords(item)}</span></p> : (
          <div className="st-taken-item">
            <Field as="select" label={order ? 'In the store it is' : 'Item'} {...box('item')}>
              <option value="" disabled>Choose</option>
              <option value={NEW}>A new item…</option>
              <option value={NOT_KEPT}>Something that is not kept in the store</option>
              <optgroup label="In the store">{items.filter((one) => one.is_active || one.id === line.item).map((one) => <option key={one.id} value={one.id}>{one.name}{one.pack && `, ${packInWords(one)}`}</option>)}</optgroup>
            </Field>
          </div>
        )}
        {!isKept && !order && <div className="st-taken-item"><Field label="What it is" placeholder="Such as desks" maxLength={200} {...box('name')} /></div>}
        {item && order && !isKnown(line) && <Field label={`${many(item.unit)[0].toUpperCase()}${many(item.unit).slice(1)} in one of the order`} inputMode="decimal" {...box('size')} />}
        {item?.pack && <Field label={`Full ${many(item.pack)}`} inputMode="decimal" {...box('packs')} />}
        {line.item && <Field label={!item ? 'How many came' : item.pack ? `Loose ${many(item.unit)}` : `How many ${many(item.unit)}`} inputMode="decimal" {...box('loose')} />}
        {item && <Field label={isFees ? `One ${measureOf(item)} is worth` : `Price of one ${measureOf(item)}`} inputMode="decimal" placeholder={isFees ? 'If it was agreed' : 'If you know it'} {...box('price')} />}
        {item?.expires && <Field label="Expires on" type="date" {...box('expires_on')} />}
        {item && !item.is_counted && <Field label={`${many(item.unit)[0].toUpperCase()}${many(item.unit).slice(1)} there before this`} inputMode="decimal" placeholder="0 when none" {...box('before')} />}
        {onRemove && <IconButton icon={X} label={`Remove ${name}`} disabled={busy} onClick={onRemove} />}
      </div>
      {line.item && <Choice type="checkbox" label="Some of it is rejected" note="Too little weight, wet, broken, or not as ordered." checked={line.isBad} disabled={busy} onChange={(event) => onChange({ isBad: event.target.checked })} />}
      {line.isBad && (
        <div className="st-taken-boxes">
          {item?.pack && <Field label={`Rejected ${many(item.pack)}`} inputMode="decimal" {...box('badPacks')} />}
          <Field label={!item ? 'How many are rejected' : item.pack ? `Rejected loose ${many(item.unit)}` : `Rejected ${many(item.unit)}`} inputMode="decimal" {...box('badLoose')} />
          <div className="st-taken-item"><Field label="Why" maxLength={200} {...box('reason')} /></div>
        </div>
      )}
      <p className="st-sum" aria-live="polite">
        {delivered > 0 && rejected <= delivered && <>{rejected > 0 ? `${inWords(accepted)} accepted of ${inWords(delivered)}` : inWords(accepted)}{item?.pack && accepted >= item.pack_size && `: ${inUnits(accepted, item.unit)}`}{cost !== null && `, ${kes(cost)}`}</>}
        {beside && beside.more !== 0 && <span className={beside.more > 0 ? 'ui-warn' : 'ui-small'}>{beside.more > 0 ? `That is ${beside.inWords} more than was still to come.` : `${beside.inWords} still to come after this.`}</span>}
      </p>
    </li>
  );
}
