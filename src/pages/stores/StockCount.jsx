import { useState } from 'react';
import { ArrowLeft, ClipboardCheck, PackageMinus, PackagePlus, Pencil, Printer, Scale, SearchX } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/stores/stores.css';
import Listing from '../../components/common/Listing';
import { Facts } from '../../components/common/Paper';
import SheetButtons from '../../components/common/SheetButtons';
import CorrectLine from '../../components/stores/CorrectLine';
import CountBoxes from '../../components/stores/CountBoxes';
import HandIn from '../../components/stores/HandIn';
import { COUNT, countBoxes, countedIn, countName, differsInWords, isCounted, isDifferent, isTouched, missingCost, moreCost, progressOf, sumsOf, toneOf, wrongInBoxes } from '../../lib/counts';
import { count, dayAfter, dayOf, inWords, kes, longDate, money } from '../../lib/format';
import { countSheet, printCount, printCountSheet } from '../../lib/printStores';
import { get, saveProblem } from '../../lib/saving';
import { amountInWords, inUnits, packInWords, usedWords } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { oneCount } from '../../lib/useCounts';
import { useLoad } from '../../lib/useLoad';
import { useLogo } from '../../lib/useTransport';
import { useUnsaved } from '../../lib/useUnsaved';
import { useVoid } from '../../lib/useVoid';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Field, IconButton, Notice, Section, StatTile, useAsk, useToast, Waiting } from '../../ui';

const LOOKS_LIKE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const AT_ONCE = 200;
const LONG_AGO = 60; // days, as in save_store_count()

// Stores, one stock count: counting, looking at what differs, and finishing it.
export default function StockCount({ about, ...props }) {
  return <OneCount key={about.count} id={about.count} {...props} />;
}

function OneCount({ id, school, access }) {
  const isId = LOOKS_LIKE_ID.test(id);
  const [data, setData] = useState(undefined);
  const { logo, isReady } = useLogo(school.id);
  const load = useLoad(isId ? id : null, () => oneCount(school.id, id), setData);
  const isGone = !isId || data === null;
  const Part = data?.state === 'counting' ? Counting : Result;
  return (
    <div className="ui st-item" data-department="stores">
      <PageLink page={access.find('stores-counts')} className="st-back"><ArrowLeft size={18} />All stock counts</PageLink>
      {!data && <h1 className="ui-page-title" tabIndex={-1}>Stock count</h1>}
      {isGone ? <EmptyState icon={SearchX} title="This count is not here">The address is not complete.</EmptyState> : (
        <>
          {load.status === 'failed' && <Waiting failed onRetry={load.reload}>{data ? 'The count did not load again, so what you see may be old.' : 'This count did not load.'}</Waiting>}
          {data && <Part {...{ school, access, logo }} one={data} reload={load.reload} isReady={isReady && load.status === 'ready'} />}
          {!data && load.status !== 'failed' && <Waiting label="Loading the count" rows={8} />}
        </>
      )}
    </div>
  );
}

function Head({ one }) {
  return (
    <div className="st-head">
      <div>
        <h1 className="ui-page-title" tabIndex={-1}>{countName(one)}</h1>
        <p className="ui-lead">{[one.count_no, `began on ${longDate(one.began_on)}`, one.note].filter(Boolean).join(', ')}</p>
      </div>
      <Badge tone={COUNT[one.state].tone}>{COUNT[one.state].name}</Badge>
    </div>
  );
}

// Takes the count back, while it is being counted and after that.
function useTakeBack({ one, school, reload, setProblem }) {
  const say = useToast();
  const voidIt = useVoid();
  return async () => {
    setProblem('');
    const body = one.state === 'done' ? 'The stock is again what it was without this count. What came in and went out before it can then be corrected. The count keeps its number, marked as taken back.' : 'Do this when it was started by mistake. Nothing changes in the stock. It keeps its number, marked as taken back.';
    const { isDone, problem } = await voidIt({ title: `Take ${one.count_no} back?`, action: 'Take it back', body, send: (reason) => supabase.rpc('void_store_count', { p_school_id: school.id, p_id: one.id, p_reason: reason }) });
    if (problem) setProblem(problem);
    if (isDone || problem) await reload();
    if (isDone) say(`${one.count_no} is taken back.`);
  };
}

