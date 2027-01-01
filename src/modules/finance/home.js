import { supabase } from '../../lib/supabase';
import { answer } from '../../lib/useLoad';
import { NOT_YET } from '../../lib/useParts';
import { count, dayAfter, inWords, kes, longDate, nameOf, percent, shortKes } from '../../lib/format';

/* ---- What came in, and what is still owed ---- */

function feeNeeds({ term, invoices_used: used, term_invoices: invoices, owing_before: owing, owed_before: owed }) {
  return [
    ...(owing ? [{
      id: 'arrears', title: `${count(owing, 'learner owes', 'learners owe')} for an earlier term`, note: `${kes(owed)} in all`,
      // The list has one term or all of them, so before Term 3 it can only show them all.
      button: 'Review', page: 'fee-reports', open: { report: 'arrears', term: term === 2 ? 1 : 'all' },
    }] : []),
    ...(used && !invoices ? [{
      id: 'invoices', title: `Term ${term} has no invoices yet`, note: 'Its fees do not count as owed until they are made', button: 'Open', page: 'fee-invoices',
    }] : []),
  ];
}

const fees = {
  id: 'fees',
  needs: 'finance.see',
  tiles: [
    { id: 'today', label: 'Received today', page: 'fee-payments' },
    { id: 'term', label: 'Fees this term', page: 'fee-reports' },
  ],
  async ask({ schoolId, today }) {
    const figures = await answer(supabase.rpc('get_fee_position', { p_school_id: schoolId, p_today: today }));
    if (!figures) return { tiles: { today: NOT_YET, term: NOT_YET } };
    const { term, today_amount: amount, today_receipts: receipts } = figures;
    return {
      tiles: {
        today: { value: shortKes(amount), note: receipts ? `on ${count(receipts, 'receipt')}` : 'no payments yet' },
        term: figures.term_invoices
          ? { value: percent(figures.term_settled, figures.term_billed), note: `of Term ${term} fees received` }
          : { value: null, note: `Term ${term} has no invoices yet` },
      },
      needs: feeNeeds(figures),
    };
  },
};

const payments = {
  id: 'payments',
  needs: 'finance.see',
  async ask({ schoolId, weekAgo }) {
    const rows = await answer(supabase.from('fee_payments')
      .select('id, year, amount, created_at, learner_cards(first_name, last_name)')
      .eq('school_id', schoolId).eq('status', 'active').gte('created_at', weekAgo)
      .order('created_at', { ascending: false }).limit(6));
    return {
      needs: [],
      news: (rows || []).map((row) => ({
        id: row.id, at: row.created_at, title: `${kes(row.amount)} received for ${nameOf(row.learner_cards)}`,
        page: 'fee-payments', open: { receipt: row.id, year: row.year },
      })),
    };
  },
};

/* ---- What the school has to pay ---- */

const openBills = { page: 'suppliers', open: { show: 'bills' } };
const bills = {
  id: 'bills',
  needs: 'finance.see',
  tiles: [{ id: 'bills', label: 'Bills this week', ...openBills }],
  async ask({ schoolId, today }) {
    const rows = await answer(supabase.from('supplier_invoices')
      .select('id, due_date, total, supplier_payment_allocations(amount)')
      .eq('school_id', schoolId).in('status', ['posted', 'part_paid']).lte('due_date', dayAfter(today, 7))
      .order('due_date'));
    if (!rows) return { tiles: { bills: NOT_YET }, needs: [] };
    const left = (some) => some.reduce((sum, bill) => sum + Number(bill.total) - bill.supplier_payment_allocations.reduce((paid, part) => paid + Number(part.amount), 0), 0);
    const late = rows.filter((bill) => bill.due_date < today);
    const soon = rows.filter((bill) => bill.due_date >= today);
    const need = (id, some, what, when) => (some.length
      ? [{ id, title: `${count(some.length, 'supplier bill')} ${what}`, note: `${kes(left(some))} in all, ${when} ${longDate(some[0].due_date)}`, button: 'Open', ...openBills }]
      : []);
    return {
      tiles: { bills: rows.length ? { value: count(rows.length, 'bill'), note: `worth ${kes(left(rows))}` } : { value: 'None', note: 'due within a week' } },
      needs: [
        ...need('late', late, late.length === 1 ? 'is overdue' : 'are overdue', 'since'),
        ...need('soon', soon, soon.length === 1 ? 'falls due within a week' : 'fall due within a week', 'the first on'),
      ],
    };
  },
};

/* ---- Salaries, in a school that pays them here ---- */

const nameOfMonth = (month) => new Date(2000, month - 1, 1).toLocaleDateString('en-GB', { month: 'long' });
const payroll = {
  id: 'payroll',
  needs: 'finance.payroll',
  async ask({ schoolId, today }) {
    const runs = await answer(supabase.from('payroll_runs').select('year, month, status')
      .eq('school_id', schoolId).order('year', { ascending: false }).order('month', { ascending: false }).limit(3));
    if (!runs) return { needs: [] };
    const [year, month, day] = today.split('-').map(Number);
    const age = (run) => (year - run.year) * 12 + month - run.month; // in months
    const recent = runs.filter((run) => age(run) >= 0 && age(run) < 3);
    const need = (title, note) => ({ needs: [{ id: 'payroll', title, note, button: 'Open', page: 'payroll', open: { show: 'run' } }] });

    const unpaid = recent.filter((run) => run.status !== 'paid').at(-1); // the oldest one first
    if (unpaid?.status === 'draft') return need(`Payroll for ${nameOfMonth(unpaid.month)} is ready to check`, 'Approve it when the figures are right');
    if (unpaid) return need(`Payroll for ${nameOfMonth(unpaid.month)} is approved, but not paid`, 'Mark it as paid when the salaries have gone out');
    if (recent.length && age(recent[0]) > 0 && day >= 20) return need(`Payroll for ${nameOfMonth(month)} is not started yet`, `The last one was for ${nameOfMonth(recent[0].month)}`);
    return { needs: [] };
  },
};

