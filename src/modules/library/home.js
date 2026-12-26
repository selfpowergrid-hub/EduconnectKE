import { answer } from '../../lib/useLoad';
import { NOT_YET } from '../../lib/useParts';
import { books, SOURCES } from '../../lib/library';
import { count, inWords } from '../../lib/format';
import { supabase } from '../../lib/supabase';

/* ---- How many books there are, and what came in ---- */

const stock = {
  id: 'library-stock',
  needs: 'library.see',
  tiles: [
    { id: 'books', label: 'Books', main: true, page: 'library-titles' },
    { id: 'received', label: 'Came in this year', page: 'library-received' },
  ],
  async ask({ schoolId, today, weekAgo, can }) {
    const [figures, open] = await Promise.all([
      answer(supabase.rpc('get_library_figures', { p_school_id: schoolId, p_today: today })),
      can('library.setup') ? answer(supabase.rpc('get_library_open_years', { p_school_id: schoolId })) : [],
    ]);
    if (!figures) return { tiles: { books: NOT_YET, received: NOT_YET } };
    const { stock: all, titles, unpriced, received, latest } = figures;
    return {
      tiles: {
        books: { value: all, note: `of ${count(titles, 'title')}` },
        received: { value: received, note: received ? 'new books' : 'nothing yet' },
      },
      needs: [...(open?.length ? [{
        id: 'close-year', title: `The textbook report of ${inWords([...open].sort(), 9)} is not closed yet`, note: 'Close it before the learners move to their new classes', button: 'Open', page: 'library-year', open: { year: Math.min(...open) },
      }] : []), ...(can('library.edit') && unpriced > 0 ? [{
        id: 'prices', title: `${count(unpriced, 'book title has', 'book titles have')} no price`, note: 'It is needed when a learner loses one', button: 'Open', page: 'library-titles', open: { show: 'unpriced' },
      }] : [])],
      news: latest.filter((one) => one.at >= weekAgo && !one.is_opening).map((one) => ({
        id: one.id, at: one.at, title: `${books(one.quantity)} received: ${one.titles > 1 ? count(one.titles, 'title') : one.title}${one.source === 'ministry' ? `, from the ${SOURCES.ministry}` : ''}`, page: 'library-received', open: { receipt: one.id },
      })),
    };
  },
};

export default [stock];
