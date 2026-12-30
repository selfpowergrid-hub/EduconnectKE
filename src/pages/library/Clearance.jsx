import { useState } from 'react';
import { CircleCheckBig, FileCheck2, Users } from 'lucide-react';
import '../../components/library/library.css';
import Listing from '../../components/common/Listing';
import SheetButtons from '../../components/common/SheetButtons';
import ClassChoice from '../../components/library/ClassChoice';
import { BooksOut, LossState } from '../../components/library/Missing';
import ReaderWindow from '../../components/library/ReaderWindow';
import { classAsked, firstClass, hasClass, nameOfClass } from '../../lib/classChoice';
import { count, dayOf } from '../../lib/format';
import { byClassOnPaper, chargedTo, classNow, isClear, missingInWords, unsettledOf } from '../../lib/followUp';
import { total } from '../../lib/library';
import { printSlips } from '../../lib/printFollowUp';
import { day, printList } from '../../lib/printLibrary';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { together, useLoad } from '../../lib/useLoad';
import { useTitles } from '../../lib/useTitles';
import { useWanted } from '../../lib/useWanted';
import { Badge, Button, EmptyState, useToast, Waiting } from '../../ui';

const SHOW = {
  all: { name: 'Everyone' },
  not: { name: 'Not clear', test: (one) => !isClear(one), none: 'Every learner of this class is clear.' },
  clear: { name: 'Clear', test: isClear, none: 'Nobody in this class is clear yet.' },
};

