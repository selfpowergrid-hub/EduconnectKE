// The menu, the ration, and the food of a day. No database here: the print check reads this file. The rules
// are in supabase/migrations/20270124100000.

import { count, inWords } from './format';
import { boxesOf, givenNow } from './issues';
import { figure, inUnits, many, quantityOf, round } from './stores';

export const TIMES = { breakfast: 'Breakfast', break: 'Tea break', lunch: 'Lunch', tea: 'Afternoon tea', supper: 'Supper' };
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']; // 1 is Monday
export const EATERS = { all: 'All learners', boarders: 'Boarders', day: 'Day scholars', none: 'Only staff' };
export const AHEAD = 7; // days that food can be given out before it is eaten, as in save_store_food()

const ORDER = Object.keys(TIMES);
export const byTime = (a, b) => ORDER.indexOf(a.time) - ORDER.indexOf(b.time) || a.name.localeCompare(b.name);
export const weekdayOf = (day) => ((new Date(`${day}T00:00`).getDay() + 6) % 7) + 1;
export const mealName = (one) => `${TIMES[one.time]}: ${one.name}`;

// 'Every day', 'Monday to Friday', 'Monday and Wednesday', or that it is not on the menu now.
export function daysInWords(days) {
  const list = [...days].sort((a, b) => a - b);
  if (!list.length) return 'Not on the menu now';
  if (list.length === 7) return 'Every day';
  return list.length > 2 && list.at(-1) - list[0] === list.length - 1 ? `${DAYS[list[0] - 1]} to ${DAYS[list.at(-1) - 1]}` : inWords(list.map((n) => DAYS[n - 1]), 7);
}
export const eatersInWords = (one) => (one.eaters === 'none' ? `${one.staff} of the staff` : `${EATERS[one.eaters]}${one.staff ? `, and ${one.staff} of the staff` : ''}`);

/* ---- The ration ---- */

// For one person, kilos are typed in grams and litres in millilitres.
export function fineOf(unit) {
  const word = (unit || '').trim().toLowerCase();
  if (/^(kgs?|kilos?|kilograms?)$/.test(word)) return { word: 'g', by: 1000 };
  return /^(l|lts?|litres?|liters?)$/.test(word) ? { word: 'ml', by: 1000 } : { word: unit || '', by: 1 };
}
// What cannot be cut up, such as loaves and eggs, goes out in whole ones.
const isWhole = (unit) => fineOf(unit).by === 1 && !/^(g|grams?|ml|m|metres?|meters?|tonnes?)$/i.test((unit || '').trim());

// '150' g of something that is counted in kg -> 0.15, '1/4' loaf -> 0.25. Nothing: null. Not a number: NaN.
export function perHeadOf(text, unit) {
  const typed = String(text ?? '').replace(/\s/g, '');
  const part = typed.match(/^(\d{1,4})\/(\d{1,4})$/);
  const n = part ? Number(part[1]) / Number(part[2]) : quantityOf(typed);
  return n === null ? null : Number.isFinite(n) ? round(n / fineOf(unit).by, 6) : NaN;
}
const partOf = (n) => { const parts = Math.round(1 / n); return n < 1 && parts <= 100 && Math.abs(1 / parts - n) < 0.000002 ? parts : 0; };
export function perHeadText(n, unit) {
  const { by } = fineOf(unit);
  return by === 1 && partOf(n) ? `1/${partOf(n)}` : String(round(n * by, 3));
}
// '150 g', '2 eggs', '1 loaf for 4'
export function perHeadInWords(line) {
  const { word, by } = fineOf(line.unit);
  if (by === 1 && partOf(line.per_head)) return `1 ${word} for ${partOf(line.per_head)}`;
  const n = round(line.per_head * by, 3);
  return by === 1 ? inUnits(n, word) : `${figure(n)} ${word}`;
}
export const rationInWords = (lines) => lines.map((line) => `${line.name} ${perHeadInWords(line)}`).join(', ');

/* ---- How many eat ---- */

