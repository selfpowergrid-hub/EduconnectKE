// Sends what changed in the school to the online database, whenever there is internet. What to send is made
// in the database of this computer (database/around.sql), and taken in by supabase/functions/school-copy.
//
//   Every minute: is there something new, and does the online side answer? Then one round goes, part by part.
//   A part that is there already is not sent again, and one that comes twice counts once.
//   Every night, or at the first chance after it, both sides are compared.
//   The photos that are missing there follow.
//
// The page This computer asks two things of it, for an administrator who is signed in:
//   { action: "connect", code }   join the two, with the code that was made online
//   { action: "now" }             do not wait for the next minute
import address from './address.json' with { type: 'json' };

const ONLINE = Deno.env.get('ONLINE') || address.online;
const HERE = Deno.env.get('SUPABASE_URL');
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const MINUTE = Number(Deno.env.get('SENDING_EVERY') || 60_000);
const VERSION = (await Deno.readTextFile('/version').catch(() => '')).trim() || null;
const json = { 'Content-Type': 'application/json' };
const inner = { ...json, apikey: KEY, Authorization: `Bearer ${KEY}` };
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: json });

// The database of this computer.
async function here(name, what = {}) {
  const response = await fetch(`${HERE}/rest/v1/rpc/${name}`, { method: 'POST', headers: inner, body: JSON.stringify(what) });
  const text = await response.text();
  if (!response.ok) throw new Error(`${name}: ${text}`);
  return text;
}
const ask = async (name, what) => JSON.parse((await here(name, what)) || 'null');

class Trouble extends Error {
  constructor(code, message = '') {
    super(message);
    this.code = code;
  }
}

// The online side. body is text: numbers in it stay as they are written.
async function there(action, body, wait = 120_000) {
  const small = new Blob([body]).stream().pipeThrough(new CompressionStream('gzip'));
  let response;
  let text;
  try {
    response = await fetch(`${ONLINE}/functions/v1/school-copy?do=${action}`, {
      method: 'POST', headers: { 'Content-Type': 'application/gzip' }, body: await new Response(small).arrayBuffer(), signal: AbortSignal.timeout(wait),
    });
    text = await response.text();
  } catch (error) {
    console.log(`No answer from the online side: ${error.message}`);
    throw new Trouble('no_internet');
  }
  let answer;
  try { answer = JSON.parse(text); } catch { throw new Trouble('no_internet'); } // the page of a hotspot that wants a password
  if (response.ok) return answer;
  throw new Trouble(answer.code || 'failed', answer.message || String(response.status));
}

const words = (what) => JSON.stringify(what).slice(1, -1);

async function sendRound(key, round, have) {
  const has = new Set(have[round.id]);
  for (let part = 0; part < round.parts; part += 1) {
    if (!has.has(part)) {
      const body = await here('sending_part', { p_part: part });
      const about = words({ p_key: key, p_round: round.id, p_number: round.number, p_part: part, p_parts: round.parts, p_first: round.first, p_at: round.at });
      const answer = await there('part', `{${about},"p_body":${body}}`, 330_000);
      if (answer.behind !== undefined) return; // hello finds out, at the next turn
      if (answer.done) return here('sending_done', { p_round: round.id, p_refused: answer.refused });
    }
    await here('sending_part_sent', { p_round: round.id, p_sent: part + 1 });
  }
}

async function compare(key) {
  const made = await here('sending_to_compare');
  if (!made || made === 'null') return;
  const { tables, money } = JSON.parse(made);
  await here('sending_compared', { p_answer: await there('compare', `{${words({ p_key: key, p_tables: tables, p_money: money })}}`, 330_000) });
}

async function sendPhotos(key) {
  const { sum, all } = await ask('sending_photos');
  for (;;) {
    const { missing, more } = await there('photos', `{${words({ p_key: key, p_all: all })}}`);
    for (const { name, url } of missing) {
      const photo = await fetch(`${HERE}/storage/v1/object/student-photos/${name.split('/').map(encodeURIComponent).join('/')}`, { headers: inner });
      if (!photo.ok) {
        // The list has it, and the disk does not. The others still go, and what is online stays.
        console.error(`The photo ${name} cannot be read: ${photo.status} ${await photo.text()}`);
        all.find((one) => one.name === name).lost = true;
        continue;
      }
      const body = await photo.arrayBuffer();
      let put;
      try {
        put = await fetch(url, { method: 'PUT', headers: { 'Content-Type': photo.headers.get('Content-Type') || 'image/jpeg', 'x-upsert': 'true' }, body, signal: AbortSignal.timeout(120_000) });
        await put.body?.cancel();
      } catch { throw new Trouble('no_internet'); }
      if (!put.ok) throw new Trouble('failed', `A photo was not taken: ${put.status}`);
    }
    if (!more) break;
  }
  await here('sending_photos_done', { p_sum: sum });
}

// Everything that there is to do now.
async function turn() {
  let state = await ask('sending_state');
  if (!state.connected || !(state.round || state.round_due || state.to_compare || state.photos_due || state.behind !== null)) return;
  const { key } = state;
  const hello = await there('hello', `{${words({ p_key: key, p_version: VERSION })}}`, 30_000);
  state = await ask('sending_hello', { p_last_number: hello.last_number, p_last_round: hello.last_round, p_complete: hello.complete });
  if (state.behind !== null) {
    if (state.compare_due) await compare(key);
    return;
  }
  if (state.to_compare) await compare(key); // nothing else went since
  if (!state.round && state.round_due) state = await ask('sending_make_round');
  if (state.round) {
    await sendRound(key, state.round, hello.have);
    state = await ask('sending_state');
    if (!state.round && state.to_compare) await compare(key);
  }
  if (state.photos_due) await sendPhotos(key);
}

let isOn = false;
let again = false;
async function send() {
  again = true;
  if (isOn) return;
  isOn = true;
  while (again) {
    again = false;
    try {
      await turn();
    } catch (error) {
      if (!(error instanceof Trouble)) console.error(error);
      const problem = !(error instanceof Trouble) ? 'here' : error.code === 'failed' ? `failed ${error.message}` : error.code;
      await here('sending_problem', { p_problem: problem }).catch(() => {}); // the database is not there: the next minute
    }
  }
  isOn = false;
}
if (ONLINE) setInterval(send, MINUTE);

async function connect(code) {
  const made = await ask('sending_new_key');
  const answer = await there('connect', JSON.stringify({ p_code: code, p_key: made.key, p_school: made.school, p_version: VERSION }), 90_000);
  await here('sending_connected', { p_school_code: answer.school_code, p_login_code: answer.login_code });
}

Deno.serve(async (request) => {
  // The database says whether the one who asks is an administrator: only for one does this answer.
  const allowed = await fetch(`${HERE}/rest/v1/rpc/get_school_computer`, { method: 'POST', headers: { ...json, apikey: KEY, Authorization: request.headers.get('Authorization') || '' }, body: '{}' });
  await allowed.body?.cancel();
  if (!allowed.ok) return reply({ code: 'not_allowed' }, 403);
  const { action, code } = await request.json().catch(() => ({}));
  if (!ONLINE) return reply({ code: 'no_address' });
  if (action === 'connect' && typeof code === 'string' && code.length <= 40) {
    try {
      await connect(code);
    } catch (error) {
      if (!(error instanceof Trouble)) throw error;
      return reply({ code: error.code, message: error.message });
    }
  } else if (action !== 'now') {
    return reply({ code: 'bad_request' }, 400);
  }
  send();
  return reply({ ok: true });
});
