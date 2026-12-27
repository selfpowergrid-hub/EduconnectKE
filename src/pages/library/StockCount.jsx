import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, BookX, CircleCheckBig, ClipboardCheck, ClipboardList, RotateCcw, SearchX, Undo2 } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/library/library.css';
import Listing from '../../components/common/Listing';
import SheetButtons from '../../components/common/SheetButtons';
import { Amount, Differences, Progress } from '../../components/library/CountParts';
import CountScan from '../../components/library/CountScan';
import CountSheets from '../../components/library/CountSheets';
import CountTitle from '../../components/library/CountTitle';
import FinishCount from '../../components/library/FinishCount';
import { inWords, kes, money } from '../../lib/format';
import { books, placeOf, runs, textOf, total } from '../../lib/library';
import { aboutCount, countLine, COUNT_HEADINGS, printCount } from '../../lib/printCount';
import { get, saveProblem } from '../../lib/saving';
import { aboutSpecial, hasDifference, inside, inTitles, isCounted, isToCount, ordersFor, sinceWhen, sumOf, worthOf } from '../../lib/stockCount';
import { supabase } from '../../lib/supabase';
import { together } from '../../lib/useLoad';
import { useStockCount } from '../../lib/useStockCount';
import { useTitles } from '../../lib/useTitles';
import { addressOf } from '../../modules';
import { PageLink } from '../../shell/Menus';
import { Button, EmptyState, Field, Notice, Section, StatTile, Table, Tabs, useAsk, useToast, Waiting } from '../../ui';

// Library, one stock count: counting, what differs, and at the end the report.
export default function StockCount({ about, ...props }) {
  return <OneCount key={about.count} id={about.count} {...props} />;
}

const LOOKS_LIKE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function OneCount({ id, school, access }) {
  const isId = LOOKS_LIKE_ID.test(id);
  const list = useTitles(school.id, { logo: true });
  const own = useStockCount({ school, id, list });
  const load = together(list.load, own.load);
  const { count, rows } = own;
  const back = <PageLink page={access.find('library-counts')} className="lb-back"><ArrowLeft size={18} />All stock counts</PageLink>;
  const isThere = isId && !count?.isGone;
  return (
    <div className="ui lb-title" data-department="library">
      {back}
      {(!isThere || !rows) && <h1 className="ui-page-title" tabIndex={-1}>Stock count</h1>}
      {!isThere ? <EmptyState icon={SearchX} title="This count is not here">It was removed, or the address is not complete.</EmptyState> : (
        <>
          {load.status === 'failed' && <Waiting failed onRetry={load.reload}>{rows ? 'The count did not load again, so what you see may be old.' : 'This count did not load.'}</Waiting>}
          {rows && (count.finished_at ? <Report {...{ school, access, list, own }} /> : <Counting {...{ school, access, list, own }} />)}
          {!rows && load.status !== 'failed' && <Waiting label="Loading the count" rows={8} />}
        </>
      )}
    </div>
  );
}

const Head = ({ count, children, actions }) => (
  <header className="lb-head">
    <div><h1 className="ui-page-title" tabIndex={-1}>{count.name}</h1><p>{children}</p></div>
    {actions && <div className="ui-actions">{actions}</div>}
  </header>
);
const TitleName = ({ row, onOpen }) => <><button type="button" className="ui-link" onClick={() => onOpen(row.id)}>{row.title.name}</button><span className="ui-small">{[placeOf(row.title), row.title.shelf && `shelf ${row.title.shelf}`].filter(Boolean).join(', ')}</span></>;
const hasShelves = (rows) => rows.some((row) => row.title.shelf);
const OrderBy = ({ value, onChange }) => <Field as="select" label="Order" value={value} onChange={(event) => onChange(event.target.value)}><option value="class">Class and subject</option><option value="shelf">Shelf</option></Field>;
const toCount = { name: 'Not counted yet', none: 'Every title is counted.' };
const DIFFERENT = { name: 'With a difference', test: hasDifference, none: 'Nothing differs.' };

/* ---- While it is open ---- */