// By the app: who is here, less who is marked absent, and the staff who eat.
export const expectedOf = (meal, counts) => meal.staff + (meal.eaters === 'none' ? 0 : counts[meal.eaters].learners - counts[meal.eaters].absent);
// '331 learners are here, 19 are absent. With 12 of the staff'
export function expectedInWords(meal, counts) {
  if (meal.eaters === 'none') return `${meal.staff} of the staff`;
  const { learners, absent } = counts[meal.eaters];
  const who = { all: ['learner', 'learners'], boarders: ['boarder', 'boarders'], day: ['day scholar', 'day scholars'] }[meal.eaters];
  return `${count(learners - absent, ...who)}${absent ? `, without ${absent} marked absent` : ''}${meal.staff ? `, and ${meal.staff} of the staff` : ''}`;
}
export function peopleOf(text) {
  const n = quantityOf(text);
  return n === null ? null : Number.isInteger(n) && n <= 20000 ? n : NaN;
}

/* ---- What it takes ---- */

// Everything that the meals take, each item once: [{ item_id, name, unit, ration, need, for }]
//   meals  [{ meal, people }]
//   ration is exact, need is what to take from the store: whole loaves, and kilos as they are. for: the meals
export function neededFor(meals) {
  const all = new Map();
  meals.forEach(({ meal, people }) => meal.lines.forEach((line) => {
    const one = all.get(line.item_id) || { item_id: line.item_id, name: line.name, unit: line.unit, ration: 0, for: [] };
    all.set(line.item_id, { ...one, ration: one.ration + line.per_head * (people || 0), for: [...one.for, meal] });
  }));
  return [...all.values()].map((one) => ({ ...one, ration: round(one.ration), need: isWhole(one.unit) ? Math.ceil(round(one.ration)) : round(one.ration) }));
}
// Why nothing of an item can go out, or ''.
export const whyNotOut = (item) => (!item || !item.is_active ? 'No longer used' : !item.is_counted ? 'Not counted yet' : item.quantity === 0 ? 'Nothing is left' : '');
// The boxes as the app fills them in: what is needed, or all that there is when that is less.
export const neededBoxes = (one, item) => (whyNotOut(item) || !one.need ? { packs: '', loose: '' } : boxesOf(item, Math.min(one.need, item.quantity)));
// What goes out of it, with what someone typed over.
export const outOf = (one, item, typed) => (whyNotOut(item) ? 0 : givenNow(typed || neededBoxes(one, item), item));

// What a ration costs at the last price: { cost, unpriced }. unpriced: the names of what has no known price.
//   lines  [{ item_id, name, n }]
export function aboutCost(lines, items) {
  const unpriced = [];
  let cost = 0;
  lines.forEach((line) => { const item = items.find((one) => one.id === line.item_id); if (!item || item.price === null) unpriced.push(line.name); else cost += (item.price / (item.pack_size || 1)) * line.n; });
  return { cost: round(cost, 2), unpriced };
}
// What a day of the menu costs for one who eats at every time. With two dishes at one time: what they cost on average.
export function costOfDay(meals, items) {
  const all = meals.map((meal) => ({ meal, ...costOfOne(meal, items) }));
  const cost = Object.keys(TIMES).reduce((sum, time) => { const some = all.filter((one) => one.meal.time === time); return sum + (some.length ? some.reduce((each, one) => each + one.cost, 0) / some.length : 0); }, 0);
  return { cost: round(cost, 2), unpriced: [...new Set(all.flatMap((one) => one.unpriced))] };
}
export const costOfOne = (meal, items) => aboutCost(meal.lines.map((line) => ({ ...line, n: line.per_head })), items);

/* ---- The window of a meal ---- */

