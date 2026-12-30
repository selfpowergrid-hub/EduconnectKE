import { useEffect, useState } from 'react';
import { ReceiptText, X } from 'lucide-react';
import { kes, longDate } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { Button, Choice, Field } from '../../ui';

// The bill or petty cash voucher of Finance that a cost of a bus was paid with. Who sees Finance finds it
// by any word; others by its whole number, as it stands on the paper.
//   bill    the chosen one, or null
//   seesAll whether this person sees Finance
export default function BillPicker({ school, bill, seesAll, onChange }) {
  const [text, setText] = useState('');
  const [asked, setAsked] = useState('');
  const [found, setFound] = useState([]);
  useEffect(() => { const timer = setTimeout(() => setAsked(text.trim()), 350); return () => clearTimeout(timer); }, [text]);
  const load = useLoad(!bill && asked.length > 1 ? `${school.id} ${asked}` : null, () => get(supabase.rpc('find_transport_bills', { p_school_id: school.id, p_text: asked })), setFound);
  if (bill) {
    const over = bill.noted > bill.total;
    return (
      <div>
        <div className="tr-chosen">
          <p><strong><ReceiptText size={17} aria-hidden="true" /> {bill.no}</strong><span className="ui-small">{bill.who}, {longDate(bill.day)}, {kes(bill.total)}{bill.is_void && ', made void in Finance'}</span></p>
          <Button small icon={X} onClick={() => { setText(''); onChange(null); }}>Take off</Button>
        </div>
        {over && <p className="ui-small ui-warn">More is written down for it already than it comes to: {kes(bill.noted)}.</p>}
      </div>
    );
  }
  const isThere = asked.length > 1 && load.status === 'ready';
  return (
    <div className="tr-found">
      <Field
        label="Bill or voucher in Finance" type="search" autoComplete="off" value={text} onChange={(event) => setText(event.target.value)}
        hint={seesAll ? 'Its number, or who was paid. So the money is counted once.' : 'Its number, as on the paper, once Finance has entered it.'}
      />
      {isThere && !found.length && <p className="ui-small">Finance has none like that. You can save now, and add it later.</p>}
      {asked.length > 1 && load.status === 'failed' && <p className="ui-small ui-warn">Finance did not answer. You can save now, and add it later.</p>}
      {isThere && found.length > 0 && (
        <div role="group" aria-label="Bills and vouchers" className="tr-found">
          {found.map((one) => <Choice key={one.id} type="radio" name="bill" checked={false} onChange={() => onChange(one)} label={`${one.no}, ${kes(one.total)}`} note={[one.who, longDate(one.day), one.ref && `their number ${one.ref}`, one.noted > 0 && `${kes(one.noted)} is written down for it`].filter(Boolean).join(', ')} />)}
        </div>
      )}
    </div>
  );
}
