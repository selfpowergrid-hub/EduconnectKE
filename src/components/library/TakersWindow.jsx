import { count, subjectName } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Notice, useToast } from '../../ui';

const WHY = { yes: '', likely: 'Has marks in it', no: '', null: '' };

// The window to say who takes a subject that not everyone in the class takes.
//   year   for which year.   onSaved  asks for the class again
export default function TakersWindow({ open, school, klass, name, subject, year, onClose, onSaved }) {
  const say = useToast();
  const start = () => ({ ids: klass.learners.filter((one) => ['yes', 'likely'].includes(klass.takes(one, subject))).map((one) => one.id) });
  const { form, set, wrong, busy, close, save } = useWindow({ open, onClose, start });
  const taking = new Set(form.ids);
  const changed = klass.learners.filter((one) => klass.takes(one, subject) !== (taking.has(one.id) ? 'yes' : 'no'));
  const send = () => save({
    send: () => get(supabase.rpc('save_library_takers', { p_school_id: school.id, p_year: year, p_rows: changed.map((one) => ({ student_id: one.id, subject_id: subject.id, takes: taking.has(one.id) })) })),
    done: async () => { await onSaved(); say(`${count(taking.size, 'learner takes', 'learners take')} ${subjectName(subject.name)}.`); onClose(); },
  });
  return (
    <Dialog
      open={open} className="ui-dialog-wide" title={`Who takes ${subjectName(subject.name)}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy} disabled={!changed.length}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="lb-picked">
        <p role="status"><strong>{taking.size} of {klass.learners.length}</strong> in {name}, {year}</p>
        <span className="ui-actions">
          {taking.size < klass.learners.length && <Button small onClick={() => set({ ids: klass.learners.map((one) => one.id) })}>Everyone</Button>}
          {taking.size > 0 && <Button small onClick={() => set({ ids: [] })}>Nobody</Button>}
        </span>
      </div>
      <ul className="lb-who lb-who-two" aria-label={`Learners of ${name}`}>
        {klass.learners.map((learner) => (
          <li key={learner.id}>
            <label className="lb-tick">
              <input type="checkbox" checked={taking.has(learner.id)} onChange={(event) => set({ ids: event.target.checked ? [...form.ids, learner.id] : form.ids.filter((id) => id !== learner.id) })} />
              <span><strong>{learner.name}</strong><span className="ui-small">{[learner.adm_no, WHY[klass.takes(learner, subject)]].filter(Boolean).join(' · ')}</span></span>
            </label>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
