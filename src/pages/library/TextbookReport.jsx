import { useMemo, useState } from 'react';
import { BookUp, FileUp, LockKeyhole, LockKeyholeOpen, NotebookPen, Trash2 } from 'lucide-react';
import '../../components/library/library.css';
import SheetButtons from '../../components/common/SheetButtons';
import BringInYears from '../../components/library/BringInYears';
import CloseYear from '../../components/library/CloseYear';
import RemarkWindow from '../../components/library/RemarkWindow';
import { saveSheets } from '../../lib/excel';
import { ago, className, count, dayOf, longDate, money } from '../../lib/format';
import { books } from '../../lib/library';
import { printYear } from '../../lib/printLibrary';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { classesIn, notesFor, readReport, reportRows, shareBack, sinceThen, together, whereFrom, WIDTHS } from '../../lib/textbookReport';
import { useLoad } from '../../lib/useLoad';
import { useWanted } from '../../lib/useWanted';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Field, Notice, Section, Table, useAsk, useToast, Waiting } from '../../ui';

const figure = (value) => (value === null || value === undefined ? '–' : money(value));
const STATES = { open: { name: 'Open', tone: 'info' }, closed: { name: 'Closed', tone: 'good' }, file: { name: 'From Excel', tone: 'neutral' } };

