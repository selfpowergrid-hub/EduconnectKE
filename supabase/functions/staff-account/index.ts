// Edge Function: staff-account
//
// For Roles and access, under Settings: what only the server may do with the sign-in of
// someone on the staff.
//
//   { action: "create", staff_id, email, password, roles }   makes a sign-in for them
//   { action: "password", staff_id, password }               gives them a new password
//   { action: "email", staff_id, email }                     changes the address they sign in with
//
// Only an administrator of their school may ask, and the database decides who that is
// (is_school_admin). Which roles there are is checked there too, by the trigger staff_access.
// Taking a sign-in away is not here: the app takes away the roles, and without a role a
// sign-in opens nothing.
//
// Deploy:
//   supabase functions deploy staff-account
//
// It takes the place of create-teacher-user and reset-teacher-password. The version of the
// app from before roles still calls those two, so delete them only after the new version is
// out everywhere.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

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

const auth = { autoRefreshToken: false, persistSession: false };
const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth });

type Staff = { id: string; school_id: string; email: string | null; auth_user_id: string | null };

// Whoever has the email address of a school is its administrator (my_abilities in the
// database). So a school must never get hold of a sign-in with another school's address.
async function belongsToAnotherSchool(email: string, schoolId: string) {
  // In a pattern, _ stands for any letter, so compare what is found once more.
  const { data, error } = await admin.from("school_registrations").select("id, email").ilike("email", email).neq("id", schoolId);
  if (error) throw error;
  return data.some((school) => school.email?.toLowerCase() === email);
}

async function runsAnotherSchool(userId: string, schoolId: string) {
  const { data, error } = await admin.from("school_registrations").select("id").eq("user_id", userId).neq("id", schoolId).limit(1);
  if (error) throw error;
  if (data.length) return true;
  const { data: { user } } = await admin.auth.admin.getUserById(userId);
  return !!user?.email && await belongsToAnotherSchool(user.email.toLowerCase(), schoolId);
}

async function create(staff: Staff, email: string, password: string, roles: string[]) {
  if (staff.auth_user_id) return json({ code: "has_sign_in" }, 409);
  if (await belongsToAnotherSchool(email, staff.school_id)) return json({ code: "email_exists" }, 422);

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true, // the administrator vouches for the address
    user_metadata: { school_id: staff.school_id, staff_id: staff.id },
  });
  if (error) return refused(error);

  // Only while they have none: two administrators may do this at the same moment.
  const { data: linked, error: notLinked } = await admin.from("staff")
    .update({ auth_user_id: data.user.id, app_roles: roles, ...(staff.email?.trim() ? {} : { email }) })
    .eq("id", staff.id).is("auth_user_id", null).select("id");
  if (notLinked || !linked.length) {
    // A sign-in that belongs to nobody would keep the address taken.
    await admin.auth.admin.deleteUser(data.user.id);
    if (!notLinked) return json({ code: "has_sign_in" }, 409);
    throw notLinked;
  }
  return json({ ok: true });
}

async function change(staff: Staff, what: { password: string } | { email: string }) {
  if (!staff.auth_user_id) return json({ code: "no_sign_in" }, 409);
  if (await runsAnotherSchool(staff.auth_user_id, staff.school_id)) return json({ code: "runs_a_school" }, 403);
  if ("email" in what && await belongsToAnotherSchool(what.email, staff.school_id)) return json({ code: "email_exists" }, 422);
  const { error } = await admin.auth.admin.updateUserById(staff.auth_user_id, "email" in what ? { ...what, email_confirm: true } : what);
  return error ? refused(error) : json({ ok: true });
}

// What Supabase itself says no to, such as an address that is taken.
function refused(error: { code?: string; status?: number; message: string }) {
  if (!error.status || error.status >= 500) throw error;
  return json({ code: error.code || "unexpected_failure" }, error.status);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ code: "method_not_allowed" }, 405);

  const body = await req.json().catch(() => null);
  const { action, staff_id, password, roles } = body || {};
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const isAddress = email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const isPassword = typeof password === "string" && password.length >= 8 && password.length <= 72;

  if (typeof staff_id !== "string" || !["create", "password", "email"].includes(action)) return json({ code: "bad_request" }, 400);
  if (action !== "password" && !isAddress) return json({ code: "email_address_invalid" }, 400);
  if (action !== "email" && !isPassword) return json({ code: "password_length" }, 400);
  if (action === "create" && !(Array.isArray(roles) && roles.length && roles.every((role) => typeof role === "string"))) {
    return json({ code: "no_role" }, 400);
  }

  try {
    const caller = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth,
      global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    });
    const { data: staff, error } = await admin.from("staff").select("id, school_id, email, auth_user_id").eq("id", staff_id).maybeSingle();
    if (error) throw error;
    const { data: isAdmin, error: unknown } = staff ? await caller.rpc("is_school_admin", { p_school_id: staff.school_id }) : { data: false, error: null };
    if (unknown && unknown.code !== "42501") throw unknown;
    // The same answer for "not yours" and "not there".
    if (!staff || !isAdmin) return json({ code: "not_allowed" }, 403);

    if (action === "create") return await create(staff, email, password, roles);
    return await change(staff, action === "email" ? { email } : { password });
  } catch (err) {
    console.error(`${action}:`, err);
    return json({ code: "unexpected_failure" }, 500);
  }
});