function Counting({ school, access, list, own }) {
  const say = useToast();
  const ask = useAsk();
  const navigate = useNavigate();
  const { count, rows, special, add, flush, refresh, waiting, isOffline, problem, change } = own;
  const mayCount = access.can('library.edit');
  const mayFinish = access.can('library.setup');
  const [tab, setTab] = useState('count');
  const [order, setOrder] = useState('class');
  const [typed, setTyped] = useState(() => new Set()); // stay in the list "Not counted yet" while someone types it in
  const [leave, setLeave] = useState(() => new Set());
  const [window, setWindow] = useState({ turn: 0 });
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState('');
  const show = (what, id) => setWindow((was) => ({ turn: was.turn + 1, what, id, isOpen: true }));
  const hide = () => setWindow((was) => ({ ...was, isOpen: false }));
  const sorted = [...rows].sort(ordersFor(school.schoolType)[order]);
  const sum = sumOf(rows);
  const differing = sorted.filter(hasDifference);
  const isEmpty = !rows.some(isCounted) && !waiting;
  const opened = rows.find((row) => row.id === window.id);

  // The figures of the others count too, so the differences are asked for anew.
  const openTab = async (to) => {
    setTab(to);
    setTyped(new Set());
    if (to === 'differences' && await flush()) await refresh();
  };
  const saveAmount = async (row, quantity) => {
    if (!await flush()) throw new Error('What was scanned has not arrived yet');
    try {
      const answer = await get(supabase.rpc('count_library_title', { p_school_id: school.id, p_count_id: count.id, p_title_id: row.id, p_quantity: quantity, p_was: row.quantity }));
      setTyped((was) => new Set([...was, row.id]));
      change(row.id, { ...answer, typed_by: null });
    } catch (error) {
      if (error.hint) await refresh();
      throw error;
    }
  };
  const remove = async () => {
    if (!await ask({ title: `Remove “${count.name}”?`, action: 'Remove', danger: true, body: isEmpty ? 'Nothing was counted in it yet.' : `${books(sum.counted)} ${sum.counted === 1 ? 'was' : 'were'} counted in it. That is lost. The stock does not change.` })) return;
    setWrong('');
    try {
      await flush();
      await get(supabase.rpc('remove_library_count', { p_school_id: school.id, p_count_id: count.id }));
      say('The count is removed.');
      navigate(addressOf(access.find('library-counts')));
    } catch (error) { setWrong(saveProblem(error)); }
  };
  const finish = async () => {
    setBusy(true);
    if (await flush()) { await refresh(); show('finish'); } else setWrong('Some books of this device have not arrived yet. Check your internet connection, then try again.');
    setBusy(false);
  };
  const flip = (id) => setLeave((was) => { const next = new Set(was); if (!next.delete(id)) next.add(id); return next; });
  const missing = differing.filter((row) => row.missing).map((row) => ({ title: row.title, many: row.missing, numbers: row.is_typed && row.missing < row.letters.filter((one) => one === 'm').length ? [] : row.numbers.filter((_, i) => row.letters[i] === 'm') }));
  const ofRow = new Map(missing.map((one) => [one.title.id, one.numbers]));
  const here = differing.flatMap((row) => row.numbers.map((number, i) => ({ id: number, number, title: row.title, letter: row.letters[i] })).filter((one) => one.letter === 'B' || one.letter === 'F')).map((one) => ({ ...one, about: aboutSpecial(special.get(one.number)) }));
  const sheet = () => ({
    title: count.name, name: `Stock count ${count.name}`, headings: COUNT_HEADINGS, write: money, rows: sorted.map((row) => countLine(row, ofRow.get(row.id) || [])),
    onPrint: () => printCount({ school, logo: list.logo, count, rows: sorted, missing, special: here.map((one) => ({ ...one, what: `${one.letter === 'B' ? 'To take back, ' : 'Had left, '}${one.about}` })), about: aboutCount(count, (names) => inWords(names, 6)) }),
  });

  return (
    <>
      <Head count={count} actions={mayCount && <Button icon={ClipboardList} onClick={() => show('sheets')}>Sheets to count with</Button>}>{sinceWhen(count)}.{count.people.length > 0 && ` Counted by ${inWords(count.people.map(inside), 5)}.`}<span className="ui-wide-only"> Books can be given out and come back while you count.</span></Head>
      <Progress one={{ ...sum, done: rows.filter(isCounted).length, titles: rows.length }} />
      {(problem || wrong) && <Notice tone="bad">{problem || wrong}</Notice>}
      {isOffline && waiting > 0 && <Notice tone="warn" action={<Button small onClick={flush}>Send now</Button>}>{books(waiting)} {waiting === 1 ? 'is' : 'are'} kept on this device, because there is no connection. Go on counting. {waiting === 1 ? 'It is' : 'They are'} sent by {waiting === 1 ? 'itself' : 'themselves'} later.</Notice>}
      <Tabs label="Parts of the count" tabs={[{ id: 'count', label: 'Count' }, { id: 'differences', label: differing.length ? `Differences (${differing.length})` : 'Differences' }]} value={tab} onChange={openTab}>
        {tab === 'count' ? (
          <div className="ui-page">
            {mayCount && <CountScan {...{ school, rows, special }} books={count.books} onSee={add} onNew={refresh} />}
            <Listing
              title="By title" label="Titles in this count" rows={sorted} placeholder="Title, subject or shelf" textOf={(row) => textOf(row.title)}
              filter={{ label: 'Show', start: rows.some(isToCount) ? 'open' : 'all', options: { open: { ...toCount, test: (row) => isToCount(row) || typed.has(row.id) }, done: { name: 'Counted', test: isCounted, none: 'No title is counted yet.' }, all: { name: 'All titles' } } }}
              describe={(some) => `${inTitles(some.length)}. ${mayCount ? 'Without a scanner, type how many there are of each, and press Enter to go to the next. Or press a title to tick its numbers.' : ''}`}
              empty={{ icon: ClipboardCheck, title: 'There are no titles in this count' }}
              columns={[
                { key: 'title', label: 'Title', render: (row) => <TitleName {...{ row }} onOpen={(id) => show('title', id)} /> },
                { key: 'expected', label: 'Should be here', isWide: true, align: 'right', render: (row) => money(row.expected) },
                { key: 'counted', label: 'Are here', align: 'right', render: (row) => (mayCount ? <Amount row={row} onSave={(quantity) => saveAmount(row, quantity)} /> : row.counted === null ? '–' : <strong>{money(row.counted)}</strong>) },
                { key: 'what', label: 'Difference', isWide: true, render: (row) => <Differences row={row} /> },
              ]}
            >
              {hasShelves(rows) && <OrderBy value={order} onChange={setOrder} />}
            </Listing>
          </div>
        ) : (
          <div className="ui-page">
            {isEmpty ? <EmptyState icon={ClipboardCheck} title="Nothing is counted yet">What differs between the app and the shelves stands here.</EmptyState> : (
              <>
                <Section
                  title={differing.length ? `${inTitles(differing.length)} with a difference` : 'Nothing differs so far'} actions={<SheetButtons school={school} sheet={sheet} />}
                  description={differing.length ? 'Look again for what is missing before you finish. A title that you press shows its numbers.' : 'Every book that was counted is where it should be.'}
                >
                  {differing.length > 0 && (
                    <Table
                      label="Titles with a difference" rows={differing} total={{ id: 'all', ...sumOf(differing), isSum: true }}
                      columns={[
                        { key: 'title', label: 'Title', render: (row) => <>{row.isSum ? 'Together' : <><TitleName {...{ row }} onOpen={(id) => show('title', id)} />{row.missing > 0 && <span className="ui-small lb-number">{ofRow.get(row.id).length ? `Missing: ${inWords(runs(ofRow.get(row.id)), 5)}` : 'Not known which ones'}</span>}{row.note && <span className="ui-small">{row.note}</span>}</>}<span className="ui-small ui-phone-only"><Differences row={row} /></span></> },
                        { key: 'expected', label: 'Should be here', isWide: true, align: 'right', render: (row) => money(row.expected) },
                        { key: 'counted', label: 'Are here', isWide: true, align: 'right', render: (row) => money(row.counted) },
                        { key: 'what', label: 'Difference', isWide: true, render: (row) => <Differences row={row} /> },
                        ...(mayFinish ? [{ key: 'take', label: 'Change the stock', align: 'right', render: (row) => !row.isSum && row.missing + row.found + row.back > 0 && <label className="lb-tick lb-tick-end"><input type="checkbox" checked={!leave.has(row.id)} onChange={() => flip(row.id)} /><span className="sr-only">Change the stock of {row.title.name}</span></label> }] : []),
                      ]}
                    />
                  )}
                  {sum.extra > 0 && <Notice>{books(sum.extra)} {sum.extra === 1 ? 'is' : 'are'} here, and the app does not know which. Scan the numbers of that title to find out. Books that were never recorded go in under <PageLink page={access.find('library-received')} className="ui-link">Books received</PageLink>.</Notice>}
                </Section>
                {here.length > 0 && (
                  <Section title="Here, although the app says something else" description="They are put right when the count is finished.">
                    <Table
                      label="Here, although the app says something else" rows={here} most={12}
                      columns={[{ key: 'number', label: 'Number', render: (one) => <><span className="lb-number">{one.number}</span><span className="ui-small">{one.title.name}</span></> }, { key: 'about', label: 'The app says', render: (one) => (one.letter === 'B' ? `It is ${one.about}` : `It had left: ${one.about}`) }]}
                    />
                  </Section>
                )}
                {mayFinish ? <div className="ui-actions"><Button variant="primary" icon={CircleCheckBig} busy={busy} onClick={finish}>Finish the count</Button></div>
                  : <p>When everything is counted, someone with full rights in the library looks at this page and finishes the count. Until then the stock does not change.</p>}
              </>
            )}
          </div>
        )}
      </Tabs>
      {(mayFinish || (mayCount && isEmpty)) && <div className="ui-actions"><Button variant="quiet" onClick={remove}>Remove this count</Button></div>}
      {window.what === 'title' && opened && <CountTitle key={window.turn} open={window.isOpen} {...{ school, special, mayCount }} countId={count.id} row={opened} onSee={add} onNoted={(note) => change(opened.id, { note })} onClose={hide} />}
      {window.what === 'sheets' && <CountSheets key={window.turn} open={window.isOpen} {...{ school, count, rows }} logo={list.logo} onClose={hide} />}
      {window.what === 'finish' && <FinishCount key={window.turn} open={window.isOpen} {...{ school, rows, leave }} stockCount={count} onChanged={refresh} onDone={refresh} onClose={hide} />}
    </>
  );
}

