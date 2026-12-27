import { useState } from 'react';
import { ArrowLeftRight, Clock, UsersRound } from 'lucide-react';
import { className, count, dayOf, longDate, money, subjectName } from '../../lib/format';
import { books, KINDS, placeOf, total } from '../../lib/library';
import { daysLate, placeOfReader, readerId } from '../../lib/lending';
import { day, printList, shortDay } from '../../lib/printLibrary';
import { get } from '../../lib/saving';
import { byClass } from '../../lib/schoolLevels';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { PageLink } from '../../shell/Menus';
import { Field, StatTile, Waiting } from '../../ui';
import Report from '../reports/Report';
import { Contact, Due } from './Missing';
import ReaderWindow from './ReaderWindow';

// The reports about library books: which are lent and which are late, what was read, and the books
// with staff. The rules of lending are in lib/lending.js.

const SIGN = ['Librarian (name, sign, date)', 'Head of institution (sign, stamp)'];
const dash = (n) => (n ? money(n) : '–');
const byName = (a, b) => a.name.localeCompare(b.name) || a.title.localeCompare(b.title);
// The rows of someone stand together, with their name before them, for paper.
const byReader = (rows) => rows.flatMap((row, i) => (i && rows[i - 1].name === row.name && readerId(rows[i - 1]) === readerId(row) ? [row] : [{ group: row.name, note: placeOfReader(row) }, row]));

// The window with someone's books, opened from a line of a report. Only for who works in the library.
function useReader({ school, access, onChanged }) {
  const [viewed, setViewed] = useState({ turn: 0 });
  return {
    name: (one) => (access.can('library.edit') && readerId(one) ? <button type="button" className="ui-link" onClick={() => setViewed((was) => ({ turn: was.turn + 1, id: readerId(one), isStaff: one.is_staff, isOpen: true }))}>{one.name}</button> : one.name),
    window: viewed.turn > 0 && <ReaderWindow key={viewed.turn} open={!!viewed.isOpen} id={viewed.id} isStaff={viewed.isStaff} {...{ school, access, onChanged }} onClose={() => setViewed((was) => ({ ...was, isOpen: false }))} />,
  };
}

const askLent = (school, show) => get(supabase.rpc('get_library_lent', { p_school_id: school.id, p_show: show }));
const TitleOf = ({ row, access }) => <><PageLink page={access.find('library-title')} open={{ title: row.title_id, copy: row.number }} className="ui-link">{row.title}</PageLink><span className="ui-small lb-number">{row.number}</span></>;

/* ---- Which books are lent, and which of them are late ---- */

const SHOW = {
  lent: { name: 'All that are lent', title: 'Library books that are lent', none: 'No library book is lent' },
  late: { name: 'Only late ones', title: 'Library books that are late', none: 'No library book is late' },
};

