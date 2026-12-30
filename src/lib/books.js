import { useState } from 'react';
import { sum } from '../modules/finance/amounts';
import { dayOf, money } from './format';
import { get } from './saving';
import { supabase } from './supabase';
import { useLoad } from './useLoad';

// The general ledger: every fee, bill, salary and voucher is an entry in it, and the final
// accounts are made from it.

export const TYPES = { asset: 'Assets', liability: 'Liabilities', equity: 'Equity', income: 'Income', expense: 'Expenses' };

/* ---- Without the entries that close a year ---- */

// Closing a year puts all its income and spending at nothing, on 31 December. In a statement of
// what the school earned and spent, that entry must not count: a closed year would be empty.

export const closingsQuery = (schoolId) => supabase.from('gl_journals')
  .select('id, entry_date, source_type, source_id, posted_by, created_at, gl_journal_lines(account_id, debit, credit)')
  .eq('school_id', schoolId).in('source_type', ['year_close', 'year_close_reversal']);

const isWithin = (from, to) => (one) => (!from || one.entry_date >= from) && (!to || one.entry_date <= to);

// rows: from get_gl_trial_balance() for the same days.
export function withoutClosings(rows, closings, from, to) {
  const lines = closings.filter(isWithin(from, to)).flatMap((one) => one.gl_journal_lines);
  if (!lines.length) return rows;
  return rows.map((row) => {
    const own = lines.filter((line) => line.account_id === row.account_id);
    const [debits, credits] = [['debits', 'debit'], ['credits', 'credit']].map(([all, one]) => Math.round((Number(row[all]) - sum(own, (line) => Number(line[one]))) * 100) / 100);
    return { ...row, debits, credits };
  }).filter((row) => row.debits !== 0 || row.credits !== 0);
}

// What stands on each account by the entries of these days. No from: since the beginning.
export const totalsQuery = (schoolId, from, to) => supabase.rpc('get_gl_trial_balance', { p_school_id: schoolId, p_from: from || null, p_to: to || null });
export async function movedBetween(schoolId, from, to) {
  const [rows, closings] = await Promise.all([get(totalsQuery(schoolId, from, to)), get(closingsQuery(schoolId))]);
  return withoutClosings(rows || [], closings || [], from, to);
}

// More than 0: on the debit side.
export const netOf = (row) => Math.round((Number(row.debits) - Number(row.credits)) * 100) / 100;

// The same in words: "1,500 debit".
export const sideOf = (balance) => (Math.abs(balance) < 0.005 ? '0' : `${money(Math.abs(balance))} ${balance > 0 ? 'debit' : 'credit'}`);
// What was earned and spent, and what is left of it.
export function resultOf(rows) {
  const [income, expense] = ['income', 'expense'].map((type) => rows.filter((row) => row.type === type && netOf(row) !== 0));
  const [earned, spent] = [-sum(income, netOf), sum(expense, netOf)];
  return { income, expense, earned, spent, left: earned - spent };
}

/* ---- The page Final accounts ---- */

// What was put in the books by hand; day: only of that day.
export function entriesByHand(schoolId, day) {
  const query = supabase.from('gl_journals').select('id, journal_no, entry_date, memo, posted_by, created_at, gl_journal_lines(id, account_id, debit, credit, narration)').eq('school_id', schoolId).eq('source_type', 'manual');
  return get(day ? query.eq('entry_date', day) : query);
}

export function useBooks(schoolId) {
  const [data, setData] = useState(null);
  const load = useLoad(schoolId, async () => {
    const of = (table, columns) => supabase.from(table).select(columns).eq('school_id', schoolId);
    const [accounts, lock, closings, first, staff] = await Promise.all([
      get(of('gl_accounts', 'id, code, name, type, is_active').order('code')),
      get(of('fiscal_locks', 'locked_through, set_at').maybeSingle()),
      get(closingsQuery(schoolId)),
      get(of('gl_journals', 'entry_date').order('entry_date').limit(1)),
      get(of('staff_cards', 'id, auth_user_id, full_name').not('auth_user_id', 'is', null)),
    ]);
    return { accounts, lock, closings, first: first[0]?.entry_date, staff };
  }, setData);
  if (!data) return { load, schoolId };
  const thisYear = Number(dayOf().slice(0, 4));
  const firstYear = Math.min(thisYear, Number((data.first || dayOf()).slice(0, 4)));
  const back = new Set(data.closings.filter((one) => one.source_type === 'year_close_reversal').map((one) => one.source_id));
  const accounts = new Map(data.accounts.map((one) => [one.id, one]));
  return {
    load, schoolId, thisYear, accounts: data.accounts, closings: data.closings, lockedTo: data.lock?.locked_through || null,
    account: (id) => accounts.get(id),
    years: Array.from({ length: thisYear - firstYear + 1 }, (_, i) => thisYear - i), // the latest first
    closed: data.closings.filter((one) => one.source_type === 'year_close' && !back.has(one.id)).sort((a, b) => (a.entry_date < b.entry_date ? 1 : -1)), // those that count
    nameOfUser: (id) => data.staff.find((one) => one.auth_user_id === id)?.full_name || 'the account of the school',
    refresh: load.reload,
  };
}
