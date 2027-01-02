// Edge Function: parent-portal
//
// What a parent or guardian sees. They have no account: the code of the school, their phone
// number and the admission number of their child are the key.
//
//   { school_code, phone, adm_no, year?, bus_code? }
//       Gives the child with that admission number, if the phone number is that of one of its
//       parents or guardians: results of all years, the fees of one year, Sports when the
//       child takes part and the school shows it, and the school bus. Without a year it is the
//       year that the school works in (Finance settings).
//   { …, action: "bus", bus_code }                                           only the bus: { transport }
//   { …, action: "bus-away", bus_code, from, to, morning, afternoon, reason }  the child does not take it
//   { …, action: "bus-back", bus_code, id }                                  it does after all
//
// The bus also needs the bus code that the school gave to the family, because it says where the child
// is right now. Without it nothing of it goes out, but that there is one. Wrong codes are counted in
// the database (migration 20270115100000_transport_parents.sql).
//
// Only ever that one child. Other children with the same phone number are not looked up, so a
// shared or mistyped number never shows a child of another family. For a second child a parent
// gives its admission number too.
//
// What goes wrong is one of these codes:
//   no_school (404)   there is no school with this code
//   no_child (401)    the details do not match. It never says which of them is wrong
//   too_many (429)    too many wrong tries (migration 20261226140000_parent_tries.sql)
//   not_saved (422)   the absence was not taken. error says why, in words for the parent
// With anything else (500) something did not load. Nothing is left out without saying so: a
// parent would take it for "no marks" or "no fees".
//
// All of it is read with the service role, so the tables stay closed to people who are not
// signed in.
//
// figures_at says from when the figures are, when the school keeps its records on its own computer.
//
// The results go out as marks, exams, grades and counting rules. The page makes the scores from
// them with the same calculation as the pages of the school (src/lib/termResults.js).
//
// Deploy:
//   supabase functions deploy parent-portal --no-verify-jwt
//
// (--no-verify-jwt is required: parents are never signed in.)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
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

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// Wait for one question to the database, and give back its rows. Throws when it failed.
// deno-lint-ignore no-explicit-any
async function rows(question: PromiseLike<{ data: any; error: any }>) {
  const { data, error } = await question;
  if (error) throw error;
  return data;
}

// Mirrors public.normalize_phone(): 0712…, +254712…, 254712… and 712… are the same number.
function normalizePhone(text: string): string {
  const digits = text.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("254")) return "0" + digits.slice(3);
  return digits.length === 9 ? "0" + digits : digits;
}

// A phone box is free text and may hold two numbers: "0700 555 100 / 0711 555 100".
const hasPhone = (text: string | null, phone: string) =>
  (text || "").split(/[,;/|&]|\bor\b|\band\b/i).some((part) => normalizePhone(part) === phone);

const GRADE_LABEL: Record<string, string> = {
  pp1: "PP1", pp2: "PP2",
  g1: "Grade 1", g2: "Grade 2", g3: "Grade 3", g4: "Grade 4", g5: "Grade 5", g6: "Grade 6",
  g7: "Grade 7", g8: "Grade 8", g9: "Grade 9",
  g10: "Grade 10", g11: "Grade 11", g12: "Grade 12",
  f3: "Form 3", f4: "Form 4",
};

class Refused extends Error {
  constructor(public code: string, public status: number, public words = "") {
    super(code);
  }
}

type Asked = { code: string; phone: string; admNo: string; year: number | null; action: string; busCode: string | null };

// The number of this try, null when there is no limit yet, or a refusal.
async function startTry(schoolId: string, phone: string, admNo: string): Promise<number | null> {
  const { data, error } = await admin.rpc("start_parent_try", { p_school_id: schoolId, p_phone: phone, p_adm_no: admNo });
  if (error?.code === "PGRST202") {
    console.warn("No limit on tries: run the migration 20261226140000_parent_tries.sql");
    return null;
  }
  if (error) throw error;
  if (data === null) throw new Refused("too_many", 429);
  return data;
}

