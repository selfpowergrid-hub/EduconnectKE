import { useState } from 'react';
import { ClipboardCopy, Route } from 'lucide-react';
import './transport.css';
import { filledDown, filledFrom, priceForm, termInWords } from '../../lib/busFares';
import { amountOf } from '../../lib/feeWork';
import { count, kes } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { Button, EmptyState, Field, Notice, Section, Table, useToast } from '../../ui';

const BOXES = [['one_way', 'One way'], ['both_ways', 'Both ways']];

// What each stop costs for a term. Transport or Finance sets it.
//   data     from get_transport_fares()
//   onDirty  (is something typed and not saved?)
// Give it the term and the prices as its key, so that it starts again with what was saved.
export default function FarePrices({ school, data, mayEdit, onDirty, onSaved }) {
  const say = useToast();
  const [form, setForm] = useState(() => priceForm(data.routes));
  const [wrong, setWrong] = useState({});
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const saved = priceForm(data.routes);
  const stops = data.routes.flatMap((route) => route.stops);
  const changedIn = (some) => stops.filter(({ id }) => BOXES.some(([key]) => some[id][key].trim() !== saved[id][key]));
  const changed = changedIn(form);
  const change = (next) => { setForm(next); setWrong({}); setProblem(''); onDirty(changedIn(next).length > 0); };
  const odd = stops.filter(({ id }) => { const [one, both] = BOXES.map(([key]) => amountOf(form[id][key])); return one > 0 && both > 0 && both < one; });

  const save = async (event) => {
    event.preventDefault();
    const found = Object.fromEntries(changed.flatMap(({ id }) => BOXES.filter(([key]) => form[id][key].trim() && !(amountOf(form[id][key]) > 0)).map(([key]) => [`${id} ${key}`, 'Type an amount'])));
    setWrong(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await get(supabase.rpc('save_transport_fares', { p_school_id: school.id, p_year: data.year, p_term: data.term, p_rows: changed.map(({ id }) => ({ stop_id: id, one_way: amountOf(form[id].one_way), both_ways: amountOf(form[id].both_ways) })) }));
      say(`The prices of ${termInWords(data)} are saved.`);
      onDirty(false);
      await onSaved();
    } catch (error) { setProblem(saveProblem(error)); }
    setBusy(false);
  };
  if (!stops.length) return <EmptyState icon={Route} title="No stops yet">A fare belongs to a stop. Make the routes with their stops first, in Transport.</EmptyState>;
  const { before } = data;
  const canCopy = before && Object.keys(before.prices).some((id) => form[id] && BOXES.some(([key]) => !form[id][key] && before.prices[id][key]));
  return (
    <form className="tr-settings" onSubmit={save} noValidate>
      {mayEdit && canCopy && <div className="ui-actions"><Button icon={ClipboardCopy} onClick={() => change(filledFrom(form, before.prices))}>Fill in the prices of {termInWords(before)}</Button></div>}
      {data.routes.filter((route) => route.stops.length).map((route) => (
        <Section
          key={route.id} title={route.name} description={mayEdit ? undefined : `What it costs for ${termInWords(data)}.`}
          actions={mayEdit && route.stops.length > 1 && route.stops.some(({ id }) => form[id].one_way || form[id].both_ways) && route.stops.some(({ id }) => !form[id].one_way || !form[id].both_ways) && <Button small onClick={() => change(filledDown(form, route.stops))}>Same price for the empty stops<span className="sr-only"> of {route.name}</span></Button>}
        >
          <Table
            label={`Prices of ${route.name}`} rows={route.stops}
            columns={[
              { key: 'name', label: 'Stop', render: (stop) => <>{stop.name}<span className="ui-small">{[stop.both > 0 && `${stop.both} both ways`, stop.one > 0 && `${stop.one} one way`].filter(Boolean).join(', ') || 'Nobody yet'}</span></> },
              ...BOXES.map(([key, label]) => ({
                key, label: `${label} (KES)`, align: 'right', width: '28%',
                render: (stop) => (mayEdit ? (
                  <div className="tr-price">
                    <Field label={`${label}, ${stop.name}`} inputMode="decimal" autoComplete="off" disabled={busy} value={form[stop.id][key]} error={wrong[`${stop.id} ${key}`]} onChange={(event) => change({ ...form, [stop.id]: { ...form[stop.id], [key]: event.target.value } })} />
                  </div>
                ) : stop[key] === null ? <span className="ui-small">No price</span> : kes(stop[key])),
              })),
            ]}
          />
        </Section>
      ))}
      {odd.length > 0 && <Notice tone="warn">At {odd[0].name}, both ways costs less than one way. Look at it again. You can save it like this.</Notice>}
      {(changed.length > 0 || problem) && (
        <div className="ui-savebar">
          {changed.length > 0 && <Button type="submit" variant="primary" busy={busy}>Save the prices</Button>}
          {changed.length > 0 && <Button disabled={busy} onClick={() => change(saved)}>Undo</Button>}
          {problem ? <Notice tone="bad">{problem}</Notice> : <span className="ui-warn">{count(changed.length, 'stop')} changed, not saved yet</span>}
        </div>
      )}
    </form>
  );
}
