// Edge Function: school-copy
//
// Where the computer of a school sends its records to, for the online copy (docs/offline-plan.md, step 4).
// The work is done in the database: supabase/migrations/20270127100000_school_copies.sql. This only opens
// the door. The sender is school-computer/functions/online.js.
//
//   POST ?do=connect   { p_code, p_key, p_school, p_version }
//   POST ?do=hello     { p_key, p_version }
//   POST ?do=part      { p_key, p_round, p_number, p_part, p_parts, p_first, p_at, p_body }
//   POST ?do=compare   { p_key, p_tables, p_money }
//   POST ?do=photos    { p_key, p_all }   -> { missing: [{ name, url }], more }. Those that are too many go
//
// The body is the JSON above, made smaller with gzip: most schools send over the hotspot of a phone. It
// goes to the database as it is, so that no number in it is ever rounded.
//
// p_key is the secret key of one school computer. It opens that one school only, and the database keeps
// just a sum of it. What goes wrong is one of these codes:
//   not_known (401)      this key opens nothing
//   refused (422)        message says why, in words for the person
//   other_version (409)  the school computer and the online side have another version of the app
//   busy (503)           it is still at work on the part before
//   bad_request (400), failed (500)
//
// Deploy:
//   supabase functions deploy school-copy --no-verify-jwt
//
// (--no-verify-jwt is required: a school computer has its own key, and nobody is signed in.)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const BUCKET = "student-photos";
const SMALL = 4_000_000; // what may come in, and what it may become: a part is about a tenth of this
const LARGE = 30_000_000;
const AT_ONCE = 40;

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });

const answer = (body: unknown, status = 200) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// Reads to the end, but never more than this: anyone can send something here.
async function read(stream: ReadableStream<Uint8Array>, most: number) {
  const pieces: Uint8Array[] = [];
  let size = 0;
  for await (const piece of stream) {
    size += piece.length;
    if (size > most) throw new RangeError("too large");
    pieces.push(piece);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const piece of pieces) {
    all.set(piece, at);
    at += piece.length;
  }
  return all;
}

// Asks the database, and gives back its words as they came.
async function ask(name: string, body: BodyInit): Promise<{ text: string } | { refused: Response }> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` },
    body,
  });
  const text = await response.text();
  if (response.ok) return text === "null" || text === "" ? { refused: answer({ code: "not_known" }, 401) } : { text };
  const error = JSON.parse(text || "{}");
  console.error(`${name}:`, error.code, error.message);
  // A table or a column that is not here, or a function that this side does not have yet.
  if (["42P01", "42703", "PGRST202"].includes(error.code)) return { refused: answer({ code: "other_version", message: error.message }, 409) };
  if (error.code === "55P03") return { refused: answer({ code: "busy" }, 503) }; // the last part is still going in
  if (error.code === "P0001") return { refused: answer({ code: "refused", message: error.message }, 422) };
  return { refused: answer({ code: "failed", message: `${error.code}: ${error.message}` }, 500) };
}

async function photos(text: string) {
  const { missing, extra } = JSON.parse(text) as { missing: string[]; extra: string[] };
  for (let i = 0; i < extra.length; i += 500) {
    const { error } = await admin.storage.from(BUCKET).remove(extra.slice(i, i + 500));
    if (error) throw error;
  }
  const now = await Promise.all(missing.slice(0, AT_ONCE).map(async (name) => {
    const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(name, { upsert: true });
    if (error) throw error;
    return { name, url: data.signedUrl };
  }));
  return answer({ missing: now, more: missing.length > now.length });
}

const ASKED: Record<string, string> = { connect: "copy_connect", hello: "copy_hello", part: "copy_part", compare: "copy_compare", photos: "copy_photos" };

Deno.serve(async (req) => {
  const name = ASKED[new URL(req.url).searchParams.get("do") || ""];
  if (req.method !== "POST" || !name || !req.body) return answer({ code: "bad_request" }, 400);
  let body: Uint8Array;
  try {
    const small = await read(req.body, SMALL);
    body = await read(new Blob([small]).stream().pipeThrough(new DecompressionStream("gzip")), LARGE);
  } catch {
    return answer({ code: "bad_request" }, 400);
  }
  try {
    const done = await ask(name, body);
    if ("refused" in done) return done.refused;
    return name === "copy_photos" ? await photos(done.text) : answer(done.text);
  } catch (error) {
    console.error(`${name}:`, error);
    return answer({ code: "failed" }, 500);
  }
});