/* ---- While it is being counted. What the app expects is not here ---- */

function Counting({ one, school, access, logo, reload, isReady }) {
  const say = useToast();
  const mayEdit = access.can('stores.edit');
  const [only, setOnly] = useState({ find: '', show: 'all', kind: '', place: '' });
  const [typed, setTyped] = useState({}); // by item
  const [day, setDay] = useState(dayOf());
  const [how, setHow] = useState('typed'); // what a number means that was saved before
  const [isChecked, setIsChecked] = useState(false); // Save was pressed, so what is wrong shows
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [isHanding, setIsHanding] = useState(false);
  const takeBack = useTakeBack({ one, school, reload, setProblem });
  const { lines } = one;
  const touched = lines.filter((line) => isTouched(line, typed[line.item_id]));
  const wrong = touched.filter((line) => Object.keys(wrongInBoxes(typed[line.item_id])).length);
  const again = touched.filter((line) => isCounted(line) && !wrong.includes(line) && countedIn(line, typed[line.item_id]) !== null);
  const isRightDay = !!day && day <= dayOf() && day >= dayAfter(dayOf(), -LONG_AGO);
  useUnsaved(touched.length > 0);

  const words = only.find.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = lines.filter((line) => (only.show === 'all' || !isCounted(line)) && (!only.kind || line.kind === only.kind) && (!only.place || line.place === only.place) && words.every((word) => `${line.name} ${line.kind} ${line.place || ''}`.toLowerCase().includes(word)));
  const pick = (key, label, all) => {
    const names = usedWords(lines, key);
    return names.length > 1 && <Field as="select" label={label} value={only[key]} onChange={(event) => setOnly((was) => ({ ...was, [key]: event.target.value }))}><option value="">{all}</option>{names.map((name) => <option key={name} value={name}>{name}</option>)}</Field>;
  };
  const box = (line) => (key) => ({
    value: (typed[line.item_id] || countBoxes(line))[key], error: isChecked && typed[line.item_id] ? wrongInBoxes(typed[line.item_id])[key] : undefined, disabled: busy, autoComplete: 'off',
    onChange: (event) => { const { value } = event.target; setProblem(''); setTyped((was) => ({ ...was, [line.item_id]: { ...(was[line.item_id] || countBoxes(line)), [key]: value } })); },
  });
  const save = async () => {
    setIsChecked(true);
    if (wrong.length || !isRightDay) { setProblem(!isRightDay ? 'Choose the day on which you counted.' : `Look at ${wrong[0].name} again${wrong.length > 1 ? `, and ${count(wrong.length - 1, 'more item')}` : ''}.`); return; }
    setBusy(true);
    setProblem('');
    let saved = 0;
    try {
      // The same again changes nothing, so after a problem all of it can be sent once more.
      for (let i = 0; i < touched.length; i += AT_ONCE) {
        const part = touched.slice(i, i + AT_ONCE);
        // A number that is put right stays of its own day.
        const ofDay = new Map();
        part.forEach((line) => { const isOwn = again.includes(line) && how === 'typed'; const on = isOwn ? line.day : day; ofDay.set(on, [...(ofDay.get(on) || []), { item_id: line.item_id, counted: countedIn(line, typed[line.item_id]), again: !isOwn }]); });
        for (const [on, rows] of ofDay) { await get(supabase.rpc('save_store_count', { p_school_id: school.id, p_id: one.id, p_day: on, p_rows: rows })); saved += rows.length; }
      }
      await reload();
      setTyped({});
      setHow('typed');
      setIsChecked(false);
      say(`${count(saved, 'item is', 'items are')} saved.`);
    } catch (error) {
      setProblem(`${saved ? `The first ${count(saved, 'item')} are saved, the others not. ` : ''}${saveProblem(error)}`);
      if (saved || error.hint === 'changed') await reload();
    }
    setBusy(false);
  };
  const print = () => {
    if (!printCountSheet({ school, logo, items: shown, about: `${one.count_no}, ${countName(one).toLowerCase()}. ${count(shown.length, 'item')}.`, isAgain: true })) say('The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.', 'bad');
  };
  const part = one.items ? Math.round((one.counted / one.items) * 100) : 0;
  return (
    <>
      <Head one={one} />
      {problem && !touched.length && <Notice tone="bad">{problem}</Notice>}
      <div className="st-progress">
        <span className="st-progress-line" role="progressbar" aria-label="Counted so far" aria-valuemin={0} aria-valuemax={100} aria-valuenow={part}><i style={{ width: `${part}%` }} /></span>
        <span><strong>{progressOf(one)}</strong>{one.counted_by.length > 0 && <span className="ui-small">by {inWords(one.counted_by, 4)}</span>}</span>
      </div>
      <div className="ui-actions">
        {mayEdit && <Button variant={one.counted === one.items ? 'primary' : 'secondary'} icon={ClipboardCheck} disabled={!one.counted || touched.length > 0 || !isReady} onClick={() => setIsHanding(true)}>The numbers are in</Button>}
        <Button icon={Printer} disabled={!isReady || !shown.length} onClick={print}>Sheet to count with</Button>
        {mayEdit && <Button variant="quiet" disabled={!isReady || touched.length > 0} onClick={takeBack}>Take it back</Button>}
      </div>
      <div className="ui-filters-many ui-find-first">
        <Field label="Find" type="search" placeholder="Name, kind or place" value={only.find} onChange={(event) => setOnly((was) => ({ ...was, find: event.target.value }))} />
        <Field as="select" label="Show" value={only.show} onChange={(event) => setOnly((was) => ({ ...was, show: event.target.value }))}><option value="all">All of them</option><option value="left">Not counted yet</option></Field>
        {pick('kind', 'Kind', 'Every kind')}
        {pick('place', 'Kept in', 'Every place')}
        {mayEdit && <Field label="Counted on" type="date" min={dayAfter(dayOf(), -LONG_AGO)} max={dayOf()} value={day} error={isRightDay ? undefined : 'Today, or an earlier day.'} onChange={(event) => setDay(event.target.value)} />}
      </div>
      <Section title={count(shown.length, 'item')} description={mayEdit ? 'Type what you counted. 0 when there is none. Leave empty what you have not counted. Save before anything goes in or out.' : 'The storekeeper is counting. What differs shows when all the numbers are in.'}>
        {!shown.length ? <EmptyState icon={SearchX} title={only.show === 'left' && !words.length && !only.kind && !only.place ? 'Every item is counted' : 'Nothing matches'}>{only.show === 'left' && !words.length && !only.kind && !only.place ? 'Press “The numbers are in” to see what differs.' : 'Look for another word, or in all of them.'}</EmptyState> : (
          <ul className="st-count">
            {shown.map((line) => {
              const form = typed[line.item_id];
              const isTyping = touched.includes(line);
              const now = form && !wrong.includes(line) ? countedIn(line, form) : line.counted;
              return (
                <li key={line.item_id} className={isTyping ? 'is-typed' : undefined} role="group" aria-label={line.name}>
                  <div>
                    <strong>{line.name}</strong><span className="ui-small">{[line.kind, line.place, packInWords(line)].filter(Boolean).join(', ')}</span>
                    <span className="ui-small" aria-live="polite">{now !== null && `${amountInWords(line, now)}${line.pack && now >= line.pack_size ? `: ${inUnits(now, line.unit)}` : ''}${isTyping ? '' : `, counted on ${longDate(line.day)}`}`}</span>
                  </div>
                  {mayEdit ? <div className="st-boxes"><CountBoxes item={line} box={box(line)} /></div> : <div>{now === null && 'Not counted yet'}</div>}
                </li>
              );
            })}
          </ul>
        )}
      </Section>
      {touched.length > 0 && (
        <div className="ui-savebar">
          {again.length > 0 && <Field as="select" label={again.length === 1 ? `Why ${again[0].name} changes` : `Why ${again.length} numbers change`} value={how} disabled={busy} onChange={(event) => setHow(event.target.value)}><option value="typed">Typed wrongly before</option><option value="again">Counted again now</option></Field>}
          <Button variant="primary" busy={busy} onClick={save}>Save</Button>
          <Button disabled={busy} onClick={() => { setTyped({}); setProblem(''); setIsChecked(false); setHow('typed'); }}>Undo</Button>
          {problem ? <Notice tone="bad">{problem}</Notice> : <span className="ui-warn">{count(touched.length, 'item')} not saved yet</span>}
        </div>
      )}
      {isHanding && <HandIn {...{ one, school }} mayFinish={access.can('stores.setup')} onClose={() => setIsHanding(false)} onSaved={reload} />}
    </>
  );
}

