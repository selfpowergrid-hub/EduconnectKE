import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, FileText, Mail, Printer, Users, ZoomIn, ZoomOut } from 'lucide-react';
import ClassSelect from '../components/common/ClassSelect';
import PrintDialog from '../components/PrintDialog';
import { usePageEstimate } from '../components/PrintSizer';
import { NoResults, ResultNotes } from '../components/ResultNotes';
import { classStaff } from '../lib/classStaff';
import { balanceQueries, feeBalances, feeFacts } from '../lib/feeBalance';
import { className, count, nameOf, termNow, TERMS } from '../lib/format';
import { usePhotos } from '../lib/photos';
import { cardPdf, PAPER, printCard, printCards } from '../lib/printCards';
import { reportCards } from '../lib/reportCards';
import { letterOf } from '../lib/results';
import { get } from '../lib/saving';
import { codesFor, firstClassFor } from '../lib/schoolLevels';
import { supabase } from '../lib/supabase';
import { answers, together, useLoad } from '../lib/useLoad';
import { useClassResults } from '../lib/useClassResults';
import { usePrintSettings } from '../lib/usePrintSettings';
import { useRoom } from '../lib/useRoom';
import { useWanted } from '../lib/useWanted';
import { yearsToChoose } from '../lib/years';
import { Button, EmptyState, Field, IconButton, Notice, Section, Switch, useAsk, useToast, Waiting } from '../ui';
import ReportCardPaper from './ReportCardPaper';
import './Reports.css';

// Academics, Report cards: look through the cards of a class, then print, download or send them.
// What is on a card is worked out in lib/reportCards.js.

const EVERY = 'all';
const CARD_WIDTH = 750;
// Classes on the older 8-4-4 system show positions, the others only when the school wants to.
const showsPositions = (level) => level === 'f3' || level === 'f4';

