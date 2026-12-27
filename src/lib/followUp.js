// What is missing in the Library: books that are not back, books that were lost and what is done
// about them, and which learners are clear. What may be done is decided in the database
// (supabase/migrations/20261229100000_library_follow_up.sql).
//
// A loss is a line of get_library_losses(), get_library_standing() or get_library_charges().

import { className, count, kes, longDate } from './format';
import { byClass } from './schoolLevels';

// How it stands with a lost book: library_loss_state().
export const LOSSES = {
  open: { name: 'To decide', tone: 'warn' },
  to_charge: { name: 'With Finance', tone: 'info' },
  charged: { name: 'Charged', tone: 'neutral' },
  charge_back: { name: 'Found, still charged', tone: 'warn' },
  replaced: { name: 'Replaced', tone: 'good' },
  paid: { name: 'Paid', tone: 'good' },
  excused: { name: 'Nobody pays', tone: 'neutral' },
  found: { name: 'Found again', tone: 'good' },
  worn_out: { name: 'Worn out', tone: 'neutral' },
};
export const isUnsettled = (loss) => loss.state === 'open' || loss.state === 'to_charge';

// The rest of the sentence, after the name above.
export function moreAbout(loss) {
  const { state, note, amount, day } = loss;
  if (state === 'open') return loss.outcome === 'sent_back' ? `Finance sent it back: ${note}` : '';
  if (state === 'to_charge') return `${kes(amount)}, since ${longDate(day)}`;
  if (state === 'charged') return `${kes(amount)}${loss.invoice_no ? ` on ${loss.invoice_no}` : ''}`;
  if (state === 'charge_back') return `On ${longDate(loss.found_on)}. ${kes(amount)} is still on ${loss.invoice_no || 'an invoice'}`;
  if (state === 'replaced') return `By ${loss.new_number || 'a new copy'}, on ${longDate(day)}`;
  if (state === 'paid') return `${kes(amount)}. ${note}`;
  if (state === 'excused') return note;
  return state === 'found' ? `On ${longDate(loss.found_on)}` : '';
}

/* ---- What can be done about a lost book ---- */

export const DECISIONS = {
  found: { name: 'It was found', note: 'It goes back on the shelf', done: 'is on the shelf again' },
  replaced: { name: 'They brought a new copy', note: 'It comes into the stock with a number of its own', done: 'is replaced' },
  to_charge: { name: 'The family pays for it', note: 'Finance puts it on the invoice', done: 'goes to Finance' },
  paid: { name: 'It is paid', note: 'The money came in another way', done: 'is paid' },
  excused: { name: 'Nobody pays', note: 'With the reason', done: 'is settled' },
};

// What this person can choose for a book. access: { can, uses }, see accessFor in src/modules
export function decisionsFor(loss, { can, uses }) {
  const isOpen = isUnsettled(loss) || loss.state === 'worn_out';
  const isGone = loss.how === 'lost' && !loss.found_on;
  return [
    can('library.edit') && isGone && 'found',
    can('library.edit') && isOpen && 'replaced',
    can('library.edit') && isOpen && uses('finance') && loss.student_id && 'to_charge',
    can(uses('finance') ? 'finance.edit' : 'library.setup') && isOpen && 'paid',
    can('library.setup') && isOpen && 'excused',
  ].filter(Boolean);
}

// Whether they can take back what was decided. What is on an invoice is taken off by Finance.
export function mayUndo(loss, { can, uses }) {
  const needs = { to_charge: 'library.edit', replaced: 'library.edit', found: 'library.edit', charge_back: 'library.edit', excused: 'library.setup', paid: uses('finance') ? 'finance.edit' : 'library.setup' }[loss.state];
  return !!needs && can(needs);
}

/* ---- Who is clear ---- */

// learner: a line of get_library_standing(). A charge on an invoice is a matter of the fees, so
// it does not count here.
export const unsettledOf = (learner) => learner.lost.filter(isUnsettled);
export const isClear = (learner) => !learner.out.length && !unsettledOf(learner).length;
export const chargedTo = (learner) => learner.lost.filter((loss) => loss.state === 'charged' || loss.state === 'charge_back');

// "2 books not returned, 1 lost". Clear: ''.
export function missingInWords(learner) {
  const lost = unsettledOf(learner).length;
  return [learner.out.length && `${count(learner.out.length, 'book')} not returned`, lost && (learner.out.length ? `${lost} lost` : `${count(lost, 'book')} lost`)].filter(Boolean).join(', ');
}

/* ---- Classes ---- */

export const classNow = (one) => className(one.level_id, one.stream);
// The class of a loss: the one the learner is in, or was in when they got the book.
export const classOfLoss = (loss) => (loss.is_staff ? 'Staff' : loss.level_id ? classNow(loss) : className(loss.then_level_id, loss.then_stream));

const whichClass = (loss) => (loss.level_id ? loss : { level_id: loss.then_level_id, stream: loss.then_stream });
export const inOrder = (losses) => [...losses].sort((a, b) => byClass(whichClass(a), whichClass(b)) || a.name.localeCompare(b.name));

// Rows of a list with a heading before each class, for paper. All rows of a class stand together.
//   note  (rows of the class) => what stands behind its name
export function byClassOnPaper(rows, note, nameOf = classNow) {
  const groups = new Map();
  rows.forEach((row) => { const name = nameOf(row) || 'No class'; if (groups.has(name)) groups.get(name).push(row); else groups.set(name, [row]); });
  return [...groups].flatMap(([name, some]) => [{ group: name, note: note(some) }, ...some]);
}

// Lost books, learner by learner: for the notes to parents. Those that staff lost are not in it.
export function learnersOf(losses) {
  const all = new Map();
  losses.filter((loss) => !loss.is_staff).forEach((loss) => {
    const id = loss.student_id || loss.id;
    if (!all.has(id)) all.set(id, { id, name: loss.name, adm_no: loss.adm_no, level_id: loss.level_id || loss.then_level_id, stream: loss.level_id ? loss.stream : loss.then_stream, out: [], lost: [] });
    all.get(id).lost.push(loss);
  });
  return [...all.values()];
}
