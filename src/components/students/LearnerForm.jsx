import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { className, dayOf, nameOf } from '../../lib/format';
import { formOf, guardiansOf, newGuardian, problemsIn, RELATIONS, removeLearner, saveLearner } from '../../lib/learners';
import { get, saveProblem } from '../../lib/saving';
import { GRADE_CODE_TO_NAME } from '../../lib/schoolLevels';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { isSameWay, wayForm, wayRow } from '../../lib/transport';
import { useUnsaved } from '../../lib/useUnsaved';
import { Button, Dialog, Field, IconButton, Notice, Section, useAsk, useToast, Waiting } from '../../ui';
import ClassSelect from '../common/ClassSelect';
import WayFields from '../transport/WayFields';
import PhotoBox from './PhotoBox';

// The window to admit a learner, or to change one.
//   learner   the one to change, or null
//   start     { level, stream } for a new one: what the list shows
//   others    everyone on the register
//   asksWay   whoever fills it in also says how day scholars come and go (Transport)
//   onKept    gets the learner as the database has them now
export default function LearnerForm({ open, onClose, learner, start, others, school, streams, dorms, mayRemove, asksWay, onKept, onRemoved }) {
  const say = useToast();
  const ask = useAsk();
  const [first] = useState(() => ({ id: learner?.id || crypto.randomUUID(), form: formOf(learner, start), guardians: learner ? null : guardiansOf([]) }));
  const [form, setForm] = useState(first.form);
  const [photo, setPhoto] = useState(null);
  const [kept, setKept] = useState(learner); // a new learner is kept already when only their guardians or photo failed
  // Saving replaces the guardians, so it waits until they are here: on a slow line they used
  // to be lost.
  const [had, setHad] = useState({ guardians: first.guardians, ids: [] });
  const [guardians, setGuardians] = useState(first.guardians);
  const load = useLoad(learner?.id || null, () => get(supabase.from('student_guardians').select('*').eq('student_id', learner.id).order('is_primary', { ascending: false }).order('created_at')), (rows) => {
    const list = guardiansOf(rows, learner.parent_phone);
    setHad({ guardians: list, ids: rows.map((row) => row.id) });
    setGuardians(list);
  });
  // How they come and go. Without it the learner can still be saved.
  const [travel, setTravel] = useState(null); // { setup, was, form }
  const travels = useLoad(asksWay ? first.id : null, async () => {
    const [setup, found] = await Promise.all([
      get(supabase.rpc('get_transport_setup', { p_school_id: school.id })),
      learner ? get(supabase.rpc('get_transport_learner', { p_school_id: school.id, p_student_id: learner.id })) : null,
    ]);
    const was = wayForm(found?.ways.find((one) => !one.to_day));
    return { setup, was, form: was };
  }, setTravel);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState({}); // by the name of the box. save: at the end
  const body = useRef(null);
  useEffect(() => { // the window is long, so go to what is wrong
    if (wrong.save) body.current?.parentElement.scrollTo({ top: 0 });
    else body.current?.querySelector('[aria-invalid]')?.focus();
  }, [wrong]);

  const isOther = JSON.stringify(guardians) !== JSON.stringify(had.guardians);
  const isOtherWay = !!travel && form.boarding === 'day' && !isSameWay(travel.form, travel.was);
  const mayLeave = useUnsaved(open && (isOther || isOtherWay || !!photo || JSON.stringify(form) !== JSON.stringify(first.form)));
  const close = async () => { if (!busy && await mayLeave()) onClose(); };

  const set = (values) => setForm((was) => ({ ...was, ...values }));
  const box = (key) => ({ value: form[key], error: wrong[key], autoComplete: 'off', onChange: (event) => set({ [key]: event.target.value }) });

  const save = async () => {
    const found = problemsIn(form, others.filter((one) => one.id !== first.id), !learner);
    setWrong(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const saved = await saveLearner({
        learner: kept, id: first.id, schoolId: school.id, form, all: guardians, guardians: isOther || !learner ? guardians : null, before: had.ids, photo,
        saveWay: isOtherWay ? () => get(supabase.rpc('save_transport_ways', { p_school_id: school.id, p_rows: [wayRow(first.id, travel.form)] })) : null,
        onKept: (row) => { setKept(row); onKept(row); },
      });
      say(learner ? `${nameOf(saved)} is saved.` : `${nameOf(saved)} is admitted to ${className(saved.level_id, saved.streams?.name)}.`);
      onClose();
    } catch (error) {
      if (error.part) console.error('Not saved:', error.cause);
      setWrong({ save: error.part ? `${error.message} ${error.cause?.code === 'P0001' ? `${error.cause.message}.` : 'Check your internet connection, then press Save again.'}` : saveProblem(error, { same: 'A learner with this admission number is on the register already.' }) });
      setBusy(false);
    }
  };

  const remove = async () => {
    const name = nameOf(learner);
    const sure = await ask({
      title: `Take ${name} off the register?`, action: 'Take off', danger: true,
      body: 'Their guardians and attendance are deleted with them. This cannot be undone. A learner who has fees or payments cannot be taken off.',
    });
    if (!sure) return;
    setBusy(true);
    try {
      await removeLearner(learner);
      say(`${name} is off the register.`);
      onRemoved(learner);
    } catch (error) {
      const isUsed = ['P0001', '23503'].includes(error.code);
      if (isUsed) console.error('Not removed:', error);
      setWrong({ save: error.hint === 'library' ? `${error.message}.` : isUsed ? `${name} stays on the register, because there are marks, fees or payments in their name.` : saveProblem(error) });
      setBusy(false);
    }
  };

  const isReady = !!guardians && (!learner || load.status === 'ready');
  return (
    <Dialog
      open={open} className="ui-dialog-wide" title={learner ? nameOf(learner) : 'Admit a learner'} onClose={close} onSubmit={save}
      footer={(
        <>
          <Button type="submit" variant="primary" busy={busy} disabled={!isReady}>{learner ? 'Save' : kept ? 'Save again' : 'Admit'}</Button>
          <Button disabled={busy} onClick={close}>Cancel</Button>
        </>
      )}
    >
      <div ref={body} className="ln-form">
        {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
        <div className="ui-form">
          <div className="ui-form-wide"><Field label="Full name" {...box('name')} /></div>
          <Field label="Admission number" {...box('adm_no')} />
          <Field as="select" label="Gender" {...box('gender')}>
            {!first.form.gender && <option value="">{learner ? 'Not on record' : 'Choose'}</option>}
            <option value="F">Girl</option>
            <option value="M">Boy</option>
          </Field>
          <ClassSelect schoolType={school.schoolType} {...box('level_id')}>
            {!first.form.level_id && <option value="">Choose</option>}
            {first.form.level_id && !GRADE_CODE_TO_NAME[first.form.level_id] && <option value={first.form.level_id}>{className(first.form.level_id)}</option>}
          </ClassSelect>
          {streams.length > 0 && (
            <Field as="select" label="Stream" {...box('stream_id')}>
              <option value="">No stream</option>
              {streams.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
            </Field>
          )}
          <Field as="select" label="Boarding" {...box('boarding')}>
            <option value="day">Day learner</option>
            <option value="boarder">Boarder: pays boarding fees</option>
          </Field>
          {form.boarding === 'boarder' && dorms.length > 0 && (
            <Field as="select" label="Dorm" {...box('dorm_id')}>
              <option value="">None yet</option>
              {dorms.map((one) => <option key={one.id} value={one.id}>{one.name}{one.gender && one.gender !== 'Mixed' ? ` (${one.gender})` : ''}</option>)}
            </Field>
          )}
          <div className="ui-form-wide"><PhotoBox {...{ learner: kept, name: form.name }} value={photo} onChange={setPhoto} /></div>
        </div>

        <Section level={3} title="Parents and guardians" description="Each of them can open the parent portal with their own phone number and the admission number of the learner.">
          {!isReady ? <Waiting label="Loading the guardians" failed={load.status === 'failed'} onRetry={load.reload}>The guardians did not load, so nothing can be saved yet.</Waiting> : (
            <>
              {guardians.map((one, i) => (
                <Guardian
                  key={one.id} {...{ one, i }} isFirst={guardians.length > 1 && i === 0}
                  onChange={(values) => setGuardians(guardians.map((other) => (other.id === one.id ? { ...other, ...values } : other)))}
                  onFirst={i > 0 ? () => setGuardians([one, ...guardians.filter((other) => other.id !== one.id)]) : null}
                  onRemove={() => setGuardians(guardians.filter((other) => other.id !== one.id))}
                />
              ))}
              <div><Button small icon={Plus} onClick={() => setGuardians([...guardians, newGuardian()])}>Add a guardian</Button></div>
            </>
          )}
        </Section>

        {asksWay && form.boarding === 'day' && (
          <Section level={3} title="How they come to school" description="Who takes the school bus gets a seat here too.">
            {travel ? <WayFields form={travel.form} onChange={(next) => setTravel({ ...travel, form: next })} setup={travel.setup} /> : <Waiting label="Loading the buses" rows={1} failed={travels.status === 'failed'} onRetry={travels.reload}>The buses did not load. The rest can be saved without this.</Waiting>}
          </Section>
        )}

        <Section level={3} title="For the ministry" description="The KEMIS register needs these. School reports shows for which learners they are missing.">
          <div className="ui-form">
            <Field label="Date of birth" type="date" max={dayOf()} {...box('date_of_birth')} />
            <Field label="UPI number or Maisha Namba" {...box('upi_number')} />
            <Field label="Birth certificate number" {...box('birth_cert_no')} />
            <Field label="Nationality" {...box('nationality')} />
            <Field label="Special needs, if any" {...box('special_needs')} />
            <Field label="KCPE score, out of 500" inputMode="numeric" {...box('kcpe_score')} />
          </div>
        </Section>
        {learner && mayRemove && <div className="ln-end"><Button variant="quiet" icon={Trash2} disabled={busy} onClick={remove}>Take off the register</Button></div>}
      </div>
    </Dialog>
  );
}

function Guardian({ one, i, isFirst, onChange, onFirst, onRemove }) {
  const who = one.full_name.trim() || `guardian ${i + 1}`;
  const box = (key) => ({ value: one[key], autoComplete: 'off', onChange: (event) => onChange({ [key]: event.target.value }) });
  return (
    <fieldset className="ln-guardian">
      <legend className="sr-only">Guardian {i + 1}</legend>
      <div className="ln-guardian-head">
        <Field as="select" label="Who it is" {...box('relationship')}>
          {!RELATIONS[one.relationship] && <option>{one.relationship}</option>}
          {Object.entries(RELATIONS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </Field>
        <span>
          {isFirst && <span className="ui-small">First to call</span>}
          {onFirst && <Button small variant="quiet" onClick={onFirst}>Call first</Button>}
          <IconButton icon={Trash2} label={`Remove ${who}`} onClick={onRemove} />
        </span>
      </div>
      <Field label="Full name" {...box('full_name')} />
      <Field label="Phone" type="tel" {...box('phone')} />
      <Field label="Email" type="email" {...box('email')} />
      <Field label="National ID" {...box('id_number')} />
    </fieldset>
  );
}