export default function Reports({ school, access, examsList, examsStatus, onReloadExams }) {
  const seesAll = access.can('academics.see');
  // A subject teacher does not get the other marks of a class, so a card of theirs would be wrong.
  const codes = useMemo(() => codesFor(school.schoolType, access, { led: true }), [access, school.schoolType]);
  const [level, setLevel] = useState(() => { const first = firstClassFor(school.schoolType, access.classes); return codes.includes(first) ? first : codes[0]; });
  const [stream, setStream] = useState(EVERY);
  const [term, setTerm] = useState(() => termNow());
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [who, setWho] = useState(null); // the learner whose card is shown
  const [withPlaces, setWithPlaces] = useState(() => showsPositions(level));
  const [withFees, setWithFees] = useState(false);

  // The card of one learner, opened from their page.
  const [wanted, opened] = useWanted('class', 'learner');
  if (wanted) {
    opened();
    if (codes.includes(wanted.class)) {
      setLevel(wanted.class);
      setStream(EVERY);
      setWithPlaces(showsPositions(wanted.class));
      setWho(wanted.learner || null);
      if (TERMS.includes(wanted.term)) setTerm(wanted.term);
      if (Number(wanted.year)) setYear(Number(wanted.year));
    }
  }

  // The marks of all years: the card shows how a learner has done over the years.
  const results = useClassResults({ schoolId: school.id, access, level, examsList, examsStatus, onReloadExams });
  const [more, setMore] = useState({ staff: [], comments: [] });
  const [balances, setBalances] = useState(null);
  const moreLoad = useLoad(level ? `${school.id} ${level}` : null, () => answers({
    staff: classStaff(school.id, level),
    comments: supabase.from('report_comments').select('*').eq('school_id', school.id),
  }), ({ staff, comments }) => setMore({ staff: staff || [], comments: comments || [] }));
  const feesLoad = useLoad(withFees ? `${school.id} ${year}` : null, () => answers(balanceQueries(school.id, year)), (got) => setBalances(feeBalances(feeFacts(got))));
  const load = together(results.load, moreLoad, ...(withFees ? [feesLoad] : []));
  const isReady = load.status === 'ready';

  const { subjects, marks, isWhole } = results;
  const learners = useMemo(() => results.learners.filter((one) => seesAll || access.leads(one)), [results.learners, seesAll, access]);
  const shown = useMemo(() => learners.filter((one) => stream === EVERY || one.stream_id === stream), [learners, stream]);
  const cards = useMemo(() => (isReady ? reportCards({ ...results, learners, shown, level, term, year, ...more, fees: withFees ? { balances } : null }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- results is new every time; these are its parts
    [isReady, results.exams, results.marks, results.scale, results.policy, learners, shown, level, term, year, more, withFees, balances]);
  const thisYear = useMemo(() => marks.filter((mark) => Number(mark.year) === year), [marks, year]);

  if (!level) {
    return (
      <div className="ui">
        <EmptyState icon={Users} title="You are not a class teacher yet">Report cards are made by the class teacher or the school office. The office chooses the class teachers in Teacher allocation.</EmptyState>
      </div>
    );
  }

  const chooseLevel = (event) => { setLevel(event.target.value); setStream(EVERY); setWho(null); setWithPlaces(showsPositions(event.target.value)); };
  const streams = results.streams.filter((one) => learners.some((learner) => learner.stream_id === one.id));
  const paper = { school, info: results.info, term, year, showPositions: withPlaces };
  return (
    <div className="ui ui-page" data-department="academics">
      <div className="ui-filters-many">
        <ClassSelect schoolType={seesAll ? school.schoolType : null} only={codes} value={level} onChange={chooseLevel} />
        {(streams.length > 0 || stream !== EVERY) && (
          <Field as="select" label="Stream" value={stream} onChange={(event) => { setStream(event.target.value); setWho(null); }}>
            <option value={EVERY}>All streams</option>
            {streams.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </Field>
        )}
        <Field as="select" label="Term" value={term} onChange={(event) => setTerm(event.target.value)}>{TERMS.map((one) => <option key={one}>{one}</option>)}</Field>
        <Field as="select" label="Year" value={year} onChange={(event) => setYear(Number(event.target.value))}>{yearsToChoose(year).map((one) => <option key={one}>{one}</option>)}</Field>
      </div>
      <div className="rp-options">
        <span>On the card</span>
        <span className="rp-option"><Switch on={withPlaces} label="Positions" onChange={setWithPlaces} />Positions</span>
        {/* Someone who may not see fees would print a box that says 0. */}
        {access.can('finance.see') && <span className="rp-option"><Switch on={withFees} label="School fees" onChange={setWithFees} />School fees</span>}
      </div>
      {!isReady ? <Waiting label="Loading the report cards" rows={8} failed={load.status === 'failed'} onRetry={load.reload} />
        : !shown.length || !subjects.length || !cards.exams.length ? <NoResults {...{ access, level, term, subjects }} learners={shown} />
        : (
          <>
            <ResultNotes {...{ access, level, term, isWhole }} exams={cards.exams} marks={thisYear} />
            <Cards {...{ school, shown, cards, who, setWho, paper }} name={className(level, streams.find((one) => one.id === stream)?.name)} />
          </>
        )}
    </div>
  );
}

function Cards({ school, name, shown, cards, who, setWho, paper }) {
  const say = useToast();
  const ask = useAsk();
  const [busy, setBusy] = useState(''); // 'download' or 'send'
  const [printing, setPrinting] = useState(null); // 'one' or 'class'
  const [withEmpty, setWithEmpty] = useState(false);
  const [settings, change] = usePrintSettings();
  const [isLarge, setIsLarge] = useState(false);
  const [box, room] = useRoom();
  const photos = usePhotos(shown.map((one) => one.photo_path));
  const noPhotos = photos.status === 'loading';
  // A card is not made without a photo that the school has.
  const withPhotos = (job) => {
    if (photos.status === 'ready') { job(); return; }
    say('The photos did not load. Check your internet connection, then try again.', 'bad');
    photos.reload();
  };

  // On a narrow screen the card takes the place of the list, and has to be in sight.
  const place = useRef(null);
  useEffect(() => {
    if (who && !place.current?.previousElementSibling.getClientRects().length) place.current?.scrollIntoView({ block: 'start' });
  }, [who]);

  const at = shown.findIndex((one) => one.id === who);
  const learner = shown[at];
  const empty = shown.filter((one) => !cards.resultOf(one).hasMarks);
  const toPrint = withEmpty ? shown : shown.filter((one) => !empty.includes(one));
  // Without a chosen learner the first card is measured, for the number of pages.
  const onPaper = learner || (printing && toPrint[0]);
  const card = useMemo(() => (onPaper ? cards.cardOf(onPaper) : null), [cards, onPaper]);
  const pages = usePageEstimate({ containerId: PAPER, scale: settings.scale, font: settings.font, autoPx: 12, deps: [card, paper.showPositions] });
  const step = (by) => <IconButton icon={by < 0 ? ChevronLeft : ChevronRight} label={by < 0 ? 'The card before' : 'The next card'} disabled={!shown[at + by]} onClick={() => setWho(shown[at + by].id)} />;

  const fileName = () => `${[learner.adm_no || 'card', nameOf(learner), paper.term, paper.year].join(' ').replace(/[^\p{L}\p{N}]+/gu, '_')}_report_card.pdf`;
  const download = async () => {
    setBusy('download');
    try {
      (await cardPdf()).save(fileName());
    } catch (error) {
      console.error('No PDF:', error);
      say('The file was not made. Check your internet connection, then try again.', 'bad');
    } finally {
      setBusy('');
    }
  };
  const send = async () => {
    setBusy('send');
    try {
      const guardians = await get(supabase.from('student_guardians').select('full_name, email, is_primary').eq('student_id', learner.id).order('is_primary', { ascending: false }));
      const guardian = guardians.find((one) => (one.email || '').trim());
      if (!guardian) {
        say(`There is no email address of a parent of ${nameOf(learner)}. Add one on the Learners page.`, 'bad');
        return;
      }
      const to = guardian.email.trim();
      const text = `The card of ${nameOf(learner)} for ${paper.term} ${paper.year} goes to ${guardian.full_name || 'the guardian'}, ${to}.`;
      if (!await ask({ title: 'Send this report card?', body: text, action: 'Send it' })) return;
      const file = (await cardPdf()).output('datauristring').split(',')[1];
      const { data, error } = await supabase.functions.invoke('send-report-card', {
        body: {
          student_id: learner.id, to, pdf_base64: file, filename: fileName(),
          subject: `${nameOf(learner)} — ${paper.term} ${paper.year} Report Card — ${paper.info?.school_name || school.schoolName || ''}`,
        },
      });
      // The function says what is wrong in its answer.
      const why = data?.error || (error && await error.context?.json?.().then((answer) => answer?.error, () => null));
      if (error || why) throw Object.assign(new Error(why || error.message), { why });
      say(`The report card is sent to ${to}.`);
    } catch (error) {
      console.error('Not sent:', error);
      say(error.why ? `The report card was not sent. ${error.why}` : 'The report card was not sent. Check your internet connection, then try again.', 'bad');
    } finally {
      setBusy('');
    }
  };

  const zoom = isLarge ? 1 : Math.min(1, room / CARD_WIDTH);
  return (
    <>
      <Section
        title={`${name}, ${paper.term} ${paper.year}`}
        description={`${count(shown.length, 'learner')}${empty.length ? `, ${empty.length} without marks` : ''}. Press a name to see the card.`}
        actions={<Button variant="primary" icon={Printer} disabled={noPhotos} onClick={() => withPhotos(() => setPrinting('class'))}>Print all cards</Button>}
      >
        <div className={`rp-cards${learner ? ' has-card' : ''}`}>
          <ul className="rp-list" aria-label="Learners">
            {shown.map((one) => {
              const { hasMarks, belowMinimum, mean, grade } = cards.resultOf(one);
              return (
                <li key={one.id}>
                  <button type="button" aria-current={one.id === who || undefined} onClick={() => setWho(one.id)}>
                    <span><strong>{nameOf(one)}</strong><span className="ui-small">{one.adm_no}</span></span>
                    <span className="rp-result">{!hasMarks ? <span className="ui-warn">No marks</span> : belowMinimum ? <span className="ui-small">Too few subjects</span> : <>{Math.round(mean)}% <strong>{letterOf(grade)}</strong></>}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div ref={place} className="rp-card">
            {learner ? (
              <>
                <div className="rp-head">
                  <span className="rp-back"><Button small variant="quiet" icon={ChevronLeft} onClick={() => setWho(null)}>All learners</Button></span>
                  <h3>{nameOf(learner)}</h3>
                  <span className="rp-steps">{step(-1)}<span>{at + 1} of {shown.length}</span>{step(1)}</span>
                </div>
                <div className="ui-actions">
                  <Button icon={Printer} disabled={noPhotos} onClick={() => withPhotos(() => setPrinting('one'))}>Print</Button>
                  <Button icon={Download} busy={busy === 'download'} disabled={!!busy || noPhotos} onClick={() => withPhotos(download)}>Download PDF</Button>
                  <Button icon={Mail} busy={busy === 'send'} disabled={!!busy || noPhotos} onClick={() => withPhotos(send)}>Email to parent</Button>
                  {room > 0 && room < CARD_WIDTH * 0.8 && <Button variant="quiet" icon={isLarge ? ZoomOut : ZoomIn} onClick={() => setIsLarge(!isLarge)}>{isLarge ? 'Whole card' : 'Larger'}</Button>}
                </div>
                <div ref={box} className="rp-view">{room > 0 && <div className="rp-sheet" style={{ zoom }}><ReportCardPaper card={card} photo={photos.of(card.learner.photo_path)} {...paper} /></div>}</div>
              </>
            ) : <div className="rp-none"><EmptyState icon={FileText} title="No card is open">Choose a learner from the list.</EmptyState></div>}
          </div>
        </div>
      </Section>
      <PrintDialog
        open={!!printing} onClose={() => setPrinting(null)} {...{ settings, pages }} onChange={change}
        title={printing === 'one' ? `Print the card of ${nameOf(learner)}` : `Print ${count(toPrint.length, 'card')} of ${name}`} per={printing === 'class' ? 'learner' : undefined}
        onPrint={() => (printing === 'one' ? printCard(settings) : toPrint.length ? printCards(toPrint.map(cards.cardOf), { ...paper, photoOf: photos.of }, settings) : say('There are no cards to print.', 'bad'))}
      >
        {printing === 'class' && empty.length > 0 && (
          <Notice tone="warn" action={<Switch on={withEmpty} label="Print the cards without marks too" onChange={setWithEmpty} />}>
            {count(empty.length, 'learner has', 'learners have')} no marks this term. {withEmpty ? 'Their cards are printed too, without results.' : 'Their cards are left out. Switch this on to print them too.'}
          </Notice>
        )}
      </PrintDialog>
      <div className="paper" aria-hidden="true"><div id={PAPER} style={{ width: CARD_WIDTH, fontFamily: 'Inter, sans-serif' }}>{card && <ReportCardPaper card={card} photo={photos.of(card.learner.photo_path)} {...paper} />}</div></div>
    </>
  );
}
