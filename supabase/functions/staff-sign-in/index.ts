// Edge Function: staff-sign-in
//
// For the sign-in page: the two things that a browser must not do itself. Both take what is
// known only to the server, whose phone number or email address it is.
//
//   { action: "sign-in", phone, password, school_code? }
//       Signs someone in with their phone number. Returns the tokens of their sign-in, and
//       nothing about who it was.
//   { action: "forgot", email or phone, school_code? }
//       Sends a link for choosing a new password to the person's own email address.
//
// Neither says whether an address or number is known to us. A wrong number and a wrong
// password give the same answer after the same time, and "forgot" always answers ok.
//
// school_code is the school this device was last used for. It only decides who is tried
// first when two people have the same number.
//
// Deploy:
//   supabase functions deploy staff-sign-in --no-verify-jwt
//
// (--no-verify-jwt is required: nobody is signed in yet on the sign-in page.)
//
// Function secrets, the same as for send-report-card:
//   RESEND_API_KEY       without it "forgot" answers "not_set_up"
//   REPORT_FROM_EMAIL    its domain must be verified in Resend. Without it Resend sends only
//                        to the owner of the Resend account
//
// The link opens the app at the "Site URL" of the Supabase project (Authentication, URL
// Configuration). It is never taken from the request: someone could then have a working
// link sent out that leads to a page of their own.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Lets work go on after the answer was sent. Part of Supabase's own runtime.
declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void };

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const FROM = Deno.env.get("REPORT_FROM_EMAIL") || "onboarding@resend.dev";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const newClient = (key: string) =>
  createClient(SUPABASE_URL, key, { auth: { autoRefreshToken: false, persistSession: false } });
const admin = newClient(SUPABASE_SERVICE_ROLE_KEY);

// Mirrors public.normalize_phone(): 0712…, +254712…, 254712… and 712… are the same number.
function normalizePhone(text: string): string {
  const digits = text.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("254")) return "0" + digits.slice(3);
  return digits.length === 9 ? "0" + digits : digits;
}

// A phone box is free text and may hold two numbers: "0700 555 100 / 0711 555 100".
const hasPhone = (text: string | null, phone: string) =>
  (text || "").split(/[,;/|&]|\bor\b|\band\b/i).some((part) => normalizePhone(part) === phone);

// Someone who can sign in. id: their auth user, unknown for some schools registered long ago.
type Person = { id: string | null; email: string | null; school: string };
type Who = { phone?: string; email?: string };

// Everyone with this phone number or email address: staff who were given a sign-in, and
// admins, who are found by their school's own number or address.
async function findPeople(who: Who, schoolCode?: string): Promise<Person[]> {
  const phone = who.phone && normalizePhone(who.phone);
  // Any spelling of the number: its last nine digits, with whatever stands between them.
  const spelling = phone && `%${phone.slice(-9).split("").join("%")}%`;
  const staffRows = admin.from("staff").select("school_id, auth_user_id, phone").not("auth_user_id", "is", null).limit(50);
  const schoolRows = admin.from("school_registrations").select("id, user_id, email, phone").limit(50);
  const [staff, schools, here] = await Promise.all([
    spelling ? staffRows.ilike("phone", spelling) : staffRows.eq("email", who.email),
    spelling ? schoolRows.ilike("phone", spelling) : schoolRows.eq("email", who.email),
    schoolCode ? admin.rpc("resolve_school_by_code", { p: schoolCode }) : { data: null },
  ]);
  if (staff.error || schools.error) throw staff.error || schools.error;
  const right = (row: { phone: string | null }) => !phone || hasPhone(row.phone, phone);
  return [
    ...(schools.data || []).filter(right).map((s) => ({ id: s.user_id, email: s.email, school: s.id })),
    ...(staff.data || []).filter(right).map((s) => ({ id: s.auth_user_id, email: null, school: s.school_id })),
  ]
    .sort((a, b) => Number(b.school === here.data) - Number(a.school === here.data))
    .slice(0, 3);
}

// The email address someone signs in with. Not staff.email: that can be changed on the Staff
// page, and the sign-in then keeps the old one.
async function authUser(person: Person) {
  if (!person.id) return null;
  const { data } = await admin.auth.admin.getUserById(person.id);
  return data.user;
}

