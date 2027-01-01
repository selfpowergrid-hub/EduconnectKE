// The store of the made-up school, and what the database works out from it: as in
// supabase/migrations/20270119100000_stores_stock.sql, 20270120100000_stores_deliveries.sql,
// 20270121100000_stores_issues.sql and 20270122100000_stores_requests.sql. Only the functions that read are here.
// Changing something is tried on a real database.

import { uuid } from './school.js';

const refuse = (message, code = '42501') => { throw Object.assign(new Error(message), { code }); };
const round = (n, places = 2) => Math.round(n * 10 ** places) / 10 ** places;
const byName = (a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1);
const TODAY = '2026-07-15';
const COUNTED = '2026-07-06';

const KINDS = ['Food', 'Stationery', 'Cleaning', 'Laboratory', 'Boarding'];
const PLACES = ['Food store', 'General store', 'Laboratory'];
const ITEMS = [
  // name, kind, place, unit, pack, in one, order at, how much there is, what it cost, expires (true: a day not known)
  ['Maize', 0, 0, 'kg', 'bag', 90, 270, 1110, 49333.33, null],
  ['Beans', 0, 0, 'kg', 'bag', 90, 180, 135, 18000, null],
  ['Cooking oil', 0, 0, 'litre', 'jerrycan', 20, 40, 60, 16500, '2026-08-02'],
  ['Wheat flour', 0, 0, 'packet', 'bale', 12, 24, 0, null, true],
  ['Salt', 0, 0, 'kg', null, null, 5, 12.5, 500, null],
  ['Tea leaves', 0, 0, 'kg', null, null, null, 4, null, '2027-01-31'],
  ['Exercise books, 96 pages', 1, 1, 'piece', 'carton', 120, 240, 860, 34400, null],
  ['Chalk, white', 1, 1, 'box', null, null, 10, 8, 960, null],
  ['Bar soap <long>', 2, 1, 'piece', 'carton', 10, 20, 64, 9600, null],
  ['Bleach', 2, 1, 'litre', null, null, null, null, null, null],
  ['Ethanol', 3, 2, 'litre', null, null, 2, 5, 3250, '2026-07-10'],
  ['Mattresses', 4, null, 'piece', null, null, null, null, null, null],
];

// What came in: the order it is on (its place in the list), the day, and [item, order line, delivered,
// rejected, why, cost, expires].
const CAME = [
  { order: 0, day: '2026-07-13', note_no: 'DN 0418', by: ['Grace Achieng', 'John Mwangi', 'Mary Wambui'], lines: [[0, 0, 540, 90, 'Wet and mouldy', 21500, null], [2, 1, 40, 0, null, 10400, '2026-12-31']] },
  { from: 'Green Fields Millers <Ltd>', source: 'given', day: '2026-07-14', by: ['Grace Achieng'], note: 'From a parent', lines: [[1, null, 45, 0, null, null, null], [null, null, 12, 2, 'Broken legs', null, null, 'Chairs for the dining hall']] },
  { order: 0, day: '2026-07-14', note_no: 'DN 0419', by: [], is_void: 'Typed twice', lines: [[0, 0, 90, 0, null, 4300, null]] },
];

// What went out: to whom, the day, and [item, how much, what it cost].
const WENT = [
  { to: 'Kitchen', day: '2026-07-13', taken_by: 'Rose <Cook> Atieno', what_for: 'Lunch and supper', book_no: '41', lines: [[0, 90, 4000], [1, 20, 2666.67], [4, 0.5, 20]] },
  { level: 'f3', day: '2026-07-14', taken_by: 'Peter Class Teacher', what_for: 'New books for the term', lines: [[6, 120, 4800]] },
  { to: 'Laboratory', day: '2026-07-14', taken_by: null, what_for: null, is_void: 'Not taken after all', lines: [[10, 1, null]] },
  { to_kind: 'sports', day: '2026-07-14', taken_by: 'The coach', what_for: 'Washing the kit', lines: [[8, 6, 900]] },
  { back: 0, day: '2026-07-15', taken_by: 'Driver of the supplier', what_for: 'Weevils in it', lines: [[0, 90, 4300]] },
  { to: 'Kitchen', day: '2026-07-15', taken_by: 'Rose <Cook> Atieno', what_for: 'Tea', lines: [[5, 1, null]] },
];

