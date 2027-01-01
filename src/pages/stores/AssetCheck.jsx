import { useState } from 'react';
import { ArrowLeft, CheckCheck, ClipboardCheck, PackageMinus, Pencil, Printer, SearchX, TriangleAlert, Wrench } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/stores/stores.css';
import Listing from '../../components/common/Listing';
import { Facts } from '../../components/common/Paper';
import SheetButtons from '../../components/common/SheetButtons';
import CheckBoxes from '../../components/stores/CheckBoxes';
import { asBefore, CHECK, checkForm, checkName, checkProgress, checkRow, foundInWords, isCheckTouched, isLooked, isOdd, isOneBox, placeInWords, stateBefore, stateFound, toneOfFound, wrongInCheck } from '../../lib/assets';
import { count, dayAfter, dayOf, inWords, longDate } from '../../lib/format';
import { checkSheet, printAssetCheck, printAssetSheet } from '../../lib/printAssets';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { oneAssetCheck } from '../../lib/useAssets';
import { useLoad } from '../../lib/useLoad';
import { useLogo } from '../../lib/useTransport';
import { useUnsaved } from '../../lib/useUnsaved';
import { useVoid } from '../../lib/useVoid';
import { useWindow } from '../../lib/useWindow';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Dialog, EmptyState, Field, IconButton, Notice, Section, StatTile, useAsk, useToast, Waiting } from '../../ui';

const LOOKS_LIKE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const AT_ONCE = 200;
const LONG_AGO = 60; // days, as in save_store_asset_check()
const PER_PAGE = 60; // lines with boxes that stand there at first

// Stores, one check of the asset register: going from room to room, looking at what differs, and finishing it.
export default function AssetCheck({ about, ...props }) {
  return <OneCheck key={about.check} id={about.check} {...props} />;
}

function OneCheck({ id, school, access }) {
  const isId = LOOKS_LIKE_ID.test(id);
  const [data, setData] = useState(undefined);
  const { logo, isReady } = useLogo(school.id);
  const load = useLoad(isId ? id : null, () => oneAssetCheck(school.id, id), setData);
  const isGone = !isId || data === null;
  const Part = data?.state === 'counting' ? Going : Result;
  return (
    <div className="ui st-item" data-department="stores">
      <PageLink page={access.find('stores-asset-checks')} className="st-back"><ArrowLeft size={18} />All checks</PageLink>
      {!data && <h1 className="ui-page-title" tabIndex={-1}>Yearly check</h1>}
      {isGone ? <EmptyState icon={SearchX} title="This check is not here">The address is not complete.</EmptyState> : (
        <>
          {load.status === 'failed' && <Waiting failed onRetry={load.reload}>{data ? 'The check did not load again, so what you see may be old.' : 'This check did not load.'}</Waiting>}
          {data && <Part {...{ school, access, logo }} one={data} reload={load.reload} isReady={isReady && load.status === 'ready'} />}
          {!data && load.status !== 'failed' && <Waiting label="Loading the check" rows={8} />}
        </>
      )}
    </div>
  );
}

function Head({ one }) {
  return (
    <div className="st-head">
      <div>
        <h1 className="ui-page-title" tabIndex={-1}>{checkName(one)}</h1>
        <p className="ui-lead">{[one.check_no, `began on ${longDate(one.began_on)}`, one.note].filter(Boolean).join(', ')}</p>
      </div>
      <Badge tone={CHECK[one.state].tone}>{CHECK[one.state].name}</Badge>
    </div>
  );
}

function useTakeBack({ one, school, reload, setProblem }) {
  const say = useToast();
  const voidIt = useVoid();
  return async () => {
    setProblem('');
    const { isDone, problem } = await voidIt({
      title: `Take ${one.check_no} back?`, action: 'Take it back', body: 'Do this when it was started by mistake. Nothing changes in the register. It keeps its number, marked as taken back.',
      send: (reason) => supabase.rpc('void_store_asset_check', { p_school_id: school.id, p_id: one.id, p_reason: reason }),
    });
    if (problem) setProblem(problem);
    if (isDone || problem) await reload();
    if (isDone) say(`${one.check_no} is taken back.`);
  };
}

const sayPrint = (say) => say('The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.', 'bad');

/* ---- While somebody goes from room to room ---- */