// The child and the guardian that these details belong to.
async function findChild(schoolId: string, phone: string, admNo: string) {
  const tried = await startTry(schoolId, phone, admNo);
  const found = await rows(
    admin.from("students")
      .select("id, adm_no, first_name, last_name, gender, level_id, stream_id, photo_path, parent_phone")
      .eq("school_id", schoolId)
      .in("adm_no", [...new Set([admNo, admNo.toUpperCase(), admNo.toLowerCase()])]),
  );
  // Admission numbers are the same in small letters, unless the school has both.
  const child = found.find((one: { adm_no: string }) => one.adm_no === admNo) || (found.length === 1 ? found[0] : null);
  if (!child) throw new Refused("no_child", 401);

  const guardians = await rows(admin.from("student_guardians").select("full_name, relationship, phone").eq("student_id", child.id));
  const guardian = guardians.find((one: { phone: string | null }) => hasPhone(one.phone, phone));
  // Learners who were added long ago have one phone number on their own record.
  if (!guardian && !hasPhone(child.parent_phone, phone)) throw new Refused("no_child", 401);

  // It was right, so it does not count as a try.
  if (tried !== null) await rows(admin.from("parent_tries").delete().eq("id", tried));
  return { child, guardian: guardian && { name: guardian.full_name || null, relationship: guardian.relationship || null } };
}

type Mark = { exam_id: string; subject_id: string; score: number | null; status: string | null; year: number; term: string; level_id: string };
type Exam = { id: string; name: string; term: string; level_id: string; total_marks: number | null; display_order: number | null };

// The marks of a child, and what it takes to make results of them.
async function resultsOf(schoolId: string, child: { id: string; level_id: string }) {
  const marks: Mark[] = await rows(
    admin.from("marks").select("exam_id, subject_id, score, status, year, term, level_id")
      .eq("student_id", child.id).order("year", { ascending: false }),
  );
  if (!marks.length) return { marks, exams: [], subjects: [], grades: [], policies: [], begun: [] };
  const levels = [...new Set(marks.map((m) => m.level_id))];
  const [exams, subjects, grades, policies] = await Promise.all([
    rows(admin.from("exams").select("id, name, term, level_id, total_marks, weight, display_order").eq("school_id", schoolId).in("level_id", levels)
      .order("display_order", { ascending: true, nullsFirst: false }).order("created_at", { ascending: true })),
    rows(admin.from("subjects").select("id, name, subject_group").in("id", [...new Set(marks.map((m) => m.subject_id))])),
    rows(admin.from("grading_systems").select("*").eq("school_id", schoolId)),
    rows(admin.from("aggregation_policies").select("*").eq("school_id", schoolId).in("level_category", levels)),
  ]);

  // The exams of the class that have begun, also those that this child has no mark in. A term
  // score goes by all of them.
  const terms = [...new Set(marks.filter((m) => m.level_id === child.level_id).map((m) => `${m.year} ${m.term}`))];
  const asked = terms.flatMap((id) => {
    const year = Number(id.split(" ")[0]);
    const term = id.slice(id.indexOf(" ") + 1);
    return exams.filter((e: Exam) => e.level_id === child.level_id && e.term === term).map((e: Exam) => ({ year, term, level_id: e.level_id, exam_id: e.id }));
  });
  const has = await Promise.all(asked.map(({ year, term, level_id, exam_id }) =>
    rows(admin.from("marks").select("exam_id").eq("exam_id", exam_id).eq("year", year).eq("term", term).eq("level_id", level_id)
      .not("score", "is", null).limit(1))
  ));
  return { marks, exams, subjects, grades, policies, begun: asked.filter((_, i) => has[i].length) };
}

// For the app as it was before the new portal, which shows a list of exams. It can go once
// nobody has that version open any more.
// deno-lint-ignore no-explicit-any
function listOfExams({ marks, exams, subjects }: { marks: Mark[]; exams: Exam[]; subjects: any[] }) {
  const lists = new Map();
  const isOneYear = new Set(marks.map((m) => m.year)).size < 2;
  marks.forEach((mark) => {
    const exam = exams.find((e) => e.id === mark.exam_id);
    if (!exam || mark.score === null) return;
    const id = `${exam.id} ${mark.year}`;
    if (!lists.has(id)) {
      lists.set(id, {
        exam_id: id, exam_name: exam.name, term: isOneYear ? exam.term : `${exam.term} ${mark.year}`,
        display_order: exam.display_order ?? 0, subjects: [], total_score: 0, total_possible: 0, year: mark.year,
      });
    }
    const list = lists.get(id);
    const outOf = exam.total_marks || 100;
    list.subjects.push({ subject: subjects.find((s) => s.id === mark.subject_id)?.name || "—", score: mark.score, total_marks: outOf });
    list.total_score += Number(mark.score);
    list.total_possible += outOf;
  });
  lists.forEach((list) => list.subjects.sort((a: { subject: string }, b: { subject: string }) => a.subject.localeCompare(b.subject)));
  return [...lists.values()].sort((a, b) => b.year - a.year || a.term.localeCompare(b.term) || a.display_order - b.display_order);
}

