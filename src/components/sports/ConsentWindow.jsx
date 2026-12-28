import { get } from '../../lib/saving';
import { count, dayOf } from '../../lib/format';
import { CONSENT_QUESTIONS } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// To record what a parent agreed to on a signed form. For several learners whose parents answered
// the same, in one go; who answered otherwise is done alone.
//   learners  [{ student_id, name, guardian, consent }]
export default function ConsentWindow({ open, learners, year, school, onClose, onSaved }) {
  const say = useToast();
  const only = learners.length === 1 ? learners[0].consent : null;
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open, onClose,
    start: () => ({
      ...Object.fromEntries(CONSENT_QUESTIONS.map((one) => [one.id, only ? only[one.id] : null])),
      day: only?.given_on || dayOf(), note: only?.note || '',
      by: Object.fromEntries(learners.map((one) => [one.student_id, one.consent?.given_by || one.guardian || ''])),
    }),
  });

  const send = () => {
    const unsigned = learners.filter((one) => !form.by[one.student_id]?.trim());
    const unsaid = CONSENT_QUESTIONS.filter((one) => form[one.id] === null);
    save({
      found: {
        ...(unsaid.length && { answers: 'Say yes or no to each question.' }),
        ...(unsigned.length && { by: `Type who signed for ${unsigned.length > 1 ? count(unsigned.length, 'learner') : unsigned[0].name}.` }),
        ...(!form.day && { day: 'Choose the day on the form.' }), ...(form.day > dayOf() && { day: 'That day has not come yet.' }),
      },
      send: () => get(supabase.rpc('record_sport_consent', {
        p_school_id: school.id, p_year: year, p_given_on: form.day,
        p_rows: learners.map((one) => ({ student_id: one.student_id, ...Object.fromEntries(CONSENT_QUESTIONS.map((q) => [q.id, form[q.id]])), given_by: form.by[one.student_id], note: form.note })),
      })),
      done: async () => {
        await onSaved();
        say(learners.length === 1 ? `The consent of ${learners[0].name} is recorded.` : `${count(learners.length, 'consent')} recorded.`);
        onClose();
      },
    });
  };

  return (
    <Dialog
      open={open} title={learners.length === 1 ? `Consent of ${learners[0].name}, ${year}` : `Consent of ${learners.length} learners, ${year}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {learners.length > 1 && <Notice>Tick these together only when their parents gave the same answers on the forms.</Notice>}
      <div>
        {CONSENT_QUESTIONS.map((question) => (
          <div key={question.id} className="sp-answer">
            <p id={`sp-${question.id}`}>{question.question}</p>
            <div className="sp-yesno" role="radiogroup" aria-labelledby={`sp-${question.id}`}>
              {[[true, 'Yes'], [false, 'No']].map(([value, label]) => <label key={label} className="sp-chip"><input type="radio" name={question.id} checked={form[question.id] === value} onChange={() => set({ [question.id]: value })} aria-invalid={wrong.answers && form[question.id] === null ? true : undefined} />{label}</label>)}
            </div>
          </div>
        ))}
        {wrong.answers && <p className="ui-field-error">{wrong.answers}</p>}
      </div>
      <Field type="date" label="Signed on" max={dayOf()} {...box('day')} />
      <div className="sp-part">
        <h3>Signed by</h3>
        {learners.map((one, i) => (
          <Field key={one.student_id} label={learners.length === 1 ? 'Name of the parent or guardian' : one.name} value={form.by[one.student_id] || ''} error={i === learners.findIndex((other) => !form.by[other.student_id]?.trim()) ? wrong.by : undefined} autoComplete="off" onChange={(event) => set({ by: { ...form.by, [one.student_id]: event.target.value } })} />
        ))}
      </div>
      <Field label="Note" placeholder="If the parent added anything" {...box('note')} />
    </Dialog>
  );
}
