// What families pay for from the store, and food that they bring in place of fees. The sample school begins
// without any, so that the other papers stay as they are: a scene asks for it with addFamilies().

// '2 bags' or '80 kg', as store_amount() in the database.
const word = (n, unit) => (n === 1 || /^(kg|litre)$/.test(unit) ? `${n} ${unit}${unit === 'litre' && n !== 1 ? 's' : ''}` : `${n} ${unit}s`);
const amountInWords = ({ unit, pack, pack_size: size }, n) => {
  const packs = pack ? Math.floor(n / size) : 0;
  return [packs && word(packs, pack), (n - packs * (size || 0) || !packs) && word(n - packs * (size || 0), unit)].filter(Boolean).join(' and ');
};

const day = (n) => `2026-07-${n}`;
// A uniform that went out: the learner (the place in the list), the day, what the family pays, and how far it is.
const WORN = [
  { who: 0, on: 13, outcome: 'charged', lines: [[1, 1200]] },
  { who: 3, on: 14, outcome: 'to_charge', lines: [[2, 2400], [6, null]] },
  { who: 5, on: 14, outcome: 'sent_back', reason: 'The sponsor <pays> for it', lines: [[1, 1200]] },
  { who: 8, on: 15, outcome: 'to_charge', lines: [[1, 1100]] },
];
// What was brought: the learner, the day, and [item, came, rejected, why].
const BROUGHT = [
  { who: 2, on: 14, note_no: null, note: 'Two bags of the <new> harvest', lines: [[0, 180, 0, null], [1, 10, 2, 'Weevils']] },
  { who: 7, on: 15, lines: [[0, 90, 0, null]] },
  { who: 9, on: 13, reason: 'A gift of the family to the <school>', lines: [[2, 20, 0, null]] },
];

