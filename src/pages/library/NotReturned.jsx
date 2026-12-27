import { useState } from 'react';
import { CircleCheckBig, MailOpen } from 'lucide-react';
import '../../components/library/library.css';
import Listing from '../../components/common/Listing';
import SheetButtons from '../../components/common/SheetButtons';
import ClassChoice from '../../components/library/ClassChoice';
import { BooksOut, Contact } from '../../components/library/Missing';
import NotesWindow from '../../components/library/NotesWindow';
import ReaderWindow from '../../components/library/ReaderWindow';
import { classAsked, hasClass, nameOfClass } from '../../lib/classChoice';
import { className, count, dayOf, money, subjectName } from '../../lib/format';
import { byClassOnPaper, classNow } from '../../lib/followUp';
import { daysLate, dueInWords } from '../../lib/lending';
import { books, total } from '../../lib/library';
import { day, printList } from '../../lib/printLibrary';
import { get } from '../../lib/saving';
import { byClass } from '../../lib/schoolLevels';
import { supabase } from '../../lib/supabase';
import { together, useLoad } from '../../lib/useLoad';
import { useTitles } from '../../lib/useTitles';
import { useWanted } from '../../lib/useWanted';
import { Button, EmptyState, Field, Section, Table, Waiting } from '../../ui';

const ADDED_UP = 'classes';
const WHOLE = '|';
const SHOW = { out: 'All books that are out', late: 'Library books that are late', old: 'Textbooks from earlier years' };
const ABOUT = { out: 'Books not returned', late: 'Library books that are late', old: 'Books given in an earlier year, not returned' };
const NONE = { out: 'Every book is back', late: 'No library book is late', old: 'No books from earlier years are out' };
const SIGN = ['Librarian (name, sign, date)'];