function Going({ one, school, access, logo, reload, isReady }) {
  const say = useToast();
  const mayEdit = access.can('stores.edit');
  const rooms = [...new Set(one.lines.map(placeInWords))]; // in the order of the lines: by name, and those without a room last
  const leftIn = (room) => one.lines.filter((line) => placeInWords(line) === room && !isLooked(line)).length;
  const [only, setOnly] = useState({ find: '', show: 'all', room: rooms.length > 1 ? rooms.find(leftIn) || '' : '' });
  const [typed, setTyped] = useState({}); // by asset
  const [day, setDay] = useState(dayOf());
  const [isChecked, setIsChecked] = useState(false); // Save was pressed, so what is wrong shows
  const [most, setMost] = useState(PER_PAGE);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [isHanding, setIsHanding] = useState(false);
  const takeBack = useTakeBack({ one, school, reload, setProblem });
  const formOf = (line) => typed[line.asset_id] || checkForm(line);
  const touched = one.lines.filter((line) => isCheckTouched(line, typed[line.asset_id]));
  const wrongIn = (line) => wrongInCheck(line, typed[line.asset_id]);
  const wrong = touched.filter((line) => Object.keys(wrongIn(line)).length);
  const isRightDay = !!day && day <= dayOf() && day >= dayAfter(dayOf(), -LONG_AGO);
  useUnsaved(touched.length > 0);

  const words = only.find.toLowerCase().split(/\s+/).filter(Boolean);
  const room = rooms.includes(only.room) ? only.room : '';
  const shown = one.lines.filter((line) => (only.show === 'all' || !isLooked(line)) && (!room || placeInWords(line) === room) && words.every((word) => [line.name, line.asset_no, line.serial, line.kind, line.holder].join(' ').toLowerCase().includes(word)));
  const left = shown.filter((line) => !isLooked(line) && !touched.includes(line));
  const isAllDone = only.show === 'left' && !words.length && !room;
  const change = (values) => { setOnly((was) => ({ ...was, ...values })); setMost(PER_PAGE); };
  const box = (line) => (key) => ({
    value: formOf(line)[key], error: isChecked && typed[line.asset_id] ? wrongIn(line)[key] : undefined, disabled: busy, autoComplete: 'off',
    onChange: (event) => { const { value } = event.target; setProblem(''); setTyped((was) => ({ ...was, [line.asset_id]: { ...(was[line.asset_id] || checkForm(line)), [key]: value } })); },
  });
  const allHere = () => { setProblem(''); setTyped((was) => ({ ...was, ...Object.fromEntries(left.map((line) => [line.asset_id, { ...asBefore(line), note: was[line.asset_id]?.note || '' }])) })); };
  const save = async () => {
    setIsChecked(true);
    if (wrong.length || !isRightDay) { setProblem(!isRightDay ? 'Choose the day on which you looked.' : `Look at ${wrong[0].name}, ${wrong[0].asset_no} again${wrong.length > 1 ? `, and ${count(wrong.length - 1, 'more line')}` : ''}.`); return; }
    setBusy(true);
    setProblem('');
    let saved = 0;
    try {
      // The same again changes nothing, so after a problem all of it can be sent once more.
      for (let i = 0; i < touched.length; i += AT_ONCE) {
        const part = touched.slice(i, i + AT_ONCE);
        await get(supabase.rpc('save_store_asset_check', { p_school_id: school.id, p_id: one.id, p_day: day, p_rows: part.map((line) => checkRow(line, typed[line.asset_id])) }));
        saved += part.length;
      }
      await reload();
      setTyped({});
      setIsChecked(false);
      say(`${count(saved, 'line is', 'lines are')} saved.`);
    } catch (error) {
      setProblem(`${saved ? `The first ${count(saved, 'line')} are saved, the others not. ` : ''}${saveProblem(error)}`);
      if (saved || error.hint === 'changed') await reload();
    }
    setBusy(false);
  };
  const print = () => { if (!printAssetSheet({ school, logo, rows: shown, title: room ? `Sheet to check ${room}` : 'Sheet to check the register', about: `${one.check_no}. ${count(shown.length, 'line')}.` })) sayPrint(say); };
  const part = one.lines_all ? Math.round((one.checked / one.lines_all) * 100) : 0;
  return (
    <>
      <Head one={one} />
      {problem && !touched.length && <Notice tone="bad">{problem}</Notice>}
      <div className="st-progress">
        <span className="st-progress-line" role="progressbar" aria-label="Looked at so far" aria-valuemin={0} aria-valuemax={100} aria-valuenow={part}><i style={{ width: `${part}%` }} /></span>
        <span><strong>{checkProgress(one)}</strong>{one.checked_by.length > 0 && <span className="ui-small">by {inWords(one.checked_by, 4)}</span>}</span>
      </div>
      <div className="ui-actions">
        {mayEdit && <Button variant={one.checked === one.lines_all ? 'primary' : 'secondary'} icon={ClipboardCheck} disabled={!one.checked || touched.length > 0 || !isReady} onClick={() => setIsHanding(true)}>We have been everywhere</Button>}
        <Button icon={Printer} disabled={!isReady || !shown.length} onClick={print}>Sheet to take along</Button>
        {one.may_void && <Button variant="quiet" disabled={!isReady || touched.length > 0} onClick={takeBack}>Take it back</Button>}
      </div>
      <div className="ui-filters-many ui-find-first">
        {rooms.length > 1 && <Field as="select" label="Room" value={room} onChange={(event) => change({ room: event.target.value })}><option value="">Every room</option>{rooms.map((name) => <option key={name} value={name}>{name}{leftIn(name) ? `, ${leftIn(name)} left` : ', done'}</option>)}</Field>}
        <Field label="Find" type="search" placeholder="Name or number" value={only.find} onChange={(event) => change({ find: event.target.value })} />
        <Field as="select" label="Show" value={only.show} onChange={(event) => change({ show: event.target.value })}><option value="all">All of them</option><option value="left">Not looked at yet</option></Field>
        {mayEdit && <Field label="Looked at on" type="date" min={dayAfter(dayOf(), -LONG_AGO)} max={dayOf()} value={day} error={isRightDay ? undefined : 'Today, or an earlier day.'} onChange={(event) => setDay(event.target.value)} />}
      </div>
      <Section
        title={room || count(shown.length, 'line')} description={mayEdit ? 'Say what you found. When something stands in another room now, move it in the register first.' : 'What is missing shows when the check is handed in.'}
        actions={mayEdit && left.length > 0 && <Button icon={CheckCheck} disabled={busy} onClick={allHere}>{left.length === shown.length ? 'All here, as on the list' : left.length === 1 ? 'The other one is here' : `The other ${left.length} are here`}</Button>}
      >
        {!shown.length ? <EmptyState icon={SearchX} title={isAllDone ? 'Everything was looked at' : 'Nothing matches'}>{isAllDone ? 'Press “We have been everywhere” to see what differs.' : only.show === 'left' && !words.length ? 'This room is done. Choose the next one.' : 'Look for another word, or in every room.'}</EmptyState> : (
          <>
            <ul className="st-count st-check">
              {shown.slice(0, most).map((line) => {
                const isTyping = touched.includes(line);
                const now = isTyping && !wrong.includes(line) ? { ...line, ...checkRow(line, typed[line.asset_id]) } : line;
                const what = { ...now, differs: now.found === null ? null : now.found - line.quantity };
                return (
                  <li key={line.asset_id} className={isTyping ? 'is-typed' : undefined} role="group" aria-label={`${line.name}, ${line.asset_no}`}>
                    <div>
                      <strong>{line.name}{line.quantity > 1 && `, ${line.quantity}`}</strong><span className="ui-small">{[line.asset_no, line.serial, !room && placeInWords(line), line.holder].filter(Boolean).join(', ')}</span>
                      <span className="ui-small" aria-live="polite">{isLooked(what) ? <>{foundInWords(what)}{stateFound(what) && stateFound(what) !== 'Not said' && `, ${stateFound(what).toLowerCase()}`}{isTyping ? '' : `, on ${longDate(line.day)}`}</> : `On the list: ${stateBefore(line).toLowerCase()}`}</span>
                    </div>
                    {mayEdit ? <div className={`st-boxes${isOneBox(line) ? ' st-boxes-two' : ''}`}><CheckBoxes line={line} form={formOf(line)} box={box(line)} isNoted={isLooked(line) || isTyping} /></div> : <div>{!isLooked(line) && 'Not looked at yet'}</div>}
                  </li>
                );
              })}
            </ul>
            {shown.length > most && <Button small variant="quiet" onClick={() => setMost(most + PER_PAGE * 3)}>Show more, {shown.length - most} left</Button>}
          </>
        )}
      </Section>
      {touched.length > 0 && (
        <div className="ui-savebar">
          <Button variant="primary" busy={busy} onClick={save}>Save</Button>
          <Button disabled={busy} onClick={() => { setTyped({}); setProblem(''); setIsChecked(false); }}>Undo</Button>
          {problem ? <Notice tone="bad">{problem}</Notice> : <span className="ui-warn">{count(touched.length, 'line')} not saved yet</span>}
        </div>
      )}
      {isHanding && <HandInCheck {...{ one, school }} mayFinish={access.can('stores.setup')} onClose={() => setIsHanding(false)} onSaved={reload} />}
    </>
  );
}

