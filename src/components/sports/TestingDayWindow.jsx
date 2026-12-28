import { byClass } from '../../lib/schoolLevels';
import { get } from '../../lib/saving';
import { className, dayOf } from '../../lib/format';
import { MEASURES } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// The window to set up a testing day, or change one: its name, day, classes and tests.
//   day      the testing day to change, or null
//   classes  [{ level_id, learners }]. tests: all of the school, from get_sports_tests
export default function TestingDayWindow({ day, classes, tests, school, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const usable = tests.filter((one) => one.is_active || day?.test_ids.includes(one.id));
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open: true, onClose,
    start: () => (day ? { name: day.name, day: day.day, levels: day.level_ids, tests: day.test_ids } : { name: '', day: dayOf(), levels: [], tests: usable.map((one) => one.id) }),
  });
  const listed = [...classes, ...(day?.level_ids || []).filter((id) => !classes.some((one) => one.level_id === id)).map((id) => ({ level_id: id, learners: 0 }))].sort(byClass);
  const flip = (key, id) => set({ [key]: form[key].includes(id) ? form[key].filter((one) => one !== id) : [...form[key], id] });
  const learners = listed.reduce((sum, one) => sum + (form.levels.includes(one.level_id) ? one.learners : 0), 0);

  const send = () => {
    const name = form.name.trim();
    const values = { name, day: form.day, level_ids: form.levels, test_ids: form.tests };
    const id = day?.id || idFor(values);
    save({
      found: {
        ...(!name && { name: 'Type a name, such as Term 1 testing.' }),
        ...(!form.day && { day: 'Choose the day.' }),
        ...(!form.levels.length && { levels: 'Tick at least one class.' }),
        ...(!form.tests.length && { tests: 'Tick at least one test.' }),
      },
      send: () => get(supabase.rpc('save_sport_testing_day', { p_school_id: school.id, p_id: id, p_values: values })),
      done: async () => {
        arrived();
        await onSaved(id);
        say(day ? 'Saved.' : `“${name}” is set up. Type the figures, or print blank sheets.`);
        onClose();
      },
    });
  };

  return (
    <Dialog
      open title={day ? `Change ${day.name}` : 'New testing day'} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field label="Name" placeholder="Such as Term 1 testing" maxLength={80} {...box('name')} />
        <Field type="date" label="Day" {...box('day')} />
      </div>
      <fieldset className="sp-chips">
        <legend>Classes{learners ? `: ${learners} learners` : ''}</legend>
        {listed.map((one) => <label key={one.level_id} className="sp-chip"><input type="checkbox" checked={form.levels.includes(one.level_id)} onChange={() => flip('levels', one.level_id)} aria-invalid={wrong.levels ? true : undefined} />{className(one.level_id)}</label>)}
      </fieldset>
      {wrong.levels && <p className="ui-field-error">{wrong.levels}</p>}
      <fieldset className="sp-chips">
        <legend>Tests</legend>
        {usable.map((one) => <label key={one.id} className="sp-chip" title={MEASURES[one.measures]}><input type="checkbox" checked={form.tests.includes(one.id)} onChange={() => flip('tests', one.id)} aria-invalid={wrong.tests ? true : undefined} />{one.name}</label>)}
      </fieldset>
      {wrong.tests && <p className="ui-field-error">{wrong.tests}</p>}
    </Dialog>
  );
}
