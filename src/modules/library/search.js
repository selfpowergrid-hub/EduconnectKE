import { className } from '../../lib/format';
import { books, STATES, placeOf } from '../../lib/library';
import { supabase } from '../../lib/supabase';

// Signs that mean something to the database in a search are taken out.
const wordsIn = (text) => text.replace(/[%*"\\]/g, ' ').split(/\s+/).filter(Boolean);

// Titles, by any part of their name, author or ISBN.
export const titles = {
  needs: 'library.see',
  finds: 'book',
  type: 'a title',
  async find(text, { schoolId }) {
    const words = wordsIn(text);
    if (words.join('').length < 2) return [];
    let query = supabase.from('library_titles').select('id, name, author, subject, level_ids').eq('school_id', schoolId);
    words.forEach((word) => {
      const digits = word.replace(/-/g, ''); // an ISBN is kept without its lines
      query = query.or(['name', 'author', 'isbn'].map((column) => `${column}.ilike."%${column === 'isbn' ? digits || word : word}%"`).join(','));
    });
    const { data, error } = await query.order('name').limit(6);
    if (error) throw error;
    return data.map((one) => ({ key: `title ${one.id}`, label: one.name, hint: [one.author, placeOf(one)].filter(Boolean).join(', '), page: 'library-title', open: { title: one.id } }));
  },
};

// One book, by the number in it. A scanner types that number.
export const copies = {
  needs: 'library.see',
  async find(text, { schoolId }) {
    const [number, ...more] = wordsIn(text);
    if (!number || more.length || !/\d/.test(number)) return [];
    const { data, error } = await supabase.from('library_copies').select('id, number, state, title_id, library_titles(name)')
      .eq('school_id', schoolId).ilike('number', `%${number.replaceAll('_', '\\_')}`).order('number').limit(5);
    if (error) throw error;
    return data.map((one) => ({ key: `copy ${one.id}`, label: `${one.number}: ${one.library_titles.name}`, hint: STATES[one.state].name, page: 'library-title', open: { title: one.title_id, copy: one.number } }));
  },
};

// A learner or one of the staff, for the books that they have. The database gives only the name with
// the class, or with the role.
export const readers = {
  needs: 'library.edit',
  finds: 'learner',
  type: 'a name',
  async find(text, { schoolId }) {
    if (wordsIn(text).join('').length < 2) return [];
    const { data, error } = await supabase.rpc('find_in_library', { p_school_id: schoolId, p_text: text });
    if (error) throw error;
    const has = (one) => (one.books ? `Has ${books(one.books)} of the Library` : 'Has no books of the Library');
    const learners = data.learners.slice(0, 5).map((one) => ({
      key: `reader ${one.id}`, label: one.name, hint: [has(one), className(one.level_id, one.stream)].join(', '),
      page: 'library-return', open: { class: one.level_id, stream: one.stream_id, reader: one.id },
    }));
    const staff = data.staff.slice(0, 3).map((one) => ({ key: `staff reader ${one.id}`, label: one.name, hint: [has(one), one.job].filter(Boolean).join(', '), page: 'library-desk', open: { staff: one.id } }));
    return [...learners, ...staff];
  },
};