export function Lent({ school, access, list, asked }) {
  const today = dayOf();
  const mayEdit = access.can('library.edit');
  const [show, setShow] = useState(SHOW[asked] ? asked : 'lent');
  const [all, setAll] = useState(null);
  const load = useLoad(school.id, () => askLent(school, 'lent'), setAll);
  const reader = useReader({ school, access, onChanged: load.reload });
  const pick = <div className="ui-filters"><Field as="select" label="Books" value={show} onChange={(event) => setShow(event.target.value)}>{Object.entries(SHOW).map(([id, { name }]) => <option key={id} value={id}>{name}</option>)}</Field></div>;
  if (load.status !== 'ready' && !all) return <>{pick}<Waiting label="Loading the report" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The report did not load.</Waiting></>;

  const isLate = show === 'late';
  const rows = all.filter((one) => !isLate || daysLate(one, today)).sort((a, b) => a.due_on.localeCompare(b.due_on) || byName(a, b));
  const late = all.filter((one) => daysLate(one, today)).length;
  const about = isLate ? `${books(rows.length)} should be back by now, of the ${money(all.length)} that are lent.` : `${books(rows.length)}, ${late ? `${money(late)} of them late` : 'none of them late'}.`;
  const title = `${SHOW[show].title}, ${day(today)}`;
  const contact = isLate && mayEdit;
  return (
    <>
      {pick}
      <Report
        key={show} school={school}
        report={{
          title: SHOW[show].title, about, rows,
          columns: [
            { key: 'name', label: 'Who has it', render: (one) => <>{reader.name(one)}<span className="ui-small">{placeOfReader(one)}</span><span className="ui-small ui-phone-only">{one.title}, {one.number}</span></> },
            { key: 'title', label: 'Book', isWide: true, render: (one) => <TitleOf {...{ access, row: one }} /> },
            { key: 'given', label: 'Lent on', isWide: true, render: (one) => longDate(one.given_on) },
            { key: 'due', label: 'Due back', render: (one) => <>{longDate(one.due_on)}{daysLate(one, today) > 0 && <Due loan={one} />}</> },
            ...(contact ? [{ key: 'contact', label: 'Guardian', isWide: true, render: (one) => <Contact contact={one.contact} /> }] : []),
          ],
          paper: title, file: isLate ? 'Late library books' : 'Library books that are lent',
          headings: ['Name', 'Class or role', 'Admission number', 'Title', 'Number', 'Lent on', 'Due back', 'Days late', 'Price of a new one', ...(mayEdit ? ['Guardian', 'Phone'] : [])],
          line: (one) => [one.name, one.is_staff ? one.job || 'Staff' : className(one.level_id, one.stream), one.adm_no, one.title, one.number, one.given_on, one.due_on, daysLate(one, today) || null, one.price, ...(mayEdit ? [one.contact?.name, one.contact?.phone] : [])],
          onPrint: (paper) => printList({
            school, logo: list.logo, title: paper, about, isCounted: true, isWide: contact, rows, sign: ['Librarian (name, sign, date)'],
            columns: [
              { label: 'Name', value: (one) => one.name, under: placeOfReader },
              { label: 'Title', value: (one) => one.title },
              { label: 'Number', is: 'code', value: (one) => one.number },
              { label: 'Lent on', is: 'code', value: (one) => shortDay(one.given_on) },
              { label: 'Due back', is: 'code', value: (one) => shortDay(one.due_on) },
              ...(contact ? [{ label: 'Guardian', isSpare: true, value: (one) => one.contact?.name, under: (one) => one.contact?.phone }] : []),
              { label: 'Days late', is: 'num', value: (one) => daysLate(one, today) || null },
            ],
          }),
          none: { title: SHOW[show].none, text: isLate ? 'Every book is back in time.' : 'Books are lent on the page “Lend and return”.' },
        }}
      />
      {reader.window}
    </>
  );
}

/* ---- What was read ---- */

const BY = { title: 'Title', class: 'Class', reader: 'Learner' };
const share = (row) => (row.learners && row.readers ? `${Math.round((row.readers / row.learners) * 100)}%` : '–');
const each = (row) => (row.learners && row.times ? (row.times / row.learners).toFixed(1) : '–');
const during = ({ from, to }) => (from === `${to.slice(0, 4)}-01-01` && to === `${to.slice(0, 4)}-12-31` ? to.slice(0, 4) : `${day(from)} to ${day(to)}`);

