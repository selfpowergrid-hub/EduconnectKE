// The fee structure: what each class pays, for every learner or for one fee category.
// A row of fee_structures is one votehead for one class, one year and "all" (no category_id)
// or one category. What a category does not have itself, it pays as everybody does.

import { amountOf, TERM_KEYS } from './feeWork';
import { className } from './format';
import { get } from './saving';
import { gradeCodesForSchool } from './schoolLevels';
import { supabase } from './supabase';

// The levels that a fee structure is printed for, one at a time.
export const BANDS = [
  { id: 'pp', label: 'Pre-Primary', grades: ['pp1', 'pp2'] },
  { id: 'lower_pri', label: 'Lower Primary', grades: ['g1', 'g2', 'g3'] },
  { id: 'upper_pri', label: 'Upper Primary', grades: ['g4', 'g5', 'g6'] },
  { id: 'jss', label: 'Junior Secondary', grades: ['g7', 'g8', 'g9'] },
  { id: 'sss', label: 'Senior Secondary', grades: ['g10', 'g11', 'g12', 'f3', 'f4'] },
];
export const bandsFor = (schoolType) => { const codes = gradeCodesForSchool(schoolType); return BANDS.filter((band) => band.grades.some((code) => codes.includes(code))); };

export const SCOPES = { all: 'Every learner', boarders: 'Boarders only', day: 'Day scholars only' };
export const scopeOf = (votehead) => votehead?.applies_to || 'all';

const KIND_SCOPE = { boarder: 'boarders', day: 'day' };
// Whether the learners of a category ever pay this votehead: a boarder never pays what is for
// day scholars only. In the other categories there may be both.
export const isPaidBy = (votehead, category) => scopeOf(votehead) === 'all' || !KIND_SCOPE[category?.kind] || KIND_SCOPE[category.kind] === scopeOf(votehead);

const inOrder = (a, b) => (a.display_order ?? 999) - (b.display_order ?? 999) || String(a.created_at).localeCompare(String(b.created_at));
export const activeOf = (voteheads) => voteheads.filter((one) => one.is_active !== false).sort(inOrder);

// prices: the rows of one year. find(class, category id or null, votehead id)
export function sheetsOf(prices) {
  const key = (level, category, votehead) => `${level} ${category || 'all'} ${votehead}`;
  const rows = new Map(prices.map((row) => [key(row.fee_level, row.category_id, row.votehead_id), row]));
  const ofClass = (level) => prices.filter((row) => row.fee_level === level);
  return { ofClass, find: (level, category, votehead) => rows.get(key(level, category, votehead)), isDraft: (level) => ofClass(level).some((row) => row.status === 'draft') };
}

const yearOf = (row) => TERM_KEYS.reduce((sum, key) => sum + row[key], 0);
const add = (name, rows) => { const sum = Object.fromEntries(TERM_KEYS.map((key) => [key, rows.reduce((all, row) => all + row[key], 0)])); return { name, ...sum, total: yearOf(sum) }; };

// What a learner pays in all. Nobody pays both what is for boarders and what is for day
// scholars, so a sheet with a price for boarders has two totals. A class without one has no
// boarders: what a day scholar pays is what everybody pays.
//   rows  [{ scope, t1, t2, t3 }]
export function totalsOf(rows, category) {
  const kinds = category?.kind === 'boarder' ? ['boarders'] : category?.kind === 'day' ? ['day'] : rows.some((row) => row.scope === 'boarders' && yearOf(row) > 0) ? ['day', 'boarders'] : ['day'];
  return kinds.map((kind) => add(kinds.length > 1 ? { day: 'A day scholar pays', boarders: 'A boarder pays' }[kind] : null, rows.filter((row) => row.scope === 'all' || row.scope === kind)));
}

