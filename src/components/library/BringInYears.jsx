import { useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import { className, count, dayOf, inWords, money } from '../../lib/format';
import { bookClasses, books, subjectsFor } from '../../lib/library';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { readReport, shareBack, together } from '../../lib/textbookReport';
import { useSendId } from '../../lib/useSendId';
import { orderIn, readYearFile, yearToSend, yearToShow } from '../../lib/yearImport';
import { Button, Dialog, Notice, Section, Table, useToast } from '../../ui';

// The window that brings in the reports of earlier years from the Excel file of the school. It
// first shows what it read in every sheet. Nothing is saved before "Bring in" is pressed.
//   years   those that the app has already: [{ year, state, issued }]
//   onDone  asks for the report again.   onShow(year)  opens that year
export default function BringInYears({ open, school, years: there, onDone, onShow, onClose }) {
  const say = useToast();
  const chooser = useRef(null);
  const [idFor, arrived] = useSendId();
  const [file, setFile] = useState(null); // { name, years, unused }, each year with its totals
  const [chosen, setChosen] = useState(new Set());
  const [busy, setBusy] = useState(''); // 'reading' or 'saving'
  const [problem, setProblem] = useState('');
  const thisYear = Number(dayOf().slice(0, 4));

  const read = async (picked) => {
    if (!picked) return;
    setBusy('reading');
    setProblem('');
    setFile(null);
    try {
      const [subjects, titles] = await Promise.all([
        get(supabase.from('subjects').select('name, level_category').eq('school_id', school.id)), get(supabase.from('library_titles').select('subject, kind').eq('school_id', school.id)),
      ]);
      const names = subjectsFor({ kind: 'textbook', level_ids: bookClasses(school.schoolType) }, { subjects, titles });
      const found = await readYearFile(picked, { subjects: names });
      if (!found.years.length) setProblem(`There is no textbook report in ${picked.name}. It needs a row with the headings Class, Subject, Issued, Returned and Lost, and the classes below it.`);
      else {
        const rows = found.years.map((year, i) => {
          const report = readReport(yearToShow(year));
          const has = there.find((one) => one.year === year.year);
          const wrong = !year.year ? 'No year in the name of the sheet or above the table'
            : found.years.findIndex((one) => one.year === year.year) < i ? `${year.year} is in the file twice`
              : year.year > thisYear ? 'This year is still to come' : has?.state === 'closed' ? 'Closed in the app. Open it again first' : '';
          return { ...year, id: year.sheet, report, sum: together(report.classes), wrong, isThere: has?.state === 'file', own: has?.state === 'open' ? has.issued : 0 };
        });
        setFile({ name: picked.name, unused: found.unused, years: rows });
        setChosen(new Set(rows.filter((one) => !one.wrong && !one.isThere && !one.own).map((one) => one.id)));
      }
    } catch (error) {
      console.error('The file could not be read:', error);
      setProblem(error.code || error.name === 'TypeError' ? 'The file was not read. Check your internet connection, then try again.' : 'This file could not be read. Save it as an Excel file (.xlsx) and choose it again.');
    }
    setBusy('');
  };

  const picks = file ? file.years.filter((one) => chosen.has(one.id)) : [];
  const save = async () => {
    setBusy('saving');
    setProblem('');
    const content = picks.map((one) => yearToSend(one, one.isThere));
    try {
      await get(supabase.rpc('bring_in_library_years', { p_school_id: school.id, p_id: idFor({ content, name: file.name }), p_file_name: file.name, p_years: content, p_subjects: orderIn(picks) }));
      arrived();
      const last = picks.at(-1).year;
      onShow(last);
      await onDone();
      say(picks.length === 1 ? `${last} is in the app now.` : `${count(picks.length, 'year')} are in the app now.`);
      onClose();
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy('');
  };
  const toggle = (id) => setChosen((was) => { const next = new Set(was); if (!next.delete(id)) next.add(id); return next; });
  const problems = file ? file.years.flatMap((year) => year.problems.map((one, i) => ({ ...one, id: `${year.id} ${one.line} ${i}`, sheet: year.sheet }))) : [];
  const note = (one) => [one.wrong && `${one.wrong}.`, one.isThere && 'It was brought in before. These figures and remarks take their place.', one.own > 0 && `The app itself has ${books(one.own)} given out in ${one.year}. The report would show the figures of the file and not those.`, one.report.off > 0 && `${count(one.report.off, 'line does', 'lines do')} not add up.`].filter(Boolean).join(' ');
  return (
    <Dialog
      open={open} className="ui-dialog-wide" title="Bring in earlier years" onClose={() => { if (busy !== 'saving') onClose(); }}
      footer={<><Button variant="primary" busy={busy === 'saving'} disabled={!picks.length || !!busy} onClick={save}>{picks.length > 1 ? `Bring in ${count(picks.length, 'year')}` : picks.length ? `Bring in ${picks[0].year}` : 'Bring in'}</Button><Button disabled={busy === 'saving'} onClick={onClose}>Cancel</Button></>}
    >
      <div className="lb-form">
        {problem && <Notice tone="bad">{problem}</Notice>}
        <Section level={3} title="The file" description="The textbook report as an Excel file, with a sheet for each year and the classes below each other: the class, its subjects, and how many books were issued, returned and lost. A report that this app made can be read too.">
          <div className="ui-actions"><Button icon={FileUp} variant={file ? 'secondary' : 'primary'} busy={busy === 'reading'} disabled={!!busy} onClick={() => chooser.current.click()}>{file ? 'Choose another file' : 'Choose the file'}</Button></div>
          <input ref={chooser} type="file" accept=".xlsx,.xls" hidden onChange={(event) => { read(event.target.files[0]); event.target.value = ''; }} />
          {file && <p><strong>{file.name}</strong>{file.unused.length > 0 && `. Not a report, so left out: ${inWords(file.unused.map((one) => `“${one}”`), 6)}`}</p>}
        </Section>
        {file && (
          <Section level={3} title="What is in it" description="Compare these totals with the file. Everything is kept as it is written.">
            <Table
              label="Years in the file" rows={file.years}
              columns={[
                { key: 'year', label: 'Year', render: (one) => (
                  <label className="lb-tick">
                    <input type="checkbox" checked={chosen.has(one.id)} disabled={!!one.wrong || !!busy} onChange={() => toggle(one.id)} />
                    <span><strong>{one.year || one.sheet}</strong><span className="ui-small">{note(one)}</span></span>
                  </label>
                ) },
                { key: 'classes', label: 'Classes', isWide: true, align: 'right', render: (one) => money(one.classes.length) },
                { key: 'learners', label: 'Learners', isWide: true, align: 'right', render: (one) => (one.sum.learners === null ? '–' : money(one.sum.learners)) },
                { key: 'issued', label: 'Given out', align: 'right', render: (one) => money(one.sum.issued) },
                { key: 'returned', label: 'Returned', align: 'right', render: (one) => money(one.sum.returned) },
                { key: 'lost', label: 'Lost', align: 'right', render: (one) => money(one.sum.lost) },
                { key: 'share', label: 'Came back', isWide: true, align: 'right', render: (one) => shareBack(one.sum) },
              ]}
            />
            <p>Classes: {inWords([...new Set(file.years.flatMap((one) => one.report.classes.map((klass) => className(klass.level_id))))], 14)}. Subjects: {inWords([...new Set(file.years.flatMap((one) => one.report.classes.flatMap((klass) => klass.lines.map((line) => line.name))))], 30)}.</p>
          </Section>
        )}
        {problems.length > 0 && (
          <Section level={3} title={`${count(problems.length, 'thing')} to look at`} description="Correct them in the file and choose it again, or bring it in as it is.">
            <Table label="To look at" rows={problems} most={12} columns={[{ key: 'text', label: 'What', render: (one) => one.text }, { key: 'line', label: 'Where', render: (one) => `${one.sheet}, row ${one.line}` }]} />
          </Section>
        )}
      </div>
    </Dialog>
  );
}
