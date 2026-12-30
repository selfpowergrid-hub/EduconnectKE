import { useState } from 'react';
import { HeartPulse, Megaphone, ShieldCheck } from 'lucide-react';
import '../../components/sports/sports.css';
import { get, saveProblem } from '../../lib/saving';
import { className, longDate } from '../../lib/format';
import { getStudentPhotoUrl } from '../../lib/imageProcessing';
import { ageOn, attendanceInWords, consentInWords, fullDate, isOpen, kindInWords, loadInWords, sportTerm, squadName, sportYear, termInWords, termKey, untilInWords } from '../../lib/sports';
import { LOSSES } from '../../lib/followUp';
import { kitInWords } from '../../lib/sportsKit';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Dialog, Notice, useAsk, useToast, Waiting } from '../../ui';
import Competitions from './Competitions';
import ConsentWindow from './ConsentWindow';
import NominateWindow from './NominateWindow';
import Results from './Results';
import { ClearWindow, NoteWindow } from './ReturnWindows';
import UnfitWindow from './UnfitWindow';

// What Sports knows about one learner: age, fitness, squads, training, consent, matches and testing.
//   onChanged  after a consent or a record of not fit changed
export default function AthleteWindow({ open, id, school, access, onClose, onChanged }) {
  const year = sportYear();
  const [athlete, setAthlete] = useState(undefined);
  const load = useLoad(open ? `${school.id} ${id} ${year}` : null, () => get(supabase.rpc('get_sports_athlete', { p_school_id: school.id, p_student_id: id, p_year: year })), setAthlete);
  const [form, setForm] = useState(undefined);
  const testing = useLoad(open ? `${school.id} ${id} testing` : null, () => get(supabase.rpc('get_sports_form', { p_school_id: school.id, p_student_id: id })), setForm);
  const [care, setCare] = useState(undefined);
  const caring = useLoad(open ? `${school.id} ${id} care` : null, () => get(supabase.rpc('get_sports_care', { p_school_id: school.id, p_student_id: id })), setCare);
  const [done, setDone] = useState(undefined);
  const doing = useLoad(open ? `${school.id} ${id} competitions` : null, () => get(supabase.rpc('get_sports_athlete_competitions', { p_school_id: school.id, p_student_id: id })), setDone);
  const [kit, setKit] = useState(undefined);
  const kitting = useLoad(open ? `${school.id} ${id} kit` : null, () => get(supabase.rpc('get_sports_kit_of', { p_school_id: school.id, p_student_id: id })), setKit);
  const [hurt, setHurt] = useState(null); // { what: 'record' | 'clear' | 'note', record }
  const careChanged = async () => { await caring.reload(); await onChanged?.(); };
  const [recording, setRecording] = useState(false);
  const [naming, setNaming] = useState(false);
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
              <h3>Fitness to play</h3>
              {care === undefined ? <Waiting label="Loading" rows={2} failed={caring.status === 'failed'} onRetry={caring.reload}>Whether they are fit did not load.</Waiting> : care && <Fitness care={care} name={athlete.name} school={school} access={access} onOpen={setHurt} onChanged={careChanged} />}
            </div>
            <div className="sp-part">
              <h3>Squads</h3>
              {playing.length ? (
                <ul className="sp-rows">
                  {playing.map((one) => <li key={one.member_id}><span><PageLink page={access.find('sports-squad')} open={{ squad: one.id }} className="ui-link">{squadName(one)}</PageLink><span className="ui-small">{[one.position, `since ${longDate(one.joined_on)}`].filter(Boolean).join(', ')}</span></span></li>)}
                </ul>
              ) : <p>Not in a squad now.</p>}
              {playing.length > 0 && <p><PageLink page={access.find('sports-progress-athlete')} open={{ athlete: id, term: termKey(sportTerm()) }} className="ui-link" onClick={onClose}>Goals and report, {termInWords(sportTerm())}</PageLink></p>}
              {before.length > 0 && <p className="ui-small">Was in {before.map((one) => `${squadName(one)} from ${longDate(one.joined_on)} to ${longDate(one.left_on)}`).join('; ')}.</p>}
            </div>
            {care && playing.length > 0 && (
              <div className="sp-part">
                <h3>Training</h3>
                {care.load && <p>{Number(care.load.hours)} {Number(care.load.hours) === 1 ? 'hour' : 'hours'} this week.</p>}
                {loadInWords(care.load).map((line) => <p key={line} className="ui-warn">{line}</p>)}
                <p className="ui-small">{attendanceInWords(care.attendance)}</p>
              </div>
            )}
            <div className="sp-part">
              <h3>Consent for {year}</h3>
              <p><Badge tone={athlete.consent?.may_play ? 'good' : 'warn'}>{consentInWords(athlete.consent)}</Badge></p>
              {athlete.consent && <p className="ui-small">{athlete.consent.given_by ? `Signed by ${athlete.consent.given_by}` : 'Signed'} on {longDate(athlete.consent.given_on)}.{athlete.consent.note ? ` ${athlete.consent.note}` : ''}</p>}
              {earlier.length > 0 && <p className="ui-small">Earlier: {earlier.map((one) => `${one.year}, ${consentInWords(one).toLowerCase()}`).join('; ')}.</p>}
            </div>
            {kit !== null && (
              <div className="sp-part">
                <h3>Kit of the school</h3>
                {kit === undefined ? <Waiting label="Loading the kit" rows={2} failed={kitting.status === 'failed'} onRetry={kitting.reload}>The kit did not load.</Waiting> : (
                  <>
                    {!kit.out.length && <p>Has none now.</p>}
                    {(kit.out.length > 0 || kit.lost.length > 0) && (
                      <ul className="sp-rows" aria-label="Kit of the school">
                        {kit.out.map((one) => <li key={one.id}><span>{kitInWords(one)}<span className="ui-small">{[`Since ${longDate(one.given_on)}`, one.due_on && `back by ${longDate(one.due_on)}`].filter(Boolean).join(', ')}</span></span></li>)}
                        {kit.lost.map((one) => <li key={one.id}><span>{kitInWords(one)}<span className="ui-small">{one.how === 'lost' ? 'Lost' : 'Came back broken'} on {longDate(one.ended_on)}</span></span><Badge tone={LOSSES[one.state].tone}>{LOSSES[one.state].name}</Badge></li>)}
                      </ul>
                    )}
                  </>
                )}
              </div>
            )}
            {done !== null && (
              <div className="sp-part">
                <h3>Matches and meets</h3>
                {done === undefined ? <Waiting label="Loading the matches" rows={2} failed={doing.status === 'failed'} onRetry={doing.reload}>The matches did not load.</Waiting> : <Competitions data={done} find={access.find} />}
              </div>
            )}
            <div className="sp-part">
              <h3>Testing</h3>
              {form === undefined ? <Waiting label="Loading the results" rows={2} failed={testing.status === 'failed'} onRetry={testing.reload}>The results did not load.</Waiting> : form && <Results form={form} />}
              {form?.nominations.length > 0 && <p className="ui-small">Named: {form.nominations.map((one) => `“${one.said}” (${[one.by || 'The school', one.sport].filter(Boolean).join(', ')})`).join('; ')}.</p>}
              {access.can('sports.nominate') && <div><Button small icon={Megaphone} onClick={() => setNaming(true)}>Name for the talent list</Button></div>}
            </div>
          </>
        )}
      </Dialog>
      {hurt?.what === 'record' && isHere && <UnfitWindow learner={{ student_id: id, name: athlete.name }} school={school} access={access} onClose={() => { setHurt(null); caring.reload(); }} onSaved={careChanged} />}
      {hurt?.what === 'clear' && isHere && <ClearWindow record={{ ...hurt.record, name: athlete.name }} school={school} onClose={() => { setHurt(null); caring.reload(); }} onSaved={careChanged} />}
      {hurt?.what === 'note' && isHere && <NoteWindow record={{ ...hurt.record, name: athlete.name }} school={school} onClose={() => { setHurt(null); caring.reload(); }} onSaved={careChanged} />}
      {naming && isHere && <NominateWindow learner={{ student_id: id, name: athlete.name }} schoolId={school.id} onClose={() => setNaming(false)} onSaved={testing.reload} />}
      {recording && isHere && <ConsentWindow open learners={[{ ...athlete, guardian: guardians[0]?.name }]} year={year} school={school} onClose={() => setRecording(false)} onSaved={async () => { await load.reload(); await onChanged?.(); }} />}
    </>
  );
}