async function feesOf(childId: string, year: number) {
  const [fees, payers] = await Promise.all([
    rows(admin.rpc("get_student_fee_summary", { p_student_id: childId, p_year: year })),
    rows(admin.from("fee_payments").select("id, payer_name").eq("student_id", childId).eq("year", year)),
  ]);
  if (!fees) throw new Error("The fees did not come");
  const payerOf = new Map(payers.map((p: { id: string; payer_name: string | null }) => [p.id, p.payer_name]));
  return { ...fees, payments: (fees.payments || []).map((p: { id: string }) => ({ ...p, payer_name: payerOf.get(p.id) || null })) };
}

// What the child does in Sports. null: nothing to show (not switched on, not shown to parents, or
// the child never took part). When it does not load, the results and the fees still go out, and
// the page says that this is missing.
async function sportsOf(schoolId: string, childId: string) {
  const { data, error } = await admin.rpc("sport_for_parent", { p_school_id: schoolId, p_student_id: childId });
  if (!error) return data;
  if (error.code === "PGRST202") return null; // before the migration 20270106100000_sports_parents.sql
  console.error("parent-portal, sports:", error);
  return { failed: true };
}

// The school bus of the child, or { locked } when the bus code is missing or not right. null: nothing
// to show. As with Sports, the rest still goes out when it does not load.
async function busOf(schoolId: string, childId: string, busCode: string | null) {
  const { data, error } = await admin.rpc("transport_for_parent", { p_school_id: schoolId, p_student_id: childId, p_code: busCode });
  if (!error) return data;
  if (error.code === "PGRST202") return null; // before the migration 20270115100000_transport_parents.sql
  console.error("parent-portal, bus:", error);
  return { failed: true };
}

const isDay = (value: unknown) => typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(Date.parse(value));
const isId = (value: unknown) => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);

// What a parent does on the page of the bus. Gives the page as it is then.
// deno-lint-ignore no-explicit-any
async function busAction({ code, phone, admNo, action, busCode }: Asked, body: any) {
  const schoolId = await rows(admin.rpc("resolve_school_by_code", { p: code }));
  if (!schoolId) throw new Refused("no_school", 404);
  const { child, guardian } = await findChild(schoolId, phone, admNo);
  const who = { p_school_id: schoolId, p_student_id: child.id, p_code: busCode };
  if (action === "bus") return { transport: await busOf(schoolId, child.id, busCode) };

  if (action === "bus-away" ? !isDay(body.from) || !isDay(body.to) : !isId(body.id)) throw new Refused("not_saved", 422, "Look at the days again.");
  const by = guardian?.name ? `${guardian.name}${guardian.relationship ? ` (${guardian.relationship})` : ""}` : `A parent, ${phone}`;
  const { data, error } = action === "bus-away"
    ? await admin.rpc("transport_parent_away", {
      ...who, p_by: by, p_from: body.from, p_to: body.to, p_morning: body.morning === true, p_afternoon: body.afternoon === true,
      p_reason: typeof body.reason === "string" ? body.reason.slice(0, 1000) : null,
    })
    : await admin.rpc("transport_parent_back", { ...who, p_id: body.id });
  // P0001: the database says why, in words for the parent.
  if (error?.code === "P0001") throw new Refused("not_saved", 422, error.message);
  if (error) throw error;
  return { transport: data };
}

// A school may keep its records on its own computer, and send them when it has internet. Then the
// figures are from that moment, and the page says so. null: it works online.
async function copyTime(schoolId: string): Promise<string | null> {
  const { data, error } = await admin.rpc("school_copy_time", { p_school: schoolId });
  if (error?.code === "PGRST202") return null; // before the migration 20270127100000_school_copies.sql
  if (error) throw error;
  return data;
}

