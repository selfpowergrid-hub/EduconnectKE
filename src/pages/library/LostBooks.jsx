import { useState } from 'react';
import { BookX, MailOpen, Send } from 'lucide-react';
import '../../components/library/library.css';
import Listing from '../../components/common/Listing';
import SheetButtons from '../../components/common/SheetButtons';
import LossWindow from '../../components/library/LossWindow';
import { LossState } from '../../components/library/Missing';
import NotesWindow from '../../components/library/NotesWindow';
import { count, dayOf, kes, longDate, money, subjectName } from '../../lib/format';
import { byClassOnPaper, classOfLoss, inOrder, learnersOf, LOSSES, moreAbout } from '../../lib/followUp';
import { books, total } from '../../lib/library';
import { printList, shortDay } from '../../lib/printLibrary';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { together, useLoad } from '../../lib/useLoad';
import { useSendId } from '../../lib/useSendId';
import { useTitles } from '../../lib/useTitles';
import { useWanted } from '../../lib/useWanted';
import { Button, Field, Notice, useAsk, useToast, Waiting } from '../../ui';

const SETTLED = ['charged', 'charge_back', 'replaced', 'paid', 'excused', 'found'];
const inState = (...states) => (loss) => states.includes(loss.state);
// isOfYear: only those of the year that is chosen. The others are of any year.
const SHOW = {
  open: { name: 'To decide', test: inState('open'), none: 'Nothing is waiting for a decision.', about: (n) => `${books(n)} that nobody has decided about` },
  to_charge: { name: 'With Finance', test: inState('to_charge'), none: 'Finance has no lost books to charge.', about: (n) => `${books(n)} for Finance to charge` },
  settled: { name: 'Settled', test: inState(...SETTLED), isOfYear: true, about: (n, year) => `${books(n)} lost in ${year}, and settled` },
  worn_out: { name: 'Came back worn out', test: inState('worn_out'), isOfYear: true, about: (n, year) => `${books(n)} came back in ${year} and cannot be used. They need no decision, but a family can still be asked to pay` },
};

