import { useState } from 'react';
import { useLocation } from 'react-router';
import { ArrowLeft, PenLine, UserX } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { answer, useLoad } from '../lib/useLoad';
import { useParts } from '../lib/useParts';
import { isBoarder } from '../lib/feeBalance';
import { className, dayOf, longDate, nameOf, termNow, termStart } from '../lib/format';
import { getStudentPhotoUrl } from '../lib/imageProcessing';
import { PageLink } from '../shell/Menus';
import { PageGuard } from '../shell/PageLoader';
import { initials } from '../shell/words';
import { EmptyState, Section, StatTile, Waiting } from '../ui';
import './Learner.css';

// Everything about one learner. The page shows who it is; the rest comes from the
// departments (learner in src/modules), and everyone gets only the parts of their own work.
//
// A part
//   id, place      where it stands among the others: 1 comes first
//   label          the name of its tile and its panel
//   isWide         in the wide column, for a table
//   ask(about)     asks for the figures, and throws if they do not arrive. null: there is
//                  nothing to show to this person, so the part is left out
//   tile(figures, about)   gives { value, note }
//   Panel          a component that gets figures, about, and find(id) for links to pages
//   about          { learner, schoolId, can(ability), seesAll, today, year, term, termStart }
//                  seesAll: every mark of this learner, not only those of their own subjects
export default function Learner({ about, parts, ...props }) {
  return <OneLearner key={about.learner} id={about.learner} parts={[...parts].sort((a, b) => a.place - b.place)} {...props} />;
}

const LOOKS_LIKE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function OneLearner({ id, parts, school, access }) {
  const { can } = access;
  const seesPeople = can('people.see');
  const [learner, setLearner] = useState(null);
  const [guardians, setGuardians] = useState([]);
  const load = useLoad(id, async () => {
    if (!LOOKS_LIKE_ID.test(id)) return {};
    // Not everyone may read the list of guardians; the others get the phone number that is
    // kept with the learner.
    const [found, people] = await Promise.all([
      answer(supabase.from('students').select('*, streams(name)').eq('school_id', school.id).eq('id', id).maybeSingle()),
      seesPeople ? answer(supabase.from('student_guardians').select('*').eq('student_id', id).order('is_primary', { ascending: false })) : [],
    ]);
    return { found, people };
  }, ({ found = null, people }) => { setLearner(found); setGuardians(people || []); });

  const isHere = load.status === 'ready' && !!learner;
  const list = access.find('students') || access.find('fees');
  const from = useLocation().state?.list; // the list that the learner was chosen from, as it was then
  return (
    <div className="ui lr">
      <PageLink page={list} open={learner ? { class: learner.level_id, stream: learner.stream_id } : undefined} {...(from && { to: from })} className="lr-back"><ArrowLeft size={18} />Back to the list</PageLink>
      {load.status === 'ready' && !learner ? <Missing isTeacher={!seesPeople && !can('finance.see') && !can('academics.see')} /> : (
        <Head learner={isHere ? learner : null} guardian={seesPeople || can('finance.see') ? mainGuardian(learner, guardians) : null}>
          {isHere && can('people.edit') && <PageLink page={access.find('students')} open={{ edit: id }} className="ui-button ui-button-secondary"><PenLine size={18} />Edit details</PageLink>}
        </Head>
      )}
      {load.status !== 'ready' && <Waiting label="Loading the learner" rows={5} failed={load.status === 'failed'} onRetry={load.reload}>This learner did not load.</Waiting>}
      {isHere && <Parts {...{ parts, learner, guardians, access }} schoolId={school.id} />}
    </div>
  );
}

// A teacher works with the class, not with the family: they do not get a phone number here.
function mainGuardian(learner, guardians) {
  if (!learner) return null;
  const [first] = guardians;
  const guardian = { name: first?.full_name || learner.parent_name || '', phone: first?.phone || learner.parent_phone || '' };
  return guardian.name || guardian.phone ? guardian : null;
}

const Phone = ({ number }) => <a href={`tel:${number.replace(/[^\d+]/g, '')}`}>{number}</a>;

