import { useState } from 'react';
import { ArrowLeft, CalendarDays, ClipboardList, PenLine, SearchX, UserPlus, Users } from 'lucide-react';
import '../../components/sports/sports.css';
import AddLearners from '../../components/sports/AddLearners';
import AthleteWindow from '../../components/sports/AthleteWindow';
import MemberWindow from '../../components/sports/MemberWindow';
import SquadWindow from '../../components/sports/SquadWindow';
import TeamList from '../../components/sports/TeamList';
import { className, count, dayOf, longDate } from '../../lib/format';
import { get } from '../../lib/saving';
import { ageOn, consentInWords, fullDate, GENDERS, isOut, squadName, sportYear, tooOld } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { together, useLoad } from '../../lib/useLoad';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Notice, Section, Table, Waiting } from '../../ui';

const LOOKS_LIKE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// One squad: who is in it, who coaches it, and the list of a team.
export default function Squad({ about, ...props }) {
  return <OneSquad key={about.squad} id={about.squad} {...props} />;
}

function OneSquad({ id, school, access }) {
  const year = sportYear();
  const mayEdit = access.can('sports.edit');
  const [squad, setSquad] = useState(undefined);
  const [sports, setSports] = useState([]);
  const own = useLoad(LOOKS_LIKE_ID.test(id) ? `${school.id} ${id} ${year}` : null, () => get(supabase.rpc('get_sports_squad', { p_school_id: school.id, p_squad_id: id, p_year: year })), setSquad);
  // The list of sports, for the window that changes the squad.
  const list = useLoad(mayEdit ? school.id : null, async () => (await get(supabase.rpc('get_sports_overview', { p_school_id: school.id, p_year: year }))).sports, setSports);
  const [records, setRecords] = useState([]);
  const unfit = useLoad(school.id, () => get(supabase.rpc('get_sports_not_fit', { p_school_id: school.id, p_past: false })), setRecords);
  const load = mayEdit ? together(own, list, unfit) : together(own, unfit); // the first time
  const [open, setOpen] = useState(null); // { what: 'add' | 'team' | 'change' | 'member' | 'athlete', member }
  const hide = () => setOpen(null);
  const back = <PageLink page={access.find('sports-squads')} className="sp-back"><ArrowLeft size={18} />All squads</PageLink>;

  if (squad === null || !LOOKS_LIKE_ID.test(id)) {
    return (
      <div className="ui ui-page" data-department="sports">
        {back}
        <h1 className="ui-page-title" tabIndex={-1}>Squad</h1>
        <EmptyState icon={SearchX} title="This squad is not here">{access.can('sports.see') ? 'It was removed, or the address is not complete.' : 'You see the squads that you coach.'}</EmptyState>
      </div>
    );
  }
  if (load.status !== 'ready' && !squad) return <div className="ui ui-page" data-department="sports">{back}<h1 className="ui-page-title" tabIndex={-1}>Squad</h1><Waiting label="Loading the squad" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The squad did not load.</Waiting></div>;

  const mayWork = squad.may_work && squad.is_active;
  const today = dayOf();
  const out = new Set(records.filter((one) => isOut(one, today)).map((one) => one.student_id));
  const members = squad.members.map((one) => ({ ...one, out: out.has(one.student_id) }));
  const unfitNow = members.filter((one) => one.out);
  const unsigned = members.filter((one) => !one.consent?.may_play);
  const old = members.filter((one) => tooOld(one, squad.born_from));
  const facts = [
    `For ${GENDERS[squad.gender].toLowerCase()}`, squad.born_from && `born on or after ${fullDate(squad.born_from)}`,
    squad.coaches.length ? `coach ${squad.coaches.map((one) => one.name).join(', ')}` : 'no coach yet',
  ].filter(Boolean).join(' · ');
  return (
    <div className="ui ui-page" data-department="sports">
      {back}
      <div className="sp-head">
        <div>
          <h1 className="ui-page-title" tabIndex={-1}>{squadName(squad)}</h1>
          <p>{facts}</p>
        </div>
        <div className="ui-actions">
          {mayWork && <Button icon={UserPlus} variant="primary" onClick={() => setOpen({ what: 'add' })}>Add learners</Button>}
          <Button icon={ClipboardList} disabled={!members.length} onClick={() => setOpen({ what: 'team' })}>Team list</Button>
          <PageLink page={access.find('sports-training')} open={{ squad: squad.id }} className="ui-button ui-button-secondary"><CalendarDays size={18} />Training</PageLink>
          {mayEdit && <Button icon={PenLine} disabled={!sports.length} onClick={() => setOpen({ what: 'change' })}>Change</Button>}
        </div>
      </div>
      {!squad.is_active && <Notice>This squad no longer plays. It is kept with its members.</Notice>}
      {unsigned.length > 0 && <Notice tone="warn">{count(unsigned.length, 'member has', 'members have')} no consent to play in {year}, and cannot be picked for a team.{mayEdit && <> <PageLink page={access.find('sports-consent')} className="ui-link">Print the forms or record them</PageLink></>}</Notice>}
      {unfitNow.length > 0 && <Notice tone="warn">{count(unfitNow.length, 'member is', 'members are')} marked not fit. <PageLink page={access.find('sports-not-fit')} className="ui-link">See what they must not do</PageLink></Notice>}
      {old.length > 0 && <Notice>{count(old.length, 'member is', 'members are')} too old for its matches, or without a date of birth. They may train.</Notice>}
      <Section title="Members" description={members.length ? count(members.length, 'learner') : undefined}>
        {!members.length ? <EmptyState icon={Users} title="Nobody is in this squad yet">{mayWork ? 'Press “Add learners” to put them in.' : undefined}</EmptyState> : (
          <Table
            label="Members" rows={members} rowKey={(one) => one.member_id}
            columns={[
              { key: 'name', label: 'Name', render: (one) => <><button type="button" className="ui-link" onClick={() => setOpen({ what: 'athlete', member: one })}>{one.name}</button><span className="ui-small">{[one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span>{one.out && <span className="ui-small"><Badge tone="bad">Not fit</Badge></span>}{one.position && <span className="ui-small ui-phone-only">{one.position}</span>}<span className="ui-small ui-phone-only"><Badge tone={one.consent?.may_play ? 'good' : 'warn'}>{consentInWords(one.consent)}</Badge></span></> },
              { key: 'age', label: 'Age', render: (one) => <>{ageOn(one.date_of_birth) ?? '–'}{tooOld(one, squad.born_from) && <span className="ui-small ui-warn">{tooOld(one, squad.born_from) === 'No date of birth' ? 'No date of birth' : 'Too old'}</span>}</> },
              { key: 'position', label: 'Position or event', isWide: true, render: (one) => one.position || '' },
              { key: 'since', label: 'Since', isWide: true, render: (one) => longDate(one.joined_on) },
              { key: 'consent', label: 'Consent', isWide: true, render: (one) => <Badge tone={one.consent?.may_play ? 'good' : 'warn'}>{consentInWords(one.consent)}</Badge> },
              ...(mayWork ? [{ key: 'change', label: '', align: 'right', render: (one) => <Button small variant="quiet" aria-label={`Change ${one.name}`} onClick={() => setOpen({ what: 'member', member: one })}>Change</Button> }] : []),
            ]}
          />
        )}
      </Section>
      {/* Closed after a lost connection, the list is asked for again: it may have been saved. */}
      {open?.what === 'add' && <AddLearners open squad={squad} school={school} onClose={() => { hide(); own.reload(); }} onAdded={own.reload} />}
      {open?.what === 'team' && <TeamList open squad={squad} school={school} onClose={hide} />}
      {open?.what === 'change' && <SquadWindow open squad={squad} sports={sports} school={school} access={access} onClose={hide} onSaved={async () => { await own.reload(); }} />}
      {open?.what === 'member' && <MemberWindow open member={open.member} squad={squad} school={school} onClose={() => { hide(); own.reload(); }} onSaved={own.reload} />}
      {open?.what === 'athlete' && <AthleteWindow open id={open.member.student_id} school={school} access={access} onClose={hide} onChanged={unfit.reload} />}
    </div>
  );
}
