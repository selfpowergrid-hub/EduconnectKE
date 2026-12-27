import { answer } from '../../lib/useLoad';
import { NOT_YET } from '../../lib/useParts';
import { books, SOURCES } from '../../lib/library';
import { count, inWords, kes } from '../../lib/format';
import { progressOf } from '../../lib/stockCount';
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
    const [figures, open, counts] = await Promise.all([
      answer(supabase.rpc('get_library_figures', { p_school_id: schoolId, p_today: today })),
      can('library.setup') ? answer(supabase.rpc('get_library_open_years', { p_school_id: schoolId })) : [],
      can('library.edit') ? answer(supabase.rpc('get_library_counts', { p_school_id: schoolId })) : [],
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
      }] : []), ...(counts || []).filter((one) => !one.finished_at).map((one) => ({
        id: `count-${one.id}`, title: `“${one.name}” is still being counted`, note: `${progressOf(one)} so far`, button: 'Go on', page: 'library-count', open: { count: one.id },
      })), ...(can('library.edit') && unpriced > 0 ? [{
        id: 'prices', title: `${count(unpriced, 'book title has', 'book titles have')} no price`, note: 'It is needed when a learner loses one', button: 'Open', page: 'library-titles', open: { show: 'unpriced' },
      }] : [])],
      news: latest.filter((one) => one.at >= weekAgo && !one.is_opening).map((one) => ({
        id: one.id, at: one.at, title: `${books(one.quantity)} received: ${one.titles > 1 ? count(one.titles, 'title') : one.title}${one.source === 'ministry' ? `, from the ${SOURCES.ministry}` : ''}`, page: 'library-received', open: { receipt: one.id },
      })),
    };
  },
};

/* ---- What is missing ---- */

const followUp = {
  id: 'library-follow-up',
  needs: 'library.see',
  tiles: [{ id: 'out', label: 'Given out', page: 'library-out' }],
  async ask({ schoolId, today, can }) {
    const figures = await answer(supabase.rpc('get_library_follow_up', { p_school_id: schoolId, p_today: today }));
    if (!figures) return { tiles: { out: NOT_YET } };
    const { out, given, returned, old, old_readers: readers, late, late_readers: lateReaders, open, worth } = figures;
    const moved = [given && `${given} given`, returned && `${returned} back`].filter(Boolean);
    return {
      tiles: { out: { value: out, note: moved.length ? `${inWords(moved)} today` : out ? 'books not returned' : 'every book is back' } },
      needs: can('library.edit') ? [
        ...(open ? [{ id: 'lost', title: `${count(open, 'lost book')} to decide about`, note: worth > 0 ? `Worth ${kes(worth)}: found, replaced or paid for?` : 'Found, replaced or paid for?', button: 'Open', page: 'library-lost' }] : []),
        ...(late ? [{ id: 'late', title: `${count(late, 'library book')} ${late === 1 ? 'is' : 'are'} late`, note: `With ${count(lateReaders, 'person', 'people')}`, button: 'See who', page: 'library-desk' }] : []),
        ...(old ? [{ id: 'old', title: `${count(old, 'textbook')} from an earlier year ${old === 1 ? 'is' : 'are'} not back`, note: `With ${count(readers, 'learner')}`, button: 'See who', page: 'library-out', open: { show: 'old' } }] : []),
      ] : [],
    };
  },
};

export default [stock, followUp];
