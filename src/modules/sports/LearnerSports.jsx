import { useState } from 'react';
import { Megaphone } from 'lucide-react';
import '../../components/sports/sports.css';
import NominateWindow from '../../components/sports/NominateWindow';
import { count, longDate } from '../../lib/format';
import { kitInWords } from '../../lib/sportsKit';
import { attendanceInWords, consentInWords, inSentence, isOpen, lastTesting, markInWords, sportTerm, sportYear, squadName, termInWords, termKey, untilInWords } from '../../lib/sports';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Section } from '../../ui';

// What the page of a learner shows for Sports. The figures come from learner.js.
export default function LearnerSports({ figures: athlete, about, find }) {
  const playing = athlete.squads.filter((one) => !one.left_on);
  const before = athlete.squads.filter((one) => one.left_on);
  const squad = find('sports-squad');
  const consent = athlete.consent;
  const last = athlete.form ? lastTesting(athlete.form) : null;
  const [naming, setNaming] = useState(false);
  const term = sportTerm();
  const done = athlete.done;
  const bests = done?.bests.slice(0, 3).map((one) => `${one.event} ${markInWords(one.best, one.measured)}`).join(', ');
  const took = done && [done.played > 0 && `${count(done.played, 'match or meet', 'matches and meets')} in ${done.year}`, done.medals.length > 0 && count(done.medals.length, 'medal')].filter(Boolean).join(', ');
  const competed = [took && `${took}.`, bests && `Best: ${bests}.`].filter(Boolean).join(' ');
  return (
    <Section title="Sports" actions={<PageLink page={find('sports-athletes')} open={{ athlete: athlete.student_id }} className="ui-button ui-button-small ui-button-secondary">Open in Sports</PageLink>}>
      {athlete.care?.not_fit.filter((one) => isOpen(one)).map((one) => <p key={one.id}><Badge tone="bad">Not fit</Badge> {one.restriction} ({inSentence(untilInWords(one))})</p>)}
      {playing.length > 0 ? (
        <ul className="sp-rows" aria-label="Squads">
          {playing.map((one) => <li key={one.member_id}><span><PageLink page={squad} open={{ squad: one.id }} className="ui-link">{squadName(one)}</PageLink><span className="ui-small">{[one.position, `since ${longDate(one.joined_on)}`].filter(Boolean).join(', ')}</span></span></li>)}
        </ul>
      ) : <p>Not in a squad now.</p>}
      {playing.length > 0 && <p><Badge tone={consent?.may_play ? 'good' : 'warn'}>{consent ? consentInWords(consent) : `No consent form for ${sportYear()}`}</Badge></p>}
      {before.length > 0 && <p className="ui-small">Was in {before.map((one) => `${squadName(one)} until ${longDate(one.left_on)}`).join(', ')}.</p>}
      {playing.length > 0 && athlete.care && <p className="ui-small">{attendanceInWords(athlete.care.attendance)}</p>}
      {athlete.kit?.out.length > 0 && <p className="ui-small">Has kit of the school: {athlete.kit.out.map(kitInWords).join('; ')}.</p>}
      {athlete.kit?.lost.length > 0 && <p className="ui-small ui-warn">Lost or broken, and not settled: {athlete.kit.lost.map(kitInWords).join('; ')}.</p>}
      {competed && <p className="ui-small">{competed}</p>}
      {playing.length > 0 && <p><PageLink page={find('sports-progress-athlete')} open={{ athlete: athlete.student_id, term: termKey(term) }} className="ui-link">Goals and report, {termInWords(term)}</PageLink></p>}
      {last && <p className="ui-small">Tested on {longDate(last.day.day)}: {last.text}.</p>}
      {about.can('sports.nominate') && <div><Button small icon={Megaphone} onClick={() => setNaming(true)}>Name for the talent list</Button></div>}
      {naming && <NominateWindow learner={{ student_id: athlete.student_id, name: athlete.name }} schoolId={about.schoolId} onClose={() => setNaming(false)} />}
    </Section>
  );
}