/* ---- When the numbers are in ---- */

function Result({ one, school, access, logo, reload, isReady }) {
  const say = useToast();
  const ask = useAsk();
  const isWaiting = one.state === 'waiting';
  const mayEdit = isWaiting && access.can('stores.edit');
  const mayFinish = access.can('stores.setup');
  const [line, setLine] = useState(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const takeBack = useTakeBack({ one, school, reload, setProblem });
  const rows = one.lines.filter(isCounted);
  const left = one.items - one.counted;
  const { differ, short, over, unpriced } = sumsOf(rows);
  const isVoid = one.state === 'void';
  const knows = rows.some((row) => row.differs !== null); // a count that was taken back before the end does not
  const finish = async () => {
    setProblem('');
    const unsaid = rows.filter((row) => row.differs < 0 && !row.reason).length;
    if (!await ask({
      title: `Finish ${one.count_no}?`, action: 'Finish the count',
      body: `${differ ? `The stock of ${count(differ, 'item')} becomes what was counted.` : 'Nothing changes in the stock, because everything agrees.'}${unsaid ? ` Nobody wrote why ${unsaid === 1 ? 'one item is' : `${unsaid} items are`} missing.` : ''} After this, what came in and went out before the count cannot be changed any more.`,
    })) return;
    setBusy(true);
    try {
      await get(supabase.rpc('finish_store_count', { p_school_id: school.id, p_id: one.id, p_stamp: one.stamp }));
      await reload();
      say(`${one.count_no} is finished.`);
    } catch (error) {
      setProblem(saveProblem(error));
      await reload();
    }
    setBusy(false);
  };
  const itemLink = (row) => <PageLink page={access.find('stores-item')} open={{ item: row.item_id }} className="ui-link">{row.name}</PageLink>;
  const was = (row) => row.first_counted !== null && `first ${amountInWords(row, row.first_counted)}`;
  return (
    <>
      <Head one={one} />
      {problem && <Notice tone="bad">{problem}</Notice>}
      {isVoid && <Notice tone="warn">This count was taken back, so it changes nothing in the stock. Why: {one.void_reason}</Notice>}
      {isWaiting && <Notice>{mayFinish ? 'Look at what differs. When something was typed wrongly, or a voucher was forgotten, put it right first. Then finish the count.' : 'The numbers are in. Write why something differs, if you know it. Someone with full control, such as the head, finishes the count.'}</Notice>}
      {knows && (
        <div className="ui-tiles">
          <StatTile icon={ClipboardCheck} label="Counted" value={rows.length} note={left ? `${left} not counted` : 'all of them'} />
          <StatTile icon={Scale} label="Differ" value={differ} note={differ ? `${count(rows.length - differ, 'agrees', 'agree')}` : 'everything agrees'} />
          <StatTile icon={PackageMinus} label="Missing" value={short ? kes(short) : rows.some((row) => row.differs < 0) ? '–' : kes(0)} note={count(rows.filter((row) => row.differs < 0).length, 'item')} />
          <StatTile icon={PackagePlus} label="More than expected" value={over ? kes(over) : rows.some((row) => row.differs > 0) ? '–' : kes(0)} note={count(rows.filter((row) => row.differs > 0).length, 'item')} />
        </div>
      )}
      <Facts facts={[['Counted on', longDate(one.day)], ['Counted by', one.counted_by.join(', ')], ['Counted with', one.counted_with], ['Finished', one.finished_on && `${longDate(one.finished_on)}${one.finished_by ? `, by ${one.finished_by}` : ''}`]]} />
      {((isWaiting && mayFinish) || (one.state === 'done' && mayFinish)) && (
        <div className="ui-actions">
          {isWaiting && <Button variant="primary" busy={busy} disabled={!isReady} onClick={finish}>Finish the count</Button>}
          <Button variant="quiet" disabled={!isReady || busy} onClick={takeBack}>Take it back</Button>
        </div>
      )}
      <Listing
        key={one.state} title="What was counted" rows={rows} placeholder="Name, kind or reason" textOf={(row) => [row.name, row.kind, row.place, row.reason].join(' ')}
        filter={{ label: 'Show', start: differ ? 'differ' : 'all', options: { differ: { name: 'What differs', test: isDifferent, none: 'Nothing differs.' }, all: { name: 'Everything that was counted' } } }}
        describe={(some) => `${count(some.length, 'item')}.${unpriced ? ` ${count(unpriced, 'item')} without a known price ${unpriced === 1 ? 'is' : 'are'} not in what is missing or more.` : ''}`}
        actions={<SheetButtons school={school} disabled={!isReady || !rows.length} sheet={() => ({ ...countSheet([one]), onPrint: () => printCount({ school, logo, one }) })} />}
        empty={{ icon: ClipboardCheck, title: 'Nothing was counted in it', text: 'It was taken back before that.' }}
        columns={[
          { key: 'name', label: 'Item', render: (row) => <>{itemLink(row)}<span className="ui-small">{[row.kind, row.place].filter(Boolean).join(', ')}</span>{row.reason && <span className="ui-small ui-phone-only">{row.reason}</span>}</> },
          ...(knows ? [{ key: 'expected', label: 'By the app', isWide: true, render: (row) => amountInWords(row, row.expected) }] : []),
          { key: 'counted', label: 'Counted', isWide: knows, render: (row) => <>{amountInWords(row, row.counted)}{was(row) && <span className="ui-small">{was(row)}</span>}</> },
          ...(knows ? [
            { key: 'differs', label: 'Difference', render: (row) => <><Badge tone={toneOf(row)}>{differsInWords(row)}</Badge>{isDifferent(row) && row.cost !== null && <span className="ui-small ui-phone-only">{kes(row.cost)}</span>}</> },
            { key: 'cost', label: 'Worth (KES)', align: 'right', isWide: true, render: (row) => (!isDifferent(row) || row.cost === null ? '–' : money(missingCost(row) ?? moreCost(row))) },
            { key: 'reason', label: 'Why', isWide: true, render: (row) => row.reason || '–' },
          ] : []),
          ...(mayEdit ? [{ key: 'change', label: <span className="sr-only">Correct</span>, align: 'right', render: (row) => <IconButton icon={Pencil} label={`Correct ${row.name}`} onClick={() => setLine(row)} /> }] : []),
        ]}
      />
      {line && <CorrectLine key={line.id} {...{ one, line, school }} onClose={() => setLine(null)} onSaved={reload} />}
    </>
  );
}
