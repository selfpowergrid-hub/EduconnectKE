// For the pages about departments, roles and sign-ins: ask the database, and say what went
// wrong. Only an administrator gets there, so an answer that is refused is an error too.
export async function get(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

// A sentence for the person. When the database says no, it says why (staff_access and
// set_role_level in supabase/migrations/20261225130000).
export function saveProblem(error) {
  console.error('Not saved:', error);
  if (['P0001', '42501'].includes(error.code)) return `It was not saved. ${error.message}.`;
  return 'It was not saved. Check your internet connection, then try again.';
}
