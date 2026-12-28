import { useState } from 'react';
import '../../components/sports/sports.css';
import { get } from '../../lib/saving';
import { className, longDate } from '../../lib/format';
import { getStudentPhotoUrl } from '../../lib/imageProcessing';
import { ageOn, consentInWords, fullDate, squadName, sportYear } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Dialog, Notice, Waiting } from '../../ui';
import ConsentWindow from './ConsentWindow';

// What Sports knows about one learner: age, squads and consent.
//   onChanged  after a consent was recorded
export default function AthleteWindow({ open, id, school, access, onClose, onChanged }) {
  const year = sportYear();
  const [athlete, setAthlete] = useState(undefined);
  const load = useLoad(open ? `${school.id} ${id} ${year}` : null, () => get(supabase.rpc('get_sports_athlete', { p_school_id: school.id, p_student_id: id, p_year: year })), setAthlete);
  const [recording, setRecording] = useState(false);
  const mayEdit = access.can('sports.edit');
  // What was loaded stays on the screen while it is asked for again, so that nothing jumps.
  const isHere = !!athlete;
  const playing = isHere ? athlete.squads.filter((one) => !one.left_on) : [];
  const before = isHere ? athlete.squads.filter((one) => one.left_on) : [];
  const guardians = isHere && athlete.guardians?.length ? athlete.guardians : isHere && athlete.parent?.name ? [{ name: athlete.parent.name, phone: athlete.parent.phone }] : [];
  const earlier = isHere ? athlete.consents.filter((one) => one.year !== year) : [];
  return (
    <>
      <Dialog
        open={open} title={isHere ? athlete.name : 'Athlete'} onClose={onClose}
        footer={<>{mayEdit && isHere && <Button variant="primary" onClick={() => setRecording(true)}>{athlete.consent ? 'Change the consent' : 'Record consent'}</Button>}<Button onClick={onClose}>Close</Button></>}
      >
        {!isHere ? (load.status === 'ready' ? <p>This learner is not in one of your squads.</p> : <Waiting label="Loading" rows={5} failed={load.status === 'failed'} onRetry={load.reload} />) : (
          <>
            {load.status === 'failed' && <Notice tone="bad" action={<Button small onClick={load.reload}>Try again</Button>}>This may be out of date. Check your internet connection.</Notice>}
            <div className="sp-head">
              <dl className="sp-facts">
                <dt>Adm. no.</dt><dd>{athlete.adm_no}</dd>
                <dt>Class</dt><dd>{className(athlete.level_id, athlete.stream)}</dd>
                <dt>Date of birth</dt><dd>{athlete.date_of_birth ? `${fullDate(athlete.date_of_birth)}, ${ageOn(athlete.date_of_birth)} years` : 'Not recorded'}</dd>
                {athlete.upi_number && <><dt>UPI</dt><dd>{athlete.upi_number}</dd></>}
                {athlete.birth_cert_no && <><dt>Birth certificate</dt><dd>{athlete.birth_cert_no}</dd></>}
                {guardians.map((one, i) => <div key={i} style={{ display: 'contents' }}><dt>{i ? 'Also' : 'Parent'}</dt><dd>{[one.name, one.relationship && one.relationship !== 'guardian' && `(${one.relationship})`, one.phone].filter(Boolean).join(' ')}</dd></div>)}
              </dl>
              {athlete.photo_path && <img src={getStudentPhotoUrl(athlete.photo_path)} alt={`Photo of ${athlete.name}`} width="80" height="100" style={{ objectFit: 'cover', borderRadius: 10 }} />}
            </div>
            <div className="sp-part">
              <h3>Squads</h3>
              {playing.length ? (
                <ul className="sp-rows">
                  {playing.map((one) => <li key={one.member_id}><span><PageLink page={access.find('sports-squad')} open={{ squad: one.id }} className="ui-link">{squadName(one)}</PageLink><span className="ui-small">{[one.position, `since ${longDate(one.joined_on)}`].filter(Boolean).join(', ')}</span></span></li>)}
                </ul>
              ) : <p>Not in a squad now.</p>}
              {before.length > 0 && <p className="ui-small">Was in {before.map((one) => `${squadName(one)} from ${longDate(one.joined_on)} to ${longDate(one.left_on)}`).join('; ')}.</p>}
            </div>
            <div className="sp-part">
              <h3>Consent for {year}</h3>
              <p><Badge tone={athlete.consent?.may_play ? 'good' : 'warn'}>{consentInWords(athlete.consent)}</Badge></p>
              {athlete.consent && <p className="ui-small">{athlete.consent.given_by ? `Signed by ${athlete.consent.given_by}` : 'Signed'} on {longDate(athlete.consent.given_on)}.{athlete.consent.note ? ` ${athlete.consent.note}` : ''}</p>}
              {earlier.length > 0 && <p className="ui-small">Earlier: {earlier.map((one) => `${one.year}, ${consentInWords(one).toLowerCase()}`).join('; ')}.</p>}
            </div>
          </>
        )}
      </Dialog>
      {recording && isHere && <ConsentWindow open learners={[{ ...athlete, guardian: guardians[0]?.name }]} year={year} school={school} onClose={() => setRecording(false)} onSaved={async () => { await load.reload(); await onChanged?.(); }} />}
    </>
  );
}