async function signIn(phone: string, password: string, schoolCode?: string) {
  for (const person of await findPeople({ phone }, schoolCode)) {
    const email = (await authUser(person))?.email || person.email;
    if (!email) continue;
    const { data, error } = await newClient(SUPABASE_ANON_KEY).auth.signInWithPassword({ email, password });
    if (data.session) {
      return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
    }
    // The right password, but the email address was never confirmed.
    if (error?.code === "email_not_confirmed") return json({ code: error.code }, 400);
    // Supabase counts the tries of everyone who comes through this function together.
    if (error?.status === 429) return json({ code: "busy" }, 429);
    if (!error?.status || error.status >= 500) throw error;
  }
  return null;
}

const sent = new Map<string, number>(); // email address -> when this copy of the function sent it a link
const isRecent = (time?: string | number | null) => !!time && Date.now() - new Date(time).getTime() < 5 * 60_000;

async function sendLinks(who: Who, schoolCode?: string) {
  const people = await findPeople(who, schoolCode);
  // An address may also belong to someone who has not registered their school yet.
  if (!people.length && who.email) people.push({ id: null, email: who.email, school: "" });

  for (const person of people) {
    const user = await authUser(person);
    const email = user?.email || person.email;
    // One link in five minutes, or anyone could fill someone's inbox. A second one would
    // also stop the first from working while its email is still on the way.
    if (!email || isRecent(user?.recovery_sent_at) || isRecent(sent.get(email))) continue;
    sent.set(email, Date.now());

    const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email });
    if (error) { console.error("No link:", error.code || error.message); continue; }
    const link = new URL("/new-password", data.properties.redirect_to);
    // After the #, so that it is never written down in the log of a web server.
    link.hash = data.properties.hashed_token;
    await sendEmail(email, link.href);
  }
}

async function sendEmail(to: string, link: string) {
  const lines = [
    "Hello,",
    `Someone, probably you, asked for a new password for ${to} on LogiQ-Taaluma.`,
    "Choose the new password here. The link works once, and only for a short time:",
    link,
    "If it was not you, do nothing. Your password stays as it is.",
  ];
  const html = lines
    .map((line) => line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"))
    .map((line, i) => `<p>${i === 3 ? `<a href="${line}">Choose a new password</a>` : line}</p>`)
    .join("");
  const answer = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      // The address of the report cards, under our own name.
      from: `LogiQ-Taaluma <${/<(.+)>/.exec(FROM)?.[1] || FROM}>`,
      to: [to],
      subject: "Choose a new password",
      text: lines.join("\n\n"),
      html,
    }),
  });
  if (!answer.ok) console.error("The email was not sent:", answer.status, await answer.text());
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ code: "method_not_allowed" }, 405);

  const body = await req.json().catch(() => null);
  const text = (name: string, longest: number) => {
    const value = body?.[name];
    return typeof value === "string" && value.trim() && value.length <= longest ? value.trim() : undefined;
  };
  const email = text("email", 254)?.toLowerCase();
  const phone = text("phone", 40);
  const schoolCode = text("school_code", 32);
  const hasDigits = !!phone && normalizePhone(phone).length >= 9;

  if (body?.action === "forgot") {
    if (!email && !hasDigits) return json({ code: "bad_request" }, 400);
    if (!RESEND_API_KEY) return json({ code: "not_set_up" }, 501);
    // Answer first and look afterwards, so the time it takes says nothing either.
    EdgeRuntime.waitUntil(
      sendLinks(hasDigits ? { phone } : { email }, schoolCode).catch((err) => console.error("forgot:", err)),
    );
    return json({ ok: true });
  }

  if (body?.action === "sign-in") {
    if (!hasDigits || typeof body.password !== "string" || !body.password || body.password.length > 200) {
      return json({ code: "bad_request" }, 400);
    }
    const slowest = sleep(1500);
    try {
      const answer = await signIn(phone, body.password, schoolCode);
      if (answer) return answer;
    } catch (err) {
      console.error("sign-in:", err);
      return json({ code: "unexpected_failure" }, 500);
    }
    await slowest;
    return json({ code: "invalid_credentials" }, 400);
  }

  return json({ code: "bad_request" }, 400);
});
