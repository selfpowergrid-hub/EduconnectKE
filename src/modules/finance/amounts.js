import { kes, money } from '../../lib/format';

// Less than a cent is nothing: amounts that are divided over votes leave such rests.
export const isMore = (amount, than = 0) => amount - than > 0.005;

export const sum = (rows, of) => rows.reduce((total, row) => total + of(row), 0);

// What was due up to this term, and what of it is not there yet. Money counts for the oldest
// term first. billed: for each term. settled: paid, taken off and paid ahead.
export const dueBy = (term, billed, settled) => Math.max(0, sum(billed.slice(0, term), (amount) => amount) - settled);

// For a tile: how one learner stands. The parent portal says it in the same words.
export function feeTile({ year, term, owed, paid, balance, due }) {
  if (!isMore(owed) && !isMore(paid)) return { value: null, note: `No fees are set for ${year}` };
  if (isMore(-balance)) return { value: 'Cleared', note: `and ${kes(-balance)} paid ahead` };
  if (!isMore(balance)) return { value: 'Cleared', note: `${kes(owed)} for all of ${year}` };
  if (!isMore(due)) return { value: 'Up to date', note: `${kes(balance)} still to come for ${year}` };
  return { value: kes(due), note: isMore(balance, due) ? `owed up to Term ${term}, ${money(balance)} for all of ${year}` : `owed for ${year}` };
}