export const newPart = (values) => ({ id: crypto.randomUUID(), item: '', amount: '', ...values });
export const mealForm = (meal, isCopy) => ({
  time: meal?.time || '', name: meal?.name || '', days: isCopy ? [] : meal?.days || [], eaters: meal?.eaters || '', staff: meal?.staff ? String(meal.staff) : '',
  lines: meal ? meal.lines.map((line) => newPart({ item: line.item_id, amount: perHeadText(line.per_head, line.unit) })) : [newPart()],
});
const isEmptyPart = (line) => !line.item && !line.amount.trim();
export const filledParts = (form) => form.lines.filter((line) => !isEmptyPart(line));
// What is wrong: { found, inLines }, by box and by line.
export function wrongInMeal(form, items) {
  const filled = filledParts(form);
  const inLines = Object.fromEntries((filled.length ? filled : form.lines.slice(0, 1)).map((line) => {
    const item = items.find((one) => one.id === line.item);
    return [line.id, {
      ...(!item ? { item: 'Choose the item.' } : filled.some((one) => one !== line && one.item === line.item) && { item: 'It is there twice.' }),
      ...(!(perHeadOf(line.amount, item?.unit) > 0) && { amount: 'Type how much.' }),
    }];
  }).filter(([, wrong]) => Object.keys(wrong).length));
  const staff = form.staff.trim() ? peopleOf(form.staff) : 0;
  return {
    inLines,
    found: {
      ...(!form.time && { time: 'Choose the time.' }), ...(!form.name.trim() && { name: 'Type what there is to eat.' }), ...(!form.eaters && { eaters: 'Choose who eats it.' }),
      ...(!(staff >= 0 && staff <= 5000) ? { staff: 'Type a number.' } : form.eaters === 'none' && !staff && { staff: 'Type how many.' }),
      ...(Object.keys(inLines).length && { lines: filled.length ? 'Look at the lines again.' : 'Type what goes into it.' }),
    },
  };
}
// For save_store_meal().
export const mealRow = (form) => ({ time: form.time, name: form.name, days: form.days, eaters: form.eaters, staff: form.staff.trim() ? peopleOf(form.staff) : 0 });
export const partRow = (line, items) => ({ item_id: line.item, per_head: perHeadOf(line.amount, items.find((one) => one.id === line.item)?.unit) });

/* ---- What the food was ---- */

// 'Lunch: Githeri for 331', 'Lunch: Githeri, more of it for 20'
export const servedInWords = (one) => `${mealName(one)}${one.is_more ? ', more of it' : ''}${one.people ? ` for ${figure(one.people)}` : ''}`;
// By how many more, or less, it was given out for than the app counted. off: that of many together
export const offPeople = (row) => row.off ?? (row.is_more ? null : row.people - row.expected);

const sumOf = (rows, key) => round(rows.reduce((sum, row) => sum + (row[key] || 0), 0), 2);
const plate = (cost, people) => (people ? round(cost / people, 2) : null);
const group = (rows, key) => { const all = new Map(); rows.forEach((row) => all.set(key(row), [...(all.get(key(row)) || []), row])); return [...all.values()]; };
const summed = (rows) => { const people = sumOf(rows, 'people'); const cost = sumOf(rows, 'cost'); return { people, expected: rows.reduce((sum, row) => sum + (row.is_more ? 0 : row.expected), 0), cost, plate: plate(cost, people), unpriced: rows.some((row) => row.unpriced) }; };

// What it costs to feed one learner for a day who eats at every time: a plate of each, added up. When there are two
// dishes at one time, a plate of that time is what it came to on average.
const everyMeal = (rows) => round(group(rows, (row) => row.time).reduce((sum, some) => sum + (summed(some).plate || 0), 0), 2);

// Day by day: [{ id, day, rows, people, expected, cost, plate, one, unpriced }]. people: plates.   one: every meal for one
export const byDay = (servings) => group(servings, (row) => row.day).map((rows) => ({ id: rows[0].day, day: rows[0].day, rows, ...summed(rows), one: everyMeal(rows) }));
// Dish by dish, in the order of the day. times: on how many days there was one
export const byMeal = (servings) => group(servings, (row) => `${row.time} ${row.name}`).map((rows) => ({ id: `${rows[0].time} ${rows[0].name}`, time: rows[0].time, name: rows[0].name, times: new Set(rows.map((row) => row.day)).size, ...summed(rows) })).sort(byTime);
// Of all of it: { days, people, cost, plate, one, unpriced }. one: on an average day
export function foodSums(servings) {
  const days = byDay(servings);
  return { ...summed(servings), days: days.length, one: days.length ? round(sumOf(days, 'one') / days.length, 2) : null };
}
// How what was given out compares with the ration: 'As the ration', '12 kg more', '3 loaves less'. Less than one in
// a hundred is what the scales do.
export const offRation = (item) => { const n = round(item.given - item.ration); return Math.abs(n) <= Math.max(item.ration / (isWhole(item.unit) ? 50 : 100), isWhole(item.unit) ? 1 : 0) ? 0 : n; };
export const offInWords = (item) => { const n = offRation(item); return !item.ration ? 'In no ration' : n === 0 ? 'As the ration' : `${inUnits(Math.abs(n), item.unit)} ${n > 0 ? 'more' : 'less'}`; };
export const forOneLabel = (item) => { const { word, by } = fineOf(item?.unit); return item ? `For one (${by === 1 ? many(word) : word})` : 'For one'; };
