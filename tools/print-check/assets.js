// The asset register of the made-up school, and what the database works out from it, as in
// supabase/migrations/20270125100000_stores_assets.sql. Only the functions that read are here, and nothing of it
// stands in the tables: changing something is tried on a real database.

import { uuid } from './school.js';

const TODAY = '2026-07-15';
const byText = (key) => (a, b) => ((a[key] || '￿').toLowerCase() < (b[key] || '￿').toLowerCase() ? -1 : 1);

const ASSETS = [
  // number, what, kind, room, how many, condition, broken, missing, price of one, day, how it came, from whom, who answers for it, more
  ['A-0001', 'Student desk', 'Furniture', 'Form 1 East', 40, 'good', 2, 1, 3500, '2024-08-12', 'bought', 'Woodworks <Ltd>', null, { paper_no: '1204', checked_on: '2026-07-10' }],
  ['A-0002', 'Student desk', 'Furniture', 'Form 2 West', 38, 'fair', 0, 0, 3500, '2022-01-01', 'bought', null, null, {}],
  ['A-0003', 'Chair', 'Furniture', 'Dining hall', 120, null, 0, 0, null, null, null, null, null, { is_due: true, checked_on: '2025-06-30' }],
  ['MW/ICT/001', 'Computer', 'Computers', 'Computer room', 1, 'good', 0, 0, 45000, '2025-02-03', 'given', 'Parents of Form 4', 'Mary Wambui', { serial: 'SN-4471', checked_on: '2026-07-10' }],
  ['MW/ICT/002', 'Computer', 'Computers', 'Computer room', 1, 'fair', 1, 0, 45000, '2025-02-03', 'given', 'Parents of Form 4', 'Mary Wambui', { serial: 'SN-4472', checked_on: '2026-07-10' }],
  ['MW/ICT/010', 'Projector <old>', 'Computers', null, 1, 'poor', 0, 1, 62500, '2019-05-20', 'bought', null, null, { checked_on: '2026-07-10' }],
  ['A-0004', 'Bookshelf', 'Furniture', 'Staffroom', 3, 'good', 0, 0, 0, '2023-09-01', 'made', null, null, {}],
  ['A-0005', 'Cooking pot, 100 litres', 'Kitchen equipment', 'Kitchen', 2, 'poor', 2, 0, 18000, '2018-01-15', 'bought', 'Jiko Supplies', 'Rose <Cook> Atieno', { is_due: true, waiting: 1 }],
  ['A-0006', 'Typewriter', 'Office equipment', null, 0, 'poor', 0, 0, 12000, '2001-03-01', 'bought', null, null, {}],
];
// The checks: how far each is, and [thing, found, condition, broken, note]. What was there before the check stands in was.
const CHECKS = [
  { state: 'done', day: '2026-07-10', note: 'The year 2026', with: 'The deputy, <Mr> Otieno', was: { 5: { missing: 0 } }, lines: [[0, 39, 'good', 2, 'One was lent to the <church>'], [3, 1, 'good', 0, null], [4, 1, null, 1, 'The screen is dark'], [5, 0, null, 0, null], [1, null]] },
  { state: 'void', day: '2026-07-11', room: 'Staffroom', void_reason: 'Started by <mistake>', lines: [[6, null]] },
  { state: 'waiting', day: '2026-07-14', room: 'Dining hall', with: null, lines: [[2, 124, 'fair', 3, 'Four came from the chapel']] },
  { state: 'counting', day: TODAY, room: 'Kitchen', lines: [[7, null]] },
];
const OFF = { why: 'broken', how: 'destroyed', day: '2026-07-14', by: ['Grace Achieng', 'John Mwangi'], note: 'Nobody repairs it any more', lines: [[8, 1, 12000], [0, 4, 14000]] };

