// A pretend Supabase that lives in the browser tab.
//
// It answers the requests the app makes from the made-up school in school.js.
// Saves are kept in memory and vanish on reload. Requests to any other
// database are refused, so the print check can never touch real records.

import { ACCESS_LEVELS, createAccess, ROLE_LEVELS } from './access.js';
import { createAccounts } from './accounts.js';
import { createFigures } from './figures.js';
import { hasFunction, runFunction } from './functions.js';
import { createMoney } from './money.js';
import { createMoneyOut } from './moneyOut.js';

export const HOST = 'sample.supabase.co';

// How tables point at each other, for selects such as "*, suppliers(name)".
// [related table, column here, column there, 'many' when it returns a list]
const LINKS = {
  students: { streams: ['streams', 'stream_id', 'id'] },
  class_teachers: { staff: ['staff', 'staff_id', 'id'] },
  fee_invoice_items: { fee_invoices: ['fee_invoices', 'invoice_id', 'id'] },
  fee_payment_allocations: {
    fee_invoices: ['fee_invoices', 'invoice_id', 'id'],
    fee_invoice_items: ['fee_invoice_items', 'invoice_item_id', 'id'],
    fee_payments: ['fee_payments', 'payment_id', 'id'],
    fee_adjustments: ['fee_adjustments', 'adjustment_id', 'id'],
    fee_bursary_awards: ['fee_bursary_awards', 'bursary_id', 'id'],
  },
  fee_bursary_awards: { fee_sponsors: ['fee_sponsors', 'sponsor_id', 'id'] },
  fee_receipts: { fee_payments: ['fee_payments', 'payment_id', 'id'] },
  fee_payments: { fee_receipts: ['fee_receipts', 'id', 'payment_id', 'many'], students: ['students', 'student_id', 'id'] },
  supplier_invoices: { suppliers: ['suppliers', 'supplier_id', 'id'], supplier_payment_allocations: ['supplier_payment_allocations', 'id', 'invoice_id', 'many'] },
  supplier_payments: { suppliers: ['suppliers', 'supplier_id', 'id'], bank_accounts: ['bank_accounts', 'bank_account_id', 'id'], supplier_payment_allocations: ['supplier_payment_allocations', 'id', 'payment_id', 'many'] },
  supplier_payment_allocations: { supplier_invoices: ['supplier_invoices', 'invoice_id', 'id'] },
  supplier_invoice_items: { gl_accounts: ['gl_accounts', 'gl_account_id', 'id'] },
  purchase_orders: { suppliers: ['suppliers', 'supplier_id', 'id'] },
  expense_vouchers: { bank_accounts: ['bank_accounts', 'bank_account_id', 'id'], gl_accounts: ['gl_accounts', 'gl_account_id', 'id'] },
  statutory_payments: { bank_accounts: ['bank_accounts', 'bank_account_id', 'id'] },
};

// "a, b, c(d, e)" -> ['a', 'b', 'c(d, e)']. What stands in quotes is not split.
function splitTop(text) {
  const parts = [];
  let depth = 0;
  let quoted = false;
  let part = '';
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    if (quoted) { part += ch; continue; }
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { parts.push(part.trim()); part = ''; } else part += ch;
  }
  if (part.trim()) parts.push(part.trim());
  return parts;
}

const wait = (ms) => new Promise(done => setTimeout(done, ms));
// Any text to a number, always the same one for the same text.
const spread = (text) => [...text].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 1000003, 7);

const same = (a, b) => String(a) === String(b);
const compare = (a, b) => (typeof a === 'number' && !Number.isNaN(Number(b)) ? a - Number(b) : String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);

function matches(value, test) {
  if (test.startsWith('not.')) return !matches(value, test.slice(4));
  const dot = test.indexOf('.');
  const op = test.slice(0, dot);
  const want = test.slice(dot + 1).replace(/^"(.*)"$/, '$1');
  if (Array.isArray(value)) value = `{${value.join()}}`; // as in "app_roles is not {}"
  if (op === 'is') return want === 'null' ? value == null : same(value, want);
  if (op === 'in') return splitTop(want.slice(1, -1)).some(w => same(value, w.replace(/^"|"$/g, '')));
  if (value == null) return false;
  switch (op) {
    case 'eq': return same(value, want);
    case 'neq': return !same(value, want);
    case 'gt': return compare(value, want) > 0;
    case 'gte': return compare(value, want) >= 0;
    case 'lt': return compare(value, want) < 0;
    case 'lte': return compare(value, want) <= 0;
    case 'like':
    case 'ilike': return new RegExp(`^${want.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[%*]/g, '.*').replace(/_/g, '.')}$`, 'i').test(String(value));
    default: throw new Error(`The pretend database does not know the filter "${op}"`);
  }
}

