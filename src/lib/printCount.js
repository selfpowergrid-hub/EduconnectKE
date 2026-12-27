// The papers of a stock count: two sheets to take along the shelves, and the report with what
// differed and who confirmed it.

import { count as countOf, dayOf, kes, subjectName } from './format';
import { books, classesOf, isSchoolBook, KINDS, runs, total } from './library';
import { day, openPaper, printed, printList, signs, whole } from './printLibrary';
import { safe } from './printPeople';
import { inside, isToCount, remarksOf, sumOf, worthOf } from './stockCount';

const placeOn = ({ title }) => (isSchoolBook(title) ? [subjectName(title.subject), classesOf(title)].filter(Boolean).join(', ') : [KINDS[title.kind].name, title.subject].filter(Boolean).join(', '));

// One line for each title, with room to write how many there are.
export function printCountSheet({ school, logo, count, rows, hasFigures, isByShelf }) {
  const hasShelves = rows.some((row) => row.title.shelf);
  const shelfOf = (row) => (row.title.shelf ? `Shelf ${row.title.shelf}` : 'Without a shelf');
  return printList({
    school, logo, title: `Count sheet: ${count.name}`, about: 'Write how many books there are on the shelf of each title. Do not count those that are given out.', isCounted: true, sign: ['Counted by (name, sign, date)', 'Checked by (name, sign, date)'],
    rows: isByShelf && hasShelves ? rows.flatMap((row, i) => (i && shelfOf(rows[i - 1]) === shelfOf(row) ? [row] : [{ group: shelfOf(row) }, row])) : rows,
    columns: [
      { label: 'Title', value: (row) => row.title.name, under: (row) => row.title.author },
      { label: 'For', value: placeOn },
      ...(hasShelves && !isByShelf ? [{ label: 'Shelf', value: (row) => row.title.shelf }] : []),
      ...(hasFigures ? [{ label: 'Should be there', is: 'num', value: (row) => row.expected }] : []),
      { label: 'Counted', is: 'space', value: () => '' },
      { label: 'Remarks', is: 'space', value: () => '' },
    ],
  });
}

// Every number of every title, with a box to tick.   some: [{ row, numbers }]
export function printNumberSheet({ school, logo, count, some }) {
  return openPaper({
    school, logo, title: `Count sheet: ${count.name}`,
    body: `<style>
      .tick { break-inside: avoid-page; margin-top: 13px; } .tick h3 { font-size: 11.5px; margin: 0 0 4px; padding-bottom: 3px; border-bottom: 1px solid #111; break-after: avoid; } .tick h3 span { font-weight: normal; color: #444; } .tick.is-long { break-inside: auto; }
      .tick ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 3px 10px; margin: 0; padding: 0; list-style: none; } .tick li { display: flex; align-items: center; gap: 5px; white-space: nowrap; break-inside: avoid; } .tick li::before { content: ''; flex: none; width: 11px; height: 11px; border: 1px solid #333; }
    </style>
    <h2>Count sheet: ${safe(count.name)}</h2><p class="about">Tick every book that is on the shelf. ${books(total(some, (one) => one.numbers.length))} of ${countOf(some.length, 'title')}. Those that are given out are not here. ${printed()}.</p>
    ${some.map(({ row, numbers }) => `<div class="tick${numbers.length > 120 ? ' is-long' : ''}"><h3>${safe(row.title.name)} <span>${whole(safe([placeOn(row), row.title.shelf && `shelf ${row.title.shelf}`, books(numbers.length)].filter(Boolean).join(', ')))}</span></h3><ul>${numbers.map((number) => `<li>${safe(number)}</li>`).join('')}</ul></div>`).join('')}
    ${signs(['Counted by (name, sign, date)', 'Checked by (name, sign, date)'])}`,
  });
}

