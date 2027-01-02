import { useCallback, useEffect, useRef, useState } from 'react';
import { LogOut, Phone, Plus, RefreshCw, UserRoundX } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { dayAndTime, termNow } from '../../lib/format';
import { busTile, firstName, isMoving } from '../../lib/parentBus';
import { sportsTile } from '../../lib/parentSports';
import { isMark, resultsOf, termsWith, tileOf } from '../../lib/termResults';
import { dueBy, feeTile } from '../../modules/finance/amounts';
import { initials } from '../../shell/words';
import { childIn } from '../../signin/useParent';
import { Button, EmptyState, Notice, StatTile, Tabs, Waiting } from '../../ui';
import AddChild from './AddChild';
import ParentBus from './ParentBus';
import ParentFees from './ParentFees';
import ParentResults from './ParentResults';
import ParentSports from './ParentSports';
import './parent.css';

const OLD = 10 * 60 * 1000; // after ten minutes the figures are asked for again
const TABS = [{ id: 'results', label: 'Results' }, { id: 'fees', label: 'Fees' }, { id: 'bus', label: 'School bus' }, { id: 'sports', label: 'Sports' }];

// What a parent or guardian sees: the results and the fees of each of their children, the school bus
// of a child who has a seat, and Sports for a child who takes part, when the school shows them.
// parent: from signin/useParent.js.
export default function ParentPortal({ parent, onSignOut }) {
  const { kept, show, addChild } = parent;
  const [adding, setAdding] = useState(false);
  const one = kept.children[kept.shown];
  const { school } = (kept.children.find((each) => each.found) || {}).found || { school: null };

  useEffect(() => {
    document.title = school ? `${school.name} | For parents` : 'For parents | LogiQ-Taaluma';
    return () => { document.title = 'LogiQ-Taaluma'; };
  }, [school]);

  return (
    <div className="ui pp">
      <header className="pp-head">
        {school?.logo_url ? <img src={school.logo_url} alt="" className="pp-mark" /> : <span className="pp-mark" aria-hidden="true">{initials(school?.name)}</span>}
        <div>
          <p className="pp-school">{school?.name || 'LogiQ-Taaluma'}</p>
          <p>For parents</p>
        </div>
        <Button small icon={LogOut} onClick={onSignOut}>Sign out</Button>
      </header>

      <main className="pp-main">
        <div className="pp-children">
          {kept.children.length > 1 && (
            <div role="group" aria-label="Your children">
              {kept.children.map((each, i) => (
                <button key={each.creds.adm_no} type="button" className="ui-tab" aria-pressed={i === kept.shown} onClick={() => show(i)}>
                  {childIn(each)?.name || each.creds.adm_no}
                </button>
              ))}
            </div>
          )}
          <Button small variant="quiet" icon={Plus} onClick={() => setAdding(true)}>Another child</Button>
        </div>
        {one.found
          ? <Child key={one.creds.adm_no} one={one} {...{ parent }} />
          : (
            <EmptyState icon={UserRoundX} title={`Nothing to show for ${one.creds.adm_no}`} action={<Button onClick={onSignOut}>Sign out</Button>}>
              The school’s records no longer have your phone number for this child. Ask the school office, then sign in again.
            </EmptyState>
          )}
        {school && <Contact school={school} />}
      </main>
      <AddChild open={adding} phone={kept.children[0].creds.phone} onAdd={addChild} onClose={() => setAdding(false)} />
    </div>
  );
}

