import { useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { saveExcel } from '../../lib/excel';
import { usePhotos } from '../../lib/photos';
import { className, count, dayOf, longDate } from '../../lib/format';
import { printTeam } from '../../lib/printSports';
import { get } from '../../lib/saving';
import { ageOn, reasonsAgainst, squadName } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { Button, Dialog, Field, Notice, useToast, Waiting } from '../../ui';

// The team for a match or a meet, from the members of a squad. Who may not be picked is shown with
// the reason, and cannot be ticked. The list is printed or saved, not kept in the app.
// Who is not fit on the day of the match may not be picked, so the list waits to know.
export default function TeamList({ open, squad, school, onClose }) {
  const say = useToast();
  const today = dayOf();
  const [form, setForm] = useState({ occasion: '', born: squad.born_from || '', on: today, away: false, out: [] });
  const day = form.on || today;
  const set = (values) => setForm((was) => ({ ...was, ...values }));
  const [logo, setLogo] = useState(null);
  // Print waits for the logo, so that it is not left off. A school without one, or a lost connection, still prints.
  const crest = useLoad(open ? school.id : null, async () => (await supabase.from('school_information').select('logo_url').eq('school_id', school.id).maybeSingle()).data?.logo_url || null, setLogo);
  const photos = usePhotos(open ? squad.members.map((one) => one.photo_path) : []);
  const [problem, setProblem] = useState('');
  const [records, setRecords] = useState([]);
  const unfit = useLoad(open ? `${school.id} unfit` : null, () => get(supabase.rpc('get_sports_not_fit', { p_school_id: school.id, p_past: false })), setRecords);
  const isKnown = unfit.status === 'ready';
  const members = squad.members.map((one) => ({ ...one, reasons: reasonsAgainst({ ...one, not_fit: records.filter((record) => record.student_id === one.student_id) }, { ...form, on: day }) }));
  const left = new Set(form.out);
  const picked = members.filter((one) => !one.reasons.length && !left.has(one.member_id));
  const barred = members.filter((one) => one.reasons.length);
  const flip = (id) => set({ out: left.has(id) ? form.out.filter((one) => one !== id) : [...form.out, id] });
  const nobody = () => { setProblem('Tick at least one player.'); return false; };

  const print = () => {
    if (!picked.length) return nobody();
    if (photos.status === 'failed') {
      setProblem('The photos did not load. Check your internet connection, then press Print again.');
      photos.reload();
      return false;
    }
    setProblem('');
    const opened = printTeam({
      school, logo, squad, occasion: form.occasion.trim(), born: form.born, day, match: day === today ? '' : day,
      members: picked.map((one) => ({ ...one, photo: photos.of(one.photo_path) })),
    });
    if (!opened) setProblem('The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.');
    return opened;
  };
  const excel = async () => {
    if (!picked.length) return nobody();
    setProblem('');
    try {
      await saveExcel({
        name: `Team ${squadName(squad)}`, sheet: 'Team',
        headings: ['Adm. no.', 'Name', 'Class', 'Date of birth', 'Age', 'UPI', 'Birth certificate', 'Position or event'],
        rows: picked.map((one) => [one.adm_no, one.name, className(one.level_id, one.stream), one.date_of_birth ? longDate(one.date_of_birth, new Date(0)) : '', ageOn(one.date_of_birth, day) ?? '', one.upi_number || '', one.birth_cert_no || '', one.position || '']),
      });
    } catch (error) {
      console.error('The Excel file was not made:', error);
      say('The Excel file was not made. Check your internet connection, then try again.', 'bad');
    }
    return true;
  };

  return (
    <Dialog
      open={open} className="ui-dialog-wide" title={`Team list, ${squadName(squad)}`} onClose={onClose}
      footer={<><Button variant="primary" icon={Printer} disabled={crest.status === 'loading' || photos.status === 'loading' || !isKnown} onClick={print}>Print the list</Button><Button icon={FileSpreadsheet} disabled={!isKnown} onClick={excel}>Excel</Button><Button onClick={onClose}>Close</Button></>}
    >
      {problem && <Notice tone="bad">{problem}</Notice>}
      <div className="ui-form">
        <Field label="For which match or meet" placeholder="Such as County games, Term 1" value={form.occasion} onChange={(event) => set({ occasion: event.target.value })} />
        <Field type="date" label="Born on or after" hint="The age rule of this competition" value={form.born} onChange={(event) => set({ born: event.target.value })} />
        <Field type="date" label="Day of the match" hint="Who is not fit that day cannot be picked" min={today} value={form.on} onChange={(event) => set({ on: event.target.value })} />
      </div>
      <label className="sp-tick"><input type="checkbox" checked={form.away} onChange={(event) => set({ away: event.target.checked })} />The team goes away from school</label>
      {!isKnown ? <Waiting label="Checking who is fit" rows={5} failed={unfit.status === 'failed'} onRetry={unfit.reload}>Who is not fit did not load, so the list cannot be made.</Waiting> : <div className="sp-pick-head">
        <p><strong>{count(picked.length, 'player')}</strong>{barred.length > 0 && `, ${count(barred.length, 'member')} may not play`}</p>
        {left.size > 0 && <Button small variant="quiet" onClick={() => set({ out: [] })}>Tick all who may play</Button>}
      </div>}
      {!isKnown ? null : !squad.members.length ? <p>Nobody is in this squad yet.</p> : (
        <ul className="sp-pick" aria-label="Players">
          {members.map((one) => (
            <li key={one.member_id}>
              <label className="sp-tick">
                <input type="checkbox" checked={!one.reasons.length && !left.has(one.member_id)} disabled={one.reasons.length > 0} onChange={() => flip(one.member_id)} />
                <span><strong>{one.name}</strong><span className="ui-small">{[one.adm_no, one.position].filter(Boolean).join(', ')}</span>{one.reasons.length > 0 && <span className="ui-warn ui-small">{one.reasons.join('. ')}</span>}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
