// The kit of Sports in words: what is held, who has it, what was lost and what is done about it.
// What may be done is decided in the database (supabase/migrations/20270107100000_sports_kit.sql).

import { moreAbout } from './followUp';
import { kes, longDate } from './format';

// "Football", "3 x Football", "Rugby jersey, number 10".
export const kitInWords = ({ kit, quantity, number }) => `${quantity > 1 ? `${quantity} x ` : ''}${kit}${number ? `, number ${number}` : ''}`;
export const pieces = (rows) => rows.reduce((sum, one) => sum + one.quantity, 0);

// What happened to the stock of a kind of kit.
export const MOVES = {
  start: 'When the list was made', bought: 'Bought', donated: 'Given to the school', counted: 'The store was counted', thrown: 'Thrown away',
  lost: 'Lost', worn_out: 'Came back broken', found: 'Found again', replaced: 'A new one was brought',
};
// What a person can say about it. minus: they go; otherwise they come in, or the store is counted.
export const CHANGES = [
  { id: 'bought', name: 'More were bought', note: 'They come into the store', box: 'How many came' },
  { id: 'donated', name: 'Someone gave them', note: 'A sponsor, a parent or the ministry', box: 'How many came' },
  { id: 'thrown', name: 'Some were thrown away', note: 'Worn out or broken in the store', box: 'How many went' },
  { id: 'counted', name: 'I counted the store', note: 'The number is put right', box: 'How many are in the store' },
];
export const ENDS = [{ id: 'returned', label: 'Came back' }, { id: 'worn_out', label: 'Broken or worn out' }, { id: 'lost', label: 'Lost' }];

/* ---- What was lost ---- */

// The rest of the sentence after the name of the state (LOSSES in followUp.js).
export const moreAboutKit = (loss) => (loss.state === 'replaced' ? `A new one came on ${longDate(loss.day)}` : moreAbout({ ...loss, note: loss.reason }));

export const DECISIONS = {
  found: { name: 'It was found', note: 'It goes back in the store', done: 'is back in the store' },
  replaced: { name: 'They brought a new one', note: 'It comes into the store', done: 'is replaced' },
  to_charge: { name: 'The family pays for it', note: 'Finance puts it on the invoice', done: 'goes to Finance' },
  paid: { name: 'It is paid', note: 'The money came in another way', done: 'is paid' },
  excused: { name: 'Nobody pays', note: 'With the reason', done: 'is settled' },
};

// What this person can choose. canCharge: the school uses Finance in the app
export function decisionsFor(loss, { can }, canCharge) {
  const isOpen = ['open', 'to_charge', 'worn_out'].includes(loss.state);
  return [
    can('sports.edit') && loss.how === 'lost' && !loss.found_on && 'found',
    can('sports.edit') && isOpen && 'replaced',
    can('sports.edit') && isOpen && canCharge && loss.student_id && 'to_charge',
    can(canCharge ? 'finance.edit' : 'sports.setup') && isOpen && 'paid',
    can('sports.setup') && isOpen && 'excused',
  ].filter(Boolean);
}

// Whether they can take back what was decided. What is on an invoice is taken off by Finance.
export function mayUndo(loss, { can }, canCharge) {
  const needs = { to_charge: 'sports.edit', replaced: 'sports.edit', found: 'sports.edit', charge_back: 'sports.edit', excused: 'sports.setup', paid: canCharge ? 'finance.edit' : 'sports.setup' }[loss.state];
  return !!needs && can(needs);
}

// "KES 1,500 each, 2 lost": the amount to start with, or nothing when no price is known.
export const costOf = (loss) => (loss.price ? String(Math.round(loss.price * loss.quantity * 100) / 100) : '');
export const priceInWords = (loss) => (loss.price ? `A new one costs ${kes(loss.price)}.` : 'No price is kept for this kit.');