// fail: tables and server functions that give an error (the list may change at any time).
// slow: tables that take 4 seconds. late: every answer takes up to 1.5 seconds, and
// they come back in a different order from the questions.
// missing: functions that this database does not have yet, as before a migration.
// max: the most rows for one request, as the real server has it.
// child: the one learner whose fees the parent portal can show.
export function createBackend(tables, users, { fail = [], slow = [], late = false, missing = [], max = 1000, child = null } = {}) {
  const log = { requests: 0, busy: 0, saves: [], problems: [], emails: [] };
  const accounts = createAccounts(users);
  Object.assign(tables, { access_levels: ACCESS_LEVELS, role_levels: ROLE_LEVELS });
  const access = createAccess(tables, accounts);
  const line = { cut: false }; // cut: nothing gets through
  const problem = (text) => { if (!log.problems.includes(text)) log.problems.push(text); };
  const table = (name) => {
    if (!tables[name]) { problem(`No sample table "${name}"`); tables[name] = []; }
    return tables[name];
  };

  const related = (name, row, link) => {
    const [target, here, there, many] = link;
    const rows = table(target).filter(r => r[there] != null && same(r[there], row[here]));
    return many ? rows : rows[0] || null;
  };

  function shape(name, row, select) {
    if (!select || select === '*') return { ...row };
    const out = {};
    splitTop(select).forEach(part => {
      if (part === '*') { Object.assign(out, row); return; }
      const nested = /^([\w]+)(?:!\w+)?\s*\((.*)\)$/s.exec(part);
      if (!nested) {
        if (!(part in row) && table(name).length && !table(name).some(r => part in r)) problem(`Column "${part}" is not in the sample "${name}" table`);
        out[part] = row[part] ?? null;
        return;
      }
      const link = LINKS[name]?.[nested[1]];
      if (!link) { problem(`No link from "${name}" to "${nested[1]}"`); out[nested[1]] = null; return; }
      const found = related(name, row, link);
      out[nested[1]] = Array.isArray(found) ? found.map(r => shape(link[0], r, nested[2])) : found && shape(link[0], found, nested[2]);
    });
    return out;
  }

  const RESERVED = ['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'];
  const find = (name, params) => table(name).filter(row => [...params].every(([key, test]) => {
    if (RESERVED.includes(key)) return true;
    // "(name.ilike.%a%,adm_no.eq.5)": one of them has to be true
    if (key === 'or') return splitTop(test.slice(1, -1)).some(part => matches(row[part.slice(0, part.indexOf('.'))], part.slice(part.indexOf('.') + 1)));
    if (!key.includes('.')) return matches(row[key], test);
    const [to, column] = key.split('.');
    const link = LINKS[name]?.[to];
    const found = link && related(name, row, link);
    return !!found && matches(found[column], test);
  }));

  function sort(rows, order) {
    if (!order) return rows;
    const keys = order.split(',').map(k => k.split('.'));
    return [...rows].sort((a, b) => {
      for (const [key, ...flags] of keys) {
        const down = flags.includes('desc');
        const nullsFirst = flags.includes('nullsfirst') || (down && !flags.includes('nullslast'));
        if (a[key] == null || b[key] == null) {
          if (a[key] == null && b[key] == null) continue;
          return (a[key] == null) === nullsFirst ? -1 : 1;
        }
        const c = compare(a[key], b[key]);
        if (c) return down ? -c : c;
      }
      return 0;
    });
  }

  // ---- reports the real database works out ----
  const lines = (args) => tables.gl_journals.flatMap(j => j.lines.map(l => ({ ...l, ...j, lines: undefined })))
    .filter(l => (!args.p_from || l.entry_date >= args.p_from) && (!args.p_to || l.entry_date <= args.p_to));
  const running = (accountId, args, names) => {
    const before = tables.gl_journals.filter(j => args.p_from && j.entry_date < args.p_from).flatMap(j => j.lines).filter(l => l.account_id === accountId);
    let balance = before.reduce((a, l) => a + l.debit - l.credit, 0);
    const opening_balance = balance;
    const entries = lines(args).filter(l => l.account_id === accountId).map((l, i) => {
      balance = Math.round((balance + l.debit - l.credit) * 100) / 100;
      return { seq: i + 1, entry_date: l.entry_date, journal_no: l.journal_no, source_type: l.source_type, narration: l.narration, [names[0]]: l.debit, [names[1]]: l.credit, balance };
    });
    return { opening_balance, entries };
  };
  const paidOn = (bill) => tables.supplier_payment_allocations.filter(a => a.invoice_id === bill.id).reduce((a, r) => a + r.amount, 0);
  const isOwed = (b) => ['posted', 'part_paid'].includes(b.status);

  const functions = {
    get_gl_trial_balance: (args) => {
      const totals = new Map();
      lines(args).forEach(l => {
        const t = totals.get(l.account_id) || { debits: 0, credits: 0 };
        t.debits += l.debit; t.credits += l.credit;
        totals.set(l.account_id, t);
      });
      return tables.gl_accounts.filter(a => totals.has(a.id)).map(a => ({
        account_id: a.id, code: a.code, name: a.name, type: a.type,
        debits: Math.round(totals.get(a.id).debits * 100) / 100, credits: Math.round(totals.get(a.id).credits * 100) / 100,
      }));
    },
    get_gl_account_detail: (args) => running(args.p_account_id, args, ['debit', 'credit']),
    get_cashbook: (args) => running(tables.bank_accounts.find(b => b.id === args.p_bank_account_id)?.gl_account_id, args, ['money_in', 'money_out']),
    get_fee_ledger_totals: () => {
      const sum = (rows) => rows.reduce((a, r) => a + Number(r.total ?? r.amount), 0);
      const active = (rows) => rows.filter(r => r.status === 'active');
      const billed = sum(tables.fee_invoices);
      const cash = sum(active(tables.fee_payments));
      const relief = sum(active(tables.fee_adjustments));
      const bursary = sum(active(tables.fee_bursary_awards));
      return [['AR', billed, cash + relief + bursary], ['FEE_INCOME', 0, billed], ['CASH', cash, 0], ['CONCESSION', relief, 0], ['BURSARY', bursary, 0]]
        .map(([account, debits, credits]) => ({ account, debits, credits }));
    },
    get_ap_summary: () => tables.suppliers.map(s => {
      const bills = tables.supplier_invoices.filter(b => b.supplier_id === s.id && !['draft', 'void'].includes(b.status));
      return {
        supplier_id: s.id, name: s.name, bills_total: bills.reduce((a, b) => a + b.total, 0), paid_total: bills.reduce((a, b) => a + paidOn(b), 0),
        outstanding: bills.reduce((a, b) => a + b.total - paidOn(b), 0), open_bills: bills.filter(isOwed).length,
      };
    }),
    get_ap_aging: ({ p_as_of }) => tables.suppliers.map(s => {
      const row = { supplier_id: s.id, name: s.name, current: null, d1_30: null, d31_60: null, d61_90: null, d90_plus: null, total: 0 };
      tables.supplier_invoices.filter(b => b.supplier_id === s.id && isOwed(b) && b.bill_date <= p_as_of).forEach(b => {
        const age = Math.round((new Date(p_as_of) - new Date(b.due_date)) / 86400000);
        const bucket = age <= 0 ? 'current' : age <= 30 ? 'd1_30' : age <= 60 ? 'd31_60' : age <= 90 ? 'd61_90' : 'd90_plus';
        row[bucket] = (row[bucket] || 0) + b.total - paidOn(b);
        row.total += b.total - paidOn(b);
      });
      return row;
    }).filter(r => r.total > 0),
    get_supplier_statement: (args) => {
      const all = [
        ...tables.supplier_invoices.filter(b => b.supplier_id === args.p_supplier_id && !['draft', 'void'].includes(b.status))
          .map(b => ({ entry_date: b.bill_date, doc_no: b.bill_no, kind: 'bill', description: b.memo || '', debit: b.total, credit: 0 })),
        ...tables.supplier_payments.filter(p => p.supplier_id === args.p_supplier_id && p.status === 'active')
          .map(p => ({ entry_date: p.paid_at, doc_no: p.voucher_no, kind: 'payment', description: p.memo || p.reference || '', debit: 0, credit: p.amount })),
      ].sort((a, b) => (a.entry_date < b.entry_date ? -1 : 1));
      let balance = 0;
      all.filter(e => args.p_from && e.entry_date < args.p_from).forEach(e => { balance += e.debit - e.credit; });
      const opening_balance = balance;
      return {
        opening_balance,
        entries: all.filter(e => (!args.p_from || e.entry_date >= args.p_from) && (!args.p_to || e.entry_date <= args.p_to))
          .map((e, i) => { balance += e.debit - e.credit; return { seq: i + 1, ...e, balance }; }),
      };
    },
    get_p9: ({ p_staff_id, p_year }) => {
      const months = tables.payroll_runs.filter(r => r.year === p_year && r.status !== 'draft').flatMap(r => tables.payslips.filter(p => p.run_id === r.id && p.staff_id === p_staff_id).map(p => ({
        month: r.month, basic: p.basic_salary, benefits: p.house_allowance + p.transport_allowance + p.other_allowances, gross: p.gross_pay, pension: p.nssf_employee, shif: p.shif,
        housing_levy: p.housing_levy_employee, taxable: p.taxable_pay, tax_charged: p.paye_before_relief, relief: p.personal_relief, paye: p.paye,
      })));
      const slip = tables.payslips.find(p => p.staff_id === p_staff_id);
      return { staff_name: months.length ? slip.staff_name : '', kra_pin: months.length ? slip.kra_pin : '', year: p_year, months };
    },
    get_statutory_summary: ({ p_year, p_month }) => {
      const run = tables.payroll_runs.find(r => r.year === p_year && r.month === p_month && r.status !== 'draft');
      const slips = run ? tables.payslips.filter(p => p.run_id === run.id) : [];
      const due = (...keys) => slips.reduce((a, p) => a + keys.reduce((x, k) => x + p[k], 0), 0);
      return [['paye', 'PAYE (KRA)', due('paye')], ['nssf', 'NSSF', due('nssf_employee', 'nssf_employer')], ['shif', 'SHIF (SHA)', due('shif')],
        ['housing_levy', 'Housing Levy (KRA)', due('housing_levy_employee', 'housing_levy_employer')]].map(([kind, label, amount]) => {
        const paid = tables.statutory_payments.filter(s => s.kind === kind && s.period_year === p_year && s.period_month === p_month && s.status === 'active').reduce((a, s) => a + s.amount, 0);
        return { kind, label, due: Math.round(amount * 100) / 100, paid, balance: Math.round((amount - paid) * 100) / 100 };
      });
    },
    ...createFigures(tables, access),
    ...access.functions,
    ...createMoney(tables, access),
    ...createMoneyOut(tables, access),
    resolve_school_by_code: ({ p }) => tables.school_registrations.find(s => s.school_code === p.toUpperCase())?.id,
    get_student_fee_summary: ({ p_student_id, p_year }) => (child?.id === p_student_id && child.fees.year === p_year ? child.fees : null),
  };

  const json = (body, status = 200, headers = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

  async function answer(request, url) {
    const path = url.pathname;

    if (path.startsWith('/functions/v1/')) {
      const name = path.split('/').pop();
      if (hasFunction(name)) return runFunction(name, request);
      problem(`Server function "${name}" was called; the sample school does not have it`);
      return json({ error: 'Not available in the sample school' }, 404);
    }

    const body = ['GET', 'HEAD'].includes(request.method) ? null : JSON.parse((await request.text()) || 'null');

    if (path.startsWith('/auth/v1/')) {
      const [says, status] = accounts.answer(request, url, body) || [];
      if (says !== undefined) return json(says, status);
    }

    if (path.startsWith('/rest/v1/rpc/')) {
      const name = path.split('/').pop();
      if (late) await wait(300 + spread(name + JSON.stringify(body)) % 1200);
      if (fail.includes(name)) return json({ message: `The sample answer for "${name}" is set to fail` }, 500);
      if (missing.includes(name)) return json({ code: 'PGRST202', message: `Could not find the function public.${name}` }, 404);
      if (!functions[name]) { problem(`No sample answer for "${name}"`); return json({ code: 'PGRST202', message: `No sample answer for ${name}` }, 404); }
      try {
        return json(functions[name](body || {}, accounts.who(request)) ?? null);
      } catch (err) {
        if (!['P0001', '42501'].includes(err.code)) throw err; // the function itself refuses
        return json({ code: err.code, message: err.message }, err.code === '42501' ? 403 : 400);
      }
    }

    if (!path.startsWith('/rest/v1/')) { problem(`Unknown address ${path}`); return json({ message: 'Unknown address' }, 404); }

    const name = path.split('/').pop();
    if (late) await wait(300 + spread(url.href) % 1200);
    if (slow.includes(name)) await wait(4000);
    if (fail.includes(name)) return json({ message: `The sample table "${name}" is set to fail` }, 500);
    const params = url.searchParams;
    const single = (request.headers.get('accept') || '').includes('vnd.pgrst.object');
    const prefer = request.headers.get('prefer') || '';
    let rows;
    let range = '';

    if (['GET', 'HEAD'].includes(request.method)) {
      rows = sort(find(name, params).filter(access.maySee(name, accounts.who(request))), params.get('order'));
      const count = rows.length;
      const from = Number(params.get('offset') || 0);
      rows = rows.slice(from, from + Math.min(max, Number(params.get('limit') || max)));
      range = `${rows.length ? `${from}-${from + rows.length - 1}` : '*'}/${prefer.includes('count=') ? count : '*'}`;
      if (request.method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-range': range } });
    } else {
      log.saves.push({ method: request.method, table: name, body });
      const word = name === 'marks' && [].concat(body).find(r => Number.isNaN(Number(r?.score ?? 0)));
      if (word) return json({ code: '22P02', message: `invalid input syntax for type numeric: "${word.score}"` }, 400);
      if (request.method === 'POST') {
        const conflict = prefer.includes('resolution=merge-duplicates') ? (params.get('on_conflict') || 'id').split(',') : null;
        rows = [].concat(body).map(row => {
          const old = conflict && table(name).find(r => conflict.every(k => r[k] != null && same(r[k], row[k])));
          if (old) return Object.assign(old, row, 'updated_at' in old ? { updated_at: new Date().toISOString() } : {});
          const added = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row };
          if (name === 'staff') access.staffAccess(added, { app_roles: [], app_role: 'teacher', ...row }, accounts.who(request));
          table(name).push(added);
          return added;
        });
      } else {
        rows = find(name, params);
        if (request.method === 'PATCH') {
          // Which rows someone may change, for the pages about people and sign-ins.
          if (['staff', 'school_registrations'].includes(name)) rows = rows.filter(access.mayChange(name, accounts.who(request)));
          try {
            rows.forEach(r => (name === 'staff' ? access.staffAccess(r, body, accounts.who(request)) : Object.assign(r, body)));
          } catch (err) {
            if (!err.code) throw err;
            return json({ code: err.code, message: err.message }, err.code === '42501' ? 403 : 400);
          }
        }
        else tables[name] = table(name).filter(r => !rows.includes(r));
      }
      if (!prefer.includes('return=representation')) return new Response(null, { status: request.method === 'POST' ? 201 : 204 });
    }

    const shaped = rows.map(r => shape(name, r, params.get('select')));
    if (!single) return json(shaped, 200, { 'content-range': range });
    if (shaped.length === 1) return json(shaped[0]);
    return json({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${shaped.length} rows`, hint: null }, 406);
  }

  const realFetch = window.fetch.bind(window);
  // Everything the page waits for counts as loading, not only the answer itself.
  // Before each request the sign-in library asks the browser for a lock, and on
  // a busy computer that alone can take a second.
  const loading = (promise) => { log.busy++; return promise.finally(() => { log.busy--; }); };
  const askForLock = navigator.locks.request.bind(navigator.locks);
  navigator.locks.request = (...args) => loading(askForLock(...args));

  window.fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.hostname !== HOST) {
      if (url.hostname.endsWith('.supabase.co')) throw new Error('Refused: the print check never talks to a real database.');
      if (url.hostname === 'api.resend.com') { log.emails.push(await request.json()); return json({ id: 'sample' }); }
      return realFetch(input, init);
    }
    if (line.cut) throw new TypeError('Failed to fetch');
    log.requests++;
    const response = await loading(answer(request, url).catch((err) => {
      problem(`${request.method} ${url.pathname}: ${err.message}`);
      return json({ message: err.message }, 500);
    }));
    for (const way of ['text', 'json']) {
      const read = response[way].bind(response);
      response[way] = () => loading(read());
    }
    return response;
  };

  return {
    log,
    accounts,
    line,
    signIn: (user) => localStorage.setItem('sb-sample-auth-token', JSON.stringify(accounts.sessionFor(accounts.byEmail(user.email)))),
  };
}