// Library, Lost books: what is done about each of them.
export default function LostBooks({ school, access }) {
  const say = useToast();
  const ask = useAsk();
  const list = useTitles(school.id, { logo: true });
  const thisYear = Number(dayOf().slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [show, setShow] = useState('open');
  const [first, setFirst] = useState(thisYear);
  const firstLoad = useLoad(school.id, () => get(supabase.from('library_loans').select('given_on').eq('school_id', school.id).order('given_on').limit(1)), ([one]) => setFirst(Number(one?.given_on.slice(0, 4)) || thisYear));
  const [data, setData] = useState(null);
  const load = useLoad(`${school.id} ${year}`, () => get(supabase.rpc('get_library_losses', { p_school_id: school.id, p_year: year })), (losses) => setData({ year, losses }));
  const [ticked, setTicked] = useState([]);
  const [viewed, setViewed] = useState({ turn: 0 });
  const [notes, setNotes] = useState({ turn: 0 });
  const [idFor, arrived] = useSendId();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [wanted, opened] = useWanted('show', 'loss');
  const isThere = data?.year === year && list.titles;
  if (wanted && isThere) {
    opened();
    const loss = data.losses.find((one) => one.id === wanted.loss);
    const its = loss && Object.keys(SHOW).find((key) => SHOW[key].test(loss));
    if (its || SHOW[wanted.show]) setShow(its || wanted.show);
    if (loss) setViewed((was) => ({ turn: was.turn + 1, id: loss.id, isOpen: true }));
  }

  const mayEdit = access.can('library.edit');
  const maySend = mayEdit && access.uses('finance') && show === 'open';
  const { isOfYear, test, none, about } = SHOW[show];
  const rows = isThere ? data.losses.filter((loss) => test(loss) && (!isOfYear || Number(loss.ended_on.slice(0, 4)) === year)) : [];
  const chosen = rows.filter((loss) => ticked.includes(loss.id));
  const toSend = chosen.filter((loss) => loss.price > 0 && loss.student_id);
  const loss = isThere && data.losses.find((one) => one.id === viewed.id);
  const waiting = together(list.load, load);
  const pick = (values) => { setTicked([]); setProblem(''); values(); };

  const send = async () => {
    const left = chosen.length - toSend.length;
    const sum = total(toSend, (one) => one.price);
    if (!await ask({ title: `Send ${books(toSend.length)} to Finance?`, action: 'Send', body: `${kes(sum)} in all: what new copies cost. Finance puts it on the invoices of the learners.${left ? ` ${left === 1 ? 'One book stays' : `${left} books stay`} here, because the price is not known, or because it is not with a learner of the school. Open ${left === 1 ? 'it' : 'them'} to decide.` : ''}` })) return;
    setBusy(true);
    setProblem('');
    try {
      const values = { p_how: 'to_charge', p_lines: toSend.map((one) => ({ loan_id: one.id, amount: one.price })), p_day: dayOf(), p_note: null };
      await get(supabase.rpc('settle_library_losses', { p_school_id: school.id, p_id: idFor(values), ...values }));
      arrived();
      setTicked([]);
      say(`${books(toSend.length)} sent to Finance.`);
      await load.reload();
    } catch (error) {
      if (error.hint === 'changed') await load.reload();
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };

  const worth = (some) => total(some, (one) => one.price || 0);
  const title = show === 'worn_out' ? `Books that came back worn out in ${year}` : `Lost books: ${SHOW[show].name.toLowerCase().replace('finance', 'Finance')}${isOfYear ? `, ${year}` : ''}`;
  const sheet = (some) => ({
    name: title.replace(':', ''), headings: ['Class', 'Name', 'Admission number', 'Title', 'Subject', 'Number', 'Has it since', show === 'worn_out' ? 'Came back on' : 'Lost on', 'Price of a new one', 'Now', 'More about it', 'Amount', ...(mayEdit && !isOfYear ? ['Guardian', 'Phone'] : [])],
    rows: inOrder(some).map((one) => [classOfLoss(one), one.name, one.adm_no, one.title, subjectName(one.subject), one.number, one.given_on, one.ended_on, one.price, LOSSES[one.state].name, moreAbout(one), one.amount, ...(mayEdit && !isOfYear ? [one.contact?.name, one.contact?.phone] : [])]),
    onPrint: () => printList({
      school, logo: list.logo, title, isWide: true, isCounted: true, about: `${books(some.length)}, worth ${kes(worth(some))}.`, sign: ['Librarian (name, sign, date)', 'Head of institution (sign, stamp)'],
      rows: byClassOnPaper(inOrder(some), (group) => books(group.length), classOfLoss), all: { sum: 'Together', price: total(some, (one) => one.price || 0), amount: total(some, (one) => one.amount || 0) || null },
      columns: [
        { label: 'Name', value: (one) => one.name, under: (one) => one.adm_no },
        { label: 'Book', value: (one) => one.title, under: (one) => subjectName(one.subject) },
        { label: 'Number', is: 'code', value: (one) => one.number },
        { label: show === 'worn_out' ? 'Came back on' : 'Lost on', value: (one) => shortDay(one.ended_on) },
        { label: 'What is done', isSpare: true, value: (one) => (one.state === 'open' && !moreAbout(one) ? '' : LOSSES[one.state].name), under: moreAbout },
        ...(mayEdit && !isOfYear ? [{ label: 'Guardian', isSpare: true, value: (one) => one.contact?.name, under: (one) => one.contact?.phone }] : []),
        { label: 'Price of a new one (KES)', is: 'num', value: (one) => one.price },
        ...(isOfYear || show === 'to_charge' ? [{ label: 'Amount (KES)', is: 'num', value: (one) => one.amount }] : []),
      ],
    }),
  });

  return (
    <div className="ui ui-page" data-department="library">
      {waiting.status === 'failed' && <Waiting failed onRetry={waiting.reload}>{isThere ? 'The list did not load again, so what you see may be old.' : 'The lost books did not load.'}</Waiting>}
      <Listing
        first={(
          <>
            <Field as="select" label="Show" value={show} onChange={(event) => { const { value } = event.target; pick(() => setShow(value)); }}>
              {Object.entries(SHOW).map(([key, one]) => { const n = isThere && !one.isOfYear ? data.losses.filter(one.test).length : 0; return <option key={key} value={key}>{one.name}{n ? ` (${n})` : ''}</option>; })}
            </Field>
            {isOfYear && firstLoad.status === 'ready' && <Field as="select" label="Year" value={year} onChange={(event) => { const { value } = event.target; pick(() => setYear(Number(value))); }}>{Array.from({ length: thisYear - first + 1 }, (_, i) => thisYear - i).map((one) => <option key={one}>{one}</option>)}</Field>}
          </>
        )}
        instead={isThere ? undefined : waiting.status === 'failed' ? <></> : <Waiting label="Loading the lost books" rows={8} />}
        title={SHOW[show].name} label="Lost books" rows={rows} placeholder="Name, title or number"
        textOf={(one) => [one.name, one.adm_no, classOfLoss(one), one.title, one.number, one.invoice_no, one.new_number].join(' ')}
        describe={(some) => `${about(some.length, year)}. ${worth(some) ? `Worth ${kes(worth(some))}.` : ''}`}
        actions={(some) => {
          const isAll = some.length > 0 && some.every((one) => ticked.includes(one.id));
          return <>{mayEdit && show === 'open' && some.length > 1 && <Button disabled={busy} onClick={() => { setProblem(''); setTicked(isAll ? [] : some.map((one) => one.id)); }}>{isAll ? 'Untick all' : `Tick all ${some.length}`}</Button>}<SheetButtons school={school} disabled={!some.length} sheet={() => sheet(some)} /></>;
        }}
        empty={{ icon: BookX, title: isOfYear ? `None in ${year}` : none, text: show === 'open' ? 'When someone says that a book is lost, choose “Lost” in Take back, or in the window with their books. The book then comes here.' : undefined }}
        columns={[
          {
            key: 'name', label: 'Name', render: (one) => (
              <span className="lb-choose">
                {mayEdit && show === 'open' && <input type="checkbox" aria-label={`Choose ${one.number} of ${one.name}`} checked={ticked.includes(one.id)} disabled={busy} onChange={(event) => { const { checked } = event.target; setProblem(''); setTicked((was) => (checked ? [...was, one.id] : was.filter((id) => id !== one.id))); }} />}
                <span><button type="button" className="ui-link" onClick={() => setViewed((was) => ({ turn: was.turn + 1, id: one.id, isOpen: true }))}>{one.name}</button><span className="ui-small">{[classOfLoss(one), one.adm_no].filter(Boolean).join(', ')}</span><span className="ui-small ui-phone-only">{one.title}, {one.number}</span></span>
              </span>
            ),
          },
          { key: 'title', label: 'Book', isWide: true, render: (one) => <>{one.title}<span className="ui-small lb-number">{one.number}</span></> },
          { key: 'day', label: show === 'worn_out' ? 'Came back' : 'Lost on', isWide: true, render: (one) => longDate(one.ended_on) },
          ...(show === 'worn_out' ? [] : [{ key: 'state', label: 'Now', isWide: show === 'open', render: (one) => <LossState loss={one} /> }]),
          { key: 'price', label: 'New copy', align: 'right', isWide: isOfYear, render: (one) => (one.price ? money(one.price) : '–') },
        ]}
      />
      {(chosen.length > 0 || problem) && (
        <div className="ui-savebar">
          {chosen.length > 0 && (
            <>
              {maySend && <Button variant="primary" icon={Send} busy={busy} disabled={!toSend.length} onClick={send}>Send {books(toSend.length)} to Finance</Button>}
              <Button icon={MailOpen} disabled={busy || chosen.every((one) => one.is_staff)} onClick={() => setNotes((was) => ({ turn: was.turn + 1, isOpen: true, learners: learnersOf(chosen) }))}>Notes to parents</Button>
              <span className="ui-wide-only"><Button variant="quiet" disabled={busy} onClick={() => setTicked([])}>Untick {count(chosen.length, 'book')}</Button></span>
            </>
          )}
          {problem ? <Notice tone="bad">{problem}</Notice> : maySend && toSend.length < chosen.length && <span className="ui-warn">{count(chosen.length - toSend.length, 'book has', 'books have')} no price, or no learner to charge: open {chosen.length - toSend.length === 1 ? 'it' : 'them'} to decide.</span>}
        </div>
      )}
      {loss && viewed.turn > 0 && <LossWindow key={viewed.turn} open={!!viewed.isOpen} {...{ loss, school, access }} onClose={() => setViewed((was) => ({ ...was, isOpen: false }))} onChanged={load.reload} />}
      {notes.turn > 0 && <NotesWindow key={`notes ${notes.turn}`} open={notes.isOpen} learners={notes.learners} {...{ school, list }} onClose={() => setNotes((was) => ({ ...was, isOpen: false }))} />}
    </div>
  );
}