function HandInCheck({ one, school, mayFinish, onClose, onSaved }) {
  const say = useToast();
  const { form, box, wrong, busy, isOpen, close, save } = useWindow({ open: true, onClose, start: { checked_with: '' } });
  const left = one.lines_all - one.checked;
  const send = () => save({
    send: () => get(supabase.rpc('hand_in_store_asset_check', { p_school_id: school.id, p_id: one.id, p_checked_with: form.checked_with })),
    done: async () => { await onSaved(); say('The check is handed in.'); },
  });
  return (
    <Dialog
      open title="Have you been everywhere?" onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Send again' : 'Hand it in'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {left > 0 && <Notice tone="warn">{count(left, 'line was', 'lines were')} not looked at. {left === 1 ? 'It stays' : 'They stay'} as the register has {left === 1 ? 'it' : 'them'}, and {left === 1 ? 'counts' : 'count'} as not checked.</Notice>}
      <p>After this the app shows what is missing. {mayFinish ? 'Nothing changes in the register until you finish the check.' : 'Nothing changes in the register until someone with full control, such as the head, finishes the check.'}</p>
      <Field label="Who went with you" placeholder="Such as the deputy, or a teacher" maxLength={200} {...box('checked_with')} />
    </Dialog>
  );
}

/* ---- When it is handed in ---- */

