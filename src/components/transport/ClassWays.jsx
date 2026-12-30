import { useState } from 'react';
import { UsersRound } from 'lucide-react';
import { count } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { byClass } from '../../lib/schoolLevels';
import { supabase } from '../../lib/supabase';
import { changeWay, classOf, isKnown, isSameWay, stopsFor, takesBus, wayForm, wayRow, WAYS } from '../../lib/transport';
import { useUnsaved } from '../../lib/useUnsaved';
import { Button, EmptyState, Field, Notice, Section, Table, useToast } from '../../ui';

const keyOf = (one) => `${one.level_id} ${one.stream_id || ''}`;

// A whole class on one page: how each of them comes and goes, saved in one go.
export default function ClassWays({ learners, setup, school, onOpen, onSaved }) {
  const say = useToast();
  const classes = [...new Map([...learners].sort(byClass).map((one) => [keyOf(one), one]))];
  const [klass, setKlass] = useState(() => (classes.find(([key]) => learners.some((one) => keyOf(one) === key && !isKnown(one))) || classes[0])?.[0] || '');
  const [typed, setTyped] = useState({}); // by learner
  const [all, setAll] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const rows = learners.filter((one) => keyOf(one) === klass);
  const formOf = (one) => typed[one.id] || wayForm(one);
  const changed = rows.filter((one) => typed[one.id] && !isSameWay(typed[one.id], wayForm(one)));
  const empty = rows.filter((one) => !isKnown(formOf(one)));
  const mayLeave = useUnsaved(changed.length > 0);
  const buses = setup.buses.filter((one) => one.is_active);
  const change = (one, values) => { setProblem(''); setTyped((was) => ({ ...was, [one.id]: changeWay(was[one.id] || wayForm(one), values) })); };
  const choose = async (key) => { if (await mayLeave()) { setTyped({}); setProblem(''); setKlass(key); } };
  const fill = () => {
    setTyped((was) => ({ ...was, ...Object.fromEntries(empty.map((one) => { const form = formOf(one); return [one.id, { ...form, come_by: form.come_by || all, go_by: form.go_by || all }]; })) }));
    setAll('');
  };
  const save = async () => {
    setBusy(true);
    setProblem('');
    try {
      await get(supabase.rpc('save_transport_ways', { p_school_id: school.id, p_rows: changed.map((one) => wayRow(one.id, typed[one.id])) }));
      await onSaved();
      setTyped({});
      say(`${count(changed.length, 'learner')} saved.`);
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };

  if (!learners.length) return <EmptyState icon={UsersRound} title="There are no day scholars">Every learner on the register is a boarder.</EmptyState>;
  const pick = (one, key, label, options, disabled) => (
    <select aria-label={`${one.name}: ${label}`} className={changed.includes(one) ? 'is-changed' : undefined} disabled={disabled || busy} value={formOf(one)[key]} onChange={(event) => change(one, { [key]: event.target.value })}>
      {options}
    </select>
  );
  const ways = <><option value="">Not known</option>{Object.entries(WAYS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</>;
  const stops = (one) => <><option value="">{formOf(one).bus_id ? 'Choose' : ''}</option>{stopsFor(setup, formOf(one).bus_id).map((stop) => <option key={stop.id} value={stop.id}>{stop.name}</option>)}</>;
  return (
    <>
      <div className="ui-filters">
        <Field as="select" label="Class" value={klass} onChange={(event) => choose(event.target.value)}>
          {classes.map(([key, one]) => <option key={key} value={key}>{classOf(one)}</option>)}
        </Field>
        {empty.length > 0 && (
          <Field as="select" label={`Fill in the ${empty.length} that are empty`} value={all} onChange={(event) => setAll(event.target.value)}>
            <option value="">Choose</option>
            {Object.entries(WAYS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </Field>
        )}
        {all && <Button onClick={fill}>Fill in</Button>}
      </div>
      <Section title={classes.find(([key]) => key === klass) ? classOf(classes.find(([key]) => key === klass)[1]) : ''} description={`${count(rows.length, 'day scholar')}. ${empty.length ? `${empty.length} not known yet.` : 'All are known.'}`}>
        <div className="tr-sheet">
          <Table
            label="How the class comes and goes" rows={rows}
            columns={[
              { key: 'name', label: 'Name', render: (one) => <><button type="button" className="ui-link" onClick={() => onOpen(one)}>{one.name}</button><span className="ui-small">{one.adm_no}</span></> },
              { key: 'come', label: 'Comes by', render: (one) => pick(one, 'come_by', 'comes by', ways) },
              { key: 'go', label: 'Goes home by', render: (one) => pick(one, 'go_by', 'goes home by', ways) },
              { key: 'bus', label: 'Bus', isWide: true, render: (one) => pick(one, 'bus_id', 'bus', <><option value="">{takesBus(formOf(one)) ? 'No seat yet' : ''}</option>{buses.map((bus) => <option key={bus.id} value={bus.id}>{bus.name}</option>)}</>, !takesBus(formOf(one))) },
              { key: 'on', label: 'Gets on at', isWide: true, render: (one) => pick(one, 'on_stop_id', 'gets on at', stops(one), !formOf(one).bus_id || formOf(one).come_by !== 'bus') },
              { key: 'off', label: 'Gets off at', isWide: true, render: (one) => pick(one, 'off_stop_id', 'gets off at', stops(one), !formOf(one).bus_id || formOf(one).go_by !== 'bus') },
            ]}
          />
        </div>
        <p className="ui-note ui-phone-only">Press a name to choose the bus and the stops.</p>
      </Section>
      {changed.length > 0 && (
        <div className="ui-savebar">
          <Button variant="primary" busy={busy} onClick={save}>Save</Button>
          <Button disabled={busy} onClick={() => { setTyped({}); setProblem(''); }}>Undo</Button>
          {problem ? <Notice tone="bad">{problem}</Notice> : <span className="ui-warn">{count(changed.length, 'learner')} not saved yet</span>}
        </div>
      )}
    </>
  );
}