export function createFamilies(tables, access, { uuid, whoIs, money }) {
  const school_id = tables.school_registrations[0].id;
  const keeper = tables.staff.find((s) => s.auth_user_id)?.auth_user_id || null;
  const of = (list, id) => tables[list].find((one) => one.id === id);
  const refuse = (message, hint) => { throw Object.assign(new Error(message), { hint }); };
  const seeMoney = (person) => { if (!access.can(person, 'finance.see')) refuse('Not allowed to see Finance'); };
  const nameOf = (s) => [s.first_name, s.last_name].filter(Boolean).join(' ');
  const invoiceOf = (id) => tables.fee_invoices.find((one) => one.student_id === id && one.year === 2026 && one.term === 2 && one.status !== 'cancelled');
  const learner = (s) => ({ student_id: s.id, name: nameOf(s), adm_no: s.adm_no, level_id: s.level_id, stream: of('streams', s.stream_id)?.name || null });
  tables.store_charges = [];

  tables.addFamilies = () => {
    const sweater = { id: uuid('sti', 90), school_id, name: 'Sweater <green>, size 34', kind_id: tables.store_kinds[4].id, place_id: null, unit: 'piece', pack: null, pack_size: null, low_at: null, expires: false, note: null, family_price: 1200, is_active: true };
    tables.store_items.push(sweater);
    tables.store_moves.unshift({ id: uuid('stm', 900), school_id, item_id: sweater.id, day: '2026-07-01', kind: 'start', quantity: 40, cost: 32000, expires_on: null, created_by: keeper, created_at: '2026-07-01T08:00:00Z' });
    WORN.forEach(({ who, on, outcome, reason, lines }, n) => {
      const student = tables.students[who];
      const id = uuid('sto', 50 + n);
      const at = `${day(on)}T12:${10 + n}:00Z`;
      tables.store_issues.push({ id, school_id, siv_no: `SIV-2026-${String(50 + n).padStart(6, '0')}`, day: day(on), to_kind: 'learner', taker_id: null, level_id: null, stream_id: null, staff_id: null, student_id: student.id, bus_id: null, delivery_id: null, to_name: nameOf(student), taken_by: nameOf(student), what_for: 'School uniform', book_no: null, voided_at: null, void_reason: null, created_at: at, created_by: keeper });
      lines.forEach(([quantity, amount], i) => {
        const item = i ? tables.store_items[6] : sweater;
        const line = { id: uuid('stv', 500 + n * 10 + i), school_id, issue_id: id, place: i + 1, item_id: item.id, delivery_line_id: null, kit_id: null, unit: item.unit, pack: item.pack, pack_size: item.pack_size, quantity, cost: i ? quantity * 40 : quantity * 800 };
        tables.store_issue_lines.push(line);
        tables.store_moves.push({ id: uuid('stm', 910 + n * 10 + i), school_id, item_id: item.id, day: day(on), kind: 'issue', quantity: -quantity, cost: null, expires_on: null, issue_line_id: line.id, created_by: keeper, created_at: at });
        if (amount) tables.store_charges.push({ id: uuid('sch', n * 10 + i + 1), school_id, line_id: line.id, outcome, amount, reason: reason || null, asked_by: keeper, decided_on: day(on), decided_by: keeper, invoice_id: outcome === 'charged' ? invoiceOf(student.id)?.id || null : null });
      });
    });
    BROUGHT.forEach(({ who, on, note, reason, lines }, n) => {
      const id = uuid('std', 50 + n);
      const at = `${day(on)}T13:${10 + n}:00Z`;
      tables.store_deliveries.push({ id, school_id, grn_no: `GRN-2026-${String(50 + n).padStart(6, '0')}`, day: day(on), source: 'fees', supplier_id: null, order_id: null, bill_id: null, student_id: tables.students[who].id, payment_id: null, fee_reason: reason || null, fee_decided_on: reason ? day(on) : null, fee_decided_by: reason ? keeper : null, from_name: nameOf(tables.students[who]), note_no: null, inspected_by: ['Grace Achieng'], note: note || null, voided_at: null, void_reason: null, created_at: at, created_by: keeper });
      lines.forEach(([item, delivered, rejected, why], i) => {
        const kept = tables.store_items[item];
        const line = { id: uuid('stl', 500 + n * 10 + i), school_id, delivery_id: id, place: i + 1, item_id: kept.id, order_item_id: null, description: null, unit: kept.unit, pack: kept.pack, pack_size: kept.pack_size, delivered, rejected, reason: why, cost: null, expires_on: null };
        tables.store_delivery_lines.push(line);
        tables.store_moves.push({ id: uuid('stm', 960 + n * 10 + i), school_id, item_id: kept.id, day: day(on), kind: 'delivery', quantity: delivered - rejected, cost: null, expires_on: null, delivery_line_id: line.id, created_by: keeper, created_at: at });
      });
    });
  };
  Object.defineProperty(tables, 'addFamilies', { enumerable: false });

  const stateOf = (one) => (one.source !== 'fees' || one.voided_at ? null : one.payment_id ? 'counted' : one.fee_reason ? 'declined' : 'waiting');
  const feesOf = (one) => {
    if (one.source !== 'fees') return null;
    const payment = of('fee_payments', one.payment_id);
    return { state: stateOf(one), reason: one.fee_reason, day: one.fee_decided_on, amount: payment?.amount ?? null, receipt_no: tables.fee_receipts.find((r) => r.payment_id === payment?.id)?.receipt_no || null };
  };
  const chargeOf = (line) => {
    const charge = tables.store_charges.find((one) => one.line_id === line.id);
    return charge ? { state: charge.outcome, amount: charge.amount, reason: charge.reason, day: charge.decided_on, invoice_no: of('fee_invoices', charge.invoice_id)?.invoice_no || null } : null;
  };
  const keptOf = (one) => tables.store_delivery_lines.filter((line) => line.delivery_id === one.id && line.delivered > line.rejected).map((line) => ({ ...line, name: of('store_items', line.item_id)?.name || line.description, quantity: line.delivered - line.rejected }));
  const lastPaid = (item) => {
    const line = tables.store_delivery_lines.filter((one) => one.item_id === item && one.cost > 0 && of('store_deliveries', one.delivery_id).source === 'supplier' && !of('store_deliveries', one.delivery_id).voided_at).at(-1);
    return line ? Math.round((line.cost / (line.delivered - line.rejected)) * (line.pack_size || 1) * 100) / 100 : null;
  };
  const inWords = (one) => keptOf(one).map((line) => `${line.name}, ${amountInWords(line, line.quantity)}`).join('; ');

  return {
    feesOf, chargeOf,
    rpc: {
      get_store_brought: ({ p_student_id }, person) => {
        if (!access.can(person, 'stores.see')) refuse('Not allowed to see Stores');
        return tables.store_deliveries.filter((one) => one.student_id === p_student_id && stateOf(one)).map((one) => ({ ...feesOf(one), id: one.id, grn_no: one.grn_no, day: one.day, what: inWords(one) }));
      },
      get_store_charges: (_, person) => {
        seeMoney(person);
        return { year: 2026, term: 2, rows: tables.store_charges.filter((one) => ['to_charge', 'charged'].includes(one.outcome)).map((one) => {
          const line = of('store_issue_lines', one.line_id);
          const issue = of('store_issues', line.issue_id);
          const invoice = one.outcome === 'to_charge' && invoiceOf(issue.student_id);
          return { ...learner(of('students', issue.student_id)), id: one.line_id, state: one.outcome, title: `${of('store_items', line.item_id).name}, ${amountInWords(line, line.quantity)}`, siv_no: issue.siv_no, given_on: issue.day, amount: one.amount, note: one.reason, day: one.decided_on, asked_by: whoIs(one.asked_by), by: whoIs(one.decided_by), back_on: null, invoice_no: of('fee_invoices', one.invoice_id)?.invoice_no || null, invoice: invoice ? { id: invoice.id, invoice_no: invoice.invoice_no } : null };
        }).sort((a, b) => b.day.localeCompare(a.day)) };
      },
      get_store_charge_figures: (_, person) => {
        seeMoney(person);
        const waiting = tables.store_charges.filter((one) => one.outcome === 'to_charge');
        return { to_charge: waiting.length, amount: waiting.reduce((sum, one) => sum + one.amount, 0), back: 0, goods: tables.store_deliveries.filter((one) => stateOf(one) === 'waiting').length };
      },
      get_store_fee_goods: (_, person) => {
        seeMoney(person);
        return {
          year: 2026, term: 2, accounts: tables.gl_accounts.filter((one) => one.type === 'expense' && one.is_active !== false && !one.sys_key).map(({ id, code, name }) => ({ id, code, name })),
          rows: tables.store_deliveries.filter(stateOf).sort((a, b) => b.day.localeCompare(a.day)).map((one) => {
            const payment = of('fee_payments', one.payment_id);
            return {
              ...learner(of('students', one.student_id)), ...feesOf(one), id: one.id, grn_no: one.grn_no, day: one.day, note_no: one.note_no, note: one.note, by: whoIs(one.created_by), decided_on: one.fee_decided_on, decided_by: whoIs(one.fee_decided_by), payment_id: one.payment_id, payment_year: payment?.year || null, account: of('gl_accounts', payment?.goods_account_id)?.name || null, head: null,
              lines: keptOf(one).map(({ id, name, unit, pack, pack_size, quantity, cost, item_id }) => ({ id, name, unit, pack, pack_size, quantity, cost, last: lastPaid(item_id) })),
            };
          }),
        };
      },
      // As record_fee_payment(), but in goods.
      count_store_goods: ({ p_delivery_id, p_lines, p_account_id }, person) => {
        if (!access.can(person, 'finance.edit')) refuse('Not allowed to change Finance');
        const one = of('store_deliveries', p_delivery_id);
        if (stateOf(one) === 'counted') refuse('Something was decided about it in the meantime. Look at the list again', 'changed');
        p_lines.forEach(({ line_id, amount }) => { of('store_delivery_lines', line_id).cost = amount; });
        const got = money.record_fee_payment({ p_school_id: school_id, p_student_id: one.student_id, p_amount: p_lines.reduce((sum, line) => sum + line.amount, 0), p_year: 2026, p_term: 2, p_method: 'goods', p_reference: one.grn_no, p_paid_on: one.day }, person);
        Object.assign(of('fee_payments', got.payment_id), { narration: inWords(one), goods_account_id: p_account_id });
        Object.assign(one, { payment_id: got.payment_id, fee_reason: null, fee_decided_on: '2026-07-15', fee_decided_by: person.id });
        return { payment_id: got.payment_id, amount: got.amount, receipt_no: got.receipt_no };
      },
    },
  };
}