function Head({ learner, guardian, children }) {
  const name = nameOf(learner);
  const [isBroken, setIsBroken] = useState(false);
  const photo = learner && !isBroken && getStudentPhotoUrl(learner.photo_path, learner.id);
  return (
    <header className="lr-head">
      {photo ? <img className="lr-photo" src={photo} alt="" onError={() => setIsBroken(true)} /> : <span className="lr-photo" aria-hidden="true">{initials(name)}</span>}
      <div className="lr-who">
        <h1 className="ui-page-title" tabIndex={-1}>{name || 'Learner'}</h1>
        {learner && (
          <p>{[learner.adm_no && `Adm ${learner.adm_no}`, className(learner.level_id, learner.streams?.name), isBoarder(learner) ? 'Boarder' : 'Day', learner.status && learner.status !== 'Active' && learner.status].filter(Boolean).join(', ')}</p>
        )}
        {guardian && <p>Guardian {guardian.name}{guardian.name && guardian.phone && ', '}{guardian.phone && <Phone number={guardian.phone} />}</p>}
      </div>
      {children && <div className="ui-actions">{children}</div>}
    </header>
  );
}

function Missing({ isTeacher }) {
  return (
    <>
      <h1 className="ui-page-title" tabIndex={-1}>Learner</h1>
      <EmptyState icon={UserX} title="This learner is not here">
        {isTeacher ? 'You can open the learners in the classes that are given to you.' : 'They may have been taken off the register, or the address is not complete.'}
      </EmptyState>
    </>
  );
}

function Parts({ parts, learner, guardians, access, schoolId }) {
  const { can, find } = access;
  const [about] = useState(() => {
    const now = new Date();
    return { learner, schoolId, can, seesAll: can('academics.see') || access.leads(learner), today: dayOf(now), year: now.getFullYear(), term: termNow(now), termStart: termStart(now) };
  });
  const figures = useParts(parts, () => about);
  const shown = parts.map((part) => ({ ...part, ...figures.of(part.id) })).filter((part) => part.figures !== null);

  const without = (status) => ({ value: null, note: status === 'failed' ? 'Did not load' : figures.isSlow ? 'Still loading' : 'Loading' });
  const panel = (part) => {
    const { id, label, department, status } = part;
    const Panel = part.Panel;
    return (
      <PageGuard key={id} at={learner.id}>
        <div data-department={department.key} className="lr-panel">
          {status === 'ready' ? <Panel figures={part.figures} {...{ about, find }} /> : (
            <Section title={label}><Waiting label={`Loading: ${label}`} failed={status === 'failed'} onRetry={figures.retry} /></Section>
          )}
        </div>
      </PageGuard>
    );
  };

  return (
    <>
      {shown.length > 0 && (
        <div className="lr-tiles">
          {shown.map(({ id, label, department, status, figures: found, tile }) => (
            <StatTile key={id} icon={department.icon} data-department={department.key} label={label} {...(status === 'ready' ? tile(found, about) : without(status))} />
          ))}
        </div>
      )}
      <div className="lr-panels">
        <div>{shown.filter((part) => part.isWide).map(panel)}</div>
        <div>
          {shown.filter((part) => !part.isWide).map(panel)}
          <About {...{ learner, guardians }} seesAll={can('people.see')} />
        </div>
      </div>
    </>
  );
}

function About({ learner, guardians, seesAll }) {
  const facts = [
    ['Gender', { M: 'Male', F: 'Female' }[learner.gender]],
    ['Lives at', isBoarder(learner) ? 'School (boarder)' : 'Home (day scholar)'],
    ...(seesAll ? [
      ['Born', learner.date_of_birth && longDate(learner.date_of_birth)],
      ['UPI number', learner.upi_number],
      ['Birth certificate', learner.birth_cert_no],
      ['Nationality', learner.nationality],
      ['Special needs', learner.special_needs],
      ['KCPE score', learner.kcpe_score],
      ['Added here', learner.created_at && longDate(learner.created_at)],
    ] : []),
  ].filter(([, value]) => value);
  return (
    <div className="lr-panel">
      <Section title="About">
        <dl className="lr-facts">{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      </Section>
      {seesAll && (
        <Section title="Guardians" level={3}>
          {guardians.length ? (
            <ul className="lr-list">
              {guardians.map((g) => (
                <li key={g.id}>
                  <strong>{g.full_name || 'No name'}</strong>
                  <span>{[g.relationship && g.relationship[0].toUpperCase() + g.relationship.slice(1), g.is_primary && guardians.length > 1 && 'first to call'].filter(Boolean).join(', ')}</span>
                  {g.phone && <Phone number={g.phone} />}
                  {g.email && <a href={`mailto:${g.email}`}>{g.email}</a>}
                </li>
              ))}
            </ul>
          ) : <p className="ui-lead">No guardian is filled in{learner.parent_phone ? <>, only the phone number <Phone number={learner.parent_phone} /></> : ''}.</p>}
        </Section>
      )}
    </div>
  );
}
