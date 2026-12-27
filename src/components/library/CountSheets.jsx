import { useState } from 'react';
import { classesOf, isSchoolBook, KINDS } from '../../lib/library';
import { money, subjectName } from '../../lib/format';
import { printCountSheet, printNumberSheet } from '../../lib/printCount';
import { isToCount, ordersFor } from '../../lib/stockCount';
import { Button, Choice, Dialog, Field } from '../../ui';
import SheetButtons from '../common/SheetButtons';

// The window for the papers that someone takes along the shelves.
//   rows  the lines of the count: openRows()
export default function CountSheets({ open, school, logo, count, rows, onClose }) {
  const [form, setForm] = useState({ what: 'titles', which: rows.some(isToCount) && rows.some((row) => row.counted !== null) ? 'left' : 'all', order: 'class', hasFigures: false });
  const set = (values) => setForm((was) => ({ ...was, ...values }));
  const hasShelves = rows.some((row) => row.title.shelf);
  const isLeft = form.which === 'left';
  const some = rows.filter((row) => (isLeft ? isToCount(row) : row.expected > 0)).sort(ordersFor(school.schoolType)[form.order]);
  const isTitles = form.what === 'titles';
  const near = some.map((row) => ({ row, numbers: row.numbers.filter((_, i) => row.letters[i] === 'm' || (!isLeft && row.letters[i] === 'H')) })).filter((one) => one.numbers.length);
  const sheet = () => ({
    title: count.name, name: `Count sheet ${count.name}`, write: money,
    headings: ['Shelf', 'Title', 'Author', 'Kind', 'Subject', 'Class', ...(form.hasFigures ? ['Should be there'] : []), 'Counted', 'Remarks'],
    rows: some.map(({ title, expected }) => [title.shelf, title.name, title.author, KINDS[title.kind].name, isSchoolBook(title) ? subjectName(title.subject) : title.subject, classesOf(title), ...(form.hasFigures ? [expected] : []), '', '']),
    onPrint: () => (isTitles ? printCountSheet({ school, logo, count, rows: some, hasFigures: form.hasFigures, isByShelf: form.order === 'shelf' }) : printNumberSheet({ school, logo, count, some: near })),
  });
  return (
    <Dialog
      open={open} title="Sheets to count with" onClose={onClose}
      footer={<><SheetButtons school={school} sheet={sheet} disabled={!some.length} /><Button onClick={onClose}>Close</Button></>}
    >
      <div className="ui-choices" role="group" aria-label="Which sheet">
        <Choice type="radio" name="what" label="A line for each title" note="To write how many there are" checked={isTitles} onChange={() => set({ what: 'titles' })} />
        <Choice type="radio" name="what" label="Every number" note="To tick each book. It shows which ones are missing" checked={!isTitles} onChange={() => set({ what: 'numbers' })} />
      </div>
      <div className="lb-two">
        <Field as="select" label="Titles" value={form.which} onChange={(event) => set({ which: event.target.value })}><option value="all">All of this count</option><option value="left">Not counted yet</option></Field>
        {hasShelves && <Field as="select" label="Order" value={form.order} onChange={(event) => set({ order: event.target.value })}><option value="class">Class and subject</option><option value="shelf">Shelf</option></Field>}
      </div>
      {isTitles ? <Choice type="checkbox" label="Show how many there should be" note="Without it, whoever counts is not led by the figure" checked={form.hasFigures} onChange={(event) => set({ hasFigures: event.target.checked })} /> : <p>Excel has the line for each title, also when you choose this one.</p>}
      {!some.length && <p>Every title is counted.</p>}
    </Dialog>
  );
}