// Library, Not returned: the books that learners still have, by class or learner by learner.
export default function NotReturned({ school, access }) {
  const list = useTitles(school.id, { logo: true });
  const mayEdit = access.can('library.edit');
  const today = dayOf();
  const [klass, setKlass] = useState(ADDED_UP);
  const [only, setOnly] = useState('out');
  const [classes, setClasses] = useState(null);
  const classesLoad = useLoad(school.id, () => get(supabase.rpc('get_library_classes', { p_school_id: school.id })), setClasses);
  const [data, setData] = useState(null);
  const key = klass === ADDED_UP ? null : `${school.id} ${klass} ${only}`;
  const own = useLoad(key, () => get(supabase.rpc('get_library_standing', { p_school_id: school.id, ...classAsked(klass), p_student_id: null, p_only: only })), (answer) => setData({ key, answer }));
  const [reader, setReader] = useState({ turn: 0 });
  const [notes, setNotes] = useState({ turn: 0 });

  // Home opens the books from earlier years, the desk those that are late, the overview those of one class.
  const [wanted, opened] = useWanted('show', 'class');
  if (wanted && classes) {
    opened();
    const asked = wanted.class && `${wanted.class}|${wanted.stream || ''}`;
    setKlass(asked && hasClass(classes, asked) ? asked : WHOLE);
    setOnly(SHOW[wanted.show] ? wanted.show : 'out');
  }

  const rows = data?.key === key ? data.answer : null;
  const load = together(list.load, classesLoad, ...(key ? [own] : []));
  const refresh = () => Promise.all([classesLoad.reload(), own.reload()]);
  const isThere = classes && list.titles && (!key || rows);
  const name = klass === WHOLE ? 'The whole school' : key ? nameOfClass(classes || [], klass) : '';
  const many = (learners) => total(learners, (one) => one.out.length);
  const words = (one) => one.out.map((book) => `${book.title} (${[book.number, book.due_on ? dueInWords(book, today) : book.given_on.slice(0, 4) < today.slice(0, 4) && `since ${book.given_on.slice(0, 4)}`].filter(Boolean).join(', ')})`).join('; ');
  const sheet = (learners) => ({
    name: `${only === 'late' ? 'Late library books' : 'Books not returned'} ${name === 'The whole school' ? '' : name}`.trim(),
    headings: ['Class', 'Learner', 'Admission number', 'Title', 'Subject', 'Number', 'Has it since', 'Due back', 'Days late', 'Price of a new one', ...(mayEdit ? ['Guardian', 'Phone'] : [])],
    rows: learners.flatMap((one) => one.out.map((book) => [classNow(one), one.name, one.adm_no, book.title, subjectName(list.title(book.title_id)?.subject), book.number, book.given_on, book.due_on, daysLate(book, today) || null, list.title(book.title_id)?.price ?? null, ...(mayEdit ? [one.contact?.name, one.contact?.phone] : [])])),
    onPrint: () => printList({
      school, logo: list.logo, title: `${ABOUT[only]}, ${day(today)}`, about: `${name}: ${books(many(learners))} with ${count(learners.length, 'learner')}.`, isCounted: true, sign: SIGN,
      rows: byClassOnPaper(learners, (some) => `${count(some.length, 'learner')}, ${books(many(some))}`), all: { sum: 'Together', books: many(learners) },
      columns: [
        { label: 'Learner', value: (one) => one.name, under: (one) => one.adm_no },
        { label: 'Books', value: words },
        ...(mayEdit ? [{ label: 'Guardian', isSpare: true, value: (one) => one.contact?.name, under: (one) => one.contact?.phone }] : []),
        { label: 'How many', is: 'num', value: (one) => one.books ?? one.out.length },
      ],
    }),
  });

  return (
    <div className="ui ui-page" data-department="library">
      {load.status === 'failed' && <Waiting failed onRetry={load.reload}>{isThere ? 'The list did not load again, so what you see may be old.' : 'The list did not load.'}</Waiting>}
      {!classes ? load.status !== 'failed' && <Waiting label="Loading the books" rows={8} /> : (
        <Listing
          first={(
            <>
              <ClassChoice classes={classes} value={klass} onChange={(event) => setKlass(event.target.value)}>
                <option value={ADDED_UP}>Class by class</option>
                <option value={WHOLE}>The whole school</option>
              </ClassChoice>
              {key && <Field as="select" label="Show" value={only} onChange={(event) => setOnly(event.target.value)}>{Object.entries(SHOW).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</Field>}
            </>
          )}
          instead={!isThere ? (load.status === 'failed' ? <></> : <Waiting label="Loading the books" rows={8} />)
            : !key ? <Classes {...{ classes, school, list }} onPick={(one) => setKlass(`${one.level_id}|${one.stream_id || ''}`)} />
              : undefined}
          empty={{ icon: CircleCheckBig, title: NONE[only], text: 'Nothing is missing here.' }}
          title={name} label="Learners with books" rows={rows || []} placeholder="Name, number or title"
          textOf={(one) => `${one.name} ${one.adm_no || ''} ${one.out.map((book) => `${book.title} ${book.number}`).join(' ')}`}
          describe={(some) => `${books(many(some))} with ${count(some.length, 'learner')}${{ late: ', all late', old: ', from earlier years' }[only] || ''}.`}
          actions={(some) => (
            <>
              {mayEdit && <Button icon={MailOpen} disabled={!some.length} onClick={() => setNotes((was) => ({ turn: was.turn + 1, isOpen: true, learners: some }))}>Notes to parents</Button>}
              <SheetButtons school={school} disabled={!some.length} sheet={() => sheet(some)} />
            </>
          )}
          columns={[
            { key: 'name', label: 'Learner', render: (one) => <><button type="button" className="ui-link" onClick={() => setReader((was) => ({ turn: was.turn + 1, id: one.id, isOpen: true }))}>{one.name}</button><span className="ui-small">{[one.adm_no, classNow(one)].filter(Boolean).join(', ')}</span>{one.contact?.phone && <span className="ui-phone-only"><Contact contact={{ phone: one.contact.phone }} /></span>}</> },
            { key: 'books', label: 'Books', render: (one) => <BooksOut books={one.out} /> },
            ...(mayEdit ? [{ key: 'contact', label: 'Guardian', isWide: true, render: (one) => <Contact contact={one.contact} /> }] : []),
          ]}
        />
      )}
      {reader.turn > 0 && <ReaderWindow key={reader.turn} open={reader.isOpen} id={reader.id} {...{ school, access }} onClose={() => setReader((was) => ({ ...was, isOpen: false }))} onChanged={refresh} />}
      {notes.turn > 0 && <NotesWindow key={`notes ${notes.turn}`} open={notes.isOpen} learners={notes.learners} {...{ school, list }} onClose={() => setNotes((was) => ({ ...was, isOpen: false }))} />}
    </div>
  );
}

// How many books each class still has.
function Classes({ classes, school, list, onPick }) {
  const rows = classes.filter((one) => one.books > 0).sort(byClass).map((one) => ({ ...one, id: `${one.level_id} ${one.stream_id}`, name: className(one.level_id, one.stream) || 'No class' }));
  const sum = { id: 'all', learners: total(rows, (one) => one.learners), readers: total(rows, (one) => one.readers), books: total(rows, (one) => one.books), old: total(rows, (one) => one.old), late: total(rows, (one) => one.late) };
  const dash = (n) => (n ? money(n) : '–');
  if (!rows.length) return <EmptyState icon={CircleCheckBig} title="Every book is back">No learner has a book of the school.</EmptyState>;
  const title = 'Books not returned, by class';
  const sheet = () => ({
    name: 'Books not returned by class', headings: ['Class', 'Learners', 'Learners with books', 'Books', 'Of which from earlier years', 'Library books that are late'],
    rows: [...rows, { ...sum, name: 'Together' }].map((one) => [one.name, one.learners, one.readers, one.books, one.old, one.late]),
    onPrint: () => printList({
      school, logo: list.logo, title: `${title}, ${day(dayOf())}`, rows, all: { sum: 'Together', ...sum }, sign: SIGN,
      columns: [
        { label: 'Class', value: (one) => one.name }, { label: 'Learners', is: 'num', value: (one) => one.learners }, { label: 'Learners with books', is: 'num', value: (one) => one.readers },
        { label: 'Books', is: 'num', value: (one) => one.books }, { label: 'Of which from earlier years', is: 'num', value: (one) => one.old }, { label: 'Library books that are late', is: 'num', value: (one) => one.late },
      ],
    }),
  });
  return (
    <Section title={title} description={`${books(sum.books)} with ${count(sum.readers, 'learner')}. Press a class to see who has them.`} actions={<SheetButtons {...{ school, sheet }} />}>
      <Table
        label={title} rows={rows} total={sum}
        columns={[
          { key: 'name', label: 'Class', render: (one) => (one.id === 'all' ? 'Together' : one.level_id ? <button type="button" className="ui-link" onClick={() => onPick(one)}>{one.name}</button> : one.name) },
          { key: 'readers', label: 'Learners with books', align: 'right', render: (one) => <>{money(one.readers)}<span className="ui-small">of {money(one.learners)}</span></> },
          { key: 'books', label: 'Books', align: 'right', render: (one) => <strong>{money(one.books)}</strong> },
          { key: 'old', label: 'From earlier years', align: 'right', render: (one) => (one.old ? <strong className="lb-minus">{money(one.old)}</strong> : dash(0)) },
          { key: 'late', label: 'Late', isWide: true, align: 'right', render: (one) => (one.late ? <strong className="lb-minus">{money(one.late)}</strong> : dash(0)) },
        ]}
      />
    </Section>
  );
}
