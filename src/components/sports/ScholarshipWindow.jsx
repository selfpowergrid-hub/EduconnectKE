import { dayOf } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useAsk, useToast } from '../../ui';
import FindLearner from './FindLearner';

// A sports scholarship: a new one, or one that is changed.
//   held    from get_sports_scholarships, or null. sports: [{ id, name }]
export default function ScholarshipWindow({ held, sports, school, onClose, onSaved }) {
  const say = useToast();
  const ask = useAsk();
  const [idFor, arrived] = useSendId();
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open: true, onClose,
    start: () => ({ who: held || null, sport: held?.sport_id || '', by: held?.given_by || '', from: held?.from_day || dayOf(), until: held?.until_day || '', note: held?.note || '' }),
  });
  const send = () => {
    const values = { student_id: form.who?.student_id || '', sport_id: form.sport, given_by: form.by, from_day: form.from, until_day: form.until, note: form.note };
    const id = held?.id || idFor(values);
    save({
      found: {
        ...(!form.who && { who: 'Choose the learner.' }),
        ...(!form.by.trim() && { by: 'Type who gives it.' }),
        ...(!form.from && { from: 'Give the first day.' }),
        ...(form.until && form.from && form.until < form.from && { until: 'It ends before it begins.' }),
      },
      send: () => get(supabase.rpc('save_sport_scholarship', { p_school_id: school.id, p_id: id, p_values: values })),
      done: async () => { arrived(); await onSaved(); say(held ? 'The scholarship is changed.' : `The scholarship of ${form.who.name} is recorded.`); onClose(); },
    });
  };
  const takeBack = async () => {
    if (!await ask({ title: `Take back the scholarship of ${held.name}?`, action: 'Take it back', danger: true, body: 'Use this for a mistake. When a scholarship ends, give its last day instead.' })) return;
    try {
      await get(supabase.rpc('withdraw_sport_scholarship', { p_school_id: school.id, p_id: held.id }));
      await onSaved();
      say('The scholarship is taken back.');
      onClose();
    } catch (error) {
      say(saveProblem(error), 'bad');
    }
  };
  // A sport that is no longer played stays in the list of the one that is changed.
  const choices = held?.sport_id && !sports.some((one) => one.id === held.sport_id) ? [...sports, { id: held.sport_id, name: held.sport }] : sports;
  return (
    <Dialog
      open title={held ? 'Change the scholarship' : 'Record a scholarship'} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>{held ? 'Save' : 'Record'}</Button>{held && <Button disabled={busy} onClick={takeBack}>Take back</Button>}<Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <FindLearner who={form.who} schoolId={school.id} error={wrong.who} onChoose={held ? undefined : (who) => set({ who })} />
      <div className="ui-form">
        <Field as="select" label="Sport" {...box('sport')}>
          <option value="">Sport in general</option>
          {choices.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
        </Field>
        <Field label="Given by" placeholder="The school, a club or a sponsor" maxLength={120} {...box('by')} />
        <Field label="From" type="date" {...box('from')} />
        <Field label="Last day" type="date" hint="Leave it empty when it is not known." {...box('until')} />
      </div>
      <Field as="textarea" rows={2} label="What it depends on" placeholder="Such as an average of 50% or more" maxLength={200} {...box('note')} />
      <p className="ui-small">This is the record of Sports. The money is given as a bursary, in Finance.</p>
    </Dialog>
  );
}