/* ---- When it is finished ---- */

function Report({ school, access, list, own }) {
  const say = useToast();
  const ask = useAsk();
  const { count, rows, refresh } = own;
  const [problem, setProblem] = useState('');
  const [order, setOrder] = useState('class');
  const sorted = [...rows].sort(ordersFor(school.schoolType)[order]);
  const noted = rows.filter((row) => isCounted(row) && !row.is_left);
  const sum = sumOf(noted);
  const all = sumOf(rows.filter(isCounted));
  const places = new Map(sorted.map((row, i) => [row.id, i]));
  const changed = count.changed.map((one) => ({ ...one, id: `${one.status} ${one.number}`, title: list.title(one.title_id) })).filter((one) => one.title).sort((a, b) => places.get(a.title_id) - places.get(b.title_id));
  const gone = changed.filter((one) => one.status === 'missing');
  const here = changed.filter((one) => one.status !== 'missing').map((one) => ({ ...one, about: one.status === 'back' ? `Taken back, was ${aboutSpecial(one)}` : 'Had left the stock, and is in it again' }));
  const missing = sorted.filter((row) => row.missing && !row.is_left).map((row) => { const some = gone.filter((one) => one.title_id === row.id); return { id: row.id, title: row.title, many: row.missing, numbers: some.map((one) => one.number), since: some.filter((one) => one.now !== 'missing').map((one) => one.number) }; });
  const ofRow = new Map(missing.map((one) => [one.id, one.numbers]));
  const reopen = async () => {
    if (!await ask({ title: 'Open this count again?', action: 'Open again', body: `The stock is as it was before the count was finished${sum.missing ? `, and the ${books(sum.missing)} that were missing are in it again` : ''}. Everything that was counted stays, and you can go on.` })) return;
    setProblem('');
    try {
      await get(supabase.rpc('reopen_library_count', { p_school_id: school.id, p_count_id: count.id }));
      await refresh();
      say('The count is open again.');
    } catch (error) { setProblem(saveProblem(error)); }
  };
  const sheet = () => ({
    title: count.name, name: `Stock count ${count.name}`, headings: COUNT_HEADINGS, write: money, rows: sorted.map((row) => countLine(row, ofRow.get(row.id) || [])),
    onPrint: () => printCount({ school, logo: list.logo, count, rows: sorted, missing, special: here.map((one) => ({ ...one, what: one.about })), about: aboutCount(count, (names) => inWords(names, 6)) }),
  });
  const left = rows.filter(isToCount);
  return (
    <>
      <Head count={count} actions={<><SheetButtons school={school} sheet={sheet} />{access.can('library.setup') && <Button icon={RotateCcw} onClick={reopen}>Open again</Button>}</>}>{sinceWhen(count)}.{count.people.length > 0 && ` Counted by ${inWords(count.people.map(inside), 5)}.`}</Head>
      {problem && <Notice tone="bad">{problem}</Notice>}
      {count.note && <p className="lb-note">{count.note}</p>}
      <div className="ui-tiles">
        <StatTile icon={ClipboardList} label="Should be there" value={all.expected} note={`of ${inTitles(rows.filter(isCounted).length)}`} />
        <StatTile icon={ClipboardCheck} label="Counted" value={all.counted} />
        <StatTile icon={BookX} label="Missing" value={sum.missing} note={worthOf(noted) > 0 ? `worth ${kes(worthOf(noted))}` : sum.missing ? undefined : 'nothing'} />
        <StatTile icon={Undo2} label="Put right" value={sum.found + sum.back} note={sum.found + sum.back ? [sum.found && `${sum.found} here again`, sum.back && `${sum.back} taken back`].filter(Boolean).join(', ') : 'nothing'} />
      </div>
      {left.length > 0 && <Notice>{inTitles(left.length)} with {books(total(left, (row) => row.expected))} {left.length === 1 ? 'was' : 'were'} not counted, and stayed as {left.length === 1 ? 'it was' : 'they were'}.</Notice>}
      <Listing
        title="By title" label="Titles in this count" rows={sorted} placeholder="Title, subject or shelf" textOf={(row) => textOf(row.title)}
        filter={{ label: 'Show', start: rows.some(hasDifference) ? 'different' : 'all', options: { different: DIFFERENT, open: { ...toCount, name: 'Not counted', test: isToCount }, all: { name: 'All titles' } } }}
        describe={(some) => `${inTitles(some.length)}.`} empty={{ icon: ClipboardCheck, title: 'There are no titles in this count' }}
        columns={[
          { key: 'title', label: 'Title', render: (row) => <><PageLink page={access.find('library-title')} open={{ title: row.id }} className="ui-link">{row.title.name}</PageLink><span className="ui-small">{placeOf(row.title)}</span>{row.note && <span className="ui-small">{row.note}</span>}<span className="ui-small ui-phone-only"><Differences row={row} isOver />{row.is_left && 'The stock was left as it was'}</span></> },
          { key: 'expected', label: 'Should be there', isWide: true, align: 'right', render: (row) => money(row.expected) },
          { key: 'counted', label: 'Counted', align: 'right', render: (row) => (row.counted === null ? '–' : <strong>{money(row.counted)}</strong>) },
          { key: 'what', label: 'Difference', isWide: true, render: (row) => <><Differences row={row} isOver />{row.is_left && <span className="ui-small">The stock was left as it was</span>}</> },
        ]}
      >
        {hasShelves(rows) && <OrderBy value={order} onChange={setOrder} />}
      </Listing>
      {missing.length > 0 && (
        <Section title="Missing books" description="One of them turns up? Open its title, press the number and put it back.">
          <Table
            label="Missing books" rows={missing} most={20} total={{ id: 'all', isSum: true, many: sum.missing }}
            columns={[
              { key: 'title', label: 'Title', render: (one) => (one.isSum ? 'Together' : one.title.name) },
              { key: 'numbers', label: 'Numbers', render: (one) => !one.isSum && <span className="lb-number">{runs(one.numbers).join(', ')}{one.since.length > 0 && <span className="ui-small">Put back since then: {inWords(runs(one.since), 6)}</span>}</span> },
              { key: 'many', label: 'Books', align: 'right', render: (one) => <strong>{money(one.many)}</strong> },
            ]}
          />
        </Section>
      )}
      {here.length > 0 && (
        <Section title="Put right">
          <Table label="Put right" rows={here} most={20} columns={[{ key: 'number', label: 'Number', render: (one) => <><span className="lb-number">{one.number}</span><span className="ui-small">{one.title.name}</span></> }, { key: 'about', label: 'What', render: (one) => one.about }]} />
        </Section>
      )}
    </>
  );
}
