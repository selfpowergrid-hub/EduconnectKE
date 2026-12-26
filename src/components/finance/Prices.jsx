import { useState } from 'react';
import { Copy, FileSpreadsheet, ListPlus, Printer, Receipt, RotateCcw } from 'lucide-react';
import { saveSheets } from '../../lib/excel';
import { activeOf, amountsOf, bandsFor, changeOf, excelSheets, isPaidBy, isSame, isWrong, printedSheets, savePrices, scopeOf, SCOPES, sheetsOf, textsOf, totalsOf } from '../../lib/feeSheets';
import { amountOf, TERM_KEYS } from '../../lib/feeWork';
import { className, count, inWords, kes, money } from '../../lib/format';
import { printFeeStructure } from '../../lib/printFeeStructure';
import { get, saveProblem } from '../../lib/saving';
import { gradeCodesForSchool } from '../../lib/schoolLevels';
import { supabase } from '../../lib/supabase';
import { answer } from '../../lib/useLoad';
import { usePrintSettings } from '../../lib/usePrintSettings';
import { useUnsaved } from '../../lib/useUnsaved';
import { Badge, Button, EmptyState, Field, IconButton, Notice, Section, useAsk, useToast, Waiting } from '../../ui';
import ClassSelect from '../common/ClassSelect';
import PrintDialog from '../PrintDialog';
import CopyPrices from './CopyPrices';

const ALL = 'all'; // in place of a category: every learner
const NEW = 'new';
const yearOf = (amounts) => TERM_KEYS.reduce((sum, key) => sum + amounts[key], 0);
const years = () => { const now = new Date().getFullYear(); return [now + 1, now, now - 1]; };

