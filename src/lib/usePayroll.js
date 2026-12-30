import { useState } from 'react';
import { sum } from '../modules/finance/amounts';
import { roleNames } from '../modules/roles';
import { get } from './saving';
import { supabase } from './supabase';
import { useLoad } from './useLoad';

export const RUN = { draft: { name: 'Draft', tone: 'neutral' }, approved: { name: 'Approved, not paid', tone: 'warn' }, paid: { name: 'Paid', tone: 'good' } };
export const FUNDS = { paye: 'PAYE', nssf: 'NSSF', shif: 'SHIF', housing_levy: 'Housing Levy' };

const PARTS = ['basic_salary', 'house_allowance', 'transport_allowance', 'other_allowances'];
export const allowancesOf = (row) => sum(PARTS.slice(1), (key) => Number(row[key]) || 0);
export const grossOf = (row) => sum(PARTS, (key) => Number(row[key]) || 0);

// Who is paid and how much, the payrolls of every month, and the tax and funds that were paid.
export function usePayroll(schoolId) {
  const [data, setData] = useState(null);
  const load = useLoad(schoolId, async () => {
    const of = (table, columns = '*') => get(supabase.from(table).select(columns).eq('school_id', schoolId));
    const [staff, profiles, runs, banks, paid] = await Promise.all([
      of('staff_cards', 'id, full_name, role, app_roles'), of('staff_payroll_profiles'), of('payroll_runs'), of('bank_accounts', 'id, name, kind, is_active'), of('statutory_payments'),
    ]);
    return { staff, profiles, runs, banks, paid };
  }, setData);
  if (!data) return { load, schoolId };

  const profiles = new Map(data.profiles.map((one) => [one.staff_id, one]));
  const banks = data.banks.filter((one) => one.is_active).sort((a, b) => a.name.localeCompare(b.name));
  return {
    load, schoolId, banks, profiles: data.profiles,
    staff: data.staff.map((one) => ({ ...one, work: one.role || roleNames(one.app_roles), pay: profiles.get(one.id) })).sort((a, b) => (a.full_name || '').localeCompare(b.full_name || '')),
    runs: [...data.runs].sort((a, b) => b.year - a.year || b.month - a.month),
    runOf: (year, month) => data.runs.find((one) => one.year === year && one.month === month),
    paid: data.paid.map((one) => ({ ...one, amount: Number(one.amount) })).sort((a, b) => (a.paid_at + a.created_at < b.paid_at + b.created_at ? 1 : -1)),
    bank: (id) => data.banks.find((one) => one.id === id),
    mainBank: (banks.find((one) => one.kind === 'bank') || banks[0])?.id || '',
    refresh: load.reload,
    // One payroll as it is in the database now.
    fresh: (year, month) => get(supabase.from('payroll_runs').select('*').eq('school_id', schoolId).eq('year', year).eq('month', month).maybeSingle()),
  };
}

// The years to choose from: from the first payroll until now.
export function yearsOf(book) {
  const now = new Date().getFullYear();
  const first = Math.min(now - 1, ...book.runs.map((one) => one.year));
  return Array.from({ length: Math.max(now, ...book.runs.map((one) => one.year)) - first + 1 }, (_, i) => first + i).reverse();
}