// What is used of an item in a day, and until when it lasts: [item, a day, days, the last day]. The database works
// it out from what went out.
const USED = [[0, 42.5, 31, '2026-09-06'], [1, 20, 7, '2026-07-22'], [2, 1.75, 57, '2026-10-02'], [4, 0.45, 26, '2026-09-01'], [6, 30, 24, '2026-08-30'], [7, 0.25, 32, '2026-09-07'], [8, 0.08, 725, null]];

// What was asked for: the day, and [item, how much, what was left, the line of the first order].
const ASKED = [
  { day: '2026-07-04', note: 'For August, before visiting day', lines: [[0, 900, 380, 0], [2, 80, 12, 1], [1, 270, 155, null]] },
  { day: '2026-07-15', note: null, lines: [[3, 120, 0, null], [7, 20, 8, null], [11, 6, null, null]] },
  { day: '2026-07-14', is_void: 'Typed twice', lines: [[3, 120, 0, null]] },
  { day: '2026-07-01', note: 'For the <laboratory>', closed: 'Borrowed from the school next door', lines: [[10, 5, 2, null]] },
];

export function createStores(tables, access, { hasDeliveries = true, hasIssues = true, hasRequests = hasDeliveries } = {}) {
  const school_id = tables.school_registrations[0].id;
  const keeper = tables.staff.find((s) => s.auth_user_id)?.auth_user_id || null;
  const base = (list, i) => uuid(list, i + 1);
  tables.store_kinds = KINDS.map((name, i) => ({ id: base('stk', i), school_id, name }));
  tables.store_places = PLACES.map((name, i) => ({ id: base('stp', i), school_id, name }));
  tables.store_items = ITEMS.map(([name, kind, place, unit, pack, pack_size, low_at, , , expires], i) => ({
    id: base('sti', i), school_id, name, kind_id: tables.store_kinds[kind].id, place_id: tables.store_places[place]?.id || null, unit, pack, pack_size, low_at, expires: !!expires, note: name === 'Mattresses' ? 'In dormitory 2 for now' : null, is_active: true,
  }));
  tables.store_moves = ITEMS.flatMap(([, , , , , , , quantity, cost, expires], i) => (quantity === null ? [] : [{
    id: base('stm', i), school_id, item_id: tables.store_items[i].id, day: COUNTED, kind: 'start', quantity, cost, expires_on: typeof expires === 'string' ? expires : null, created_by: keeper, created_at: `${COUNTED}T08:00:00Z`,
  }]));

  Object.assign(tables, { store_deliveries: [], store_delivery_lines: [], store_settings: [{ id: base('stt', 0), school_id, chair: 'Grace Achieng', members: ['John Mwangi', 'Mary Wambui'], needs_goods: false }] });
  if (hasDeliveries) {
    const orderLines = (n) => tables.purchase_order_items.filter((one) => one.po_id === tables.purchase_orders[n].id);
    orderLines(0).forEach((line, i) => Object.assign(line, [{ store_item_id: tables.store_items[0].id, store_size: 90, store_word: 'bag' }, { store_item_id: tables.store_items[2].id, store_size: 20, store_word: 'jerrycan' }][i]));
    CAME.forEach(({ order, day, note_no, by, from, source, note, is_void, lines }, n) => {
      const id = base('std', n);
      const at = `${day}T09:${10 + n}:00Z`;
      tables.store_deliveries.push({
        id, school_id, grn_no: `GRN-2026-${String(n + 1).padStart(6, '0')}`, day, source: source || 'supplier', supplier_id: order === undefined ? null : tables.purchase_orders[order].supplier_id, order_id: order === undefined ? null : tables.purchase_orders[order].id, bill_id: null,
        from_name: from || null, note_no: note_no || null, inspected_by: by, note: note || null, voided_at: is_void ? at : null, void_reason: is_void || null, created_at: at, created_by: keeper,
      });
      lines.forEach(([item, line, delivered, rejected, reason, cost, expires_on, description], i) => {
        const kept = tables.store_items[item];
        const row = { id: base('stl', tables.store_delivery_lines.length), school_id, delivery_id: id, place: i + 1, item_id: kept?.id || null, order_item_id: line === null ? null : orderLines(order)[line].id, description: description || null, unit: kept?.unit || null, pack: kept?.pack || null, pack_size: kept?.pack_size || null, delivered, rejected, reason, cost, expires_on };
        tables.store_delivery_lines.push(row);
        if (kept && !is_void) tables.store_moves.push({ id: base('stm', 100 + tables.store_delivery_lines.length), school_id, item_id: kept.id, day, kind: 'delivery', quantity: delivered - rejected, cost, expires_on, delivery_line_id: row.id, created_by: keeper, created_at: at });
      });
    });
  }

  Object.assign(tables, { store_takers: (hasIssues ? ['Kitchen', 'Laboratory'] : []).map((name, i) => ({ id: base('stq', i), school_id, name })), store_issues: [], store_issue_lines: [] });
  if (hasIssues) {
    WENT.forEach(({ to, level, to_kind, back, day, taken_by, what_for, book_no, is_void, lines }, n) => {
      const id = base('sto', n);
      const at = `${day}T10:${10 + n}:00Z`;
      const delivery = tables.store_deliveries[back];
      tables.store_issues.push({
        id, school_id, siv_no: `SIV-2026-${String(n + 1).padStart(6, '0')}`, day, to_kind: to_kind || (to ? 'place' : level ? 'class' : 'supplier'), taker_id: tables.store_takers.find((one) => one.name === to)?.id || null, level_id: level || null, stream_id: null, staff_id: null, student_id: null, bus_id: null, delivery_id: delivery?.id || null, to_name: null,
        taken_by, what_for, book_no: book_no || null, voided_at: is_void ? at : null, void_reason: is_void || null, created_at: at, created_by: keeper,
      });
      lines.forEach(([item, quantity, cost], i) => {
        const { id: item_id, unit, pack, pack_size } = tables.store_items[item];
        const row = { id: base('stv', tables.store_issue_lines.length), school_id, issue_id: id, place: i + 1, item_id, delivery_line_id: delivery ? tables.store_delivery_lines.find((one) => one.delivery_id === delivery.id && one.item_id === item_id).id : null, kit_id: null, unit, pack, pack_size, quantity, cost };
        tables.store_issue_lines.push(row);
        if (!is_void) tables.store_moves.push({ id: base('stm', 200 + tables.store_issue_lines.length), school_id, item_id, day, kind: 'issue', quantity: -quantity, cost: null, expires_on: null, issue_line_id: row.id, created_by: keeper, created_at: at });
      });
    });
    tables.store_moves.sort((a, b) => (a.day === b.day ? (a.quantity < 0) - (b.quantity < 0) : a.day < b.day ? -1 : 1));
  }

  Object.assign(tables, { store_requests: [], store_request_lines: [] });
  if (hasRequests) {
    ASKED.forEach(({ day, note, is_void, closed, lines }, n) => {
      const id = base('str', n);
      const at = `${day}T07:${10 + n}:00Z`;
      tables.store_requests.push({ id, school_id, req_no: `REQ-2026-${String(n + 1).padStart(6, '0')}`, day, note: note || null, voided_at: is_void ? at : null, void_reason: is_void || null, closed_at: closed ? `${day}T09:00:00Z` : null, close_reason: closed || null, closed_by: closed ? keeper : null, created_at: at, created_by: keeper });
      lines.forEach(([item, quantity, left_then, line], i) => {
        const { id: item_id, unit, pack, pack_size } = tables.store_items[item];
        const row = { id: base('stw', tables.store_request_lines.length), school_id, request_id: id, place: i + 1, item_id, unit, pack, pack_size, quantity, left_then, a_day: USED.find((one) => one[0] === item)?.[1] ?? null };
        tables.store_request_lines.push(row);
        if (line !== null) tables.purchase_order_items.filter((one) => one.po_id === tables.purchase_orders[0].id)[line].request_line_id = row.id;
      });
    });
  }

  const nameOf = (list, id) => tables[list].find((one) => one.id === id);
  const supplierOf = (one) => nameOf('suppliers', one.supplier_id)?.name || one.from_name;
  const toName = (one) => (one.to_kind === 'place' ? nameOf('store_takers', one.taker_id).name : one.to_kind === 'supplier' ? supplierOf(nameOf('store_deliveries', one.delivery_id)) : one.to_name);
  const sentBack = (line) => tables.store_issue_lines.filter((one) => one.delivery_line_id === line.id && !nameOf('store_issues', one.issue_id).voided_at).reduce((all, one) => all + one.quantity, 0);
  const linesOf = (one) => tables.store_delivery_lines.filter((line) => line.delivery_id === one.id);
  const counted = (test) => tables.store_deliveries.filter((one) => !one.voided_at && test(one));
  const whoIs = (id) => tables.staff.find((s) => s.auth_user_id === id)?.full_name || null;
  // As store_order_lines() in the database.
  const orderLinesOf = (orderId) => tables.purchase_order_items.filter((line) => !orderId || line.po_id === orderId).map((line) => {
    const { status } = nameOf('purchase_orders', line.po_id);
    const came = counted(() => true).flatMap(linesOf).filter((one) => one.order_item_id === line.id);
    const sum = (key) => round(came.reduce((all, one) => all + (key === 'rejected' ? one.rejected : one.delivered - one.rejected - sentBack(one)), 0) / (line.store_size || 1), 3);
    const billed = tables.supplier_invoice_items.filter((one) => one.order_item_id === line.id && nameOf('supplier_invoices', one.invoice_id).status !== 'void').reduce((all, one) => all + one.quantity, 0);
    const accepted = sum('accepted');
    return { order_id: line.po_id, line, order_item_id: line.id, accepted, rejected: sum('rejected'), billed, to_come: Math.max(status === 'open' ? line.quantity - accepted : status === 'billed' && line.store_item_id ? billed - accepted : 0, 0) };
  });
  const forBill = (one) => ({
    id: one.id, grn_no: one.grn_no, day: one.day, supplier_id: one.supplier_id, order_id: one.order_id, bill_id: one.bill_id, note_no: one.note_no,
    lines: linesOf(one).map((line) => ({ item_id: line.item_id, order_item_id: line.order_item_id, name: nameOf('store_items', line.item_id)?.name || line.description, unit: line.unit, pack: line.pack, pack_size: line.pack_size, accepted: line.delivered - line.rejected, rejected: line.rejected, reason: line.reason, cost: line.cost })),
  });

  const check = (person, ability) => { if (!access.can(person, ability)) refuse('You may not do this in Stores of this school'); };
  const named = (list, id) => tables[list].find((one) => one.id === id)?.name || null;
  const movesOf = (item, until) => tables.store_moves.filter((m) => m.item_id === item.id && m.day <= until);
  const about = (i) => ({ id: i.id, name: i.name, kind: named('store_kinds', i.kind_id), place: named('store_places', i.place_id), unit: i.unit, pack: i.pack, pack_size: i.pack_size, is_active: i.is_active });
  // What went out has its cost written beside it in this made-up store. The database works it out.
  const asShown = (i, day) => {
    const moves = movesOf(i, day);
    const there = moves.filter((m) => m.quantity > 0);
    const priced = there.filter((m) => m.cost).at(-1);
    return {
      ...about(i), low_at: i.low_at, expires: i.expires, note: i.note, is_counted: moves.length > 0, quantity: moves.length ? moves.reduce((sum, m) => sum + m.quantity, 0) : null, expires_on: there.map((m) => m.expires_on).filter(Boolean).sort()[0] || null,
      value: !moves.length || there.some((m) => m.cost === null) ? (moves.length && !there.length ? 0 : null) : round(there.reduce((sum, m) => sum + m.cost, 0) - moves.filter((m) => m.issue_line_id).reduce((sum, m) => sum + (nameOf('store_issue_lines', m.issue_line_id).cost || 0), 0)), price: priced ? round((priced.cost / priced.quantity) * (i.pack_size || 1)) : null, last_day: moves.at(-1)?.day || null,
    };
  };
  // As store_request_rows() in the database.
  const lastOf = (item) => tables.store_moves.filter((m) => m.item_id === item && m.quantity > 0 && m.cost).at(-1);
  const broughtBy = (item) => { const line = nameOf('store_delivery_lines', lastOf(item)?.delivery_line_id); return line ? supplierOf(nameOf('store_deliveries', line.delivery_id)) : null; };
  const requestRows = (id, isWaiting) => tables.store_requests.filter((one) => (!id || one.id === id) && !(isWaiting && one.voided_at)).map((one) => {
    const lines = tables.store_request_lines.filter((line) => line.request_id === one.id).map((line) => {
      const [item, last] = [nameOf('store_items', line.item_id), lastOf(line.item_id)];
      const on = tables.purchase_order_items.filter((row) => row.request_line_id === line.id && nameOf('purchase_orders', row.po_id).status !== 'cancelled').map((row) => ({ row, order: nameOf('purchase_orders', row.po_id), now: orderLinesOf(row.po_id).find((all) => all.order_item_id === row.id) }));
      const sum = (n) => (on.length ? round(on.reduce((all, { row, now }) => all + n(row, now) * (row.store_size || 1), 0), 3) : null);
      return {
        id: line.id, item_id: item.id, name: item.name, kind: named('store_kinds', item.kind_id), unit: line.unit, pack: line.pack, pack_size: line.pack_size, quantity: line.quantity, left_then: line.left_then, a_day: line.a_day,
        price: last ? last.cost / last.quantity : null, brought_by: broughtBy(item.id), state: one.voided_at ? null : on.length ? 'ordered' : one.closed_at ? 'closed' : 'waiting',
        orders: on.map(({ order }) => ({ id: order.id, lpo_no: order.lpo_no, supplier: nameOf('suppliers', order.supplier_id).name })), ordered: sum((row) => row.quantity), accepted: sum((_, now) => now.accepted), to_come: sum((_, now) => now.to_come),
      };
    }).filter((line) => !isWaiting || line.state === 'waiting');
    const has = (state) => lines.some((line) => line.state === state);
    return {
      id: one.id, req_no: one.req_no, day: one.day, note: one.note, by: whoIs(one.created_by), created_at: one.created_at, is_void: !!one.voided_at, void_reason: one.void_reason, closed_on: one.closed_at?.slice(0, 10) || null, close_reason: one.close_reason, closed_by: whoIs(one.closed_by), lines,
      state: one.voided_at ? 'void' : has('waiting') ? (has('ordered') ? 'part' : 'waiting') : !has('ordered') ? 'closed' : lines.some((line) => line.to_come > 0) ? 'ordered' : 'done',
    };
  }).filter((one) => one.lines.length).sort((a, b) => (a.created_at < b.created_at) === !isWaiting ? 1 : -1);

  const listed = (day = TODAY) => [...tables.store_items].sort(byName).map((i) => {
    const item = asShown(i, day);
    const [, a_day = null, days = null, until = null] = (day === TODAY && hasRequests && USED.find(([n]) => tables.store_items[n].id === i.id)) || [];
    const coming = day !== TODAY ? 0 : orderLinesOf().filter(({ line, to_come }) => line.store_item_id === i.id && to_come > 0).reduce((all, one) => all + one.to_come * (one.line.store_size || 1), 0);
    const asked = day !== TODAY ? 0 : requestRows(null, true).flatMap((one) => one.lines).filter((line) => line.item_id === i.id).reduce((all, line) => all + line.quantity, 0);
    return { ...item, a_day, weeks: a_day === null ? null : 4, days, until, coming, asked, brought_by: broughtBy(i.id) };
  });

  return {
    get_store_items: ({ p_day }, person) => {
      check(person, 'stores.see');
      const names = (list, key) => [...tables[list]].sort(byName).map(({ id, name }) => ({ id, name, items: tables.store_items.filter((i) => i[key] === id).length }));
      return { items: listed(p_day || TODAY), kinds: names('store_kinds', 'kind_id'), places: names('store_places', 'place_id'), term: { year: 2026, term: 2, starts_on: '2026-04-27', ends_on: '2026-07-31', day_count: 17 }, has_terms: true };
    },
    get_store_ledger: ({ p_item_id, p_from, p_to }, person) => {
      check(person, 'stores.see');
      return [...tables.store_items].sort(byName).filter((i) => (p_item_id ? i.id === p_item_id : movesOf(i, p_to || TODAY).length)).map((i) => {
        const moves = movesOf(i, p_to || TODAY);
        const before = moves.filter((m) => p_from && m.day < p_from);
        const sum = (some) => some.reduce((all, m) => all + m.quantity, 0);
        return {
          ...about(i), opening: sum(before), closing: sum(moves),
          lines: moves.filter((m) => !before.includes(m)).map((m) => {
            const paper = m.delivery_line_id && nameOf('store_deliveries', nameOf('store_delivery_lines', m.delivery_line_id).delivery_id);
            const given = m.issue_line_id && nameOf('store_issues', nameOf('store_issue_lines', m.issue_line_id).issue_id);
            return {
              id: m.id, day: m.day, kind: m.kind, quantity: m.quantity, cost: m.cost, expires_on: m.expires_on, balance: sum(moves.slice(0, moves.indexOf(m) + 1)), by: whoIs(m.created_by), may_change: m.kind === 'start' && access.can(person, 'stores.setup'),
              delivery_id: paper?.id || null, paper: paper?.grn_no || given?.siv_no || null, issue_id: given?.id || null, to: given ? toName(given) : null, to_kind: given?.to_kind || null, level_id: given?.level_id || null, book_no: given?.book_no || null, what_for: given?.what_for || null, note_no: paper?.note_no || null, from: paper ? supplierOf(paper) : null, source: paper?.source || null,
            };
          }),
        };
      });
    },
    get_store_figures: (_, person) => {
      check(person, 'stores.see');
      const items = listed().filter((i) => i.is_active);
      return {
        items: items.length, uncounted: items.filter((i) => !i.is_counted).length, low: items.filter((i) => i.is_counted && (i.quantity === 0 || (i.low_at === null ? (i.days ?? 7) < 7 : i.quantity <= i.low_at)) && !i.coming && !i.asked).sort((a, b) => (a.quantity > 0) - (b.quantity > 0)).map((i) => i.name),
        expiring: items.filter((i) => i.quantity > 0 && i.expires_on && i.expires_on <= '2026-08-14').sort((a, b) => (a.expires_on < b.expires_on ? -1 : 1)).map(({ id, name, expires_on }) => ({ id, name, expires_on })),
        coming: tables.purchase_orders.filter((o) => orderLinesOf(o.id).some((line) => line.to_come > 0)).map((o) => nameOf('suppliers', o.supplier_id).name),
      };
    },
    get_store_orders: (_, person) => {
      check(person, 'stores.see');
      const [settings] = tables.store_settings;
      return {
        orders: tables.purchase_orders.map((o) => ({ o, lines: orderLinesOf(o.id) })).filter(({ lines }) => lines.some((line) => line.to_come > 0)).map(({ o, lines }) => ({
          id: o.id, lpo_no: o.lpo_no, day: o.order_date, supplier_id: o.supplier_id, supplier: nameOf('suppliers', o.supplier_id).name, memo: o.memo,
          lines: lines.map(({ line, accepted, to_come }) => ({ id: line.id, description: line.description, quantity: line.quantity, price: line.unit_cost, item_id: line.store_item_id || null, size: line.store_size || null, word: line.store_word || null, accepted, to_come })),
        })),
        suppliers: tables.suppliers.filter((one) => one.is_active).map(({ id, name }) => ({ id, name })).sort(byName), settings: { chair: settings.chair, members: settings.members, needs_goods: settings.needs_goods },
      };
    },
    get_store_deliveries: ({ p_from, p_to, p_id }, person) => {
      check(person, 'stores.see');
      return tables.store_deliveries.filter((one) => (!p_id || one.id === p_id) && (!p_from || one.day >= p_from) && (!p_to || one.day <= p_to)).sort((a, b) => (`${a.day}${a.created_at}` < `${b.day}${b.created_at}` ? 1 : -1)).map((one) => ({
        id: one.id, grn_no: one.grn_no, day: one.day, source: one.source, from: supplierOf(one), supplier_id: one.supplier_id, order_id: one.order_id, lpo_no: nameOf('purchase_orders', one.order_id)?.lpo_no || null, note_no: one.note_no, inspected_by: one.inspected_by, note: one.note, by: whoIs(one.created_by), created_at: one.created_at,
        is_void: !!one.voided_at, void_reason: one.void_reason, is_billed: !!one.bill_id, may_void: !one.voided_at && access.can(person, 'stores.setup'),
        lines: linesOf(one).map((line) => {
          const [item, on] = [nameOf('store_items', line.item_id), nameOf('purchase_order_items', line.order_item_id)];
          return { id: line.id, item_id: line.item_id, name: item?.name || line.description, kind: item ? named('store_kinds', item.kind_id) : null, unit: line.unit, pack: line.pack, pack_size: line.pack_size, delivered: line.delivered, rejected: line.rejected, sent_back: sentBack(line), reason: line.reason, cost: line.cost, expires_on: line.expires_on, order_item_id: line.order_item_id, ordered: on?.quantity ?? null, size: on?.store_size ?? null, word: on?.store_word ?? null };
        }),
      }));
    },
    get_store_issues: ({ p_from, p_to, p_id }, person) => {
      check(person, 'stores.see');
      return tables.store_issues.filter((one) => (!p_id || one.id === p_id) && (!p_from || one.day >= p_from) && (!p_to || one.day <= p_to)).sort((a, b) => (`${a.day}${a.created_at}` < `${b.day}${b.created_at}` ? 1 : -1)).map((one) => {
        const delivery = nameOf('store_deliveries', one.delivery_id);
        return {
          id: one.id, siv_no: one.siv_no, day: one.day, to_kind: one.to_kind, to: toName(one), taker_id: one.taker_id, staff_id: one.staff_id, level_id: one.level_id, stream_id: one.stream_id, student_id: one.student_id, bus_id: one.bus_id, delivery_id: one.delivery_id, grn_no: delivery?.grn_no || null, lpo_no: nameOf('purchase_orders', delivery?.order_id)?.lpo_no || null,
          taken_by: one.taken_by, what_for: one.what_for, book_no: one.book_no, by: whoIs(one.created_by), created_at: one.created_at, is_void: !!one.voided_at, void_reason: one.void_reason, may_void: !one.voided_at && access.can(person, 'stores.setup'),
          lines: tables.store_issue_lines.filter((line) => line.issue_id === one.id).map((line) => { const item = nameOf('store_items', line.item_id); return { id: line.id, item_id: item.id, name: item.name, kind: named('store_kinds', item.kind_id), unit: line.unit, pack: line.pack, pack_size: line.pack_size, quantity: line.quantity, cost: line.cost, kit_id: null, kit: null, delivery_line_id: line.delivery_line_id }; }),
        };
      });
    },
    get_store_people: (_, person) => {
      check(person, 'stores.edit');
      return {
        takers: tables.store_takers.map(({ id, name }) => ({ id, name, issues: tables.store_issues.filter((one) => one.taker_id === id).length, last_by: tables.store_issues.filter((one) => one.taker_id === id && !one.voided_at).at(-1)?.taken_by || null })),
        staff: tables.staff.map(({ id, full_name, role }) => ({ id, name: full_name, job: role })).sort(byName), classes: [], buses: [], has_sports: false, kits: [], kit_of: {},
      };
    },
    get_store_learner: (_, person) => { check(person, 'stores.see'); return []; },
    find_store_learners: (_, person) => { check(person, 'stores.edit'); return []; },
    find_store_issues: ({ p_text }, person) => {
      check(person, 'stores.see');
      const words = p_text.toLowerCase().split(/\s+/).filter(Boolean);
      return tables.store_issues.filter((one) => words.every((word) => [one.siv_no, one.book_no, one.taken_by, toName(one)].join(' ').toLowerCase().includes(word))).slice(0, 6).map((one) => ({ id: one.id, siv_no: one.siv_no, day: one.day, to_kind: one.to_kind, to: toName(one), level_id: one.level_id, is_void: !!one.voided_at }));
    },
    get_transport_store: () => [],
    find_store_deliveries: ({ p_text }, person) => {
      check(person, 'stores.see');
      const words = p_text.toLowerCase().split(/\s+/).filter(Boolean);
      return tables.store_deliveries.filter((one) => words.every((word) => [one.grn_no, one.note_no, supplierOf(one)].join(' ').toLowerCase().includes(word))).slice(0, 6).map((one) => ({ id: one.id, grn_no: one.grn_no, day: one.day, from: supplierOf(one), note_no: one.note_no, is_void: !!one.voided_at }));
    },
    get_goods_for_bills: (_, person) => {
      check(person, 'finance.see');
      if (!tables.school_registrations[0].departments?.includes('stores')) return { is_on: false, needs_goods: false, items: [], orders: [], bills: [], waiting: [], requests: [] };
      return {
        is_on: true, needs_goods: tables.store_settings[0].needs_goods, items: listed().filter((i) => i.is_active).map(({ id, name, kind, unit, pack, pack_size }) => ({ id, name, kind, unit, pack, pack_size, head: null })),
        orders: tables.purchase_orders.map((o) => ({ id: o.id, lines: orderLinesOf(o.id) })).filter(({ lines }) => lines.some((line) => line.accepted > 0 || line.to_come > 0)).map(({ id, lines }) => ({ id, goods: lines.every((one) => one.accepted >= one.line.quantity) ? 'in' : lines.some((one) => one.accepted > 0) ? 'part' : 'not', is_waiting: lines.some((one) => one.to_come > 0) })),
        bills: [], waiting: counted((one) => one.supplier_id && !one.bill_id).map(forBill), requests: requestRows(null, true),
      };
    },
    get_goods_of: ({ p_order_id, p_bill_id }, person) => {
      check(person, 'finance.see');
      return {
        lines: p_order_id ? orderLinesOf(p_order_id).map(({ order_item_id, accepted, rejected, billed, to_come }) => ({ order_item_id, accepted, rejected, billed, to_come })) : [],
        deliveries: counted((one) => (p_order_id && one.order_id === p_order_id) || (p_bill_id && one.bill_id === p_bill_id)).map(forBill),
      };
    },
    get_store_requests: ({ p_id }, person) => { if (!access.can(person, 'finance.see')) check(person, 'stores.see'); return requestRows(p_id); },
    find_store_requests: ({ p_text }, person) => {
      check(person, 'stores.see');
      const words = p_text.toLowerCase().split(/\s+/).filter(Boolean);
      return requestRows().map((one) => ({ id: one.id, req_no: one.req_no, day: one.day, items: one.lines.map((line) => line.name).join(', '), is_void: one.is_void })).filter((one) => words.every((word) => `${one.req_no} ${one.items}`.toLowerCase().includes(word))).slice(0, 6);
    },
    get_store_request_figures: (_, person) => {
      check(person, 'finance.see');
      const waiting = requestRows(null, true);
      return { waiting: waiting.length, items: [...new Set(waiting.flatMap((one) => one.lines.map((line) => line.name)))].sort(), since: waiting[0]?.day || null };
    },
    find_in_stores: ({ p_text }, person) => {
      check(person, 'stores.see');
      const words = p_text.toLowerCase().split(/\s+/).filter(Boolean);
      return listed().filter((i) => words.every((word) => `${i.name} ${i.kind} ${i.place || ''}`.toLowerCase().includes(word))).slice(0, 6);
    },
  };
}
