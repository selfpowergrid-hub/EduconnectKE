import { get } from '../../lib/saving';
import { figureWithUnit, markInWords, readFigure, readMark, termInWords } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

const WORDS = 'words';

// A goal of an athlete for a term: a result to reach, or something in words.
//   goal    the one that is changed, or null for a new one
//   athlete { student_id, name }. term: { year, term }
//   sports  those that this person may set goals in, with their events: [{ id, name, events }]
//   tests   the fitness tests: [{ id, name, unit, best, lowest, highest, own }]
export default function GoalWindow({ goal, athlete, term, sports, tests, school, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const startOf = () => {
    if (!goal) return { sport: sports.length === 1 ? sports[0].id : '', what: '', target: '', words: '' };
    const target = goal.words ? '' : goal.measured === 'time' && goal.target < 60 ? String(goal.target) : (goal.measured ? markInWords(goal.target, goal.measured) : figureWithUnit(goal.target, goal.unit)).replace(/^level | (s|m|cm|kg)$/g, '');
    return { sport: goal.sport_id, what: goal.event_id ? `event ${goal.event_id}` : goal.test_id ? `test ${goal.test_id}` : WORDS, target, words: goal.words || '' };
  };
  const { form, box, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: startOf });
  const events = sports.find((one) => one.id === form.sport)?.events || [];
  const event = events.find((one) => form.what === `event ${one.id}`);
  const test = tests.find((one) => form.what === `test ${one.id}`);
  const typed = form.target.trim();
  const read = !typed ? null : event ? readMark(typed, event) : test ? readFigure(typed, test) : null;
  const inWords = (value) => (event ? markInWords(value, event.measured) : figureWithUnit(value, test.unit));
  const one = event || test;
  const isDone = one && one.own !== null && read && !read.error && read.value !== null && (one.best === 'less' ? one.own <= read.value : one.own >= read.value);
  const known = one && (one.own === null ? 'They have no result in it yet.' : `Their best is ${inWords(one.own)}.`);
  const hint = one && [known, isDone && 'They have reached this before.', read && !read.error && event?.measured === 'time' && read.value >= 60 && `Read as ${inWords(read.value)}.`].filter(Boolean).join(' ');

  const send = () => {
    const values = {
      student_id: athlete.student_id, sport_id: form.sport, year: term.year, term: term.term,
      event_id: event?.id || '', test_id: test?.id || '', target: one && read && !read.error && read.value !== null ? String(read.value) : '', words: form.what === WORDS ? form.words : '',
    };
    const id = goal?.id || idFor(values);
    save({
      found: {
        ...(!form.sport && { sport: 'Choose the sport.' }),
        ...(!form.what && { what: 'Choose what the goal is.' }),
        ...(one && (!typed ? { target: 'Type the result to reach.' } : read?.error && { target: read.error })),
        ...(form.what === WORDS && !form.words.trim() && { words: 'Say what the goal is.' }),
      },
      send: () => get(supabase.rpc('save_sport_goal', { p_school_id: school.id, p_id: id, p_values: values })),
      done: async () => { arrived(); await onSaved(); say(goal ? 'The goal is changed.' : 'The goal is set.'); onClose(); },
    });
  };

  return (
    <Dialog
      open title={goal ? 'Change the goal' : `A goal for ${termInWords(term)}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>{goal ? 'Save' : 'Set the goal'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>For <strong>{athlete.name}</strong>{sports.length === 1 ? `, ${sports[0].name}` : ''}.</p>
      {sports.length > 1 && !goal && (
        <Field as="select" label="Sport" value={form.sport} error={wrong.sport} onChange={(e) => set({ sport: e.target.value, what: form.what.startsWith('event') ? '' : form.what })}>
          <option value="">Choose the sport</option>
          {sports.map((sport) => <option key={sport.id} value={sport.id}>{sport.name}</option>)}
        </Field>
      )}
      <Field as="select" label="The goal is" value={form.what} error={wrong.what} onChange={(e) => set({ what: e.target.value, target: '' })}>
        <option value="">Choose</option>
        <option value={WORDS}>Something in words</option>
        {events.length > 0 && <optgroup label="A result in an event">{events.map((each) => <option key={each.id} value={`event ${each.id}`}>{each.name}</option>)}</optgroup>}
        {tests.length > 0 && <optgroup label="A figure in a fitness test">{tests.map((each) => <option key={each.id} value={`test ${each.id}`}>{each.name}</option>)}</optgroup>}
      </Field>
      {one && <Field label={one.best === 'less' ? 'To reach, or less' : 'To reach, or more'} placeholder={event ? (event.measured === 'distance' ? 'Such as 4.52' : event.measured === 'score' ? 'Such as 72' : 'Such as 12.4 or 2:05.3') : test.unit === 'min' ? 'Such as 2:05' : undefined} hint={hint || undefined} {...box('target')} />}
      {form.what === WORDS && <Field as="textarea" rows={2} maxLength={160} label="Goal" hint="Such as: come to every training, or learn the start from blocks. Not about health: it goes home in the report." {...box('words')} />}
      {one && <p className="ui-small">The app sees from the results whether it is reached.</p>}
    </Dialog>
  );
}
