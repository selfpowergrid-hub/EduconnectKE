// Library books, lent for some days: until when someone has a book, whether it is late, and what
// happens at the desk. What may be done is decided in the database
// (supabase/migrations/20261230100000_library_lending.sql).
//
// A loan here is a line of get_library_desk(), get_library_lent() or library_reader_loans().

import { className, count, dayAfter, dayOf, longDate } from './format';
import { get } from './saving';
import { supabase } from './supabase';

/* ---- The day to bring it back ---- */

const daysBetween = (from, to) => Math.round((new Date(`${to}T00:00`) - new Date(`${from}T00:00`)) / 86400000);

// How many days it should have been back by now. 0: it is not late.
export const daysLate = (loan, today = dayOf()) => (loan.due_on && !loan.ended_on && loan.due_on < today ? daysBetween(loan.due_on, today) : 0);
export const lateInWords = (loan, today) => `${count(daysLate(loan, today), 'day')} late`;
// "5 days late", "due today" or "due 29 July". A book without a day: ''.
export function dueInWords(loan, today = dayOf()) {
  if (!loan.due_on) return '';
  return daysLate(loan, today) ? lateInWords(loan, today) : loan.due_on === today ? 'due today' : `due ${longDate(loan.due_on)}`;
}

export const isTextbook = (book) => book.kind === 'textbook' || book.kind === 'set_book';
// The day that is usual for this book: '' when it has none.
//   rules  { loan_days, staff_days } of the school      day  when it is lent
export function usualDue(book, reader, rules, day) {
  if (!reader || (!reader.is_staff && isTextbook(book))) return '';
  const days = reader.is_staff ? rules.staff_days : rules.loan_days;
  return days ? dayAfter(day, days) : '';
}

/* ---- Who has it ---- */

// "Class Teacher" for staff, "1023, Form 3 East" for a learner.
export const placeOfReader = (one) => (one.is_staff ? one.job || 'Staff' : [one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', '));
export const readerId = (one) => (one.is_staff ? one.staff_id : one.student_id);

/* ---- The desk ---- */

// Sends what happened at the desk, all in one go: { id, back, lent }. When a learner would have more
// books than the school allows, whoever may decide about that is asked first. null: they said no.
//   values  { p_day, p_back, p_student_id, p_staff_id, p_lend }
//   idFor   useSendId()
export async function sendDesk(values, { school, access, ask, idFor }) {
  const send = async (isOver) => {
    const all = { ...values, p_is_over: isOver };
    const id = idFor(all);
    return { id, ...await get(supabase.rpc('save_library_desk', { p_school_id: school.id, p_id: id, ...all })) };
  };
  try {
    return await send(false);
  } catch (error) {
    if (error.hint !== 'limit' || !access.can('library.setup')) throw error;
    return await ask({ title: 'More books than usual?', action: 'Lend anyway', body: `${error.message.split('. ')[0]}.` }) ? send(true) : null;
  }
}
