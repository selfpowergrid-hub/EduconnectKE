// What the database does with money that goes out, for the made-up school: suppliers, petty
// cash, payroll, the accounts of the school and pocket money. As in supabase/migrations
// 20260706100000 (pocket money), 20260707000000 (banking), …100000 and …110000 (suppliers),
// …120000 and …130000 (payroll), 20270120100000 (several bills for one order) and 20261226120000 (money that was
// paid ahead, NSSF from February 2026, and adding an account).

import { dayOf } from '../../src/lib/format.js';

const refuse = (message, code = 'P0001') => { throw Object.assign(new Error(message), { code }); };
const cents = (amount) => Math.round(Number(amount) * 100) / 100;
const trim = (text) => String(text ?? '').trim() || null;
const add = (rows, key = 'amount') => cents(rows.reduce((sum, row) => sum + Number(row[key]), 0));
const by = (key) => (a, b) => (a[key] === b[key] ? (a.created_at < b.created_at ? -1 : 1) : a[key] < b[key] ? -1 : 1);
const PAYABLE = { paye: '2110', nssf: '2120', shif: '2130', housing_levy: '2140' };

export function createMoneyOut(tables, access, books) {
  const allow = (person, what) => { if (!access.can(person, 'finance.edit')) refuse(`Not authorized to ${what}`); };
  const reasonFor = (text) => trim(text) || refuse('A reason is required');
  const put = (name, row) => { const added = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row }; tables[name].push(added); return added; };
  const number = (prefix, name, column, day) => { const start = `${prefix}-${day.slice(0, 4)}-`; return start + String(tables[name].filter((row) => row[column]?.startsWith(start)).length + 1).padStart(6, '0'); };
  const account = (code) => tables.gl_accounts.find((one) => one.code === code).id;
  const ledgerOf = (bankId) => tables.bank_accounts.find((one) => one.id === bankId && one.is_active)?.gl_account_id || refuse('Unknown or inactive paying account');
  const post = (entry_date, source_type, memo, lines, person) => books.post({ entry_date, source_type, memo, person, lines: lines.map(([account_id, debit, credit]) => ({ account_id, debit, credit })) }).journal_no;
  const cancel = (row, status, reason, more) => Object.assign(row, { status, void_reason: reason, voided_at: new Date().toISOString(), ...more });

  /* ---- Suppliers ---- */

  const openOf = (bill) => cents(bill.total - add(tables.supplier_payment_allocations.filter((one) => one.invoice_id === bill.id)));
  const openBills = (supplierId) => tables.supplier_invoices.filter((one) => one.supplier_id === supplierId && ['posted', 'part_paid'].includes(one.status)).sort(by('bill_date'));
  const lookAgain = (bill) => { const open = openOf(bill); bill.status = open <= 0 ? 'paid' : open < bill.total ? 'part_paid' : 'posted'; };
  const give = (payment, bill, amount) => {
    put('supplier_payment_allocations', { school_id: payment.school_id, payment_id: payment.id, invoice_id: bill.id, amount: cents(amount) });
    lookAgain(bill);
  };
  const aheadOf = (payment) => cents(payment.amount - add(tables.supplier_payment_allocations.filter((one) => one.payment_id === payment.id)));
  const spendCredit = (supplierId) => tables.supplier_payments.filter((one) => one.supplier_id === supplierId && one.status === 'active').sort(by('paid_at')).forEach((payment) => {
    openBills(supplierId).forEach((bill) => { const gives = Math.min(aheadOf(payment), openOf(bill)); if (gives > 0) give(payment, bill, gives); });
  });
  const postBill = (bill) => {
    const lines = tables.supplier_invoice_items.filter((one) => one.invoice_id === bill.id);
    post(bill.bill_date, 'ap_bill', bill.memo || bill.bill_no, [...lines.map((one) => [one.gl_account_id, one.amount, 0]), [account('2000'), 0, bill.total]]);
    bill.status = 'posted';
    if (bill.purchase_order_id && bill.closes_order !== false) tables.purchase_orders.find((one) => one.id === bill.purchase_order_id).status = 'billed';
    spendCredit(bill.supplier_id);
  };
  const activeSupplier = (id) => { const one = tables.suppliers.find((row) => row.id === id); return one?.is_active ? one : refuse('Unknown or inactive supplier for this school'); };
  const readItems = (items, what) => { if (!items?.length) refuse(`${what} needs at least one line`); return items.map((one) => ({ description: trim(one.description) || refuse('A line needs a description'), quantity: Number(one.quantity ?? 1), unit_cost: Number(one.unit_cost ?? one.amount), amount: Number(one.amount), gl_account_id: one.gl_account_id || null, order_item_id: one.order_item_id || null, store_item_id: one.store_item_id || null, store_size: one.store_size || null, store_word: one.store_word || null })); };

  /* ---- Payroll ---- */

  const runOf = (id, status, message) => { const run = tables.payroll_runs.find((one) => one.id === id); return run?.status === status ? run : refuse(message); };
  const slipsOf = (run) => tables.payslips.filter((one) => one.run_id === run.id);
  const emptyRun = (run) => { const gone = new Set(slipsOf(run).map((one) => one.id)); tables.payslips = tables.payslips.filter((one) => !gone.has(one.id)); tables.payslip_lines = tables.payslip_lines.filter((one) => !gone.has(one.payslip_id)); };
  const lastDay = (year, month) => dayOf(new Date(year, month, 0));
  const slipFor = (run, pay) => {
    const { basic_salary, house_allowance, transport_allowance, other_allowances } = pay;
    const gross = cents(Number(basic_salary) + Number(house_allowance) + Number(transport_allowance) + Number(other_allowances));
    const nssf = cents(Math.min(gross, lastDay(run.year, run.month) >= '2026-02-01' ? 108000 : 72000) * 0.06);
    const shif = cents(Math.max(300, gross * 0.0275));
    const levy = cents(gross * 0.015);
    const taxable = cents(gross - nssf - shif - levy);
    const before = cents(Math.min(taxable, 24000) * 0.1 + Math.max(0, Math.min(taxable, 32333) - 24000) * 0.25 + Math.max(0, taxable - 32333) * 0.3);
    const relief = Math.min(2400, before);
    const paye = cents(before - relief);
    const slip = put('payslips', {
      school_id: run.school_id, run_id: run.id, staff_id: pay.staff_id, staff_name: tables.staff.find((one) => one.id === pay.staff_id).full_name, kra_pin: pay.kra_pin, basic_salary, house_allowance, transport_allowance, other_allowances,
      gross_pay: gross, nssf_employee: nssf, shif, housing_levy_employee: levy, taxable_pay: taxable, paye, net_pay: cents(gross - nssf - shif - levy - paye), nssf_employer: nssf, housing_levy_employer: levy, paye_before_relief: before, personal_relief: relief,
    });
    [['earning', 'Basic salary', basic_salary], ['earning', 'House allowance', house_allowance], ['earning', 'Transport allowance', transport_allowance], ['earning', 'Other allowances', other_allowances], ['deduction', 'NSSF', nssf], ['deduction', 'SHIF', shif],
      ['deduction', 'Housing Levy', levy], ['deduction', 'PAYE', paye], ['employer', 'NSSF (employer)', nssf], ['employer', 'Housing Levy (employer)', levy],
    ].forEach(([kind, label, amount], i) => { if (Number(amount)) put('payslip_lines', { school_id: run.school_id, payslip_id: slip.id, kind, label, amount: Number(amount), sort_order: i + 1 }); });
  };

  /* ---- Pocket money ---- */

  const pocketOf = (learnerId) => cents(tables.pocket_money_txns.filter((one) => one.student_id === learnerId && one.status === 'active').reduce((sum, one) => sum + (one.kind === 'deposit' ? one.amount : -one.amount), 0));

  return {
    create_supplier_bill: (args, person) => {
      allow(person, 'raise supplier bills');
      activeSupplier(args.p_supplier_id);
      const items = readItems(args.p_items, 'A bill');
      const order = args.p_purchase_order_id && tables.purchase_orders.find((one) => one.id === args.p_purchase_order_id);
      if (args.p_purchase_order_id && (order?.status !== 'open' || order.supplier_id !== args.p_supplier_id)) refuse('LPO not found, not open, or belongs to another supplier');
      const before = tables.supplier_invoices.filter((one) => order && one.purchase_order_id === order.id && one.status !== 'void');
      const last = before.find((one) => one.closes_order !== false);
      if (last) refuse(`${order.lpo_no} has its last bill already: ${last.bill_no}`);
      if (order && add(before, 'total') + add(items) > order.total + 0.005 && !trim(args.p_over_reason)) refuse(`With this bill, ${order.lpo_no} comes to more than was ordered. Say why`);
      const day = args.p_bill_date || dayOf();
      const bill = put('supplier_invoices', {
        school_id: args.p_school_id, supplier_id: args.p_supplier_id, bill_no: number('BILL', 'supplier_invoices', 'bill_no', day), supplier_ref: trim(args.p_supplier_ref), bill_date: day,
        due_date: args.p_due_date || day, status: 'draft', total: add(items), memo: trim(args.p_memo), purchase_order_id: args.p_purchase_order_id || null, void_reason: null, closes_order: args.p_closes_order ?? true, over_reason: trim(args.p_over_reason),
      });
      items.forEach((one) => put('supplier_invoice_items', { school_id: args.p_school_id, invoice_id: bill.id, ...one }));
      if (args.p_post) postBill(bill);
      return { ok: true, bill_id: bill.id, bill_no: bill.bill_no, total: bill.total, status: args.p_post ? 'posted' : 'draft' };
    },
    post_supplier_bill: (args, person) => {
      allow(person, 'post bills');
      const bill = tables.supplier_invoices.find((one) => one.id === args.p_bill_id);
      if (bill?.status !== 'draft') refuse('Bill not found or not a draft');
      postBill(bill);
      return { ok: true };
    },
    void_supplier_bill: (args, person) => {
      allow(person, 'void bills');
      const reason = reasonFor(args.p_reason);
      const bill = tables.supplier_invoices.find((one) => one.id === args.p_bill_id);
      if (!bill || bill.status === 'void') refuse('Bill not found (or already void)');
      if (['part_paid', 'paid'].includes(bill.status)) refuse(`${bill.bill_no} has payments — void them first`);
      if (bill.status === 'posted') post(dayOf(), 'ap_bill_void', `VOID ${bill.bill_no}`, [...tables.supplier_invoice_items.filter((one) => one.invoice_id === bill.id).map((one) => [one.gl_account_id, 0, one.amount]), [account('2000'), bill.total, 0]]);
      cancel(bill, 'void', reason);
      const order = tables.purchase_orders.find((one) => one.id === bill.purchase_order_id);
      if (order?.status === 'billed') order.status = 'open';
      return { ok: true };
    },
    record_supplier_payment: (args, person) => {
      allow(person, 'record supplier payments');
      if (!(args.p_amount > 0)) refuse('Payment amount must be greater than zero');
      const supplier = tables.suppliers.find((one) => one.id === args.p_supplier_id) || refuse('Unknown supplier for this school');
      const ledger = ledgerOf(args.p_bank_account_id);
      const day = args.p_paid_at || dayOf();
      const chosen = args.p_allocations?.map(({ invoice_id, amount }) => {
        const bill = openBills(supplier.id).find((one) => one.id === invoice_id) || refuse('A bill of this payment is not open');
        return amount > openOf(bill) + 0.005 ? refuse('A bill cannot get more than is open on it') : [bill, amount];
      });
      const payment = put('supplier_payments', {
        school_id: args.p_school_id, supplier_id: supplier.id, bank_account_id: args.p_bank_account_id, voucher_no: number('PV', 'supplier_payments', 'voucher_no', day), amount: cents(args.p_amount), paid_at: day, reference: trim(args.p_reference), memo: trim(args.p_memo), status: 'active', void_reason: null,
      });
      if (chosen) chosen.forEach(([bill, amount]) => give(payment, bill, amount)); else spendCredit(supplier.id);
      post(day, 'ap_payment', `Paid ${supplier.name}`, [[account('2000'), payment.amount, 0], [ledger, 0, payment.amount]]);
      return { ok: true, payment_id: payment.id, voucher_no: payment.voucher_no };
    },
    void_supplier_payment: (args, person) => {
      allow(person, 'void supplier payments');
      const reason = reasonFor(args.p_reason);
      const payment = tables.supplier_payments.find((one) => one.id === args.p_payment_id);
      if (payment?.status !== 'active') refuse('Payment not found (or already void)');
      const bills = tables.supplier_payment_allocations.filter((one) => one.payment_id === payment.id).map((one) => tables.supplier_invoices.find((bill) => bill.id === one.invoice_id));
      tables.supplier_payment_allocations = tables.supplier_payment_allocations.filter((one) => one.payment_id !== payment.id);
      bills.forEach(lookAgain);
      cancel(payment, 'voided', reason);
      post(dayOf(), 'ap_payment_void', `VOID ${payment.voucher_no}`, [[account('2000'), 0, payment.amount], [tables.bank_accounts.find((one) => one.id === payment.bank_account_id).gl_account_id, payment.amount, 0]]);
      spendCredit(payment.supplier_id);
      return { ok: true };
    },
    create_purchase_order: (args, person) => {
      allow(person, 'raise purchase orders');
      activeSupplier(args.p_supplier_id);
      const items = readItems(args.p_items, 'An LPO');
      const order = put('purchase_orders', { school_id: args.p_school_id, supplier_id: args.p_supplier_id, lpo_no: number('LPO', 'purchase_orders', 'lpo_no', args.p_order_date || dayOf()), order_date: args.p_order_date || dayOf(), status: 'open', memo: trim(args.p_memo), total: add(items), egp_no: trim(args.p_egp_no), cancel_reason: null });
      items.forEach((one) => put('purchase_order_items', { school_id: args.p_school_id, po_id: order.id, ...one }));
      return { ok: true, po_id: order.id, lpo_no: order.lpo_no };
    },
    close_purchase_order: (args, person) => {
      allow(person, 'change purchase orders');
      const bills = tables.supplier_invoices.filter((one) => one.purchase_order_id === args.p_po_id && one.status !== 'void').sort(by('bill_date'));
      if (!bills.length) refuse('This order has no bill yet. Cancel it when nothing comes');
      bills.forEach((one) => { one.closes_order = args.p_is_closed && one === bills.at(-1); });
      tables.purchase_orders.find((one) => one.id === args.p_po_id).status = args.p_is_closed && bills.at(-1).status !== 'draft' ? 'billed' : 'open';
      return { ok: true };
    },
    save_order_egp_no: (args, person) => { allow(person, 'change purchase orders'); tables.purchase_orders.find((one) => one.id === args.p_po_id).egp_no = trim(args.p_egp_no); return null; },
    cancel_purchase_order: (args, person) => {
      allow(person, 'cancel purchase orders');
      const order = tables.purchase_orders.find((one) => one.id === args.p_po_id);
      if (order?.status !== 'open') refuse('LPO not found or not open');
      Object.assign(order, { status: 'cancelled', cancel_reason: trim(args.p_reason) });
      return { ok: true };
    },
    record_expense_voucher: (args, person) => {
      allow(person, 'record expenses');
      if (!(args.p_amount > 0)) refuse('Amount must be greater than zero');
      const ledger = ledgerOf(args.p_bank_account_id);
      const day = args.p_expense_date || dayOf();
      const voucher = put('expense_vouchers', {
        school_id: args.p_school_id, bank_account_id: args.p_bank_account_id, gl_account_id: args.p_gl_account_id, voucher_no: number('PCV', 'expense_vouchers', 'voucher_no', day), payee: trim(args.p_payee) || refuse('Say who received the money'), description: trim(args.p_description),
        amount: cents(args.p_amount), expense_date: day, status: 'active', void_reason: null,
      });
      post(day, 'petty_expense', voucher.description, [[voucher.gl_account_id, voucher.amount, 0], [ledger, 0, voucher.amount]]);
      return { ok: true, voucher_id: voucher.id, voucher_no: voucher.voucher_no };
    },
    void_expense_voucher: (args, person) => {
      allow(person, 'void vouchers');
      const reason = reasonFor(args.p_reason);
      const voucher = tables.expense_vouchers.find((one) => one.id === args.p_voucher_id);
      if (voucher?.status !== 'active') refuse('Voucher not found (or already void)');
      cancel(voucher, 'voided', reason);
      post(dayOf(), 'petty_expense_void', `VOID ${voucher.voucher_no}`, [[voucher.gl_account_id, 0, voucher.amount], [tables.bank_accounts.find((one) => one.id === voucher.bank_account_id).gl_account_id, voucher.amount, 0]]);
      return { ok: true };
    },

    record_bank_transfer: (args, person) => {
      allow(person, 'record transfers');
      if (!(args.p_amount > 0)) refuse('Transfer amount must be greater than zero');
      if (args.p_from_id === args.p_to_id) refuse('Choose two different accounts');
      const [from, to] = [args.p_from_id, args.p_to_id].map((id) => tables.bank_accounts.find((one) => one.id === id) || refuse('Unknown account for this school'));
      if (!from.is_active || !to.is_active) refuse('Both accounts must be active');
      return { ok: true, journal_no: post(args.p_date || dayOf(), 'bank_transfer', trim(args.p_memo) || `${from.name} to ${to.name}`, [[to.gl_account_id, args.p_amount, 0], [from.gl_account_id, 0, args.p_amount]], person) };
    },
    save_bank_account: (args, person) => {
      if (!access.can(person, 'finance.edit')) refuse('Not authorized to change the accounts of this school', '42501');
      const name = trim(args.p_name) || refuse('The account needs a name');
      const others = tables.bank_accounts.filter((one) => one.id !== args.p_id);
      if (others.some((one) => one.name.toLowerCase() === name.toLowerCase())) refuse(`There is an account named ${name} already`);
      const isDefault = args.p_is_default || !others.some((one) => one.kind === args.p_kind && one.is_default);
      let row = tables.bank_accounts.find((one) => one.id === args.p_id);
      if (row && !args.p_is_active) {
        if (isDefault) refuse('Fees go to this account. Let them go to another one first');
        const left = books.balanceOf(row.gl_account_id);
        if (left) refuse(`There is still KES ${left} in this account. Move it to another one first`);
      }
      if (!row) {
        let code = 1011;
        while (tables.gl_accounts.some((one) => one.code === String(code))) code += 1;
        const ledger = put('gl_accounts', { school_id: args.p_school_id, code: String(code), name, type: 'asset', subtype: args.p_kind, is_system: false, is_active: true });
        row = put('bank_accounts', { id: args.p_id, school_id: args.p_school_id, kind: args.p_kind, gl_account_id: ledger.id });
      }
      if (isDefault) others.filter((one) => one.kind === args.p_kind).forEach((one) => { one.is_default = false; });
      return { ...Object.assign(row, { name, bank_name: trim(args.p_bank_name), branch: trim(args.p_branch), account_no: trim(args.p_account_no), is_default: isDefault, is_active: args.p_is_active }) };
    },

    generate_payroll_run: (args, person) => {
      allow(person, 'run payroll');
      let run = tables.payroll_runs.find((one) => one.year === args.p_year && one.month === args.p_month);
      if (run && run.status !== 'draft') refuse(`Payroll for ${args.p_month}/${args.p_year} is already ${run.status}`);
      if (run) emptyRun(run); else run = put('payroll_runs', { school_id: args.p_school_id, year: args.p_year, month: args.p_month, status: 'draft', approved_at: null, paid_at: null, bank_account_id: null });
      const pays = tables.staff_payroll_profiles.filter((one) => one.is_active && Number(one.basic_salary) + Number(one.house_allowance) + Number(one.transport_allowance) + Number(one.other_allowances) > 0);
      pays.forEach((pay) => slipFor(run, pay));
      return { ok: true, run_id: run.id, payslips: pays.length };
    },
    approve_payroll_run: (args, person) => {
      allow(person, 'approve payroll');
      const run = runOf(args.p_run_id, 'draft', 'Run not found or not a draft');
      const slips = slipsOf(run);
      if (!slips.length) refuse('Nothing to approve — generate the run first');
      const of = (...keys) => cents(keys.reduce((sum, key) => sum + add(slips, key), 0));
      Object.assign(run, { status: 'approved', approved_at: new Date().toISOString() });
      post(lastDay(run.year, run.month), 'payroll', `Payroll ${run.month}/${run.year}`, [[account('5000'), of('gross_pay'), 0], [account('5010'), of('nssf_employer', 'housing_levy_employer'), 0], [account('2100'), 0, of('net_pay')],
        [account('2110'), 0, of('paye')], [account('2120'), 0, of('nssf_employee', 'nssf_employer')], [account('2130'), 0, of('shif')], [account('2140'), 0, of('housing_levy_employee', 'housing_levy_employer')]]);
      return { ok: true };
    },
    delete_payroll_run: (args, person) => {
      allow(person, 'manage payroll');
      const run = runOf(args.p_run_id, 'draft', 'Run not found (approved runs cannot be deleted)');
      emptyRun(run);
      tables.payroll_runs = tables.payroll_runs.filter((one) => one !== run);
      return { ok: true };
    },
    pay_payroll_run: (args, person) => {
      allow(person, 'pay salaries');
      const ledger = ledgerOf(args.p_bank_account_id);
      const run = runOf(args.p_run_id, 'approved', 'Run not found or not approved');
      const net = add(slipsOf(run), 'net_pay');
      Object.assign(run, { status: 'paid', paid_at: new Date().toISOString(), bank_account_id: args.p_bank_account_id });
      post(dayOf(), 'payroll_payment', `Salaries ${run.month}/${run.year}`, [[account('2100'), net, 0], [ledger, 0, net]]);
      return { ok: true };
    },
    pay_statutory: (args, person) => {
      allow(person, 'record remittances');
      const ledger = ledgerOf(args.p_bank_account_id);
      const row = put('statutory_payments', { school_id: args.p_school_id, kind: args.p_kind, bank_account_id: args.p_bank_account_id, amount: cents(args.p_amount), period_year: args.p_period_year, period_month: args.p_period_month, paid_at: args.p_paid_at || dayOf(), reference: trim(args.p_reference), status: 'active', void_reason: null });
      post(row.paid_at, 'statutory', `${args.p_kind.toUpperCase()} ${args.p_period_month}/${args.p_period_year}`, [[account(PAYABLE[row.kind]), row.amount, 0], [ledger, 0, row.amount]]);
      return { ok: true, id: row.id };
    },
    void_statutory_payment: (args, person) => {
      allow(person, 'void remittances');
      const row = tables.statutory_payments.find((one) => one.id === args.p_id);
      if (row?.status !== 'active') refuse('Remittance not found (or already void)');
      cancel(row, 'voided', reasonFor(args.p_reason));
      post(dayOf(), 'statutory_void', `VOID ${row.kind.toUpperCase()}`, [[account(PAYABLE[row.kind]), 0, row.amount], [tables.bank_accounts.find((one) => one.id === row.bank_account_id).gl_account_id, row.amount, 0]]);
      return { ok: true };
    },

    record_pocket_txn: (args, person) => {
      allow(person, 'manage pocket money for this school');
      const [amount, has] = [cents(args.p_amount), pocketOf(args.p_student_id)];
      if (!(amount > 0)) refuse('Amount must be greater than zero');
      if (args.p_kind === 'withdrawal' && amount > has) refuse(`Insufficient pocket money: balance is KES ${has}, withdrawal of KES ${amount} refused`);
      const row = put('pocket_money_txns', { school_id: args.p_school_id, student_id: args.p_student_id, kind: args.p_kind, amount, method: args.p_method, reference: trim(args.p_reference), party: trim(args.p_party), notes: trim(args.p_notes), txn_at: new Date().toISOString(), status: 'active', void_reason: null });
      return { ok: true, txn_id: row.id, balance: pocketOf(row.student_id) };
    },
    void_pocket_txn: (args, person) => {
      allow(person, 'manage pocket money for this school');
      if ((trim(args.p_reason) || '').length < 3) refuse('A void reason is required');
      const row = tables.pocket_money_txns.find((one) => one.id === args.p_txn_id) || refuse('Transaction not found');
      if (row.status === 'voided') refuse('Transaction is already voided');
      const left = cents(pocketOf(row.student_id) - (row.kind === 'deposit' ? row.amount : -row.amount));
      if (left < 0) refuse(`Cannot void: the money has already been withdrawn (balance would go to KES ${left})`);
      cancel(row, 'voided', trim(args.p_reason));
      return { ok: true };
    },
  };
}
