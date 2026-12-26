// For pages that set something up: ask the database, and say what went wrong. Only someone
// who may change the page gets there, so an answer that is refused is an error too.
export async function get(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

// A sentence for the person. When the database says no, it says why (staff_access and
// set_role_level in supabase/migrations/20261225130000).
//   same   what to say when there is one like it already
export function saveProblem(error, { same = 'There is one like it already.' } = {}) {
  console.error('Not saved:', error);
  if (['P0001', '42501'].includes(error.code)) return `It was not saved. ${error.message}.`;
  if (error.code === '23505') return `It was not saved. ${same}`;
  if (error.code === '23503') return 'It was not changed, because something else in the app still uses it.';
  if (error.code) return 'It was not saved. Open the page again, then try once more.'; // the database did answer
  return 'It was not saved. Check your internet connection, then try again.';
}
