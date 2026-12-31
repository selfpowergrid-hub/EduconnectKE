// The store of the made-up school, and what the database works out from it: as in
// supabase/migrations/20270119100000_stores_stock.sql. Only the functions that read are here.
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

export function createStores(tables, access) {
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

  const check = (person, ability) => { if (!access.can(person, ability)) refuse('You may not do this in Stores of this school'); };
  const named = (list, id) => tables[list].find((one) => one.id === id)?.name || null;
  const movesOf = (item, until) => tables.store_moves.filter((m) => m.item_id === item.id && m.day <= until);
  const about = (i) => ({ id: i.id, name: i.name, kind: named('store_kinds', i.kind_id), place: named('store_places', i.place_id), unit: i.unit, pack: i.pack, pack_size: i.pack_size, is_active: i.is_active });
  // In the made-up store everything was counted and nothing moved since.
  const asShown = (i, day) => {
    const [start] = movesOf(i, day);
    return {
      ...about(i), low_at: i.low_at, expires: i.expires, note: i.note, is_counted: !!start, quantity: start?.quantity ?? null, value: !start ? null : start.quantity ? start.cost : 0, expires_on: start?.expires_on || null,
      price: start?.cost ? round((start.cost / start.quantity) * (i.pack_size || 1)) : null, last_day: start?.day || null,
    };
  };
  const listed = (day = TODAY) => [...tables.store_items].sort(byName).map((i) => asShown(i, day));

  return {
    get_store_items: ({ p_day }, person) => {
      check(person, 'stores.see');
      const names = (list, key) => [...tables[list]].sort(byName).map(({ id, name }) => ({ id, name, items: tables.store_items.filter((i) => i[key] === id).length }));
      return { items: listed(p_day || TODAY), kinds: names('store_kinds', 'kind_id'), places: names('store_places', 'place_id') };
    },
    get_store_ledger: ({ p_item_id, p_from, p_to }, person) => {
      check(person, 'stores.see');
      return [...tables.store_items].sort(byName).filter((i) => (p_item_id ? i.id === p_item_id : movesOf(i, p_to || TODAY).length)).map((i) => {
        const moves = movesOf(i, p_to || TODAY);
        const before = moves.filter((m) => p_from && m.day < p_from);
        const sum = (some) => some.reduce((all, m) => all + m.quantity, 0);
        return {
          ...about(i), opening: sum(before), closing: sum(moves),
          lines: moves.filter((m) => !before.includes(m)).map((m) => ({ id: m.id, day: m.day, kind: m.kind, quantity: m.quantity, cost: m.cost, expires_on: m.expires_on, balance: m.quantity, by: tables.staff.find((s) => s.auth_user_id === m.created_by)?.full_name || null, may_change: access.can(person, 'stores.setup') })),
        };
      });
    },
    get_store_figures: (_, person) => {
      check(person, 'stores.see');
      const items = listed().filter((i) => i.is_active);
      return {
        items: items.length, uncounted: items.filter((i) => !i.is_counted).length, low: items.filter((i) => i.is_counted && i.low_at !== null && i.quantity <= i.low_at).sort((a, b) => (a.quantity > 0) - (b.quantity > 0)).map((i) => i.name),
        expiring: items.filter((i) => i.quantity > 0 && i.expires_on && i.expires_on <= '2026-08-14').sort((a, b) => (a.expires_on < b.expires_on ? -1 : 1)).map(({ id, name, expires_on }) => ({ id, name, expires_on })),
      };
    },
    find_in_stores: ({ p_text }, person) => {
      check(person, 'stores.see');
      const words = p_text.toLowerCase().split(/\s+/).filter(Boolean);
      return listed().filter((i) => words.every((word) => `${i.name} ${i.kind} ${i.place || ''}`.toLowerCase().includes(word))).slice(0, 6);
    },
  };
}
