// Papers about what is missing: a note to the parents, and the clearance slip. They are cut out,
// so each has the name of the school on it. They open in a window of their own, and give false
// when the browser did not let it open.

import { kes, money } from './format';
import { chargedTo, classNow, isClear, unsettledOf } from './followUp';
import { day, letterhead, openPaper, signs, whole } from './printLibrary';
import { safe } from './printPeople';

const LOOK = `<style>
  .cut { padding: 6mm 0; border-bottom: 1px dashed #777; break-inside: avoid; }
  .cut:last-of-type { border-bottom: 0; }
  .cut header { gap: 10px; padding-bottom: 6px; border-bottom-width: 1px; } .cut header img { width: 38px; height: 38px; } .cut h1 { font-size: 15px; }
  .cut p { margin: 8px 0 0; } .cut table { margin-top: 8px; } .cut .sign { margin-top: 38px; } .cut .who td { font-size: 12px; } .who td:nth-child(odd) { color: #555; }
  .state { font-size: 14px; font-weight: bold; }
  .slip { min-height: 128mm; display: flex; flex-direction: column; } .slip .sign { margin-top: auto; padding-top: 34px; } .slip .sign div { flex: 1; }
</style>`;
const facts = (learner) => `<table class="facts who"><tr><td>Learner</td><td><strong>${safe(learner.name)}</strong></td>${learner.adm_no ? `<td>Admission number</td><td><strong>${safe(learner.adm_no)}</strong></td>` : ''}<td>Class</td><td><strong>${whole(safe(classNow(learner)))}</strong></td></tr></table>`;
const table = (heads, rows) => `<table><thead><tr>${heads.map((head, i) => `<th${i && i === heads.length - 1 ? ' class="num"' : ''}>${head}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell, i) => `<td${i && i === row.length - 1 ? ' class="num"' : ''}>${safe(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
// Library books have a day to come back. When there is one among the books, it stands in a column.
const dueHead = (books) => (books.some((book) => book.due_on) ? ['Due back'] : []);
const dueCell = (books, book) => (dueHead(books).length ? [book.due_on ? day(book.due_on, 'short') : ''] : []);
const worth = (price) => (price ? money(price) : '');

// One note for each learner, a few on a page.
//   learners   lines of get_library_standing(): the books they have, and those they lost
//   by         the day by which the books should be here
//   priceOf    (title id) => what a new one costs, or nothing. Left out: the notes have no prices
export function printNotes({ school, logo, learners, by, priceOf }) {
  const note = (learner) => {
    const lost = learner.lost.filter((loss) => loss.state === 'open');
    const price = priceOf ? ['Price of a new one (KES)'] : [];
    return `<div class="cut">${letterhead({ school, logo, corner: 'To the parent or guardian' })}${facts(learner)}
      ${learner.out.length ? `<p>Your child still has ${learner.out.length === 1 ? 'this book' : 'these books'} of the school. Please send ${learner.out.length === 1 ? 'it' : 'them'} to the library by <strong>${day(by)}</strong>.</p>
      ${table(['Book', 'Number', 'Has it since', ...dueHead(learner.out), ...price], learner.out.map((book) => [book.title, book.number, day(book.given_on, 'short'), ...dueCell(learner.out, book), ...(priceOf ? [worth(priceOf(book.title_id))] : [])]))}` : ''}
      ${lost.length ? `<p>${lost.length === 1 ? 'This book was' : 'These books were'} lost. Please bring a new copy of the same title by <strong>${day(by)}</strong>, or ask the school how to pay for it.</p>
      ${table(['Lost book', 'Number', 'Lost on', ...price], lost.map((book) => [book.title, book.number, day(book.ended_on, 'short'), ...(priceOf ? [worth(book.price)] : [])]))}` : ''}
      ${signs(['Librarian (name, sign, date)', 'Parent or guardian (sign, date)'])}</div>`;
  };
  return openPaper({ school, logo, title: 'Notes to parents about books', isCut: true, body: LOOK + learners.map(note).join('') });
}

// Whether a learner has returned everything, to sign. Two on a page.
export function printSlips({ school, logo, learners, today }) {
  const slip = (learner) => {
    const lost = unsettledOf(learner);
    const charged = chargedTo(learner);
    return `<div class="cut slip">${letterhead({ school, logo, corner: `Library clearance<br>${day(today)}` })}${facts(learner)}
      ${isClear(learner) ? '<p class="state">Clear with the library.</p><p>This learner has returned every book of the school, and has no lost book that is still to be settled.</p>' : '<p class="state">Not clear with the library.</p>'}
      ${learner.out.length ? table(['Not returned', 'Number', 'Has it since', ...dueHead(learner.out)], learner.out.map((book) => [book.title, book.number, day(book.given_on, 'short'), ...dueCell(learner.out, book)])) : ''}
      ${lost.length ? table(['Lost, and not settled', 'Number', 'Price of a new one (KES)'], lost.map((book) => [book.title, book.number, worth(book.amount || book.price)])) : ''}
      ${charged.length ? `<p>On the fees account: ${charged.map((loss) => `lost book “${safe(loss.title)}” (${safe(loss.number)}), ${kes(loss.amount)}${loss.invoice_no ? `, ${safe(loss.invoice_no)}` : ''}`).join('; ')}.</p>` : ''}
      ${signs(['Librarian (name, sign, date)', 'Head of institution (sign, stamp)'])}</div>`;
  };
  return openPaper({ school, logo, title: 'Library clearance', isCut: true, body: LOOK + learners.map(slip).join('') });
}