// Library, Textbook report: for a year, what every class got, brought back and lost. Here a year
// is closed too, and earlier years are brought in from the Excel file of the school.
export default function TextbookReport({ school, access }) {
  const say = useToast();
  const ask = useAsk();
  const thisYear = Number(dayOf().slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [place, setPlace] = useState('');
  const [data, setData] = useState(null);
  const [window, setWindow] = useState({ turn: 0 });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [wanted, opened] = useWanted('year', 'class');
  if (wanted) { opened(); if (/^20\d\d$/.test(wanted.year || '')) setYear(Number(wanted.year)); setPlace(wanted.class || ''); }
  const load = useLoad(`${school.id} ${year}`, async () => {
    const [figures, info] = await Promise.all([
      get(supabase.rpc('get_library_year', { p_school_id: school.id, p_year: year })),
      supabase.from('school_information').select('logo_url').eq('school_id', school.id).maybeSingle(), // the paper is good without it
    ]);
    return { ...figures, logo: info.data?.logo_url };
  }, setData);
  const report = useMemo(() => (data ? readReport(data) : null), [data]);
  if (!report || (load.status !== 'ready' && report.year !== year)) return <div className="ui ui-page" data-department="library"><Waiting label="Loading the report" rows={10} failed={load.status === 'failed'} onRetry={load.reload}>The report did not load.</Waiting></div>;

  const isReady = load.status === 'ready';
  const maySetUp = access.can('library.setup');
  const mayWrite = report.state === 'open' ? access.can('library.edit') : maySetUp;
  const isKnownPlace = !place || classesIn(report, place).length > 0;
  const at = isKnownPlace ? place : '';
  const classes = classesIn(report, at);
  const sum = together(classes);
  const isEmpty = !sum.issued && report.state !== 'file';
  const show = (what, more) => { setProblem(''); setWindow((was) => ({ turn: was.turn + 1, what, isOpen: true, ...more })); };
  const common = { school, open: !!window.isOpen, onClose: () => setWindow((was) => ({ ...was, isOpen: false })), onDone: load.reload };
  const writeAbout = (one, name) => show('remark', { about: { level_id: one.level_id, stream: one.stream, kind: one.kind, subject: one.subject, text: one.text, name } });

  const forms = [...new Set(report.classes.map((one) => one.level_id))].map((level) => ({ level, own: report.classes.filter((one) => one.level_id === level) }));
  const placeName = !at ? '' : classes.length === 1 ? classes[0].name : className(at);
  const file = `Textbook report ${report.year}${placeName && ` ${placeName}`}`;
  const sheet = () => ({
    onPrint: () => printYear({ school, logo: report.logo, report, classes, sum, title: `Textbook report ${report.year}${placeName && `, ${placeName}`}`, notes: notesFor({ report, classes, sum }) }),
    onExcel: () => saveSheets({ name: file, widths: WIDTHS, sheets: [{ name: String(report.year), rows: reportRows({ school, report, classes }) }] }),
  });

  const openAgain = async () => {
    setProblem('');
    const isFile = report.state === 'file';
    if (!await ask(isFile
      ? { title: `Take ${report.year} out?`, action: `Take ${report.year} out`, danger: true, body: `The figures and remarks that were brought in for ${report.year} go. You can bring them in again from the Excel file.` }
      : { title: `Open ${report.year} again?`, action: `Open ${report.year} again`, danger: true, body: `The kept report goes, and the figures are counted anew from the books. They will differ where something changed since ${longDate(report.at)}, such as books that came back or learners who moved. Print the report first if it was handed in.` })) return;
    setBusy(true);
    try {
      await get(supabase.rpc('open_library_year', { p_school_id: school.id, p_id: report.id }));
      say(isFile ? `${report.year} is taken out.` : `${report.year} is open again.`);
    } catch (error) {
      setProblem(saveProblem(error));
    }
    await load.reload();
    setBusy(false);
  };

  const about = {
    open: report.year === thisYear ? 'Counted from the books that were given out, so it is always up to date.' : 'Counted from the books that were given out.',
    closed: `Closed on ${longDate(report.at || dayOf())}${report.by ? ` by ${report.by}` : ''}. The figures stay as they were then.`,
    file: `Brought in from Excel${report.at ? ` on ${longDate(report.at)}` : ''}${report.by ? ` by ${report.by}` : ''}. The figures are as they were written.`,
  }[report.state];
  const back = sinceThen(report);
  const others = report.years.filter((one) => one.year !== report.year && one.issued > 0);
  return (
    <div className="ui ui-page" data-department="library">
      <div className="ui-filters">
        <Field as="select" label="Year" value={year} onChange={(event) => setYear(Number(event.target.value))}>
          {(report.years.some((one) => one.year === year) ? report.years : [{ year, state: 'open' }, ...report.years]).map((one) => <option key={one.year} value={one.year}>{one.year}</option>)}
        </Field>
        {report.classes.length > 0 && (
          <Field as="select" label="Class" value={at} onChange={(event) => setPlace(event.target.value)}>
            <option value="">All classes</option>
            {forms.map(({ level, own }) => (own.length === 1 ? <option key={own[0].id} value={own[0].id}>{own[0].name}</option> : (
              <optgroup key={level} label={className(level) || 'No class'}>
                <option value={level}>{className(level)}, all streams</option>
                {own.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
              </optgroup>
            )))}
          </Field>
        )}
      </div>
      {problem && <Notice tone="bad">{problem}</Notice>}
      {load.status === 'failed' && <Waiting failed onRetry={load.reload}>The report did not load again.</Waiting>}
      <Section
        title={`Textbook report ${report.year}${placeName && `, ${placeName}`}`} description={about}
        actions={(
          <>
            <SheetButtons school={school} sheet={sheet} disabled={!isReady || isEmpty} />
            {maySetUp && report.state === 'open' && !isEmpty && <Button icon={LockKeyhole} variant="primary" disabled={!isReady} onClick={() => show('close')}>Close {report.year}</Button>}
            {maySetUp && report.state === 'closed' && <Button icon={LockKeyholeOpen} busy={busy} disabled={!isReady} onClick={openAgain}>Open again</Button>}
            {maySetUp && report.state === 'file' && <Button icon={Trash2} busy={busy} disabled={!isReady} onClick={openAgain}>Take {report.year} out</Button>}
          </>
        )}
      >
        {report.state === 'open' && report.year < thisYear && !isEmpty && <Notice tone="warn">{report.year} is over, but not closed yet. The app only knows the classes of today, so the learners of a class are counted here from who had a book or marks in it that year. {maySetUp ? 'You can correct that when you close the year.' : ''}</Notice>}
        {report.own > 0 && <Notice>The app itself has {books(report.own)} given out in {report.year}. They are not in these figures, which are from the Excel file.</Notice>}
        {back && <Notice>{back}</Notice>}
        {report.off > 0 && <Notice tone="warn">{count(report.off, 'line does', 'lines do')} not add up: more books came back or were lost than were given out. {report.off === 1 ? 'It is' : 'They are'} kept as written, and marked in the class.</Notice>}
        {isEmpty ? (
          <EmptyState icon={BookUp} title={`No textbooks were given out in ${report.year}${report.year === thisYear ? ' yet' : ''}`} action={report.year === thisYear && access.find('library-give') ? <PageLink page={access.find('library-give')} className="ui-button ui-button-primary">Give books to a class</PageLink> : undefined}>
            {report.year === thisYear ? 'The report fills itself when classes get their books.' : 'Choose another year.'}
          </EmptyState>
        ) : at ? <p>{where(sum)}</p> : <Summary {...{ report, sum }} onOpen={setPlace} />}
      </Section>

      {!isEmpty && at && classes.map((one) => <ClassBlock key={one.id} {...{ one, report, mayWrite }} isAlone={classes.length === 1} onWrite={writeAbout} />)}
      {!isEmpty && at && classes.length > 1 && <Section title={`${placeName}, all streams`}><Summary report={{ ...report, classes }} sum={sum} onOpen={setPlace} /></Section>}

      {!isEmpty && !at && (
        <>
          {report.earlier.length > 0 && <Earlier rows={report.earlier} year={report.year} />}
          <Section
            title="Notes" description="They stand below the report on paper and in Excel."
            actions={mayWrite && <Button icon={NotebookPen} disabled={!isReady} onClick={() => writeAbout({ level_id: '', stream: '', kind: '', subject: '', text: report.notes }, `the report of ${report.year}`)}>{report.notes ? 'Change your notes' : 'Add a note'}</Button>}
          >
            <Notes list={notesFor({ report, classes, sum })} />
            {report.year === thisYear && report.isShort && access.find('library-reports') && <p>Some subjects have no textbook in the library, so they are not in this report. <PageLink page={access.find('library-reports')} open={{ report: 'needs' }} className="ui-link">See which</PageLink></p>}
          </Section>
        </>
      )}

      {!at && (
        <Section
          title="Every year" description="Press a year to open its report. A closed year stays as it was, whatever changes later."
          actions={maySetUp && <Button icon={FileUp} disabled={!isReady} onClick={() => show('file')}>Bring in earlier years</Button>}
        >
          <Table
            label="Every year" rows={report.years} rowKey={(one) => one.year}
            columns={[
              { key: 'year', label: 'Year', render: (one) => (one.year === report.year ? <strong aria-current="true">{one.year}</strong> : <button type="button" className="ui-link" onClick={() => { setYear(one.year); setPlace(''); }}>{one.year}</button>) },
              { key: 'state', label: 'State', render: (one) => <><Badge tone={one.state === 'open' && one.year < thisYear ? 'warn' : STATES[one.state].tone}>{STATES[one.state].name}</Badge>{one.at && <span className="ui-small ui-wide-only">{ago(one.at)}</span>}</> },
              { key: 'issued', label: 'Given out', align: 'right', render: (one) => (one.issued ? money(one.issued) : '–') },
              { key: 'lost', label: 'Lost', align: 'right', render: (one) => (one.issued ? money(one.lost) : '–') },
              { key: 'share', label: 'Came back', isWide: true, align: 'right', render: (one) => shareBack(one) },
            ]}
          />
          {others.length > 0 && access.find('library-reports') && <p><PageLink page={access.find('library-reports')} open={{ report: 'years' }} className="ui-link">Compare the years, and see which subjects lose most</PageLink></p>}
        </Section>
      )}
      {window.what === 'remark' && <RemarkWindow key={window.turn} {...common} year={report.year} about={window.about} />}
      {window.what === 'close' && <CloseYear key={window.turn} {...common} report={report} />}
      {window.what === 'file' && <BringInYears key={window.turn} {...common} years={report.years} onShow={(chosen) => { setPlace(''); setYear(chosen); }} />}
    </div>
  );
}

const where = (sum) => `${count(sum.learners || 0, 'learner')}, ${books(sum.issued || 0)} given out${sum.out > 0 ? `, and ${money(sum.out)} not back yet` : ''}. ${whereFrom(sum)}`;

const NUMBERS = [
  { key: 'received', label: 'Received', isWide: true, align: 'right', render: (one) => figure(one.received) },
  { key: 'issued', label: 'Given out', align: 'right', render: (one) => figure(one.issued) },
  { key: 'returned', label: 'Returned', align: 'right', render: (one) => figure(one.returned) },
  { key: 'lost', label: 'Lost', align: 'right', render: (one) => figure(one.lost) },
  { key: 'out', label: 'Not back', align: 'right', render: (one) => <strong className={one.out < 0 ? 'lb-minus' : undefined}>{figure(one.out)}</strong> },
];

// One line for each class. onOpen: shows that class
function Summary({ report, sum, onOpen }) {
  const hasStreams = report.classes.length > new Set(report.classes.map((one) => one.level_id)).size;
  return (
    <>
      <Table
        label={`Classes in ${report.year}`} rows={report.classes.map((one) => ({ id: one.id, name: one.name, isOff: one.lines.some((line) => line.isOff), ...one.sum }))} total={{ id: 'all', ...sum }}
        columns={[
          { key: 'name', label: 'Class', render: (one) => (one.name ? <button type="button" className="ui-link" onClick={() => onOpen(one.id)}>{one.name}</button> : 'Together') },
          { key: 'learners', label: 'Learners', isWide: true, align: 'right', render: (one) => figure(one.learners) },
          ...NUMBERS,
          { key: 'share', label: 'Came back', isWide: true, align: 'right', render: shareBack },
        ]}
      />
      {hasStreams && <p className="ui-wide-only">“Received” is every book that the form has, the same in each of its streams. Together it counts once.</p>}
    </>
  );
}

function ClassBlock({ one, report, mayWrite, isAlone, onWrite }) {
  const noteOf = { level_id: one.level_id, stream: one.stream, kind: 'roll', subject: '', text: one.note };
  return (
    <Section
      title={isAlone ? 'Subjects' : one.name} description={[one.learners !== null && count(one.learners, 'learner'), mayWrite && one.lines.length > 0 && 'press a subject to write a remark'].filter(Boolean).join(', ')}
      actions={mayWrite && <Button small icon={NotebookPen} onClick={() => onWrite(noteOf, one.name)}>{one.note ? 'Change the note' : 'Note'}</Button>}
    >
      <Table
        label={`${one.name} in ${report.year}`} rows={one.lines} total={{ id: 'all', isTotal: true, ...one.sum, learners: null }}
        columns={[
          { key: 'name', label: 'Subject', render: (line) => (line.isTotal ? 'Together' : <>{mayWrite ? <button type="button" className="ui-link" onClick={() => onWrite({ ...line, text: line.typed }, `${line.name}, ${one.name}`)}>{line.name}</button> : line.name}<span className="ui-small ui-phone-only">{line.remark}</span></>) },
          { key: 'learners', label: 'Take it', isWide: true, align: 'right', render: (line) => (line.isTotal ? '' : figure(line.learners)) },
          ...NUMBERS.map((one) => (one.key === 'returned' ? { ...one, isWide: true } : one)), // no room for it on a phone
          { key: 'remark', label: 'Remarks', isWide: true, render: (line) => line.remark },
        ]}
      />
      {one.note && <p className="lb-note"><strong>Note:</strong> {one.note}</p>}
    </Section>
  );
}

// Books that were given in an earlier year and were still out when this one began.
function Earlier({ rows, year }) {
  const all = { id: 'all', ...Object.fromEntries(['books', 'returned', 'lost'].map((key) => [key, rows.reduce((sum, one) => sum + one[key], 0)])) };
  return (
    <Section title="Books from earlier years" description={`They were still out when ${year} began, and are not in the figures above. The class is the one of that time.`}>
      <Table
        label="Books from earlier years" rows={rows.map((one) => ({ ...one, id: `${one.year} ${one.level_id} ${one.stream}` }))} total={all} most={12}
        columns={[
          { key: 'name', label: 'Class', render: (one) => (one.year ? <>{className(one.level_id, one.stream) || 'No class'}<span className="ui-small">{one.year}</span></> : 'Together') },
          { key: 'books', label: 'Were out', align: 'right', render: (one) => money(one.books) },
          { key: 'returned', label: 'Came back', align: 'right', render: (one) => (one.returned ? money(one.returned) : '–') },
          { key: 'lost', label: 'Lost', align: 'right', render: (one) => (one.lost ? money(one.lost) : '–') },
          { key: 'out', label: 'Not back', align: 'right', render: (one) => <strong>{one.books - one.returned - one.lost || '–'}</strong> },
        ]}
      />
    </Section>
  );
}

function Notes({ list }) {
  if (!list.length) return <p>No notes yet.</p>;
  return <ol className="lb-notes">{list.map((note) => <li key={note}>{note}</li>)}</ol>;
}
