import { count, dayOf, inWords, longDate } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { answer } from '../../lib/useLoad';

// What needs someone in Stores today. The overview itself has the figures.
const store = {
  id: 'stores-now',
  needs: 'stores.edit',
  async ask({ schoolId }) {
    const figures = await answer(supabase.rpc('get_store_figures', { p_school_id: schoolId }));
    if (!figures) return { needs: [] };
    const { low, expiring, uncounted } = figures;
    const need = (id, title, note, page, open) => ({ id, title, note, button: 'Open', page, open });
    return {
      needs: [
        ...(expiring.length ? [need('stores-expiring', expiring.length === 1 ? `${expiring[0].name} ${expiring[0].expires_on < dayOf() ? 'expired' : 'expires'} on ${longDate(expiring[0].expires_on)}` : `${count(expiring.length, 'item')} expire soon`, expiring.length === 1 ? 'Use it first' : inWords(expiring.map((one) => one.name)), 'stores-stock', { show: 'expiring' })] : []),
        ...(low.length ? [need('stores-low', low.length === 1 ? `${low[0]} is running low` : `${count(low.length, 'item')} are running low`, low.length === 1 ? 'Nobody asked for it yet' : `${inWords(low)}. Nobody asked for them yet`, 'stores-orders', { add: 'low' })] : []),
        ...(uncounted ? [need('stores-uncounted', `${count(uncounted, 'item is', 'items are')} not counted yet`, 'Until then the app cannot say how much there is', 'stores-first-count')] : []),
      ],
    };
  },
};

export default [store];