//   check(person, ability), whoIs(auth user), keeper: as in stores.js
export function createAssets({ school_id, keeper, whoIs, check, access }) {
  const assets = ASSETS.map(([asset_no, name, kind, room, quantity, condition, broken, missing, price, got_on, source, from_whom, holder, more], i) => ({
    id: uuid('asa', i + 1), asset_no, name, kind, room, quantity, condition, broken, missing, price, got_on, source, from_whom, paper_no: null, serial: null, holder, note: null, delivery_line_id: null, checked_on: null, is_due: false, waiting: 0, ...more,
  }));
  const names = (key) => [...new Set(assets.map((one) => one[key]).filter(Boolean))].map((name, i) => ({ id: uuid(`as${key[0]}`, i + 1), name, items: assets.filter((one) => one[key] === name).length })).sort(byText('name'));
  const sum = (rows, of) => rows.reduce((all, one) => all + of(one), 0);
  const checks = CHECKS.map(({ state, day, room = null, note = null, with: checked_with = null, void_reason = null, lines }, n) => {
    const rows = lines.map(([i, found, condition = null, broken = null, about = null], k) => {
      const one = assets[i];
      return { id: uuid('asl', n * 100 + k + 1), asset_id: one.id, asset_no: one.asset_no, name: one.name, kind: one.kind, serial: one.serial, price: one.price, room: one.room, holder: one.holder, quantity: one.quantity, was_condition: one.condition, was_broken: 0, day: found === null ? null : day, found, differs: found === null ? null : found - one.quantity, condition, broken, note: about };
    }).sort(byText('room'));
    const looked = rows.filter((line) => line.found !== null);
    return {
      id: uuid('asc', n + 1), check_no: `CHK-2026-${String(n + 1).padStart(6, '0')}`, day, began_on: day, room, note, checked_with, state, by: whoIs(keeper), checked_by: looked.length ? [whoIs(keeper)] : [], finished_by: state === 'done' ? whoIs(keeper) : null, finished_on: state === 'done' ? day : null, void_reason,
      lines_all: rows.length, checked: looked.length, missing: sum(looked, (line) => Math.max(0, -line.differs)), more: sum(looked, (line) => Math.max(0, line.differs)), broken: sum(looked, (line) => line.broken), lines: rows, stamp: state === 'waiting' ? 'sample' : null,
    };
  });
  const here = assets.filter((one) => one.quantity > 0);
  const off = (person) => ({
    id: uuid('aso', 1), school_id, off_no: 'WOF-2026-000004', day: OFF.day, why: OFF.why, how: OFF.how, to_whom: null, valued_at: null, valued_by: null, got: null, receipt_no: null, decided_by: OFF.by, note: OFF.note, state: 'done', is_void: false, void_reason: null, by: whoIs(keeper), approved_by: whoIs(keeper), approved_on: OFF.day, created_at: `${OFF.day}T06:00:00Z`,
    may_approve: false, may_void: access.can(person, 'stores.setup'), lines: OFF.lines.map(([i, quantity, cost], k) => ({ id: uuid('asw', k + 1), item_id: null, asset_id: assets[i].id, asset_no: assets[i].asset_no, room: assets[i].room, name: assets[i].name, kind: assets[i].kind, unit: 'piece', pack: null, pack_size: null, quantity, cost })),
  });
  return {
    // For get_store_figures() and get_store_write_offs()
    figures: { lines: here.length, things: sum(here, (one) => one.quantity), missing: sum(here, (one) => one.missing), broken: sum(here, (one) => one.broken), due: here.filter((one) => one.is_due).length, last: '2026-07-10', checks: checks.filter((one) => ['waiting', 'counting'].includes(one.state)).map((one) => ({ id: one.id, check_no: one.check_no, room: one.room, is_handed_in: one.state === 'waiting', lines: one.lines_all, checked: one.checked })) },
    off,
    rpc: {
      get_store_assets: (_, person) => { check(person, 'stores.see'); return { assets: assets.map((one) => ({ ...one, may_fix: access.can(person, 'stores.setup') })).sort(byText('name')), rooms: names('room'), kinds: names('kind'), people: ['Grace Achieng', 'John Mwangi', 'Mary Wambui'] }; },
      get_store_asset_past: ({ p_id }, person) => {
        check(person, 'stores.see');
        const one = assets.find((each) => each.id === p_id);
        return one ? [{ id: uuid('ase', 1), day: TODAY, what: 'in', quantity: one.quantity, room: one.room, was_room: null, holder: one.holder, was_holder: null, condition: one.condition, broken: 0, missing: 0, other_no: null, note: null, off_id: null, off_no: null, why: null, check_id: null, check_no: null, by: whoIs(keeper) }] : [];
      },
      get_store_asset_checks: ({ p_id }, person) => {
        check(person, 'stores.see');
        const isFull = access.can(person, 'stores.setup');
        return checks.filter((one) => !p_id || one.id === p_id).map((one) => ({ ...one, may_void: one.state === 'counting' || one.state === 'waiting' ? isFull || (one.state === 'counting' && access.can(person, 'stores.edit')) : false, lines: p_id ? one.lines : null, stamp: p_id ? one.stamp : null })).reverse();
      },
      find_store_assets: ({ p_text }, person) => {
        check(person, 'stores.see');
        const words = p_text.toLowerCase().split(/\s+/).filter(Boolean);
        return assets.filter((one) => words.every((word) => [one.asset_no, one.name, one.kind, one.room, one.serial, one.holder].join(' ').toLowerCase().includes(word))).slice(0, 6).map(({ id, asset_no, name, kind, room, quantity }) => ({ id, asset_no, name, kind, room, quantity }));
      },
    },
  };
}