// Library, Clearance: who has returned everything, for the end of the year and for who leaves.
export default function Clearance({ school, access }) {
  const say = useToast();
  const list = useTitles(school.id, { logo: true });
  const today = dayOf();
  const [classes, setClasses] = useState(null);
  const classesLoad = useLoad(school.id, () => get(supabase.rpc('get_library_classes', { p_school_id: school.id })), setClasses);
  const [picked, setPicked] = useState(null);
  const [wanted, opened] = useWanted('class');
  if (wanted && classes) { opened(); const asked = `${wanted.class}|${wanted.stream || ''}`; if (hasClass(classes, asked)) setPicked(asked); }
  const klass = picked || (classes && firstClass(classes));
  const key = klass && `${school.id} ${klass}`;
  const [data, setData] = useState(null);
  const own = useLoad(key || null, () => get(supabase.rpc('get_library_standing', { p_school_id: school.id, ...classAsked(klass), p_student_id: null, p_only: null })), (answer) => setData({ key, answer }));
  const [reader, setReader] = useState({ turn: 0 });

  if (classes && !klass) return <div className="ui ui-page" data-department="library"><EmptyState icon={Users} title="There are no learners yet">They come from the school register, in People.</EmptyState></div>;
  const rows = data?.key === key ? data.answer : null;
  const load = together(list.load, classesLoad, own);
  const isThere = rows && list.titles;
  const name = classes && klass ? nameOfClass(classes, klass) : '';
  const clear = rows ? rows.filter(isClear).length : 0;
  const print = (learners) => { if (!printSlips({ school, logo: list.logo, learners, today })) say('The browser did not open the window to print. Allow pop-up windows for this page, then press the button again.', 'bad'); };
  const words = (one) => [...one.out.map((book) => `${book.title} (${book.number})`), ...unsettledOf(one).map((loss) => `lost: ${loss.title} (${loss.number})`)].join('; ').replace(/^lost/, 'Lost');
  const charges = (one) => chargedTo(one).map((loss) => `${loss.title} (${loss.number})${loss.invoice_no ? `, ${loss.invoice_no}` : ''}`).join('; ');
  const sheet = (some) => ({
    name: `Library clearance ${name}`, headings: ['Class', 'Learner', 'Admission number', 'Clear', 'Books not returned', 'Lost, not settled', 'Which', 'Lost books on the fees account'],
    rows: some.map((one) => [classNow(one), one.name, one.adm_no, isClear(one) ? 'Yes' : 'No', one.out.length, unsettledOf(one).length, words(one), charges(one)]),
    onPrint: () => printList({
      school, logo: list.logo, title: `Library clearance, ${name}`, isCounted: true, about: `On ${day(today)}. ${count(some.filter(isClear).length, 'learner')} of ${some.length} ${some.filter(isClear).length === 1 ? 'is' : 'are'} clear.`, sign: ['Librarian (name, sign, date)', 'Class teacher (name, sign, date)'],
      rows: new Set(some.map(classNow)).size > 1 ? byClassOnPaper(some, (group) => `${group.filter(isClear).length} of ${group.length} clear`) : some,
      columns: [
        { label: 'Learner', value: (one) => one.name },
        { label: 'Adm no.', is: 'code', value: (one) => one.adm_no },
        { label: 'Clear', is: 'code', value: (one) => (isClear(one) ? 'Yes' : 'No') },
        { label: 'What is missing', value: words },
        { label: 'Lost books on the fees account', isSpare: true, value: charges },
      ],
    }),
  });

  return (
    <div className="ui ui-page" data-department="library">
      {load.status === 'failed' && <Waiting failed onRetry={load.reload}>{isThere ? 'The list did not load again, so what you see may be old.' : 'The class did not load.'}</Waiting>}
      {!classes ? load.status !== 'failed' && <Waiting label="Loading the classes" rows={8} /> : (
        <Listing
          first={<ClassChoice classes={classes} value={klass} onChange={(event) => setPicked(event.target.value)} />}
          instead={isThere ? undefined : load.status === 'failed' ? <></> : <Waiting label="Loading the class" rows={8} />}
          title={`${name}: ${clear} of ${rows?.length} clear`} label="Learners" rows={rows || []} placeholder="Name or admission number" filter={{ label: 'Show', start: 'all', options: SHOW }}
          textOf={(one) => `${one.name} ${one.adm_no || ''}`}
          describe={(some) => { const missing = total(some, (one) => one.out.length); const lost = total(some, (one) => unsettledOf(one).length); return missing || lost ? `${count(missing, 'book')} not returned, and ${count(lost, 'lost book')} not settled.` : 'Nothing is missing.'; }}
          actions={(some) => (
            <>
              <Button icon={FileCheck2} disabled={!some.length} onClick={() => print(some)}>Print {count(some.length, 'slip')}</Button>
              <SheetButtons school={school} disabled={!some.length} sheet={() => sheet(some)} />
            </>
          )}
          empty={{ icon: CircleCheckBig, title: `${name} has no learners`, text: 'Choose another class.' }}
          columns={[
            { key: 'name', label: 'Learner', render: (one) => <><button type="button" className="ui-link" onClick={() => setReader((was) => ({ turn: was.turn + 1, id: one.id, isOpen: true }))}>{one.name}</button><span className="ui-small">{[one.adm_no, klass.endsWith('|') && one.stream].filter(Boolean).join(', ')}</span></> },
            { key: 'state', label: 'Library', render: (one) => (isClear(one) ? <Badge tone="good">Clear</Badge> : <><Badge tone="warn">Not clear</Badge><span className="ui-small">{missingInWords(one)}</span></>) },
            {
              key: 'what', label: 'What is missing', isWide: true, render: (one) => (
                <>
                  {one.out.length > 0 && <BooksOut books={one.out} />}
                  {[...unsettledOf(one), ...chargedTo(one)].map((loss) => <span key={loss.id} className="lb-lost"><span>{loss.title} <span className="lb-number">{loss.number}</span>, lost</span> <LossState loss={loss} /></span>)}
                </>
              ),
            },
          ]}
        />
      )}
      {reader.turn > 0 && <ReaderWindow key={reader.turn} open={reader.isOpen} id={reader.id} {...{ school, access }} onClose={() => setReader((was) => ({ ...was, isOpen: false }))} onChanged={() => Promise.all([classesLoad.reload(), own.reload()])} />}
    </div>
  );
}