// Everything that is printed for one level, class by class: the sheet for everybody, and the
// full one of each category that has amounts of its own.
export function printedSheets(band, { prices, voteheads, categories }) {
  const sheets = sheetsOf(prices);
  const known = activeOf(voteheads); // nobody is charged for one that is no longer used
  const sheet = (level, category) => {
    const rows = known.filter((votehead) => isPaidBy(votehead, category)).map((votehead) => {
      const row = (category && sheets.find(level, category.id, votehead.id)) || sheets.find(level, null, votehead.id);
      if (!row) return null;
      const amounts = Object.fromEntries(TERM_KEYS.map((key) => [key, Number(row[key])]));
      return { code: votehead.code, description: votehead.description, scope: scopeOf(votehead), ...amounts, total: yearOf(amounts) };
    }).filter(Boolean);
    return { rows, totals: totalsOf(rows, category) };
  };
  return band.grades.map((level) => {
    const has = (category) => sheets.ofClass(level).some((row) => (row.category_id || null) === category);
    return {
      level, label: className(level),
      sections: [
        ...(has(null) ? [{ name: 'All Students', inherits: false, ...sheet(level, null) }] : []),
        ...categories.filter((one) => has(one.id)).map((one) => ({ name: one.name, inherits: has(null), ...sheet(level, one) })),
      ],
    };
  });
}

// The same as sheets of an Excel file: [{ name, rows }]
export const excelSheets = ({ school, band, year, sheets }) => sheets.map(({ label, sections }) => ({
  name: label,
  rows: [
    [`${school.schoolName || 'School'} — Fee Structure ${year}`], [`${label} · ${band.label}`], [],
    ...(sections.length ? sections.flatMap((section) => [
      [`${section.name}${section.inherits ? ' (full bill, incl. shared charges)' : ''}`],
      ['Code', 'Votehead', 'Term 1 (KES)', 'Term 2 (KES)', 'Term 3 (KES)', 'Total (KES)'],
      ...section.rows.map((row) => [row.code, row.description, row.t1, row.t2, row.t3, row.total]),
      ...section.totals.map((total) => ['', total.name || 'TOTAL', total.t1, total.t2, total.t3, total.total]),
      [],
    ]) : [['No charges priced for this grade yet.']]),
  ],
}));

/* ---- What was typed ---- */

export const textsOf = (row) => Object.fromEntries(TERM_KEYS.map((key) => [key, row ? String(Number(row[key])) : '']));
export const isWrong = (text) => { const amount = amountOf(text); return Number.isNaN(amount) || amount < 0; };
export const amountsOf = (texts) => Object.fromEntries(TERM_KEYS.map((key) => [key, amountOf(texts[key]) || 0]));
export const isSame = (a, b) => TERM_KEYS.every((key) => Number(a[key]) === Number(b[key]));
const isEmpty = (texts) => TERM_KEYS.every((key) => amountOf(texts[key]) === null);

// What saving one votehead of a sheet comes to: { put: a row }, { remove: an id }, or nothing.
//   own    the row of this sheet now, if there is one
//   base   for a category: the row for everybody, if there is one
export function changeOf({ texts, own, base, row }) {
  const amounts = amountsOf(texts);
  const isAsBase = isEmpty(texts) || (base && isSame(amounts, base)); // nothing of its own
  if (own) return isAsBase ? { remove: own.id } : isSame(amounts, own) ? null : { put: { ...row, ...amounts } };
  return isAsBase ? null : { put: { ...row, ...amounts } };
}

/* ---- Saving ---- */

// Rows go in under an id that the app made, so that saving again after a dropped line changes
// the same rows. What has to go, goes last.
export async function savePrices({ puts, removes }) {
  for (let i = 0; i < puts.length; i += 100) await get(supabase.from('fee_structures').upsert(puts.slice(i, i + 100), { onConflict: 'id' }));
  for (let i = 0; i < removes.length; i += 100) await get(supabase.from('fee_structures').delete().in('id', removes.slice(i, i + 100)));
}

// Makes the fees of one class those of another, with all categories. Gives the new rows of
// that class, for savePrices().
export function copyOf({ from, to, schoolId, year, prices }) {
  const sheets = sheetsOf(prices);
  const puts = sheets.ofClass(from).map((row) => ({
    id: sheets.find(to, row.category_id, row.votehead_id)?.id || crypto.randomUUID(), school_id: schoolId, fee_level: to, category_id: row.category_id || null, votehead_id: row.votehead_id, year,
    t1: Number(row.t1), t2: Number(row.t2), t3: Number(row.t3), status: row.status || 'published',
  }));
  return { puts, removes: sheets.ofClass(to).filter((row) => !puts.some((one) => one.id === row.id)).map((row) => row.id) };
}
