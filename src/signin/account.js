import { supabase } from '../lib/supabase';

// The school of a signed-in person, and what they are there.
//
//   { status: 'ready', school, plan, role, teacherInfo }   role 'admin', or 'teacher' for
//                         everyone on the staff list; teacherInfo.app_role is their job
//   { status: 'new' }     no school yet: they are here to register one
//   { status: 'unlinked' }   they were given a sign-in, but are on no staff list any more
//
// Throws when any answer is missing. "Not there" and "could not ask" must never be mixed
// up: a dropped connection once showed a school's admin the form for a new school.
export async function findAccount(user) {
  // Without this person's sign-in the database would answer as if to a stranger: no error,
  // and nothing found.
  const { data: { session } } = await Promise.race([supabase.auth.getSession(), tooLate()]);
  if (session?.user?.id !== user.id) throw new Error('The sign-in could not be renewed.');

  const [school, staff] = await Promise.all([
    one(supabase.from('school_registrations').select('*').or(`email.eq."${user.email}",user_id.eq.${user.id}`)),
    one(supabase.from('staff').select('id, full_name, school_id, email, app_role').eq('auth_user_id', user.id)),
  ]);
  if (school) return { status: 'ready', school: asConfig(school), plan: school.plan || 'starter', role: 'admin', teacherInfo: null };

  if (staff) {
    const [place, assignments] = await Promise.all([
      one(supabase.from('school_registrations').select('*').eq('id', staff.school_id)),
      rows(supabase.from('teacher_assignments').select('*').eq('teacher_staff_id', staff.id)),
    ]);
    if (!place) return { status: 'unlinked' };
    return {
      status: 'ready',
      school: asConfig(place),
      plan: place.plan || 'starter',
      role: 'teacher',
      teacherInfo: { staff_id: staff.id, full_name: staff.full_name, email: staff.email, app_role: staff.app_role || 'teacher', assignments },
    };
  }

  // Nothing found. Before saying so, have the server confirm who is asking.
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  return { status: data.user.user_metadata?.staff_id ? 'unlinked' : 'new' };
}

// How long to wait for each answer. Supabase itself would try for a minute to renew a sign-in.
const LONGEST = 15000;
const tooLate = () => new Promise((_, reject) => { setTimeout(() => reject(new Error('No answer in time.')), LONGEST); });

async function rows(query) {
  const { data, error } = await query.abortSignal(AbortSignal.timeout(LONGEST));
  if (error) throw error;
  return data;
}

const one = async (query) => (await rows(query.limit(1)))[0] || null;

// The names the pages use for the columns of school_registrations.
const asConfig = (row) => ({
  id: row.id,
  schoolName: row.school_name,
  regNumber: row.reg_number,
  county: row.county,
  subCounty: row.sub_county,
  email: row.email,
  phone: row.phone,
  address: row.address,
  schoolType: row.school_type,
  modules: row.activated_modules,
  totalStudents: row.total_students,
  subscriptionCost: row.subscription_cost,
  login_code: row.login_code,
  schoolCode: row.school_code,
});
