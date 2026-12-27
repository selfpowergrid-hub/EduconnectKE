import { useState } from 'react';
import { count, dayOf, inWords, kes, longDate, money, subjectName } from '../../lib/format';
import { bookClasses, books, classesOf, CONDITIONS, isSchoolBook, KINDS, MOVES, placeOf, runs, SOURCES, span, STATES, total } from '../../lib/library';
import { printIssueList, printList, shortDay } from '../../lib/printLibrary';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { EVERY, useClassBooks } from '../../lib/useClassBooks';
import { useLoad } from '../../lib/useLoad';
import { PageLink } from '../../shell/Menus';
import { Field, Waiting } from '../../ui';
import Report from '../reports/Report';
import ClassPick from './ClassPick';

// The reports of the library. Each asks the database for its own figures.
//   list    the titles and the deliveries: useTitles
//   period  { from, to }

const day = (text) => new Date(`${text}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const during = ({ from, to }) => (from === `${to.slice(0, 4)}-01-01` && to === `${to.slice(0, 4)}-12-31` ? to.slice(0, 4) : `${day(from)} to ${day(to)}`);
const dash = (n) => (n ? money(n) : '–');
const SIGN = ['Librarian (name, sign, date)', 'Head of institution (sign, stamp)'];
const none = (title, text = 'Choose another time.') => ({ title, text });

// Asks for the figures, and gives the reason in place of the report while they are not there.
function useFigures(key, ask) {
  const [rows, setRows] = useState([]);
  const load = useLoad(key, ask, setRows);
  return { rows, waiting: load.status !== 'ready' && <Waiting label="Loading the report" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The report did not load.</Waiting> };
}

const askStock = (school, { from, to }) => get(supabase.rpc('get_library_stock', { p_school_id: school.id, p_from: from, p_to: to }));
const byName = (a, b) => a.title.name.localeCompare(b.title.name);
// Where the books in stock are from. replaced: new copies that learners brought in place of lost ones,
// which is what is left when the others are taken off.
const withReplaced = (row) => ({ ...row, replaced: row.closing - row.ministry - row.bought - row.given - row.unknown });
const FROM = [['Ministry', 'ministry'], ['Bought', 'bought'], ['Donated', 'given'], ['Not known', 'unknown'], ['In place of lost ones', 'replaced']].map(([label, key]) => ({ label, is: 'num', isSpare: key === 'replaced', value: (row) => row[key] }));
const FIGURES = ['opening', 'received', 'back', 'lost', 'worn_out', 'sent_away', 'missing', 'closing', 'out', 'ministry', 'bought', 'given', 'unknown', 'replaced'];
const sums = (rows) => Object.fromEntries(FIGURES.map((key) => [key, total(rows, (row) => row[key])]));
const gone = (row) => row.lost + row.worn_out + row.sent_away + row.missing;

const TitleCell = ({ title, access, children }) => (
  <><PageLink page={access.find('library-title')} open={{ title: title.id }} className="ui-link">{title.name}</PageLink><span className="ui-small">{children || placeOf(title)}</span></>
);

/* ---- What there was, what came, what left, what there is ---- */

export function Stock({ school, access, list, period }) {
  const { rows: all, waiting } = useFigures(school.id, () => askStock(school, period));
  if (waiting) return waiting;
  const rows = all.map(withReplaced).map((row) => ({ ...row, id: row.title_id, title: list.title(row.title_id) })).filter((row) => row.title && (row.opening || row.closing || row.received || row.back || gone(row))).sort(byName);
  const sum = sums(rows);
  const figures = (row) => [row.opening, row.received + row.back, gone(row), row.closing, row.out];
  return (
    <Report
      school={school}
      report={{
        title: `Stock of each title, ${during(period)}`, about: 'What there was, plus what came in, minus what left, is what there is.', rows, total: { id: 'all', ...sum },
        columns: [
          { key: 'title', label: 'Title', render: (row) => (row.title ? <TitleCell {...{ access, title: row.title }} /> : 'All titles') },
          { key: 'opening', label: 'There was', isWide: true, align: 'right', render: (row) => dash(row.opening) },
          { key: 'in', label: 'Came in', align: 'right', render: (row) => dash(row.received + row.back) },
          { key: 'left', label: 'Left', align: 'right', render: (row) => dash(gone(row)) },
          { key: 'closing', label: 'There is', align: 'right', render: (row) => <strong>{money(row.closing)}</strong> },
          { key: 'out', label: 'Given out', isWide: true, align: 'right', render: (row) => dash(row.out) },
          { key: 'ministry', label: 'From the Ministry', isWide: true, align: 'right', render: (row) => dash(row.ministry) },
        ],
        paper: `Stock of the library, ${during(period)}`, file: 'Library stock',
        headings: ['Title', 'Subject', 'Class', 'There was', 'Came in', 'Left', 'There is', 'Of which given out', 'Of those that left: lost', 'Missing in a count', 'Worn out', 'Given away', 'From the Ministry', 'Bought', 'Donated', 'Source not known', 'In place of lost ones'],
        line: (row) => [row.title.name, subjectName(row.title.subject), classesOf(row.title), ...figures(row), row.lost, row.missing, row.worn_out, row.sent_away, row.ministry, row.bought, row.given, row.unknown, row.replaced],
        foot: [['Together', '', '', ...figures(sum), sum.lost, sum.missing, sum.worn_out, sum.sent_away, sum.ministry, sum.bought, sum.given, sum.unknown, sum.replaced]],
        onPrint: (title) => printList({
          school, logo: list.logo, title, about: 'What there was, plus what came in, minus what left, is what there is.', isWide: true, isCounted: true, rows, all: { sum: 'Together', ...sum }, sign: SIGN,
          columns: [
            { label: 'Title', value: (row) => row.title.name, under: (row) => row.title.author },
            { label: 'Subject', value: (row) => subjectName(row.title.subject) },
            { label: 'Class', value: (row) => classesOf(row.title) },
            { label: 'There was', is: 'num', value: (row) => row.opening },
            { label: 'Came in', is: 'num', value: (row) => row.received + row.back },
            { label: 'Left', is: 'num', value: gone },
            { label: 'There is', is: 'num', value: (row) => row.closing },
            { label: 'Given out', is: 'num', value: (row) => row.out },
            { label: 'Lost', is: 'num', of: 'Why they left', value: (row) => row.lost },
            { label: 'Missing in a count', is: 'num', of: 'Why they left', isSpare: true, value: (row) => row.missing },
            { label: 'Worn out', is: 'num', of: 'Why they left', value: (row) => row.worn_out },
            { label: 'Given away', is: 'num', of: 'Why they left', value: (row) => row.sent_away },
            ...FROM.map((one) => ({ ...one, of: 'Where those in stock are from' })),
          ],
        }),
        none: none('No books in this time'),
      }}
    />
  );
}

/* ---- Textbooks, by class and subject ---- */

export function Classes({ school, access, list, period }) {
  const { rows: all, waiting } = useFigures(school.id, () => askStock(school, { ...period, from: `${period.to.slice(0, 4)}-01-01` }));
  if (waiting) return waiting;
  const order = bookClasses(school.schoolType);
  const place = ({ title }) => Math.min(99, ...title.level_ids.map((code) => order.indexOf(code)));
  const rows = all.map(withReplaced).map((row) => ({ ...row, id: row.title_id, title: list.title(row.title_id) })).filter((row) => row.title && row.title.kind !== 'guide' && isSchoolBook(row.title) && row.closing)
    .sort((a, b) => place(a) - place(b) || a.title.level_ids.length - b.title.level_ids.length || classesOf(a.title, order).localeCompare(classesOf(b.title, order)) || (a.title.subject || '').localeCompare(b.title.subject || '') || byName(a, b));
  const sum = sums(rows);
  const figures = (row) => [row.ministry, row.bought, row.given, row.unknown, row.replaced, row.closing];
  // On paper each class has its total under it.
  const order2 = rows.flatMap((row, i) => {
    const name = classesOf(row.title, order);
    const isLast = !rows[i + 1] || classesOf(rows[i + 1].title, order) !== name;
    return isLast ? [row, { isSum: true, name, ...sums(rows.filter((one) => classesOf(one.title, order) === name)) }] : [row];
  });
  return (
    <Report
      school={school}
      report={{
        title: `Textbooks and set books, ${day(period.to)}`, about: 'A book that is for two classes stands once, under both together.', rows, total: { id: 'all', ...sum },
        columns: [
          { key: 'class', label: 'Class', render: (row) => (row.title ? <>{classesOf(row.title, order)}<span className="ui-small">{subjectName(row.title.subject)}</span></> : 'All classes') },
          { key: 'title', label: 'Title', render: (row) => row.title && <TitleCell {...{ access, title: row.title }}>{row.title.author || ' '}</TitleCell> },
          { key: 'ministry', label: 'From the Ministry', isWide: true, align: 'right', render: (row) => dash(row.ministry) },
          { key: 'bought', label: 'Bought', isWide: true, align: 'right', render: (row) => dash(row.bought) },
          { key: 'other', label: 'Other', isWide: true, align: 'right', render: (row) => dash(row.given + row.unknown + row.replaced) },
          { key: 'closing', label: 'Books', align: 'right', render: (row) => <strong>{money(row.closing)}</strong> },
        ],
        paper: `Textbooks and set books by class and subject, ${day(period.to)}`, file: 'Textbooks by class', order: order2,
        headings: ['Class', 'Subject', 'Title', 'From the Ministry', 'Bought', 'Donated', 'Source not known', 'In place of lost ones', 'Books'],
        line: (row) => (row.isSum ? [`${row.name}, together`, '', '', ...figures(row)] : [classesOf(row.title, order), subjectName(row.title.subject), row.title.name, ...figures(row)]),
        foot: [['All classes', '', '', ...figures(sum)]],
        onPrint: (title) => printList({
          school, logo: list.logo, title, about: 'A book that is for two classes stands once, under both together.', all: { sum: 'All classes', ...sum }, sign: SIGN,
          rows: order2.flatMap((row, i) => (row.isSum ? [{ ...row, sum: `${row.name}, together` }] : !i || order2[i - 1].isSum ? [{ group: classesOf(row.title, order) }, row] : [row])),
          columns: [
            { label: 'Subject', value: (row) => subjectName(row.title.subject) },
            { label: 'Title', value: (row) => row.title.name, under: (row) => row.title.author },
            ...FROM.map((one) => ({ ...one, of: 'Where they came from' })),
            { label: 'Books', is: 'num', value: (row) => row.closing },
          ],
        }),
        none: none('No textbooks on that day'),
      }}
    />
  );
}

/* ---- What came ---- */

export function Deliveries({ school, access, list, period }) {
  const rows = list.receipts.filter((one) => !one.is_void && one.received_on >= period.from && one.received_on <= period.to)
    .sort((a, b) => a.received_on.localeCompare(b.received_on) || a.receipt_no.localeCompare(b.receipt_no))
    .flatMap((receipt) => receipt.lines.map((line) => ({ ...line, receipt, title: list.title(line.title_id) })));
  const sum = { quantity: total(rows, (row) => row.quantity), amount: total(rows, (row) => row.quantity * (row.price || 0)) };
  const isOpening = rows.some((row) => row.receipt.is_opening);
  return (
    <Report
      school={school}
      report={{
        title: `Books received, ${during(period)}`, rows, total: { id: 'all', ...sum },
        about: `${books(sum.quantity)}${sum.amount ? `, for ${kes(sum.amount)}` : ''}.${isOpening ? ` ${books(total(rows, (row) => (row.receipt.is_opening ? row.quantity : 0)))} of them were in the school before the app.` : ''}`,
        columns: [
          { key: 'title', label: 'Title', render: (row) => (row.title ? <TitleCell {...{ access, title: row.title }} /> : 'Together') },
          { key: 'source', label: 'Where from', isWide: true, render: (row) => row.receipt && <>{row.receipt.is_opening ? 'Here before the app' : SOURCES[row.receipt.source]}<span className="ui-small">{row.receipt.from_whom}</span></> },
          { key: 'day', label: 'Day', render: (row) => row.receipt && <>{longDate(row.receipt.received_on)}<span className="ui-small"><PageLink page={access.find('library-received')} open={{ receipt: row.receipt.id }} className="ui-link">{row.receipt.receipt_no}</PageLink></span></> },
          { key: 'quantity', label: 'Books', align: 'right', render: (row) => <strong>{money(row.quantity)}</strong> },
          { key: 'amount', label: 'Cost', isWide: true, align: 'right', render: (row) => dash(row.receipt ? row.quantity * (row.price || 0) : row.amount) },
        ],
        paper: `Books received by the library, ${during(period)}`, file: 'Books received',
        headings: ['Day', 'Delivery', 'Title', 'Subject', 'Class', 'Where from', 'By', 'Delivery note', 'Numbers', 'Books', 'Price of one', 'Cost'],
        line: ({ receipt, title, quantity, price, first, last }) => [receipt.received_on, receipt.receipt_no, title?.name, subjectName(title?.subject), title && classesOf(title), `${SOURCES[receipt.source]}${receipt.is_opening ? ', before the app' : ''}`, receipt.from_whom, receipt.reference, span(first, last), quantity, price, price === null ? null : quantity * price],
        foot: [['Together', '', '', '', '', '', '', '', '', sum.quantity, null, sum.amount || null]],
        onPrint: (title) => printList({
          school, logo: list.logo, title, about: `${books(sum.quantity)} in ${count(new Set(rows.map((row) => row.receipt.id)).size, 'delivery', 'deliveries')}.`, all: { sum: 'Together', ...sum }, sign: SIGN,
          rows: rows.flatMap((row, i) => {
            const { receipt } = row;
            const note = [SOURCES[receipt.source], receipt.is_opening && 'here before the app', receipt.from_whom, receipt.reference].filter(Boolean).join(', ');
            return rows[i - 1]?.receipt === receipt ? [row] : [{ group: `${day(receipt.received_on)}, ${receipt.receipt_no}`, note }, row];
          }),
          columns: [
            { label: 'Title', value: (row) => row.title?.name, under: (row) => row.title?.author },
            { label: 'Subject', value: (row) => subjectName(row.title?.subject) },
            { label: 'Class', value: (row) => row.title && classesOf(row.title) },
            { label: 'Numbers of the books', is: 'code', value: (row) => span(row.first, row.last) },
            { label: 'Books', is: 'num', value: (row) => row.quantity },
            { label: 'Price of one', is: 'num', value: (row) => (row.sum ? null : row.price) },
            { label: 'Cost (KES)', is: 'num', value: (row) => (row.sum ? row.amount || null : row.price === null ? null : row.quantity * row.price) },
          ],
        }),
        none: none('No books came in this time'),
      }}
    />
  );
}

/* ---- What left, and what was found again ---- */

export function Left({ school, access, list, period }) {
  const { rows: moves, waiting } = useFigures(school.id, () => get(supabase.from('library_moves').select('id, batch_id, title_id, day, kind, change, reason, library_copies(number)')
    .eq('school_id', school.id).neq('kind', 'received').gte('day', period.from).lte('day', period.to)));
  if (waiting) return waiting;
  const groups = new Map(); // what was done in one go is one line
  moves.forEach((move) => {
    const id = `${move.batch_id} ${move.title_id}`;
    const row = groups.get(id) || { ...move, id, change: 0, numbers: [], title: list.title(move.title_id) };
    row.change += move.change;
    row.numbers.push(move.library_copies.number);
    groups.set(id, row);
  });
  const rows = [...groups.values()].filter((row) => row.title).map((row) => ({ ...row, numbers: row.numbers.sort((a, b) => a.length - b.length || (a < b ? -1 : 1)) })).sort((a, b) => a.day.localeCompare(b.day) || byName(a, b));
  const worth = (row) => (row.title.price === null ? null : -row.change * row.title.price);
  const sum = { change: total(rows, (row) => row.change), worth: total(rows, (row) => worth(row) || 0) };
  const [out, back] = [total(rows, (row) => Math.max(0, -row.change)), total(rows, (row) => Math.max(0, row.change))];
  return (
    <Report
      school={school}
      report={{
        title: `Books that left, ${during(period)}`, about: `${books(out)} left${back ? `, and ${back} came back` : ''}. What they are worth is the price of new ones.`, rows, total: { id: 'all', ...sum },
        columns: [
          { key: 'title', label: 'Title', render: (row) => (row.title ? <TitleCell {...{ access, title: row.title }}>{inWords(runs(row.numbers), 4)}</TitleCell> : 'Together') },
          { key: 'kind', label: 'Why', render: (row) => row.kind && <>{MOVES[row.kind]}<span className="ui-small">{row.reason}</span></> },
          { key: 'day', label: 'Day', isWide: true, render: (row) => row.day && longDate(row.day) },
          { key: 'change', label: 'Books', align: 'right', render: (row) => <strong>{row.change < 0 ? money(-row.change) : row.change ? `+${money(row.change)}` : '–'}</strong> },
          { key: 'worth', label: 'Worth', isWide: true, align: 'right', render: (row) => { const value = row.title ? worth(row) : row.worth; return value === null ? '–' : money(value); } },
        ],
        paper: `Books that left the library, ${during(period)}`, file: 'Books that left',
        headings: ['Day', 'Title', 'Subject', 'Class', 'Why', 'More about it', 'Numbers', 'Books', 'Worth'],
        line: (row) => [row.day, row.title.name, subjectName(row.title.subject), classesOf(row.title), MOVES[row.kind], row.reason, row.numbers.join(', '), -row.change, worth(row)],
        foot: [['Together', '', '', '', '', '', '', -sum.change, sum.worth]],
        onPrint: (title) => printList({
          school, logo: list.logo, title, about: `${books(out)} left${back ? `, and ${back} came back` : ''}. What they are worth is the price of new ones.`, rows, all: { sum: 'Together', ...sum }, sign: SIGN,
          columns: [
            { label: 'Day', is: 'code', value: (row) => shortDay(row.day) },
            { label: 'Title', value: (row) => row.title.name, under: (row) => placeOf(row.title) },
            { label: 'Why', value: (row) => MOVES[row.kind], under: (row) => row.reason },
            { label: 'Numbers of the books', value: (row) => inWords(runs(row.numbers), 1000) },
            { label: 'Books', is: 'num', value: (row) => -row.change },
            { label: 'Worth (KES)', is: 'num', value: (row) => (row.sum ? row.worth : worth(row)) },
          ],
        }),
        none: none('No book left in this time'),
      }}
    />
  );
}

/* ---- Every single book ---- */

export function Accessions({ school, access, list, period }) {
  const { rows: all, waiting } = useFigures(school.id, () => get(supabase.rpc('get_library_register', { p_school_id: school.id, p_from: period.from, p_to: period.to })));
  if (waiting) return waiting;
  const receipts = new Map(list.receipts.map((one) => [one.id, one]));
  const rows = all.map(([number, titleId, cameOn, receiptId, price, condition, state, leftOn, leftKind]) => ({ id: number, number, title: list.title(titleId), cameOn, receipt: receipts.get(receiptId), price, condition, state, leftOn, leftKind })).filter((row) => row.title);
  return (
    <Report
      school={school}
      report={{
        title: `Accession register, ${during(period)}`, about: `Every single book that came in this time: ${count(rows.length, 'book')}.`, rows,
        columns: [
          { key: 'number', label: 'Number', render: (row) => <PageLink page={access.find('library-title')} open={{ title: row.title.id, copy: row.number }} className="ui-link lb-number">{row.number}</PageLink> },
          { key: 'title', label: 'Title', render: (row) => <>{row.title.name}<span className="ui-small">{row.title.author || placeOf(row.title)}</span></> },
          { key: 'came', label: 'Came', isWide: true, render: (row) => <>{longDate(row.cameOn)}<span className="ui-small">{row.receipt && SOURCES[row.receipt.source]}</span></> },
          { key: 'price', label: 'Price', isWide: true, align: 'right', render: (row) => (row.price === null ? '–' : money(row.price)) },
          { key: 'state', label: 'Where it is', render: (row) => <>{row.leftKind ? MOVES[row.leftKind] : STATES[row.state].name}{row.leftOn && <span className="ui-small">{longDate(row.leftOn)}</span>}</> },
        ],
        paper: `Accession register, ${during(period)}`, file: 'Accession register',
        headings: ['Number', 'Day it came', 'Title', 'Author', 'Publisher', 'Edition', 'ISBN', 'Kind', 'Subject', 'Class', 'Where from', 'Delivery', 'Price', 'How it is', 'Where it is', 'Left on'],
        line: (row) => [row.number, row.cameOn, row.title.name, row.title.author, row.title.publisher, row.title.edition, row.title.isbn, KINDS[row.title.kind].name, subjectName(row.title.subject), classesOf(row.title), SOURCES[row.receipt?.source], row.receipt?.receipt_no, row.price, CONDITIONS[row.condition], row.leftKind ? MOVES[row.leftKind] : STATES[row.state].name, row.leftOn],
        onPrint: (title) => printList({
          school, logo: list.logo, title, about: `Every single book that came in this time: ${count(rows.length, 'book')}.`, isWide: true, isLong: true, rows, sign: SIGN,
          columns: [
            { label: 'Number', is: 'code', value: (row) => row.number },
            { label: 'Day it came', is: 'code', value: (row) => shortDay(row.cameOn) },
            { label: 'Author', isSpare: true, value: (row) => row.title.author },
            { label: 'Title', value: (row) => row.title.name },
            { label: 'Publisher', isSpare: true, value: (row) => row.title.publisher },
            { label: 'Edition', isSpare: true, value: (row) => row.title.edition },
            { label: 'Year', isSpare: true, is: 'code', value: (row) => row.title.published_year },
            { label: 'ISBN', isSpare: true, is: 'code', value: (row) => row.title.isbn },
            { label: 'Call number', isSpare: true, value: (row) => row.title.call_number },
            { label: 'Subject', value: (row) => subjectName(row.title.subject) },
            { label: 'Class', isSpare: true, value: (row) => classesOf(row.title) },
            { label: 'From', is: 'code', value: (row) => ({ ...SOURCES, ministry: 'Ministry', bought: 'Bought' }[row.receipt?.source]) },
            { label: 'Delivery', is: 'code', value: (row) => row.receipt?.receipt_no },
            { label: 'Price (KES)', isSpare: true, is: 'num', value: (row) => row.price },
            { label: 'What became of it', isSpare: true, value: (row) => row.leftKind && `${MOVES[row.leftKind]}, ${shortDay(row.leftOn)}` },
          ],
        }),
        none: none('No books came in this time', dayOf() === period.to ? 'Choose an earlier time.' : undefined),
      }}
    />
  );
}

/* ---- Who has which book ---- */

const KINDS_OF_LIST = { filled: 'With the numbers', empty: 'Empty, to write in by hand' };

// One class, with the books of each learner, to sign. It is about today.
export function Issued({ school, list }) {
  const today = dayOf();
  const books = useClassBooks({ school, list, day: today, first: 'books' });
  const [kind, setKind] = useState('filled');
  const { klass, name, load } = books;
  const isEmpty = kind === 'empty';
  const pick = (
    <ClassPick {...{ school, books }} onPick={books.pick}>
      <Field as="select" label="List" value={kind} onChange={(event) => setKind(event.target.value)}>{Object.entries(KINDS_OF_LIST).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</Field>
    </ClassPick>
  );
  if (!klass) return <>{pick}<Waiting label="Loading the class" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The class did not load.</Waiting></>;

  const have = (learner) => [...klass.loansOf(learner.id), ...klass.sharesOf(learner.id)];
  const inUse = new Set([...klass.loans, ...klass.shares].map((one) => one.title_id));
  const titles = klass.titles.filter((one) => isEmpty || inUse.has(one.id));
  const rows = !titles.length ? [] : isEmpty ? klass.learners : klass.learners.filter((learner) => have(learner).length);
  const cell = (learner, one) => { const book = have(learner).find((row) => row.title_id === one.id); return !book ? null : book.with_name ? `${book.number}, with ${book.with_name}` : book.number; };
  const hasStreams = books.stream === EVERY && books.streams.length > 0;
  const about = isEmpty ? 'A line stands where a learner does not take the subject.' : `${count(rows.length, 'learner')} of ${klass.learners.length} ${rows.length === 1 ? 'has' : 'have'} books: ${count(klass.loans.length, 'book')} on ${day(today)}.`;
  return (
    <>
      {pick}
      <Report
        key={`${books.level} ${books.stream} ${kind}`} school={school}
        report={{
          title: `Books of ${name}`, about, rows,
          columns: [
            { key: 'name', label: 'Learner', render: (learner) => <>{learner.name}<span className="ui-small">{[learner.adm_no, hasStreams && learner.stream].filter(Boolean).join(', ')}</span></> },
            { key: 'books', label: 'Books', render: (learner) => (isEmpty ? inWords(titles.filter((one) => klass.takes(learner, one.subject) !== 'no').map((one) => klass.shortName(one.id)), 20) : (
              <span className="lb-has">{have(learner).map((book) => <span key={book.id} className="lb-has-one">{klass.shortName(book.title_id)} <span className="lb-number">{book.number}</span>{book.with_name && <span className="ui-small">with {book.with_name}</span>}</span>)}</span>
            )) },
          ],
          paper: `Books of ${name}`, file: `Books of ${name}`,
          headings: ['Learner', 'Admission number', ...(hasStreams ? ['Stream'] : []), ...titles.map((one) => klass.shortName(one.id))],
          line: (learner) => [learner.name, learner.adm_no, ...(hasStreams ? [learner.stream] : []), ...titles.map((one) => (isEmpty ? (klass.takes(learner, one.subject) === 'no' ? '–' : null) : cell(learner, one)))],
          onPrint: () => printIssueList({ school, logo: list.logo, klass, name, titles, about, isEmpty }),
          none: !klass.learners.length ? none(`${name} has no learners`, 'Choose another class.') : isEmpty ? none(`There are no textbooks for ${name}`, 'Add them in Titles first.') : none(`${name} has no books of the school`, 'Give them in “Give to a class”.'),
        }}
      />
    </>
  );
}
