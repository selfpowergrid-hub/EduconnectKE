// The general ledger of the made-up school: what the database does with entries, with closing a
// year and with locking the books. As in supabase/migrations 20260706120000 (the ledger),
// 20260707140000 (the final accounts) and 20261226130000 (closing a year).

import { dayOf, longDate } from '../../src/lib/format.js';

const refuse = (message, code = 'P0001') => { throw Object.assign(new Error(message), { code }); };
const cents = (amount) => Math.round((Number(amount) || 0) * 100) / 100;
const fullDay = (day) => longDate(day, new Date(0)); // always with its year
const CLOSINGS = ['year_close', 'year_close_reversal'];

export function createBooks(tables, access) {
  const linesOf = (from, to) => {
    const some = new Map(tables.gl_journals.filter((one) => (!from || one.entry_date >= from) && (!to || one.entry_date <= to)).map((one) => [one.id, one]));
    return tables.gl_journal_lines.filter((line) => some.has(line.journal_id)).map((line) => ({ ...line, entry: some.get(line.journal_id) }))
      .sort((a, b) => (a.entry.entry_date < b.entry.entry_date ? -1 : a.entry.entry_date > b.entry.entry_date ? 1 : 0));
  };
  const balanceOf = (accountId) => cents(tables.gl_journal_lines.reduce((sum, line) => (line.account_id === accountId ? sum + line.debit - line.credit : sum), 0));
  const lockedTo = () => tables.fiscal_locks[0]?.locked_through;

  const note = (action, entity, before, after, person) => tables.fee_audit_logs.push({
    id: crypto.randomUUID(), school_id: tables.school_registrations[0].id, actor_id: person?.id || null, action, entity, entity_id: (after || before).id || null, before, after: after && { ...after }, created_at: new Date().toISOString(),
  });

  // lines: [{ account_id, debit, credit, narration }]
  function post({ entry_date, source_type, source_id = null, memo, person, lines }) {
    if (!CLOSINGS.includes(source_type) && lockedTo() && entry_date <= lockedTo()) refuse(`The books are locked up to ${fullDay(lockedTo())}, and this is dated ${fullDay(entry_date)}`);
    const start = `JRN-${entry_date.slice(0, 4)}-`;
    const [id, school_id, created_at] = [crypto.randomUUID(), tables.school_registrations[0].id, new Date().toISOString()];
    const entry = { id, school_id, journal_no: start + String(tables.gl_journals.filter((one) => one.journal_no.startsWith(start)).length + 1).padStart(6, '0'), entry_date, source_type, source_id, memo, posted_by: person?.id || null, created_at };
    tables.gl_journals.push(entry);
    lines.forEach((line) => {
      const [debit, credit] = [cents(line.debit), cents(line.credit)];
      if (debit || credit) tables.gl_journal_lines.push({ id: crypto.randomUUID(), school_id, journal_id: id, account_id: line.account_id, debit, credit, narration: line.narration || null, created_at });
    });
    if (['manual', 'bank_transfer', ...CLOSINGS].includes(source_type)) note('insert', 'gl_journals', null, entry, person);
    return entry;
  }

  // One account, entry by entry. names: what the two amounts are called.
  const running = (accountId, args, names) => {
    const own = linesOf(null, args.p_to).filter((line) => line.account_id === accountId);
    const isBefore = (line) => !!args.p_from && line.entry.entry_date < args.p_from;
    const opening_balance = cents(own.filter(isBefore).reduce((sum, line) => sum + line.debit - line.credit, 0));
    let balance = opening_balance;
    const entries = own.filter((line) => !isBefore(line)).map((line, i) => {
      balance = cents(balance + line.debit - line.credit);
      return { seq: i + 1, entry_date: line.entry.entry_date, journal_no: line.entry.journal_no, source_type: line.entry.source_type, narration: line.narration || line.entry.memo, [names[0]]: line.debit, [names[1]]: line.credit, balance };
    });
    return { opening_balance, entries };
  };

  /* ---- Closing a year ---- */

  const closings = () => tables.gl_journals.filter((one) => one.source_type === 'year_close' && !tables.gl_journals.some((other) => other.source_id === one.id)).sort((a, b) => (a.entry_date < b.entry_date ? 1 : -1));
  const onlyAdmin = (person, what) => { if (!access.can(person, 'settings')) refuse(`Only an administrator can ${what}`); };
  const lock = (day, person) => {
    const before = tables.fiscal_locks.pop() || null;
    const after = day ? { school_id: tables.school_registrations[0].id, locked_through: day, set_by: person?.id || null, set_at: new Date().toISOString() } : null;
    if (after) tables.fiscal_locks.push(after);
    if (before || after) note(!before ? 'insert' : after ? 'update' : 'delete', 'fiscal_locks', before, after, person);
  };

  const functions = {
    get_gl_trial_balance: (args) => {
      const totals = new Map();
      linesOf(args.p_from, args.p_to).forEach((line) => {
        const own = totals.get(line.account_id) || { debits: 0, credits: 0 };
        totals.set(line.account_id, { debits: own.debits + line.debit, credits: own.credits + line.credit });
      });
      return tables.gl_accounts.filter((one) => totals.has(one.id)).map((one) => ({
        account_id: one.id, code: one.code, name: one.name, type: one.type, debits: cents(totals.get(one.id).debits), credits: cents(totals.get(one.id).credits),
      }));
    },
    get_gl_account_detail: (args) => running(args.p_account_id, args, ['debit', 'credit']),
    get_cashbook: (args) => running(tables.bank_accounts.find((one) => one.id === args.p_bank_account_id)?.gl_account_id, args, ['money_in', 'money_out']),

    post_gl_journal: ({ p_entry_date, p_memo, p_lines }, person) => {
      if (!access.can(person, 'finance.edit')) refuse('Not authorized to post journal entries');
      if (!(p_lines?.length > 1)) refuse('A journal needs at least two lines');
      p_lines.forEach((line) => {
        const account = tables.gl_accounts.find((one) => one.id === line.account_id) || refuse('Unknown ledger account on journal line');
        if (account.is_active === false) refuse('Cannot post to a deactivated account');
      });
      const [debits, credits] = ['debit', 'credit'].map((side) => cents(p_lines.reduce((sum, line) => sum + Number(line[side] || 0), 0)));
      if (!(debits > 0) || debits !== credits) refuse(`Journal does not balance: debits ${debits} vs credits ${credits}`);
      const entry = post({ entry_date: p_entry_date || dayOf(), source_type: 'manual', memo: p_memo, person, lines: p_lines });
      return { ok: true, journal_id: entry.id, journal_no: entry.journal_no };
    },
    set_fiscal_lock: ({ p_locked_through: day }, person) => {
      onlyAdmin(person, 'lock the books');
      if (day > dayOf()) refuse(`${fullDay(day)} is still to come`);
      const last = closings()[0]?.entry_date;
      if (last && (!day || day < last)) refuse(`The year ${last.slice(0, 4)} is closed, so the books stay locked up to its end. Open that year again first`);
      lock(day, person);
      return { ok: true, locked_through: day };
    },
    close_fiscal_year: ({ p_year }, person) => {
      onlyAdmin(person, 'close a year');
      const end = `${p_year}-12-31`;
      if (end >= dayOf()) refuse(`The year ${p_year} is not over yet`);
      const last = closings()[0]?.entry_date;
      if (last === end) refuse(`The year ${p_year} is closed already`);
      if (last > end) refuse(`The year ${last.slice(0, 4)} after it is closed already`);
      const rows = functions.get_gl_trial_balance({ p_to: end }).filter((one) => ['income', 'expense'].includes(one.type)).map((one) => ({ ...one, net: cents(one.debits - one.credits) })).filter((one) => one.net);
      const surplus = cents(-rows.reduce((sum, one) => sum + one.net, 0));
      const sides = (amount) => ({ debit: Math.max(-amount, 0), credit: Math.max(amount, 0) });
      post({ entry_date: end, source_type: 'year_close', memo: `Year-end close ${p_year}`, person, lines: [
        ...rows.map((one) => ({ account_id: one.account_id, ...sides(one.net), narration: `Close ${p_year} — ${one.name}` })),
        { account_id: tables.gl_accounts.find((one) => one.name === 'Accumulated Fund').id, ...sides(surplus), narration: surplus > 0 ? `Surplus for ${p_year} to Accumulated Fund` : `Deficit for ${p_year} from Accumulated Fund` },
      ] });
      lock(lockedTo() > end ? lockedTo() : end, person);
      return { ok: true, year: p_year, surplus, accounts_closed: rows.length };
    },
    reopen_fiscal_year: ({ p_year }, person) => {
      onlyAdmin(person, 'open a year again');
      const [last, before] = closings();
      const end = `${p_year}-12-31`;
      if (!last || last.entry_date < end) refuse(`The year ${p_year} is not closed`);
      if (last.entry_date > end) refuse(`The year ${last.entry_date.slice(0, 4)} after it is closed too. Open that one first`);
      const lines = tables.gl_journal_lines.filter((line) => line.journal_id === last.id).map((line) => ({ account_id: line.account_id, debit: line.credit, credit: line.debit, narration: `Reopen ${p_year} — ${line.narration || ''}` }));
      post({ entry_date: end, source_type: 'year_close_reversal', source_id: last.id, memo: `Reopen ${p_year} — reversal of ${last.journal_no}`, person, lines });
      lock(before?.entry_date, person);
      return { ok: true, year: p_year, locked_through: before?.entry_date || null };
    },
  };
  return { post, balanceOf, functions };
}
