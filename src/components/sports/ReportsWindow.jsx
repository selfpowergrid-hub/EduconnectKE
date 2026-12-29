import { useState } from 'react';
import { Printer } from 'lucide-react';
import { count } from '../../lib/format';
import { printReports } from '../../lib/printSports';
import { get } from '../../lib/saving';
import { termInWords } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { Button, Dialog, Notice, useToast, Waiting } from '../../ui';

const AT_ONCE = 50;

// Gets the reports of many athletes ready, and then prints them. Two steps, because a browser
// only opens a window to print right after a press.
//   athletes  ids, in the order in which they are printed
export default function ReportsWindow({ athletes, term, school, onClose }) {
  const say = useToast();
  const [ready, setReady] = useState(null);
  const load = useLoad(`${school.id} ${term.year} ${term.term} ${athletes.length}`, async () => {
    const parts = [];
    for (let i = 0; i < athletes.length; i += AT_ONCE) parts.push(athletes.slice(i, i + AT_ONCE));
    const reports = [];
    // One after the other: a school with hundreds of athletes would ask too much at once.
    for (const part of parts) reports.push(...await get(supabase.rpc('get_sports_term_reports', { p_school_id: school.id, p_student_ids: part, p_year: term.year, p_term: term.term })));
    const about = await supabase.from('school_information').select('logo_url').eq('school_id', school.id).maybeSingle();
    return { reports, logo: about.data?.logo_url || null };
  }, setReady);
  const silent = ready ? ready.reports.filter((one) => !one.reviews.length).length : 0;
  const print = () => {
    if (printReports({ school, logo: ready.logo, reports: ready.reports })) onClose();
    else say('The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.', 'bad');
  };
  return (
    <Dialog
      open title={`Print reports, ${termInWords(term)}`} onClose={onClose}
      footer={<><Button variant="primary" icon={Printer} disabled={!ready?.reports.length} onClick={print}>Print {ready ? count(ready.reports.length, 'report') : ''}</Button><Button onClick={onClose}>Cancel</Button></>}
    >
      {!ready ? <Waiting label="Getting the reports ready" rows={3} failed={load.status === 'failed'} onRetry={load.reload}>The reports did not load.</Waiting> : (
        <>
          <p>One page for each athlete, to go home with the report card.</p>
          {silent > 0 && <Notice tone="warn">{count(silent, 'report has', 'reports have')} no words of the coach yet.</Notice>}
        </>
      )}
    </Dialog>
  );
}
