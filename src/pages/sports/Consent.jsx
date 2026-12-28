import { useState } from 'react';
import { ClipboardCheck, ListChecks, PenLine, Printer } from 'lucide-react';
import '../../components/sports/sports.css';
import Listing from '../../components/common/Listing';
import ConsentWindow from '../../components/sports/ConsentWindow';
import { className, count, longDate } from '../../lib/format';
import { printConsentForms } from '../../lib/printSports';
import { get } from '../../lib/saving';
import { consentInWords, squadName, sportYear } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { together, useLoad } from '../../lib/useLoad';
import { Badge, Button, Field, Notice, Waiting } from '../../ui';

const SHOW = {
  label: 'Show', start: 'missing',
  options: {
    missing: { name: 'No form yet', test: (one) => !one.consent, none: 'Every athlete has a form.' },
    no: { name: 'May not play, travel or be photographed', test: (one) => one.consent && !(one.consent.may_play && one.consent.may_travel && one.consent.may_photo), none: 'No parent has said no to anything.' },
    signed: { name: 'With a form', test: (one) => !!one.consent, none: 'No form is recorded yet.' },
    all: { name: 'All athletes' },
  },
};

// Sports, Consent: what each parent agreed to for a year of sport, and the forms for them to sign.
export default function Consent({ school }) {
  const thisYear = sportYear();
  const [year, setYear] = useState(thisYear);
  const [rows, setRows] = useState([]);
  const [paper, setPaper] = useState({});
  const list = useLoad(`${school.id} ${year}`, () => get(supabase.rpc('get_sports_athletes', { p_school_id: school.id, p_year: year })), (found) => setRows(found.map((one) => ({ ...one, id: one.student_id }))));
  // What the forms say, and the logo of the school. The paper is good without the logo.
  const own = useLoad(school.id, async () => {
    const [words, info] = await Promise.all([
      get(supabase.rpc('get_sports_consent_words', { p_school_id: school.id })),
      supabase.from('school_information').select('logo_url').eq('school_id', school.id).maybeSingle(),
    ]);
    return { words, logo: info.data?.logo_url };
  }, setPaper);
  const load = together(list, own);
  const [ticked, setTicked] = useState([]);
  const [recording, setRecording] = useState(null);
  const [blocked, setBlocked] = useState(false);
  const chosen = rows.filter((one) => ticked.includes(one.student_id));
  const flip = (id) => setTicked((was) => (was.includes(id) ? was.filter((one) => one !== id) : [...was, id]));
  const print = (learners) => setBlocked(!printConsentForms({ school, logo: paper.logo, year, words: paper.words, learners }));
  const signedBy = (consent) => `${consent.given_by}, ${longDate(consent.given_on)}`;

  return (
    <div className="ui ui-page" data-department="sports">
      {blocked && <Notice tone="bad">The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.</Notice>}
      <Listing
        key={year} title="Athletes" rows={rows} textOf={(one) => `${one.name} ${one.adm_no} ${one.squads.map(squadName).join(' ')}`} placeholder="Name, number or squad" filter={SHOW}
        first={(
          <Field as="select" label="Year of sport" value={year} onChange={(event) => { setTicked([]); setYear(Number(event.target.value)); }}>
            {[thisYear - 1, thisYear, thisYear + 1].map((one) => <option key={one} value={one}>{one}</option>)}
          </Field>
        )}
        instead={load.status !== 'ready' && <Waiting label="Loading the athletes" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The athletes did not load.</Waiting>}
        describe={(found) => `${count(found.length, 'athlete')}${chosen.length ? `, ${chosen.length} ticked` : ''}`}
        actions={(found) => (
          <>
            {found.length > 0 && <Button icon={ListChecks} onClick={() => setTicked(found.every((one) => ticked.includes(one.student_id)) ? [] : found.map((one) => one.student_id))}>{found.every((one) => ticked.includes(one.student_id)) ? 'Untick all' : 'Tick all'}</Button>}
            <Button icon={Printer} disabled={!(chosen.length || found.length) || load.status !== 'ready'} onClick={() => print(chosen.length ? chosen : found)}>{chosen.length ? `Print ${count(chosen.length, 'form')}` : 'Print forms for these'}</Button>
            <Button icon={PenLine} variant="primary" disabled={!chosen.length} onClick={() => setRecording(chosen)}>{chosen.length ? `Record for ${count(chosen.length, 'learner')}` : 'Record what was signed'}</Button>
          </>
        )}
        empty={{ icon: ClipboardCheck, title: 'No athletes yet', text: 'Whoever is added to a squad shows here.' }}
        columns={[
          {
            key: 'name', label: 'Name',
            render: (one) => <label className="sp-tick"><input type="checkbox" checked={ticked.includes(one.student_id)} onChange={() => flip(one.student_id)} /><span><strong>{one.name}</strong><span className="ui-small">{[one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span></span></label>,
          },
          { key: 'consent', label: 'Consent', render: (one) => <Badge tone={one.consent?.may_play ? 'good' : 'warn'}>{consentInWords(one.consent)}</Badge> },
          { key: 'by', label: 'Signed by', isWide: true, render: (one) => (one.consent ? signedBy(one.consent) : '') },
          { key: 'record', label: '', align: 'right', render: (one) => <Button small variant="quiet" aria-label={`Record the consent of ${one.name}`} onClick={() => setRecording([one])}>{one.consent ? 'Change' : 'Record'}</Button> },
        ]}
      />
      {recording && <ConsentWindow open learners={recording} year={year} school={school} onClose={() => setRecording(null)} onSaved={async () => { setTicked([]); await list.reload(); }} />}
    </div>
  );
}
