import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { bookingTime } from '../../lib/vehicles';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// There is no bus for who asked, or a booked bus does not go after all.
export default function ReasonWindow({ booking, school, onClose, onSaved }) {
  const say = useToast();
  const isAsked = booking.state === 'asked';
  const { form, box, wrong, busy, close, save } = useWindow({ open: true, onClose, start: { reason: '' } });
  const send = () => save({
    found: { ...(isAsked && !form.reason.trim() && { reason: 'Say why. The coach reads it.' }) },
    send: () => get(supabase.rpc('cancel_transport_booking', { p_school_id: school.id, p_id: booking.id, p_reason: form.reason })),
    done: async () => { await onSaved(); say(isAsked ? 'The coach sees that there is no bus.' : `${booking.bus} is free again.`); onClose(); },
  });
  return (
    <Dialog open title={isAsked ? 'There is no bus' : 'Call off this booking?'} onClose={close} onSubmit={send} footer={<><Button type="submit" variant="danger" busy={busy}>{isAsked ? 'Say so' : 'Call it off'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>{booking.what}. {bookingTime(booking)}{booking.bus ? `, ${booking.bus}` : ''}.</p>
      <Field label={isAsked ? 'Why' : 'Why, if it matters'} placeholder={isAsked ? 'Such as: both buses are away that day' : 'Such as: the match is off'} maxLength={200} {...box('reason')} />
    </Dialog>
  );
}