export function Reading({ school, access, list, period }) {
  const [by, setBy] = useState('title');
  const [data, setData] = useState(null);
  const load = useLoad(school.id, () => get(supabase.rpc('get_library_reading', { p_school_id: school.id, p_from: period.from, p_to: period.to })), setData);
  const reader = useReader({ school, access, onChanged: load.reload });
  if (!data) return <Waiting label="Loading the report" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The report did not load.</Waiting>;

  const lent = total(data.titles, (one) => one.times);
  const classes = data.classes.filter((one) => one.learners || one.times);
  const readers = total(classes, (one) => one.readers);
  const learners = total(classes, (one) => one.learners || 0);
  const time = during(period);
  const none = { title: 'No library book was lent in this time', text: 'Choose another time. Books are lent on the page “Lend and return”.' };
  const times = new Map(data.titles.map((one) => [one.title_id, one]));
  const parts = {
    // Every library book the school has, so that those that nobody wants are seen too.
    title: () => {
      const rows = list.titles.filter((one) => times.has(one.id) || ((one.kind === 'library' || one.kind === 'reference') && one.stock)).map((title) => ({ id: title.id, title, times: 0, learners: 0, staff: 0, ...times.get(title.id) })).sort((a, b) => b.times - a.times || a.title.name.localeCompare(b.title.name));
      const never = rows.filter((one) => !one.times).length;
      const about = `${count(rows.length - never, 'title was', 'titles were')} borrowed${never ? `. Nobody borrowed the other ${money(never)}, which stand at the end` : ''}.`;
      return {
        title: `Library books by how often they were lent, ${time}`, about, rows: lent ? rows : [], total: { id: 'all', times: lent, learners: null, staff: data.staff.times }, file: 'Library books by times lent',
        columns: [
          { key: 'title', label: 'Title', render: (one) => (one.title ? <><PageLink page={access.find('library-title')} open={{ title: one.title.id }} className="ui-link">{one.title.name}</PageLink><span className="ui-small">{one.title.author || placeOf(one.title)}</span></> : 'All titles') },
          { key: 'place', label: 'Section', isWide: true, render: (one) => one.title && (subjectName(one.title.subject) || KINDS[one.title.kind].name) },
          { key: 'stock', label: 'Copies', isWide: true, align: 'right', render: (one) => one.title && dash(one.title.stock) },
          { key: 'learners', label: 'Learners', isWide: true, align: 'right', render: (one) => (one.title ? dash(one.learners) : '') },
          { key: 'times', label: 'Times lent', align: 'right', render: (one) => <strong>{dash(one.times)}</strong> },
        ],
        headings: ['Title', 'Author', 'Kind', 'Section', 'Copies', 'Learners who had it', 'Times lent', 'Of which to staff'],
        line: (one) => [one.title.name, one.title.author, KINDS[one.title.kind].name, subjectName(one.title.subject), one.title.stock, one.learners, one.times, one.staff], foot: [['Together', '', '', '', null, null, lent, data.staff.times]],
        paper: [
          { label: 'Title', value: (one) => one.title.name, under: (one) => one.title.author }, { label: 'Section', value: (one) => subjectName(one.title.subject) || KINDS[one.title.kind].name }, { label: 'Copies', is: 'num', value: (one) => one.title?.stock },
          { label: 'Learners who had it', is: 'num', value: (one) => one.learners }, { label: 'Of which to staff', is: 'num', value: (one) => one.staff }, { label: 'Times lent', is: 'num', value: (one) => one.times },
        ],
      };
    },
    class: () => {
      const rows = [...classes].sort(byClass).map((one) => ({ ...one, id: `${one.level_id} ${one.stream}`, name: className(one.level_id, one.stream) || 'No class' }));
      const sum = { learners, readers, times: total(rows, (one) => one.times) };
      const about = 'The learners are those of today. Whoever borrowed counts once, in the class they were in when they got the book.';
      return {
        title: `How much each class reads, ${time}`, about, rows: lent ? rows : [], total: { id: 'all', name: 'All classes', ...sum }, file: 'Reading by class',
        columns: [
          { key: 'name', label: 'Class' },
          { key: 'learners', label: 'Learners', isWide: true, align: 'right', render: (one) => dash(one.learners) },
          { key: 'readers', label: 'Borrowed', align: 'right', render: (one) => <>{dash(one.readers)}{one.readers > 0 && <span className="ui-small">{share(one)}</span>}</> },
          { key: 'times', label: 'Books', align: 'right', render: (one) => <strong>{dash(one.times)}</strong> },
          { key: 'each', label: 'Books for each learner', isWide: true, align: 'right', render: each },
        ],
        headings: ['Class', 'Learners', 'Learners who borrowed', 'Share who borrowed', 'Books lent', 'Books for each learner'], line: (one) => [one.name, one.learners, one.readers, share(one), one.times, each(one)], foot: [['All classes', learners, readers, share(sum), sum.times, each(sum)]],
        paper: [
          { label: 'Class', value: (one) => one.name }, { label: 'Learners', is: 'num', value: (one) => one.learners }, { label: 'Learners who borrowed', is: 'num', value: (one) => one.readers },
          { label: 'Share who borrowed', is: 'share', value: share }, { label: 'Books lent', is: 'num', value: (one) => one.times }, { label: 'Books for each learner', is: 'share', value: each },
        ],
        all: { sum: 'All classes', ...sum },
      };
    },
    reader: () => {
      const rows = data.readers.map((one) => ({ ...one, id: one.student_id }));
      const about = rows.length === 100 ? 'The hundred learners who borrowed most.' : `${count(rows.length, 'learner')} borrowed a library book.`;
      return {
        title: `Who borrowed most, ${time}`, about, rows, file: 'Who borrowed most',
        columns: [{ key: 'name', label: 'Learner', render: (one) => <>{reader.name(one)}<span className="ui-small">{placeOfReader(one)}</span></> }, { key: 'times', label: 'Books', align: 'right', render: (one) => <strong>{money(one.times)}</strong> }],
        headings: ['Learner', 'Admission number', 'Class', 'Books'], line: (one) => [one.name, one.adm_no, className(one.level_id, one.stream), one.times],
        paper: [{ label: 'Learner', value: (one) => one.name }, { label: 'Admission number', is: 'code', value: (one) => one.adm_no }, { label: 'Class', value: (one) => className(one.level_id, one.stream) }, { label: 'Books', is: 'num', value: (one) => one.times }],
      };
    },
  };
  const { paper, all, ...part } = parts[by]();
  return (
    <>
      <div className="ui-tiles">
        <StatTile icon={ArrowLeftRight} label="Times lent" value={lent} note={data.staff.times ? `${money(data.staff.times)} of them to staff` : 'library and reference books'} />
        <StatTile icon={UsersRound} label="Learners who borrowed" value={readers} note={learners ? `of ${money(learners)}, ${share({ readers, learners })}` : undefined} />
        <StatTile icon={Clock} label="Came back late" value={data.back_late} note={data.back ? `of ${money(data.back)} that came back` : 'none came back yet'} />
      </div>
      <div className="ui-filters"><Field as="select" label="Added up by" value={by} onChange={(event) => setBy(event.target.value)}>{Object.entries(BY).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Field></div>
      <Report
        key={by} school={school}
        report={{ ...part, paper: part.title, none, onPrint: (title) => printList({ school, logo: list.logo, title, about: part.about, isCounted: by !== 'class', rows: part.rows, all: all || (part.total && { sum: 'Together', times: lent, staff: data.staff.times }), columns: paper, sign: SIGN }) }}
      />
      {reader.window}
    </>
  );
}

/* ---- The books that staff have ---- */

export function WithStaff({ school, access, list }) {
  const today = dayOf();
  const [data, setData] = useState(null);
  const load = useLoad(school.id, () => askLent(school, 'staff'), setData);
  const reader = useReader({ school, access, onChanged: load.reload });
  if (!data) return <Waiting label="Loading the report" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The report did not load.</Waiting>;

  const rows = [...data].sort(byName);
  const about = `${books(rows.length)} with ${count(new Set(rows.map((one) => readerId(one) || one.name)).size, 'person', 'people')}.`;
  return (
    <>
      <Report
        school={school}
        report={{
          title: 'Books with staff', about, rows,
          columns: [
            { key: 'name', label: 'Name', render: (one) => <>{reader.name(one)}<span className="ui-small">{placeOfReader(one)}</span><span className="ui-small ui-phone-only">{one.title}, {one.number}</span></> },
            { key: 'title', label: 'Book', isWide: true, render: (one) => <TitleOf {...{ access, row: one }} /> },
            { key: 'kind', label: 'Kind', isWide: true, render: (one) => <>{KINDS[one.kind].name}<span className="ui-small">{subjectName(one.subject)}</span></> },
            { key: 'given', label: 'Has it since', render: (one) => <>{longDate(one.given_on)}<Due loan={one} /></> },
          ],
          paper: `Books with staff, ${day(today)}`, file: 'Books with staff',
          headings: ['Name', 'Role', 'Title', 'Kind', 'Subject', 'Number', 'Has it since', 'Due back', 'Days late', 'Price of a new one'],
          line: (one) => [one.name, one.job, one.title, KINDS[one.kind].name, subjectName(one.subject), one.number, one.given_on, one.due_on, daysLate(one, today) || null, one.price],
          onPrint: (title) => printList({
            school, logo: list.logo, title, about, isCounted: true, sign: SIGN, rows: byReader(rows),
            columns: [
              { label: 'Title', value: (one) => one.title, under: (one) => subjectName(one.subject) }, { label: 'Kind', value: (one) => KINDS[one.kind].name }, { label: 'Number', is: 'code', value: (one) => one.number },
              { label: 'Has it since', is: 'code', value: (one) => shortDay(one.given_on) }, { label: 'Due back', is: 'code', value: (one) => shortDay(one.due_on) }, { label: 'Signature', is: 'space', value: () => '' },
            ],
          }),
          none: { title: 'No book is with staff', text: 'Give a teacher their guide on the page “Lend and return”.' },
        }}
      />
      {reader.window}
    </>
  );
}