// Whether they may play, and what has kept them out before. What is wrong shows only to who has
// health details.
function Fitness({ care, name, school, access, onOpen, onChanged }) {
  const ask = useAsk();
  const say = useToast();
  const health = access.can('sports.health');
  const open = care.not_fit.filter((one) => isOpen(one));
  const past = care.not_fit.filter((one) => !isOpen(one));
  const what = (record) => record.health && [`${kindInWords(record.health.kind)}${record.health.sport ? `, ${record.health.sport}` : ''}`, ...record.health.notes.map((note) => note.note)].join('. ');
  const withdraw = async (record) => {
    if (!await ask({ title: `Take back this record of ${name}?`, action: 'Take it back', danger: true, body: 'Use this for a mistake.' })) return;
    try {
      await get(supabase.rpc('withdraw_sport_unfit', { p_school_id: school.id, p_id: record.id }));
      await onChanged();
      say('The record is taken back.');
    } catch (error) {
      say(saveProblem(error), 'bad');
    }
  };
  return (
    <>
      {!open.length && <p><Badge tone="good">Fit to play</Badge></p>}
      {open.map((record) => (
        <div key={record.id} className="sp-record">
          <p><Badge tone="bad">Not fit</Badge> {untilInWords(record)}</p>
          <p>{record.restriction}</p>
          {record.health && <p className="ui-small">{what(record)}</p>}
          <div className="sp-acts">
            {health && !record.cleared_on && <Button small icon={ShieldCheck} onClick={() => onOpen({ what: 'clear', record })}>Fit again</Button>}
            {health && <Button small variant="quiet" onClick={() => onOpen({ what: 'note', record })}>Add a note</Button>}
            {record.may_withdraw && <Button small variant="quiet" onClick={() => withdraw(record)}>Take back</Button>}
          </div>
        </div>
      ))}
      {care.may_record && <div><Button small icon={HeartPulse} onClick={() => onOpen({ what: 'record' })}>Mark not fit</Button></div>}
      {past.length > 0 && <p className="ui-small">Out before: {past.map((one) => `${longDate(one.from_day)} to ${longDate(one.last_day)}${one.health ? `, ${kindInWords(one.health.kind).toLowerCase()}` : ''}`).join('; ')}.</p>}
    </>
  );
}
