import { get } from '../../lib/saving';
import { termInWords } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

const MOST = 600;

// What the coach writes in the report of an athlete.
//   review  { sport_id, sport, words }: words is '' when nothing is written yet
export default function ReviewWindow({ review, athlete, term, school, onClose, onSaved }) {
  const say = useToast();
  const { form, box, wrong, busy, close, save } = useWindow({ open: true, onClose, start: { words: review.words } });
  const words = form.words.trim();
  const send = () => save({
    found: { ...(!words && !review.words && { words: 'Write a few words.' }) },
    send: () => get(supabase.rpc('save_sport_review', { p_school_id: school.id, p_student_id: athlete.student_id, p_sport_id: review.sport_id, p_year: term.year, p_term: term.term, p_words: words, p_was: review.words })),
    done: async () => { await onSaved(); say(words ? 'Your words are in the report.' : 'The words are taken out of the report.'); onClose(); },
  });
  return (
    <Dialog
      open title={`${review.sport}, ${termInWords(term)}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <Field
        as="textarea" rows={6} maxLength={MOST} label={`About ${athlete.name}`}
        hint="What went well, and what to work on next. Nothing about health: it goes home, and shows in the parent portal at once when the school has that on." {...box('words')}
      />
      <p className="ui-small">{MOST - form.words.length} letters left</p>
    </Dialog>
  );
}