/* ---- Lost books that the Library asks to be charged ---- */

const lostBooks = {
  id: 'lost-books',
  needs: 'finance.edit',
  with: 'library',
  async ask({ schoolId }) {
    const figures = await answer(supabase.rpc('get_library_charge_figures', { p_school_id: schoolId }));
    if (!figures) return { needs: [] };
    const { to_charge: waiting, amount, back } = figures;
    const open = { button: 'Open', page: 'fee-lost-books' };
    return {
      needs: [
        ...(waiting ? [{ id: 'charge', title: `${count(waiting, 'lost book')} to charge`, note: `${kes(amount)} in all. The Library asks for it`, ...open }] : []),
        ...(back ? [{ id: 'back', title: `${count(back, 'lost book was', 'lost books were')} found after ${back === 1 ? 'it was' : 'they were'} charged`, note: 'Take the charge off, so that the family does not pay for it', ...open }] : []),
      ],
    };
  },
};

/* ---- What Sports leaves to be charged ---- */

const sports = {
  id: 'sports-charges',
  needs: 'finance.edit',
  with: 'sports',
  async ask({ schoolId }) {
    const figures = await answer(supabase.rpc('get_sports_charge_figures', { p_school_id: schoolId }));
    if (!figures) return { needs: [] };
    const { to_charge: waiting, amount, back, fees: unpaid, term } = figures;
    const open = (show) => ({ button: 'Open', page: 'fee-sports', open: { show } });
    return {
      needs: [
        ...(unpaid ? [{ id: 'sport-fees', title: `Charge the sport fee to ${count(unpaid, 'athlete')}`, note: `Not on their invoice for Term ${term} yet`, ...open('fees') }] : []),
        ...(waiting ? [{ id: 'sport-kit', title: `${count(waiting, 'loss', 'losses')} of sports kit to charge`, note: `${kes(amount)} in all. Sports asks for it`, ...open('kit') }] : []),
        ...(back ? [{ id: 'sport-kit-back', title: `${count(back, 'loss', 'losses')} of sports kit found again after the charge`, note: 'Take the charge off, so that the family does not pay for it', ...open('kit') }] : []),
      ],
    };
  },
};

/* ---- What the store asks to be ordered ---- */

const requests = {
  id: 'store-requests',
  needs: 'finance.edit',
  with: 'stores',
  async ask({ schoolId }) {
    const figures = await answer(supabase.rpc('get_store_request_figures', { p_school_id: schoolId }));
    if (!figures?.waiting) return { needs: [] };
    const { waiting, items } = figures;
    return { needs: [{ id: 'store-requests', title: `The store asks for ${count(items.length, 'item')}`, note: `${inWords(items)}, on ${count(waiting, 'request')}`, button: 'Open', page: 'suppliers', open: { show: 'lpos' } }] };
  },
};

/* ---- What the store leaves to be charged, and food that came in place of fees ---- */

const goods = {
  id: 'store-goods',
  needs: 'finance.edit',
  with: 'stores',
  async ask({ schoolId }) {
    const figures = await answer(supabase.rpc('get_store_charge_figures', { p_school_id: schoolId }));
    if (!figures) return { needs: [] };
    const { to_charge: waiting, amount, back, goods: brought } = figures;
    const open = (show) => ({ button: 'Open', page: 'fee-stores', open: { show } });
    return {
      needs: [
        ...(waiting ? [{ id: 'store-charge', title: `${count(waiting, 'thing')} from the store to charge`, note: `${kes(amount)} in all. Stores asks for it`, ...open('charge') }] : []),
        ...(back ? [{ id: 'store-charge-back', title: `${count(back, 'thing')} came back to the store after the charge`, note: 'Take the charge off, so that the family does not pay for it', ...open('charge') }] : []),
        ...(brought ? [{ id: 'store-goods', title: `${count(brought, 'family', 'families')} brought goods instead of fees`, note: 'Say what it is worth, so that it counts', ...open('goods') }] : []),
      ],
    };
  },
};

/* ---- Bus fares ---- */

const busFares = {
  id: 'bus-fares',
  needs: 'finance.edit',
  with: 'transport',
  async ask({ schoolId }) {
    const figures = await answer(supabase.rpc('get_transport_fare_figures', { p_school_id: schoolId }));
    if (!figures) return { needs: [] };
    const { to_charge: waiting, amount, changed, term } = figures;
    return {
      needs: [
        ...(waiting ? [{ id: 'bus-fares', title: `Charge the bus fare to ${count(waiting, 'learner')}`, note: `${kes(amount)} in all, not on their invoice for Term ${term} yet`, button: 'Open', page: 'fee-bus' }] : []),
        ...(changed ? [{ id: 'bus-fares-changed', title: `${count(changed, 'learner')} ${changed === 1 ? 'rides' : 'ride'} another way than was charged`, note: 'Another stop, one way only, or no longer on the bus', button: 'Look', page: 'fee-bus', open: { show: 'changed' } }] : []),
      ],
    };
  },
};

export default [fees, payments, bills, payroll, lostBooks, sports, requests, goods, busFares];