function Child({ one: { creds, at, found }, parent }) {
  const { refresh, askAboutBus, openBus } = parent;
  const [params, setParams] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(''); // why the last question brought nothing
  const [broken, setBroken] = useState(null); // the address of a photo that works no more
  const running = useRef(false);
  const child = childIn({ found });
  const sports = child.sports && !child.sports.failed ? child.sports : null;
  const bus = child.transport && !child.transport.failed ? child.transport : null;
  const tabs = TABS.filter((one) => (one.id !== 'sports' || sports) && (one.id !== 'bus' || bus));
  // While a bus is under way, that is what they come for.
  const [start] = useState(() => (bus && !bus.locked && isMoving(bus) ? 'bus' : 'results'));
  const tab = [params.get('show'), start, 'results'].find((id) => tabs.some((one) => one.id === id));

  // year: the fees of another year. The figures that are there stay until the new ones are.
  const ask = useCallback(async (year) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setProblem('');
    try {
      await refresh(creds, year);
    } catch (error) {
      setProblem(year === found.year ? error.message : `The fees of ${year} did not load. ${error.message}`);
    }
    running.current = false;
    setBusy(false);
  }, [creds, found.year, refresh]);

  const askBus = useCallback((action, more) => askAboutBus(creds, action, more), [askAboutBus, creds]);

  // Someone who comes back to this page later gets the figures of that moment.
  const isWhole = !!child.facts; // what an earlier version of the app kept is not enough
  useEffect(() => {
    const look = () => { if (document.visibilityState === 'visible' && (Date.now() - at > OLD || !isWhole)) ask(found.year); };
    const first = setTimeout(look);
    document.addEventListener('visibilitychange', look);
    window.addEventListener('online', look);
    return () => {
      clearTimeout(first);
      document.removeEventListener('visibilitychange', look);
      window.removeEventListener('online', look);
    };
  }, [ask, at, found.year, isWhole]);

  const head = (
    <div className="pp-child">
      {child.photo_url && child.photo_url !== broken ? <img src={child.photo_url} alt="" className="pp-photo" onError={() => setBroken(child.photo_url)} /> : <span className="pp-photo" aria-hidden="true">{initials(child.name)}</span>}
      <div>
        <h1>{child.name}</h1>
        <p>{[child.grade, child.stream].filter(Boolean).join(' ')}, <span className="ui-nowrap">admission number {child.adm_no}</span></p>
      </div>
    </div>
  );
  if (!isWhole) return <>{head}<Waiting label="Loading results and fees" rows={5} failed={!!problem} onRetry={() => ask(found.year)} /></>;

  const now = { year: new Date().getFullYear(), term: termNow() };
  const { facts, fees } = child;
  const marks = facts.marks.filter(isMark);
  // Which exams the class has begun. The means of the class are not for parents.
  const means = {};
  facts.begun.forEach((exam) => { (means[`${exam.year} ${exam.level_id}`] ??= { classes: [], subjects: [] }).classes.push(exam); });
  const results = resultsOf(termsWith(marks), { ...facts, marks, means });

  const billed = [fees.billed_t1, fees.billed_t2, fees.billed_t3].map(Number);
  const settled = Number(fees.paid) + Number(fees.concessions) + Number(fees.credit || 0);
  const due = dueBy(found.term, billed, settled);

  return (
    <>
      {head}
      {problem && <Notice tone="warn">{problem} What you see is from {timeOf(at)}.</Notice>}
      {child.sports?.failed && <Notice tone="warn">Sports did not load. Press “Look again” below.</Notice>}
      {child.transport?.failed && <Notice tone="warn">The school bus did not load. Press “Look again” below.</Notice>}
      <div className={`pp-tiles${bus && sports ? ' is-four' : bus || sports ? ' is-three' : ''}`}>
        <StatTile data-department="academics" art="academics" label="Results" {...(results.length ? tileOf(results[0], now) : { value: null, note: 'No marks yet' })} />
        <StatTile data-department="finance" art="finance" label="Fees" {...feeTile({ year: found.year, term: found.term, owed: Number(fees.billed), paid: Number(fees.paid), balance: Number(fees.balance), due })} />
        {bus && <StatTile data-department="transport" art="transport" label="School bus" {...busTile(bus, firstName(child.name))} />}
        {sports && <StatTile data-department="sports" art="sports" label="Sports" {...sportsTile(sports)} />}
      </div>
      <Tabs label="What to see" tabs={tabs} value={tab} onChange={(id) => setParams((was) => { const next = new URLSearchParams(was); next.set('show', id); return next; })}>
        {tab === 'results' && <ParentResults results={results} levelNow={child.level_id} yearNow={now.year} />}
        {tab === 'fees' && <ParentFees fees={fees} found={found} child={child} due={due} busy={busy} onYear={ask} />}
        {tab === 'bus' && <div className="pp-bus" data-department="transport"><ParentBus key={bus.locked ? 'locked' : 'open'} {...{ bus }} ask={askBus} name={firstName(child.name)} school={found.school} onOpen={(code, keep) => openBus(creds, code, keep)} /></div>}
        {tab === 'sports' && <ParentSports sports={sports} school={found.school} name={child.name} />}
      </Tabs>
      <p className="pp-time ui-note">
        {found.figures_at ? <>The school sent these figures on {dayAndTime(found.figures_at)}</> : <>From {timeOf(at)}</>}
        <Button small variant="quiet" icon={RefreshCw} busy={busy} onClick={() => ask(found.year)}>Look again</Button>
      </p>
    </>
  );
}

// "9:30", or the day too when it was not today.
function timeOf(at) {
  const time = new Date(at);
  const isToday = time.toDateString() === new Date().toDateString();
  return time.toLocaleString('en-GB', { hour: 'numeric', minute: '2-digit', ...(isToday ? {} : { day: 'numeric', month: 'long' }) });
}

function Contact({ school: { phone, email } }) {
  if (!phone && !email) return null;
  return (
    <p className="pp-contact">
      <Phone size={18} />
      <span>
        Something not right? Ask the school:{' '}
        {phone && <a href={`tel:${phone.split(/[,;/]/)[0].replace(/[^\d+]/g, '')}`}>{phone}</a>}
        {phone && email && ' or '}
        {email && <a href={`mailto:${email}`}>{email}</a>}
      </span>
    </p>
  );
}