// Finance, Fee structure: what each class pays. All voteheads of a class are on one sheet, and
// are saved together. What is typed stays while someone goes from class to class.
//   got   { voteheads, categories, prices }. change(what, rows => rows) keeps it up to date
export default function Prices({ school, got, year, setYear, load, change, mayEdit, onVoteheads }) {
  const say = useToast();
  const ask = useAsk();
  const { voteheads, categories, prices } = got;
  const classes = gradeCodesForSchool(school.schoolType);
  const [level, setLevel] = useState(() => classes.find((code) => prices.some((row) => row.fee_level === code)) || classes[0]);
  const [who, setWho] = useState(ALL);
  const [typed, setTyped] = useState({}); // "class category votehead" -> { id, level, category, votehead, texts }
  const [busy, setBusy] = useState('');   // what is going on: 'save', 'status', 'excel' or 'print'
  const [problem, setProblem] = useState('');
  const [copying, setCopying] = useState({ turn: 0 });
  const [printing, setPrinting] = useState(false);
  const [settings, setSettings] = usePrintSettings();

  const sheets = sheetsOf(prices);
  const category = categories.find((one) => one.id === who);
  const categoryId = category?.id || null;
  const bands = bandsFor(school.schoolType);
  const [bandId, setBandId] = useState(null);
  const band = bands.find((one) => one.id === bandId) || bands.find((one) => one.grades.includes(level)) || bands[0];

  /* The sheet as it is now, with what was typed */
  const keyOf = (votehead) => `${level} ${who} ${votehead.id}`;
  const base = (votehead) => (categoryId ? sheets.find(level, null, votehead.id) : undefined);
  const rows = activeOf(voteheads).filter((votehead) => isPaidBy(votehead, category)).map((votehead) => {
    const own = sheets.find(level, categoryId, votehead.id);
    const forAll = base(votehead);
    const texts = typed[keyOf(votehead)]?.texts || textsOf(own || forAll);
    return { votehead, own, forAll, texts, scope: scopeOf(votehead), ...amountsOf(texts), isOwn: categoryId && (forAll ? !isSame(amountsOf(texts), forAll) || TERM_KEYS.some((key) => isWrong(texts[key])) : TERM_KEYS.some((key) => amountOf(texts[key]) !== null)) };
  });
  const totals = totalsOf(rows.map((row) => ({ scope: row.scope, ...Object.fromEntries(TERM_KEYS.map((key) => [key, row[key] || 0])) })), category);
  const isDraft = sheets.isDraft(level);
  const hasFees = sheets.ofClass(level).length > 0;

  /* What is different from what is saved */
  const changes = Object.values(typed).map((one) => ({
    ...one,
    isWrong: TERM_KEYS.some((key) => isWrong(one.texts[key])),
    ...changeOf({
      texts: one.texts, own: sheets.find(one.level, one.category, one.votehead), base: one.category ? sheets.find(one.level, null, one.votehead) : undefined,
      row: { id: one.id, school_id: school.id, fee_level: one.level, category_id: one.category, votehead_id: one.votehead, year, status: sheets.isDraft(one.level) ? 'draft' : 'published' },
    }),
  })).filter((one) => one.isWrong || one.put || one.remove);
  const isChanged = changes.length > 0;
  const mayLeave = useUnsaved(isChanged);
  const undo = () => { setTyped({}); setProblem(''); };
  const type = (row, texts) => {
    setTyped((was) => ({ ...was, [keyOf(row.votehead)]: { id: row.own?.id || was[keyOf(row.votehead)]?.id || crypto.randomUUID(), level, category: categoryId, votehead: row.votehead.id, texts } }));
    setProblem('');
  };
  const changeYear = async (next) => { if (await mayLeave()) { undo(); setYear(next); } };

  const save = async () => {
    const wrong = changes.filter((one) => one.isWrong);
    if (wrong.length) { setProblem(`Not an amount yet: ${inWords(wrong.map((one) => `${voteheads.find((v) => v.id === one.votehead)?.description} in ${className(one.level)}`), 3)}. Type a number from 0 up.`); return; }
    setBusy('save');
    setProblem('');
    const puts = changes.flatMap((one) => one.put || []);
    const removes = changes.flatMap((one) => one.remove || []);
    try {
      await savePrices({ puts, removes });
      change('prices', (was) => [...was.filter((row) => !removes.includes(row.id) && !puts.some((one) => one.id === row.id)), ...puts]);
      setTyped({});
      say(`The fees of ${inWords([...new Set(changes.map((one) => className(one.level)))], 3)} are saved.`);
    } catch (error) { // what was typed is still there: saving again puts all of it in
      setProblem(saveProblem(error, { same: 'Someone else has set one of these amounts in the meantime. Open the page again to see it.' }));
    }
    setBusy('');
  };

  const setStatus = async (status) => {
    if (status === 'draft' && !await ask({ title: `Make the fees of ${className(level)} a draft?`, action: 'Make it a draft', danger: true, body: `Until you publish them again, nobody in ${className(level)} is charged for ${year}: not in fee balances, and not on new invoices. Invoices that are there stay as they are.` })) return;
    setBusy('status');
    setProblem('');
    try {
      await get(supabase.from('fee_structures').update({ status }).eq('school_id', school.id).eq('fee_level', level).eq('year', year));
      change('prices', (was) => was.map((row) => (row.fee_level === level ? { ...row, status } : row)));
      say(status === 'draft' ? `The fees of ${className(level)} are a draft now.` : `The fees of ${className(level)} are published.`);
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy('');
  };

  const choose = async (id) => {
    if (id !== NEW) { setWho(id); return; }
    const typedName = await ask({ title: 'Another price for some learners', action: 'Add it', input: { label: 'What to call them, such as Staff children' }, body: 'Afterwards you set what they pay here, and choose the learners in Fee categories.' });
    const name = typedName?.trim();
    if (!name) return;
    try {
      const added = await get(supabase.from('fee_categories').insert({ school_id: school.id, name, kind: 'special' }).select().single());
      change('categories', (was) => [...was, added]);
      setWho(added.id);
    } catch (error) {
      setProblem(saveProblem(error, { same: `There is a price for ${name} already.` }));
    }
  };

  const print = async () => {
    setBusy('print');
    setProblem('');
    try {
      const info = await answer(supabase.from('school_information').select('logo_url, motto, principal_name, website').eq('school_id', school.id).maybeSingle()) || {}; // a school need not have filled these in
      if (!printFeeStructure({ school, info, band, year, settings, sheets: printedSheets(band, got) })) setProblem('The browser did not open the fee structure. Allow pop-up windows for this page, then print again.');
    } catch (error) {
      console.error('The letterhead did not load:', error);
      setProblem('The letterhead of the school did not load. Check your internet connection, then print again.');
    }
    setBusy('');
  };
  const excel = async () => {
    setBusy('excel');
    setProblem('');
    try {
      await saveSheets({ name: `Fee structure ${year} ${band.label}`, widths: [8, 34, 14, 14, 14, 14], sheets: excelSheets({ school, band, year, sheets: printedSheets(band, got) }) });
    } catch (error) {
      console.error('The file was not made:', error);
      setProblem('The file was not made. Check your internet connection, then try again.');
    }
    setBusy('');
  };

  if (!activeOf(voteheads).length) return <EmptyState icon={Receipt} title="There are no voteheads yet" action={mayEdit && <Button icon={ListPlus} onClick={onVoteheads}>Add the voteheads</Button>}>A votehead is something you charge for, such as tuition or lunch. Then you can set what each class pays.</EmptyState>;

  const isReady = load.status === 'ready';
  const theirName = category?.name || 'Every learner';
  return (
    <>
      <div className="ui-filters-many">
        <ClassSelect schoolType={school.schoolType} value={level} onChange={(event) => { setLevel(event.target.value); setBandId(null); }} />
        <Field as="select" label="What is paid by" value={who} onChange={(event) => choose(event.target.value)}>
          <option value={ALL}>Every learner</option>
          {categories.map((one) => <option key={one.id} value={one.id}>{one.name}{isReady && sheets.ofClass(level).some((row) => row.category_id === one.id) ? ' (own price)' : ''}</option>)}
          {mayEdit && <option value={NEW}>Add another price…</option>}
        </Field>
        <Field as="select" label="Year" value={year} onChange={(event) => changeYear(Number(event.target.value))}>
          {[...new Set([...years(), year])].sort((a, b) => b - a).map((one) => <option key={one} value={one}>{one}</option>)}
        </Field>
      </div>
      {!isReady ? <Waiting label="Loading the fees" rows={7} failed={load.status === 'failed'} onRetry={load.reload}>The fee structure did not load.</Waiting> : (
        <Section
          title={`${category ? `${theirName}, ` : ''}${className(level)}, ${year}`}
          description={category ? 'What is different here goes before what every learner pays. Clear the three boxes of a votehead to charge them as everybody.' : mayEdit ? 'In shillings. Leave empty what this class does not pay.' : undefined}
          actions={(
            <>
              {mayEdit && hasFees && <Button icon={Copy} disabled={isChanged || !!busy} onClick={() => setCopying((was) => ({ turn: was.turn + 1, isOpen: true }))}>Copy to other classes</Button>}
              <Button icon={Printer} busy={busy === 'print'} disabled={isChanged || !!busy} onClick={() => setPrinting(true)}>Print</Button>
              <Button icon={FileSpreadsheet} busy={busy === 'excel'} disabled={isChanged || !!busy} onClick={excel}>Excel</Button>
            </>
          )}
        >
          {hasFees && (isDraft ? (
            <Notice tone="warn" action={mayEdit && <Button small busy={busy === 'status'} disabled={isChanged || !!busy} onClick={() => setStatus('published')}>Publish</Button>}>
              The fees of {className(level)} are a draft. Nobody is charged by them until they are published.
            </Notice>
          ) : (
            <p><Badge tone="good">Published</Badge> {mayEdit && <Button small variant="quiet" busy={busy === 'status'} disabled={isChanged || !!busy} onClick={() => setStatus('draft')}>Make it a draft</Button>}</p>
          ))}
          {!hasFees && !isChanged && <p>{className(level)} has no fees for {year} yet.{mayEdit && ' Type them below, or copy them from another class: open that class, and press Copy to other classes.'}</p>}
          <ul className={`fi-sheet${category && mayEdit ? '' : ' is-plain'}`} aria-label="What is paid">
            <li className="fi-heads" aria-hidden="true"><span>Votehead</span><span>Term 1</span><span>Term 2</span><span>Term 3</span><span>Year</span>{category && mayEdit && <span />}</li>
            {(mayEdit ? rows : rows.filter((row) => row.own || row.forAll)).map((row) => {
              const { votehead, texts, forAll, isOwn } = row;
              return (
                <li key={votehead.id}>
                  <div className="fi-name">
                    <strong>{votehead.description}</strong>
                    <span className="ui-small">{[votehead.code, row.scope !== 'all' && SCOPES[row.scope], category && (isOwn ? (forAll ? `others pay ${TERM_KEYS.map((key) => money(forAll[key])).join(', ')}` : `only ${theirName}`) : forAll && 'as every learner')].filter(Boolean).join(' · ')}</span>
                  </div>
                  {TERM_KEYS.map((key, i) => (mayEdit ? (
                    <Field key={key} label={<>Term {i + 1}<span className="sr-only">, {votehead.description}</span></>} inputMode="decimal" autoComplete="off" disabled={!!busy} error={isWrong(texts[key]) ? 'Not a number' : undefined} value={texts[key]} onChange={(event) => type(row, { ...texts, [key]: event.target.value })} />
                  ) : <span key={key} className="fi-year"><span className="sr-only">Term {i + 1}: </span>{money(row[key])}</span>))}
                  <span className="fi-year"><span className="sr-only">Year: </span>{TERM_KEYS.some((key) => isWrong(texts[key])) || TERM_KEYS.every((key) => amountOf(texts[key]) === null) ? '–' : money(yearOf(row))}</span>
                  {category && mayEdit && (isOwn ? <IconButton icon={RotateCcw} label={`${votehead.description}: as every learner`} disabled={!!busy} onClick={() => type(row, textsOf(forAll))} /> : <span className="fi-none" />)}
                </li>
              );
            })}
            {totals.map((total) => (
              <li key={total.name || 'all'} className="fi-total">
                <span>{total.name || (category ? `${theirName} ${category.kind === 'special' ? 'pay' : 'pays'}` : 'All together')}</span>
                {TERM_KEYS.map((key, i) => <span key={key}><span className="sr-only">Term {i + 1}: </span>{money(total[key])}</span>)}
                <span className="fi-year"><span className="sr-only">Year: </span>{money(total.total)}</span>
                {category && mayEdit && <span className="fi-none" />}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {(isChanged || problem) && (
        <div className="ui-savebar">
          {isChanged && <><Button variant="primary" busy={busy === 'save'} onClick={save}>Save the fees</Button><Button disabled={busy === 'save'} onClick={undo}>Undo the changes</Button></>}
          {problem ? <Notice tone="bad">{problem}</Notice> : <span className="ui-warn">{count(changes.length, 'votehead')} not saved yet{new Set(changes.map((one) => one.level)).size > 1 ? `, in ${inWords([...new Set(changes.map((one) => className(one.level)))], 4)}` : ''}</span>}
        </div>
      )}
      {copying.turn > 0 && (
        <CopyPrices
          key={copying.turn} open={!!copying.isOpen} {...{ school, year, level, prices, classes }} describe={(code) => (sheets.ofClass(code).length ? `Has fees now: ${totalsOf(rowsOf(sheets, voteheads, code), null).map((one) => `${one.name ? `${one.name.toLowerCase()} ` : ''}${kes(one.total)}`).join(', ')}` : 'No fees yet')}
          onDone={(next) => change('prices', () => next)} onClose={() => setCopying((was) => ({ ...was, isOpen: false }))}
        />
      )}
      <PrintDialog open={printing} title="Print the fee structure" settings={settings} onChange={setSettings} pages={null} onPrint={print} onClose={() => setPrinting(false)}>
        <Field as="select" label="Classes" value={band.id} onChange={(event) => setBandId(event.target.value)}>
          {bands.map((one) => <option key={one.id} value={one.id}>{one.label}</option>)}
        </Field>
        <p>With the price for every learner, and each price for some of them.</p>
      </PrintDialog>
    </>
  );
}

// What every learner of a class pays, for the totals in the window for copying.
const rowsOf = (sheets, voteheads, level) => activeOf(voteheads).flatMap((votehead) => {
  const row = sheets.find(level, null, votehead.id);
  return row ? [{ scope: scopeOf(votehead), t1: Number(row.t1), t2: Number(row.t2), t3: Number(row.t3) }] : [];
});