function Result({ one, school, access, logo, reload, isReady }) {
  const say = useToast();
  const ask = useAsk();
  const isWaiting = one.state === 'waiting';
  const mayEdit = isWaiting && access.can('stores.edit');
  const mayFinish = isWaiting && access.can('stores.setup');
  const [line, setLine] = useState(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const takeBack = useTakeBack({ one, school, reload, setProblem });
  const isVoid = one.state === 'void';
  const left = one.lines_all - one.checked;
  const odd = one.lines.filter(isOdd).length;
  const finish = async () => {
    setProblem('');
    const body = [one.missing ? `${count(one.missing, 'thing')} will stand in the register as missing, until ${one.missing === 1 ? 'it is' : 'they are'} found or written off.` : 'Nothing is missing.', one.more && `The register takes over the ${one.more === 1 ? 'one that is' : `${one.more} that are`} more.`, 'Where the condition changed, it becomes what you found.', left && `${count(left, 'line')} that nobody looked at ${left === 1 ? 'stays' : 'stay'} as ${left === 1 ? 'it is' : 'they are'}.`, 'A finished check cannot be taken back.'].filter(Boolean).join(' ');
    if (!await ask({ title: `Finish ${one.check_no}?`, action: 'Finish the check', body })) return;
    setBusy(true);
    try {
      await get(supabase.rpc('finish_store_asset_check', { p_school_id: school.id, p_id: one.id, p_stamp: one.stamp }));
      await reload();
      say(`${one.check_no} is finished.`);
    } catch (error) {
      setProblem(saveProblem(error));
      await reload();
    }
    setBusy(false);
  };
  return (
    <>
      <Head one={one} />
      {problem && <Notice tone="bad">{problem}</Notice>}
      {isVoid && <Notice tone="warn">This check was taken back, so it changed nothing in the register. Why: {one.void_reason}</Notice>}
      {isWaiting && <Notice>{mayFinish ? 'Look at what differs. When something was typed wrongly, or turned up since, put it right first. Then finish the check.' : 'The check is handed in. Someone with full control, such as the head, finishes it.'}</Notice>}
      {!isVoid && (
        <div className="ui-tiles">
          <StatTile icon={ClipboardCheck} label="Looked at" value={one.checked} note={left ? `${left} not looked at` : 'all of them'} />
          <StatTile icon={TriangleAlert} label="Missing" value={one.missing} note={one.missing ? count(one.lines.filter((row) => row.differs < 0).length, 'line') : 'everything is there'} />
          <StatTile icon={Wrench} label="Broken" value={one.broken} note={one.broken ? 'repair them, or write them off' : 'nothing is broken'} />
          <StatTile icon={PackageMinus} label="More than listed" value={one.more} note={one.more ? 'the register takes them over' : 'nothing'} />
        </div>
      )}
      <Facts facts={[['Looked at on', longDate(one.day)], ['By', one.checked_by.join(', ')], ['Together with', one.checked_with], ['Finished', one.finished_on && `${longDate(one.finished_on)}${one.finished_by ? `, by ${one.finished_by}` : ''}`]]} />
      {(mayFinish || one.may_void || (one.state === 'done' && one.missing > 0 && access.can('stores.edit'))) && (
        <div className="ui-actions">
          {mayFinish && <Button variant="primary" busy={busy} disabled={!isReady} onClick={finish}>Finish the check</Button>}
          {one.may_void && <Button variant="quiet" disabled={!isReady || busy} onClick={takeBack}>Take it back</Button>}
          {one.state === 'done' && one.missing > 0 && access.can('stores.edit') && <PageLink page={access.find('stores-assets')} open={{ show: 'missing' }} className="ui-button ui-button-secondary">See what is still missing</PageLink>}
          {one.state === 'done' && one.missing > 0 && access.can('stores.edit') && <PageLink page={access.find('stores-write-offs')} open={{ asset: 'missing' }} className="ui-button ui-button-secondary">Write off what is missing</PageLink>}
        </div>
      )}
      <Listing
        key={one.state} title="What was found" rows={one.lines} placeholder="Name, number or room" textOf={(row) => [row.name, row.asset_no, row.serial, row.kind, row.room, row.holder, row.note].join(' ')}
        filter={{ label: 'Show', start: odd ? 'odd' : 'all', options: { odd: { name: 'What differs', test: isOdd, none: 'Nothing differs.' }, all: { name: 'Everything' }, left: { name: 'Not looked at', test: (row) => !isLooked(row), none: 'Everything was looked at.' } } }}
        describe={(some) => `${count(some.length, 'line')}.`}
        actions={<SheetButtons school={school} disabled={!isReady || !one.lines.length} sheet={() => ({ ...checkSheet(one), onPrint: () => printAssetCheck({ school, logo, one }) })} />}
        empty={{ icon: ClipboardCheck, title: 'Nothing is in it', text: 'What was in it was written off since.' }}
        columns={[
          { key: 'name', label: 'What', render: (row) => <><PageLink page={access.find('stores-assets')} open={{ asset: row.asset_id }} className="ui-link">{row.name}</PageLink><span className="ui-small">{[row.asset_no, placeInWords(row)].join(', ')}</span>{row.note && <span className="ui-small ui-phone-only">{row.note}</span>}</> },
          { key: 'quantity', label: 'On the register', isWide: true, render: (row) => <>{row.quantity}<span className="ui-small">{stateBefore(row)}</span></> },
          { key: 'found', label: 'Found', render: (row) => <><Badge tone={toneOfFound(row)}>{foundInWords(row)}</Badge>{stateFound(row) && <span className="ui-small">{stateFound(row)}</span>}</> },
          { key: 'note', label: 'Note', isWide: true, render: (row) => row.note || '–' },
          ...(mayEdit ? [{ key: 'change', label: <span className="sr-only">Correct</span>, align: 'right', render: (row) => <IconButton icon={Pencil} label={`Correct ${row.name}, ${row.asset_no}`} onClick={() => setLine(row)} /> }] : []),
        ]}
      />
      {line && <CorrectCheck key={line.id} {...{ one, line, school }} onClose={() => setLine(null)} onSaved={reload} />}
    </>
  );
}

function CorrectCheck({ one, line, school, onClose, onSaved }) {
  const say = useToast();
  const { form, box, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => checkForm(line) });
  const send = () => save({
    found: wrongInCheck(line, form),
    send: () => get(supabase.rpc('save_store_asset_check', { p_school_id: school.id, p_id: one.id, p_day: line.day || one.day, p_rows: [checkRow(line, form)] })),
    done: async () => { await onSaved(); say('Saved.'); onClose(); },
  });
  return (
    <Dialog
      open title={`${line.name}, ${line.asset_no}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>On the register: {line.quantity}, {stateBefore(line).toLowerCase()}, in {line.room || 'no room'}.</p>
      <div className="ui-form"><CheckBoxes line={line} form={form} box={box} isNoted /></div>
    </Dialog>
  );
}
