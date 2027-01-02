import { supabase } from '../lib/supabase';

// The school of a signed-in person, and what they may do there. The database works it out,
// from their roles and from what the school has switched on.
//
//   { status: 'ready', school, plan, person, roles, abilities, classes, copy }
//                           person: { id, full_name, email } from the staff list, or null for
//                           the school's own sign-in. The rest: see accessFor in src/modules
//                           copy: { complete, figures_at } for a school that keeps its records on its
//                           own computer. What is online is a copy, which nobody can change
//   { status: 'closed', school }   their sign-in was taken away
//   { status: 'new' }       no school yet: they are here to register one
//   { status: 'unlinked' }  they were given a sign-in, but are on no staff list any more
//   { status: 'outdated' }  the database does not have get_my_access() yet
//
// Throws when there is no answer. "Not there" and "could not ask" must never be mixed up: a
// dropped connection once showed a school's admin the form for a new school.
export async function findAccount(user) {
  // Without this person's sign-in the database would answer as if to a stranger.
  const { data: { session } } = await Promise.race([supabase.auth.getSession(), tooLate()]);
  if (session?.user?.id !== user.id) throw new Error('The sign-in could not be renewed.');

  const { data: found, error } = await supabase.rpc('get_my_access').abortSignal(AbortSignal.timeout(LONGEST));
  if (error?.code === 'PGRST202') {
    console.error('Run supabase/migrations/20261225130000_roles_and_departments.sql on this database first.');
    return { status: 'outdated' };
  }
  if (error) throw error;
  if (found) {
    const { school, person, roles, abilities, classes, copy } = found;
    if (!roles.length) return { status: 'closed', school: asConfig(school) };
    return { status: 'ready', school: asConfig(school), plan: school.plan || 'starter', person, roles, abilities, classes, copy: copy || null };
  }

  // Nothing found. Before saying so, have the server confirm who is asking.
  const { data, error: refused } = await supabase.auth.getUser();
  if (refused) throw refused;
  return { status: data.user.user_metadata?.staff_id ? 'unlinked' : 'new' };
}

// How long to wait for each answer. Supabase itself would try for a minute to renew a sign-in.
const LONGEST = 15000;
const tooLate = () => new Promise((_, reject) => { setTimeout(() => reject(new Error('No answer in time.')), LONGEST); });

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
  departments: row.departments || [],
  totalStudents: row.total_students,
  subscriptionCost: row.subscription_cost,
  login_code: row.login_code,
  schoolCode: row.school_code,
});
