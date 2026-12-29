import { dayAfter, dayOf } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';
import FindLearner from './FindLearner';

const MOST = 1000;

// A portfolio of an athlete for someone outside the school, once a parent has agreed.
//   learner  { student_id, name }, when it is opened for one
export default function PortfolioWindow({ learner, school, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { form, box, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => ({ who: learner || null, whom: '', by: '', on: '', words: '', average: false }) });
  const today = dayOf();
  const send = () => {
    const values = { student_id: form.who?.student_id || '', for_whom: form.whom, agreed_by: form.by, agreed_on: form.on, words: form.words, with_average: form.average };
    const id = idFor(values);
    save({
      found: {
        ...(!form.who && { who: 'Choose the athlete.' }),
        ...(!form.whom.trim() && { whom: 'Say who it is for.' }),
        ...(!form.by.trim() && { by: 'Type who agreed.' }),
        ...((!form.on || form.on > today || form.on < dayAfter(today, -365)) && { on: 'Give the day, within the last year.' }),
      },
      send: () => get(supabase.rpc('save_sport_portfolio', { p_school_id: school.id, p_id: id, p_values: values })),
      done: async () => { arrived(); await onSaved(); say(`The portfolio of ${form.who.name} is made. Press Print beside it.`); onClose(); },
    });
  };
  return (
    <Dialog
      open title="New portfolio" onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Make the portfolio</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <Notice tone="info">It leaves the school, so a parent or guardian must agree first, for this one use.</Notice>
      <FindLearner who={form.who} schoolId={school.id} error={wrong.who} onChoose={learner ? undefined : (who) => set({ who })} />
      <Field label="For" placeholder="A club, a scout or a university" maxLength={120} {...box('whom')} />
      <div className="ui-form">
        <Field label="Parent or guardian who agreed" maxLength={120} {...box('by')} />
        <Field label="Agreed on" type="date" max={today} {...box('on')} />
      </div>
      <Field as="textarea" rows={5} maxLength={MOST} label="What the school says of them" hint="A recommendation, if you like. Nothing about health or the family." {...box('words')} />
      <label className="sp-tick"><input type="checkbox" checked={form.average} onChange={(event) => set({ average: event.target.checked })} /><span><strong>Show the average in class</strong><span className="ui-small">Only when the parent agreed to that too.</span></span></label>
      <p className="ui-small">Their photo is on it only when the consent of this year allows photos.</p>
    </Dialog>
  );
}
