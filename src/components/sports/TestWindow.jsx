import { get } from '../../lib/saving';
import { figure, MEASURES, readFigure, UNITS } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, Notice, useToast } from '../../ui';

// A fitness test: what it measures, in what, and which figures can be right.
//   test  the one to change, or null
export default function TestWindow({ test, school, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open: true, onClose,
    start: () => (test
      ? { name: test.name, measures: test.measures, unit: test.unit, best: test.best || 'less', lowest: figure(test.lowest, test.unit), highest: figure(test.highest, test.unit), isUsed: test.is_active }
      : { name: '', measures: '', unit: '', best: '', lowest: '', highest: '', isUsed: true }),
  });
  const isBody = form.measures === 'body';
  // A limit is read as a figure of the unit, without limits of its own.
  const limit = (text) => readFigure(text, { unit: form.unit, lowest: -Infinity, highest: Infinity });

  const send = () => {
    const name = form.name.trim();
    const low = limit(form.lowest);
    const high = limit(form.highest);
    const values = { name, measures: form.measures, unit: form.unit, best: isBody ? null : form.best, lowest: low.value, highest: high.value, is_active: form.isUsed };
    const id = test?.id || idFor(values);
    save({
      found: {
        ...(!name && { name: 'Type the name of the test.' }),
        ...(!form.measures && { measures: 'Choose what it measures.' }),
        ...(!form.unit && { unit: 'Choose what it is measured in.' }),
        ...(!isBody && !form.best && { best: 'Say which is better.' }),
        ...(form.unit && (low.error || low.value === null) && { lowest: low.error || 'Type the smallest figure that can be right.' }),
        ...(form.unit && (high.error || high.value === null) && { highest: high.error || 'Type the largest figure that can be right.' }),
      },
      send: () => get(supabase.rpc('save_sport_test', { p_school_id: school.id, p_id: id, p_values: values })),
      done: async () => {
        arrived();
        await onSaved();
        say(test ? 'Saved.' : `The test “${name}” is added.`);
        onClose();
      },
    });
  };

  return (
    <Dialog
      open title={test ? test.name : 'Add a test'} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {test?.used && <p>Figures have been typed for this test, so what it measures and in what stay as they are.</p>}
      <Field label="Name of the test" maxLength={60} placeholder="Such as Beep test" {...box('name')} />
      <div className="ui-form">
        <Field as="select" label="Measures" disabled={test?.used} {...box('measures')}>
          <option value="">Choose</option>
          {Object.entries(MEASURES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </Field>
        <Field as="select" label="Measured in" disabled={test?.used} {...box('unit')} onChange={(event) => set({ unit: event.target.value, lowest: '', highest: '' })}>
          <option value="">Choose</option>
          {Object.entries(UNITS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </Field>
        {!isBody && (
          <Field as="select" label="Which is better?" disabled={test?.used} {...box('best')}>
            <option value="">Choose</option>
            <option value="less">Less, as with a time</option>
            <option value="more">More, as with a jump</option>
          </Field>
        )}
      </div>
      <div className="ui-form">
        <Field label="Smallest figure that can be right" hint={form.unit === 'min' ? 'Minutes and seconds, such as 1:00' : undefined} inputMode="text" {...box('lowest')} />
        <Field label="Largest figure that can be right" hint={form.unit === 'min' ? 'Such as 15:00' : undefined} inputMode="text" {...box('highest')} />
      </div>
      <p className="ui-small">A figure outside these two is refused, so that a slip of the finger is caught.</p>
      {test && <Choice type="checkbox" label="Use this test" note="Without the tick it is left out of new testing days. Its figures stay." checked={form.isUsed} onChange={(event) => set({ isUsed: event.target.checked })} />}
    </Dialog>
  );
}
