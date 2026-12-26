import { useMemo, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { saveSheets } from '../../lib/excel';
import { className, count, dayOf, inWords, money } from '../../lib/format';
import { books, classesOf, total } from '../../lib/library';
import { printList } from '../../lib/printLibrary';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { choicesOf, lossRows, needRows, readReport, reportRows, shareBack, shareLost, WIDTHS, yearRows } from '../../lib/textbookReport';
import { useLoad } from '../../lib/useLoad';
import { PageLink } from '../../shell/Menus';
import { Bars } from '../Bars';
import SheetButtons from '../common/SheetButtons';
import { Button, EmptyState, Field, Notice, Section, Table, useToast, Waiting } from '../../ui';

// Two reports about all classes together: how the years compare, and whether there are enough
// books. The report of one year is a page of its own: pages/library/TextbookReport.jsx.

const figure = (value) => (value === null || value === undefined ? '–' : money(value));
const lost = (share) => (share === null || share === undefined ? '–' : `${share.toFixed(1)}%`);
const SIGN = ['Librarian (name, sign, date)', 'Head of institution (sign, stamp)'];
const formsOf = (levels) => inWords(levels.map((level) => className(level)), 6);

const orderOf = async (school) => (await get(supabase.from('library_settings').select('school_id, subject_order').eq('school_id', school.id)))[0]?.subject_order || null;

/* ---- Year by year ---- */

export function Years({ school, access, list }) {
  const say = useToast();
  const [data, setData] = useState(null);
  const [level, setLevel] = useState('');
  const [subject, setSubject] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useLoad(school.id, async () => { const [years, order] = await Promise.all([get(supabase.rpc('get_library_years', { p_school_id: school.id })), orderOf(school)]); return { years, order }; }, setData);
  const choices = useMemo(() => (data ? choicesOf(data.years, data.order) : null), [data]);
  if (load.status !== 'ready') return <Waiting label="Loading the report" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The report did not load.</Waiting>;

  const rows = yearRows(data.years, { level, subject });
  const loss = lossRows(data.years, { level, order: data.order });
  const page = access.find('library-year');
  if (!data.years.some((one) => one.lines.some((line) => line.issued))) {
    return <EmptyState title="No year to compare yet" action={<PageLink page={page} className="ui-button ui-button-primary">Open the textbook report</PageLink>}>The first year is here when a class has its books. Earlier years can be brought in from Excel, on the page Textbook report.</EmptyState>;
  }
  const about = [level && className(level), choices.subjects.find((one) => one.id === subject)?.name].filter(Boolean).join(', ') || 'all classes and subjects';
  const thisYear = rows.find((row) => row.state === 'open' && row.year === Number(dayOf().slice(0, 4)))?.year; // most books are still out: it says nothing yet
  const known = [...rows].reverse().filter((row) => shareLost(row) !== null && row.year !== thisYear);
  const hasOpen = rows.some((row) => row.state === 'open');
  const notes = ['The books of a form count once, not in each of its streams.', hasOpen && 'A year that is open can still change.', rows.some((row) => row.out < 0) && 'Below nothing: more books came back or were lost than were given out, as it was written that year.'].filter(Boolean).join(' ');
  const columns = [
    { label: 'Year', is: 'code', value: (row) => `${row.year}${row.state === 'open' ? ' (open)' : ''}` },
    { label: 'Classes', is: 'num', value: (row) => row.classes }, { label: subject ? 'Learners who take it' : 'Learners', is: 'num', value: (row) => row.learners },
    ...[['Received', 'received'], ['Given out', 'issued'], ['Returned', 'returned'], ['Lost', 'lost'], ['Not yet returned', 'out']].map(([label, key]) => ({ label, is: 'num', value: (row) => row[key] })),
    { label: 'Share returned', is: 'share', value: shareBack }, { label: 'Share lost', is: 'share', value: (row) => lost(shareLost(row)) },
  ];
  const lossAbout = 'Of every 100 books of the subject that were given out, how many were lost. The most of a year has a star.';
  const star = (row, year) => `${lost(row.shares[year])}${loss.worst[year] === row.id ? ' *' : ''}`;
  const sheet = () => ({
    title: 'Textbooks, year by year', name: 'Textbooks year by year', headings: columns.map((one) => one.label), rows: rows.map((row) => columns.map((one) => one.value(row))),
    onPrint: () => printList({
      school, logo: list.logo, title: `Textbooks, year by year: ${about}`, about: notes, sign: SIGN, isWide: loss.years.length > 8,
      tables: [{ columns, rows }, ...(subject || !loss.rows.length ? [] : [{ title: 'Which subjects lose most', about: lossAbout, columns: [{ label: 'Subject', value: (row) => row.name }, ...loss.years.map((year) => ({ label: String(year), is: 'share', value: (row) => star(row, year) }))], rows: loss.rows }])],
    }),
  });
  // Every year as a sheet of its own, in the layout of the yearly report.
  const everyYear = async () => {
    setBusy(true);
    try {
      const years = await Promise.all(data.years.filter((one) => one.lines.some((line) => line.issued)).map((one) => get(supabase.rpc('get_library_year', { p_school_id: school.id, p_year: one.year }))));
      await saveSheets({ name: 'Textbook reports', widths: WIDTHS, sheets: years.sort((a, b) => a.year - b.year).map((one) => { const report = readReport(one); return { name: String(one.year), rows: reportRows({ school, report, classes: report.classes }) }; }) });
    } catch (error) {
      console.error('The Excel file was not made:', error);
      say('The Excel file was not made. Check your internet connection, then try again.', 'bad');
    }
    setBusy(false);
  };
  return (
    <>
      <div className="ui-filters">
        <Field as="select" label="Class" value={level} onChange={(event) => setLevel(event.target.value)}>
          <option value="">All classes</option>
          {choices.levels.map((one) => <option key={one} value={one}>{className(one)}</option>)}
        </Field>
        <Field as="select" label="Subject" value={subject} onChange={(event) => setSubject(event.target.value)}>
          <option value="">All subjects</option>
          {choices.subjects.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
        </Field>
      </div>
      <Section title="Textbooks, year by year" description={notes} actions={<><Button icon={FileSpreadsheet} busy={busy} onClick={everyYear}>Every yearly report</Button><SheetButtons school={school} sheet={sheet} disabled={!rows.length} /></>}>
        {!rows.length ? <EmptyState title="Nothing in any year">Choose another class or subject.</EmptyState> : (
          <Table
            label="Textbooks, year by year" rows={rows}
            columns={[
              { key: 'year', label: 'Year', render: (row) => <><PageLink page={page} open={{ year: row.year }}>{row.year}</PageLink>{row.state === 'open' && <span className="ui-small">still open</span>}</> },
              { key: 'learners', label: subject ? 'Take it' : 'Learners', isWide: true, align: 'right', render: (row) => figure(row.learners) },
              { key: 'received', label: 'Received', isWide: true, align: 'right', render: (row) => figure(row.received) },
              { key: 'issued', label: 'Given out', align: 'right', render: (row) => figure(row.issued) },
              { key: 'returned', label: 'Returned', isWide: true, align: 'right', render: (row) => figure(row.returned) },
              { key: 'lost', label: 'Lost', align: 'right', render: (row) => figure(row.lost) },
              { key: 'out', label: 'Not back', align: 'right', render: (row) => figure(row.out) },
              { key: 'share', label: 'Came back', align: 'right', render: (row) => <strong>{shareBack(row)}</strong> },
            ]}
          />
        )}
      </Section>
      {known.length > 1 && (
        <Section title="Lost of every 100 books given out" description={thisYear && `${thisYear} is not in it, because it is not over.`}>
          <Bars label="Lost of every 100 books given out" most={Math.max(1, ...known.map(shareLost))} rows={known.map((row) => ({ key: row.year, label: String(row.year), value: shareLost(row), text: shareLost(row).toFixed(1) }))} />
        </Section>
      )}
      {!subject && loss.rows.length > 0 && loss.years.length > 0 && (
        <Section title="Which subjects lose most" description="Of every 100 books of the subject that were given out, how many were lost. The most of each year is bold.">
          <Table
            label="Which subjects lose most" rows={loss.rows}
            columns={[
              { key: 'name', label: 'Subject' },
              ...loss.years.map((year, i) => ({ key: year, label: String(year), align: 'right', isWide: i > 2, render: (row) => (loss.worst[year] === row.id ? <strong className="lb-minus">{lost(row.shares[year])}<span className="sr-only">, the most of {year}</span></strong> : lost(row.shares[year])) })),
            ]}
          />
        </Section>
      )}
    </>
  );
}

/* ---- Books and learners ---- */

const NONE = 'Subjects without a textbook';

export function Needs({ school, access, list }) {
  const [data, setData] = useState(null);
  const load = useLoad(school.id, async () => { const [needs, order] = await Promise.all([get(supabase.rpc('get_library_needs', { p_school_id: school.id })), orderOf(school)]); return { needs, order }; }, setData);
  if (load.status !== 'ready') return <Waiting label="Loading the report" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The report did not load.</Waiting>;

  const { rows, without, open } = needRows(data.needs, list.titles, { order: data.order });
  const known = rows.filter((row) => row.missing !== null);
  const sum = { id: 'all', sum: 'Together', books: total(rows, (row) => row.books), missing: total(known, (row) => row.missing), over: total(known, (row) => row.over || 0) };
  const unknown = rows.filter((row) => row.unknown > 0 && !row.isStrange);
  const strange = rows.filter((row) => row.unknown > 0 && row.isStrange);
  const takers = access.find('library-takers');
  // How many learners there are for one book: 1.0 is enough for everyone.
  const ratio = (row) => { const each = row.learners / row.books; return row.unknown || row.open || !row.learners ? '–' : !row.books ? 'no books' : each < 0.1 ? 'under 0.1' : each.toFixed(1); };
  const strangeText = strange.length > 0 && `${inWords(strange.map((row) => `${row.name} (${formsOf(row.levels)})`), 9)} ${strange.length === 1 ? 'is' : 'are'} not in the list of subjects of the class, so the app does not know who needs the ${strange.length === 1 ? 'book' : 'books'}. Give the title the same subject as in Academics.`;
  const openText = open.length > 0 && `Not counted, because nobody has said what they take: ${inWords(open.map((one) => `${count(one.learners, 'learner')} in ${className(one.level_id)}`), 14)}. More books can be missing.`;
  const ofTitles = (row) => (row.titles.length > 1 ? count(row.titles.length, 'title') : row.titles[0].name);
  const about = 'Learners on the register today, and the books in stock today, on the shelf or with learners.';
  const extra = [
    rows.some((row) => row.levels.length > 1) && 'Classes that use the same book are one line.',
    rows.some((row) => row.kind === 'textbook' && row.titles.length > 1) && 'With two textbooks for a subject, up to one of each for every learner is not called too many.',
  ].filter(Boolean);
  const columns = [
    { label: 'Class', value: (row) => formsOf(row.levels) }, { label: 'Subject', value: (row) => row.name, under: ofTitles },
    { label: 'Learners who take it', is: 'num', value: (row) => (row.sum || row.unknown ? null : row.learners) }, { label: 'Books', is: 'num', value: (row) => row.books },
    { label: 'Learners for one book', is: 'share', value: (row) => (row.sum ? '' : ratio(row)) }, { label: 'Missing', is: 'num', value: (row) => row.missing }, { label: 'Too many', is: 'num', value: (row) => row.over },
  ];
  const none = [{ label: 'Class', value: (row) => className(row.level_id) }, { label: 'Subjects', value: (row) => row.names.join(', ') }];
  const sheet = () => ({
    title: 'Books and learners', name: 'Books and learners', headings: ['Class', 'Subject', 'Titles', 'Learners who take it', 'Books', 'Missing', 'Too many'],
    rows: [...rows.map((row) => [formsOf(row.levels), row.name, row.titles.map((one) => one.name).join('; '), row.unknown ? null : row.learners, row.books, row.missing, row.over]), ['Together', '', '', null, sum.books, sum.missing, sum.over], ...without.flatMap((one) => one.names.map((name) => [className(one.level_id), name, 'No textbook in the library', null, 0, null, null]))],
    onPrint: () => printList({ school, logo: list.logo, title: 'Books and learners', about: [about, ...extra, unknown.length > 0 && 'Where the learners are empty, nobody has said yet who takes the subject.', strangeText, openText].filter(Boolean).join(' '), sign: SIGN, tables: [{ columns, rows, all: sum, isCounted: true }, ...(without.length ? [{ title: NONE, columns: none, rows: without }] : [])] }),
  });
  return (
    <>
      {strangeText && <Notice tone="warn">{strangeText}</Notice>}
      {(unknown.length > 0 || openText) && (
        <Notice tone="warn">
          {unknown.length > 0 && `For ${count(unknown.length, 'line')} nobody has said yet who takes the subject, so what is missing is not known. `}{openText && `${openText} `}
          {takers && <PageLink page={takers} className="ui-link">Say who takes what</PageLink>}
        </Notice>
      )}
      <Section title="Books and learners" description={rows.length > 0 && about} actions={<SheetButtons school={school} sheet={sheet} disabled={!rows.length} />}>
        {!rows.length ? <EmptyState title="No textbooks yet">Add the titles and how many there are of each.</EmptyState> : (
          <>
            <p>{sum.missing ? <><strong>{books(sum.missing)}</strong> {sum.missing === 1 ? 'is' : 'are'} missing.</> : known.length > 0 && 'No books are missing.'}{sum.over > 0 && <> Of other titles there {sum.over === 1 ? 'is' : 'are'} <strong>{money(sum.over)}</strong> more than needed.</>}</p>
            <Table
              label="Books and learners" rows={rows} total={sum} most={40}
              columns={[
                { key: 'name', label: 'Subject', render: (row) => (row.sum ? 'Together' : <>{row.name}<span className="ui-small">{formsOf(row.levels)}</span></>) },
                { key: 'title', label: 'Title', isWide: true, render: (row) => row.titles && <PageLinks titles={row.titles} access={access} /> },
                { key: 'learners', label: 'Learners', align: 'right', render: (row) => (row.sum ? '' : row.unknown ? '–' : money(row.learners)) },
                { key: 'books', label: 'Books', align: 'right', render: (row) => money(row.books) },
                { key: 'ratio', label: 'Learners for one book', isWide: true, align: 'right', render: (row) => (row.sum ? '' : ratio(row)) },
                { key: 'missing', label: 'Missing', align: 'right', render: (row) => (row.missing ? <strong className="lb-minus">{money(row.missing)}</strong> : '–') },
                { key: 'over', label: 'Too many', isWide: true, align: 'right', render: (row) => (row.over ? money(row.over) : '–') },
              ]}
            />
            {extra.map((text) => <p key={text}>{text}</p>)}
          </>
        )}
      </Section>
      {rows.length > 0 && without.length > 0 && (
        <Section title={NONE} description="They are taught, but no title in the library is for them.">
          <Table
            label={NONE} rows={without} rowKey={(row) => row.level_id}
            columns={[{ key: 'level', label: 'Class', render: (row) => className(row.level_id) }, { key: 'names', label: 'Subjects', render: (row) => <span className="lb-wrap">{row.names.join(', ')}</span> }]}
          />
        </Section>
      )}
    </>
  );
}

const PageLinks = ({ titles, access }) => titles.map((one) => <span key={one.id} className="ui-small"><PageLink page={access.find('library-title')} open={{ title: one.id }} className="ui-link">{one.name}</PageLink>{titles.length > 1 && `, ${books(one.stock)}`}{one.level_ids.length > 1 && titles.length > 1 && `, ${classesOf(one)}`}</span>);