// "Counted from 12 July 2026 to 15 July 2026 by A and B. Confirmed by C."
export function aboutCount(count, sayAll) {
  const isOver = !!count.finished_at;
  const on = (at) => day(dayOf(new Date(at)));
  return [
    `${isOver ? `Counted from ${on(count.started_at)} to ${on(count.finished_at)}` : `The counting began on ${on(count.started_at)}`}${count.people.length ? `${isOver ? '' : ','} by ${sayAll(count.people.map(inside))}` : ''}.`,
    isOver ? `Confirmed by ${inside(count.finished_by || 'someone who has left')}.` : 'Not confirmed yet, so the stock has not changed.',
  ].join(' ');
}

// The report of a count: every title with what there should be and what there was, then the numbers
// of the books that are missing, and those that are here again.
//   rows     the lines, in their order     special  what was found and taken back: [{ number, title, name, status }]
export function printCount({ school, logo, count, rows, missing, special, about }) {
  const sum = sumOf(rows);
  const counted = rows.filter((row) => row.counted !== null);
  const open = rows.filter(isToCount);
  const noted = counted.filter((row) => !row.is_left);
  const worth = worthOf(noted);
  return printList({
    school, logo, title: `Stock count: ${count.name}`, isWide: true, sign: ['Counted by (name, sign, date)', 'Confirmed by (name, sign, date)', 'Head of institution (sign, stamp)'],
    about: [about, count.note, worth > 0 && `The missing books are worth ${kes(worth)}, at the price of new ones.`, open.length && `${countOf(open.length, 'title was', 'titles were')} not counted, and ${open.length === 1 ? 'is' : 'are'} at the end.`].filter(Boolean).join(' '),
    tables: [
      {
        isCounted: true, rows: [...counted, ...open], all: { sum: 'Together', ...sum, expected: total(counted, (row) => row.expected) },
        columns: [
          { label: 'Title', value: (row) => row.title.name, under: (row) => row.title.author },
          { label: 'For', value: placeOn },
          { label: 'Should be there', is: 'num', value: (row) => row.expected },
          { label: 'Counted', is: 'num', value: (row) => row.counted },
          { label: 'Missing', is: 'num', value: (row) => row.missing },
          { label: 'Here again', is: 'num', isSpare: true, value: (row) => row.found },
          { label: count.finished_at ? 'Taken back' : 'To take back', is: 'num', isSpare: true, value: (row) => row.back },
          { label: 'Too many', is: 'num', isSpare: true, value: (row) => row.extra },
          { label: 'Remarks', isSpare: true, value: (row) => (row.sum ? '' : remarksOf(row)) },
        ],
      },
      ...(missing.length ? [{
        title: 'Missing books', about: count.finished_at ? undefined : 'Where only the amount was counted, the numbers are not known yet.', rows: missing, isLong: true,
        columns: [{ label: 'Title', value: (one) => one.title.name }, { label: 'Numbers', value: (one) => (one.numbers.length ? runs(one.numbers).join(', ') : `${one.many}, not known which`) }, { label: 'Books', is: 'num', value: (one) => one.many }, { label: 'Worth (KES)', is: 'num', value: (one) => one.many * (one.title.price || 0) || null }],
      }] : []),
      ...(special.length ? [{
        title: 'Here again, or taken back', rows: special, isLong: true,
        columns: [{ label: 'Number', is: 'code', value: (one) => one.number }, { label: 'Title', value: (one) => one.title.name }, { label: 'What', value: (one) => one.what }],
      }] : []),
    ],
  });
}

// The same for Excel, one line for each title.
export const COUNT_HEADINGS = ['Title', 'Author', 'Kind', 'Subject', 'Class', 'Shelf', 'Should be there', 'Counted', 'Missing', 'Here again', 'Taken back', 'Too many', 'Numbers of the missing ones', 'Worth of the missing ones', 'Remarks'];
export const countLine = (row, numbers) => [row.title.name, row.title.author, KINDS[row.title.kind].name, isSchoolBook(row.title) ? subjectName(row.title.subject) : row.title.subject, classesOf(row.title), row.title.shelf, row.expected, row.counted, row.missing, row.found, row.back, row.extra, runs(numbers).join(', '), row.missing * (row.title.price || 0) || null, remarksOf(row)];
