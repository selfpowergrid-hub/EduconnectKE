import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// The window to write beside a line of the textbook report, below a class or below the year.
//   about   { level_id, stream, kind, subject, text, name }: which line, and what is there now
//   onDone  asks for the report again
export default function RemarkWindow({ open, school, year, about, onDone, onClose }) {
  const say = useToast();
  const { form, box, wrong, busy, close, save } = useWindow({ open, onClose, start: { text: about.text || '' } });
  const isYear = !about.kind;
  const typed = form.text.trim();
  const send = () => save({
    send: () => get(supabase.rpc('save_library_remark', { p_school_id: school.id, p_year: year, p_level_id: about.level_id, p_stream: about.stream, p_kind: about.kind, p_subject: about.subject, p_text: typed })),
    done: async () => { await onDone(); say(typed ? 'Saved.' : 'It is taken away.'); onClose(); },
  });
  return (
    <Dialog
      open={open} title={`${isYear ? 'Notes' : about.kind === 'roll' ? 'Note' : 'Remark'} for ${about.name}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy} disabled={typed === (about.text || '')}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <Field as="textarea" rows={isYear ? 8 : 4} label={isYear ? 'Your notes' : 'What the reader should know'} hint={isYear ? 'Each line becomes a note with a number' : 'It is printed in the report. Empty it to take it away'} maxLength={isYear ? 5000 : 1000} {...box('text')} />
    </Dialog>
  );
}
