// Every list is whole.
//
// Supabase sends at most 1,000 rows for one request ("Max rows" in the project's Data API
// settings), and it does not say when it leaves some out. A page would show a total that is
// too low, and nobody could see it. So this stands between the app and Supabase: when an
// answer may have been cut, it asks for the list again in slices and gives the page all of
// it. A page has nothing to do for this. A request that wants only a part says limit().
//
// The slices go by id, which is random in the tables with long lists. So they are all about
// the same size, and a row that someone saves in the meantime cannot make another one
// come twice or be passed over, as it could with "rows 1,001 to 2,000". They are small because
// the access rules look at each row: one question about a very long list takes too long.

const FIRST = 1 / 16; // the first slice, which shows how long the list is
const AT_ONCE = 6; // more would keep the database from other people

// Where a slice begins: 0 is the lowest id there can be, 1 is past the highest.
const edge = (part) => `${Math.floor(part * 2 ** 32).toString(16).padStart(8, '0')}-0000-0000-0000-000000000000`;

// The address, if this request asks for a list and wants all of it.
function wholeList(address, { method = 'GET', headers } = {}) {
  const url = new URL(address);
  const isList = method === 'GET' && /\/rest\/v1\/(?!rpc\/)/.test(url.pathname) && !/object|csv/.test(new Headers(headers).get('accept'));
  return isList && !url.searchParams.has('limit') && !url.searchParams.has('offset') ? url : null;
}

function rowsIn(answer) {
  const [, from, to] = /^(\d+)-(\d+)\//.exec(answer.headers.get('content-range')) || [];
  return to ? to - from + 1 : 0;
}

// The most rows for one answer is a round number, and at least 1,000 unless someone lowered it.
const mayBeCut = (rows) => rows >= 1000 || (rows > 0 && rows % 50 === 0);

let busy = 0;
const waiting = [];
async function inTurn(job) {
  if (busy < AT_ONCE) busy += 1;
  else await new Promise((go) => { waiting.push(go); });
  try {
    return await job();
  } finally {
    if (waiting.length) waiting.shift()(); // the next one takes this place
    else busy -= 1;
  }
}

const text = new Intl.Collator('en');
const isDate = (value) => /^\d{4}-\d\d-\d\d/.test(value);
function compare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return a - b;
  if (isDate(a) && isDate(b)) return a < b ? -1 : Number(a > b);
  return text.compare(a, b);
}

// "paid_at.desc,name.asc.nullslast": what to sort by, as the page asked the database to.
const orderIn = (url) => (url.searchParams.get('order') || '').split(',').filter(Boolean).map((part) => {
  const [column, ...how] = part.split('.');
  const down = how.includes('desc');
  return { column, down, emptyFirst: how.includes('nullsfirst') || (down && !how.includes('nullslast')) };
});

const inOrder = (rows, order) => (!order.length ? rows : rows.sort((a, b) => {
  for (const { column, down, emptyFirst } of order) {
    const [x, y] = [a[column] ?? null, b[column] ?? null];
    if (x === null || y === null) {
      if (x !== y) return (x === null) === emptyFirst ? -1 : 1;
    } else if (compare(x, y)) return down ? -compare(x, y) : compare(x, y);
  }
  return 0;
}));

// send: the browser's own fetch. Gives back a fetch for the Supabase client.
export const everyRow = (send) => async (address, options) => {
  const answer = await send(address, options);
  const url = wholeList(address, options);
  const most = url && answer.ok ? rowsIn(answer) : 0;
  if (!mayBeCut(most)) return answer;

  const order = orderIn(url);
  url.searchParams.set('select', [url.searchParams.get('select') || '*', 'id', ...order.map((by) => by.column)].join());
  url.searchParams.set('order', 'id.asc');

  let trouble = null; // after the first slice that fails, the others are not sent
  const ask = (...ids) => inTurn(async () => {
    if (trouble) throw trouble;
    const part = new URL(url);
    ids.filter(Boolean).forEach((id) => part.searchParams.append('id', id));
    try {
      const got = await send(part.href, options);
      if (!got.ok) throw got;
      return await got.json();
    } catch (error) {
      trouble = error;
      throw error;
    }
  });

  const slice = async (from, to) => {
    let rows = [];
    let start = from > 0 && `gte.${edge(from)}`;
    for (;;) {
      const some = await ask(start, to < 1 && `lt.${edge(to)}`);
      rows = rows.concat(some);
      if (some.length < most) return rows;
      start = `gt.${some.at(-1).id}`;
    }
  };

  const allSlices = async () => {
    const first = await slice(0, FIRST);
    const others = Math.max(1, Math.ceil((first.length / FIRST - first.length) / (most * 0.7)));
    const edges = Array.from({ length: others }, (_, i) => FIRST + (i / others) * (1 - FIRST)).concat(1);
    return [first, ...await Promise.all(edges.slice(1).map((to, i) => slice(edges[i], to)))].flat();
  };

  // The database does not understand the question when a table has other ids, such as 1, 2, 3.
  // Then one piece comes after another, which takes longer.
  const oneByOne = (error) => {
    if (error.status !== 400) throw error;
    trouble = null;
    return slice(0, 1);
  };

  try {
    const rows = await allSlices().catch(oneByOne);
    if (rows.length === most) return answer; // it was whole after all
    return new Response(JSON.stringify(inOrder(rows, order)), {
      headers: { 'content-type': 'application/json', 'content-range': `0-${rows.length - 1}/${rows.length}` },
    });
  } catch (error) {
    if (error.status === 400 && most < 1000) return answer; // a short list, in a table without ids
    if (error instanceof Response) return error; // the page is told, and gets no part of the list
    throw error;
  }
};