async function answer({ code, phone, admNo, year: wanted, busCode }: Asked) {
  const schoolId = await rows(admin.rpc("resolve_school_by_code", { p: code }));
  if (!schoolId) throw new Refused("no_school", 404);

  const { child, guardian } = await findChild(schoolId, phone, admNo);

  const [school, info, settings] = await Promise.all([
    rows(admin.from("school_registrations").select("school_name, school_code, phone, email, address, county").eq("id", schoolId).single()),
    rows(admin.from("school_information").select("logo_url, motto").eq("school_id", schoolId).limit(1)),
    rows(admin.from("fee_settings").select("working_year, current_term").eq("school_id", schoolId).maybeSingle()),
  ]);
  const today = new Date(Date.now() + 3 * 3600_000); // in Kenya
  const workingYear = settings?.working_year || today.getUTCFullYear();
  const year = wanted || workingYear;
  const byCalendar = year < today.getUTCFullYear() ? 3 : year > today.getUTCFullYear() ? 1 : Math.floor(today.getUTCMonth() / 4) + 1;

  const [results, fees, sports, transport, stream, photo, figuresAt] = await Promise.all([
    resultsOf(schoolId, child),
    feesOf(child.id, year),
    sportsOf(schoolId, child.id),
    busOf(schoolId, child.id, busCode),
    child.stream_id ? rows(admin.from("streams").select("name").eq("id", child.stream_id).maybeSingle()) : null,
    // The photos are private. This address works for an hour; without it the page shows initials.
    child.photo_path ? admin.storage.from("student-photos").createSignedUrl(child.photo_path, 3600) : null,
    copyTime(schoolId),
  ]);

  return {
    school: {
      name: school.school_name, school_code: school.school_code, phone: school.phone, email: school.email,
      address: school.address, county: school.county, logo_url: info[0]?.logo_url || null, motto: info[0]?.motto || null,
    },
    guardian: guardian || null,
    year,
    // The term that the fees of this year are due up to by now.
    term: year === workingYear && settings?.current_term ? settings.current_term : byCalendar,
    working_year: workingYear,
    figures_at: figuresAt,
    children: [{
      id: child.id,
      adm_no: child.adm_no,
      name: `${child.first_name || ""} ${child.last_name || ""}`.trim(),
      gender: child.gender,
      level_id: child.level_id,
      grade: GRADE_LABEL[child.level_id] || child.level_id,
      stream: stream?.name || null,
      photo_url: photo?.data?.signedUrl || null,
      facts: results,
      fees,
      sports,
      transport,
      results: listOfExams(results),
    }],
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ code: "method_not_allowed", error: "Method not allowed" }, 405);

  const body = await req.json().catch(() => null);
  const text = (name: string, longest: number) => {
    const value = body?.[name];
    return typeof value === "string" && value.length <= longest ? value.trim() : "";
  };
  const asked: Asked = {
    code: text("school_code", 32),
    phone: normalizePhone(text("phone", 40)),
    admNo: text("adm_no", 40),
    year: Number.isInteger(body?.year) && body.year >= 2000 && body.year <= 2100 ? body.year : null,
    action: text("action", 20),
    busCode: text("bus_code", 20) || null,
  };

  // error: a sentence, for the app as it was before.
  if (!asked.code) return json({ code: "no_school", error: "School code not recognised" }, 404);
  if (!asked.admNo || asked.phone.length < 9) return json({ code: "no_child", error: "Check the phone number and the admission number." }, 401);
  try {
    if (["bus", "bus-away", "bus-back"].includes(asked.action)) return json(await busAction(asked, body));
    return json(await answer(asked));
  } catch (err) {
    if (err instanceof Refused) {
      const words: Record<string, string> = {
        no_school: "School code not recognised",
        no_child: "Those details don't match our records. Check the phone number and admission number.",
        too_many: "Too many wrong tries. Try again later, or ask the school office.",
      };
      return json({ code: err.code, error: err.words || words[err.code] }, err.status);
    }
    console.error("parent-portal:", err);
    return json({ code: "unexpected_failure", error: "Something went wrong. Try again in a moment." }, 500);
  }
});
