import { checkName, checkProgress, resultInWords } from '../../lib/assets';
import { countName, progressOf } from '../../lib/counts';
import { count, dayOf, inWords, longDate } from '../../lib/format';
import { mealName } from '../../lib/kitchen';
import { supabase } from '../../lib/supabase';
import { answer } from '../../lib/useLoad';

// What needs someone in Stores today. The overview itself has the figures.
const store = {
  id: 'stores-now',
  needs: 'stores.edit',
  async ask({ schoolId, can }) {
    const figures = await answer(supabase.rpc('get_store_figures', { p_school_id: schoolId }));
    if (!figures) return { needs: [] };
    const { low, expiring, uncounted, counts, write_offs: offs, food = [], assets } = figures;
    const mayFinish = can('stores.setup');
    const [waiting, going] = [counts.filter((one) => one.is_handed_in), counts.filter((one) => !one.is_handed_in)];
    const need = (id, title, note, page, open) => ({ id, title, note, button: 'Open', page, open });
    return {
      needs: [
        ...(food.length ? [need('stores-food', food.length === 1 ? `${mealName(food[0])} is not given out yet` : `Food for ${count(food.length, 'meal')} is not given out yet`, food.length === 1 ? 'The menu has it for today' : inWords(food.map(mealName), 5), 'stores-kitchen')] : []),
        ...(mayFinish ? waiting.map((one) => need(`stores-count-${one.id}`, `${countName(one)}: the numbers are in`, `${one.count_no}. Look at what differs, and finish it`, 'stores-count', { count: one.id })) : []),
        ...(mayFinish && offs.length ? [need('stores-off', `${offs.length === 1 ? `${offs[0].off_no} waits` : `${offs.length} papers wait`} to be written off`, offs.length === 1 ? 'It stays where it is until you agree' : 'They stay where they are until you agree', 'stores-write-offs', offs.length === 1 ? { off: offs[0].id } : undefined)] : []),
        ...going.map((one) => need(`stores-count-${one.id}`, `${countName(one)} is not finished`, `${progressOf(one)}, ${one.count_no}`, 'stores-count', { count: one.id })),
        ...(expiring.length ? [need('stores-expiring', expiring.length === 1 ? `${expiring[0].name} ${expiring[0].expires_on < dayOf() ? 'expired' : 'expires'} on ${longDate(expiring[0].expires_on)}` : `${count(expiring.length, 'item')} expire soon`, expiring.length === 1 ? 'Use it first' : inWords(expiring.map((one) => one.name)), 'stores-stock', { show: 'expiring' })] : []),
        ...(low.length ? [need('stores-low', low.length === 1 ? `${low[0]} is running low` : `${count(low.length, 'item')} are running low`, low.length === 1 ? 'Nobody asked for it yet' : `${inWords(low)}. Nobody asked for them yet`, 'stores-orders', { add: 'low' })] : []),
        ...(assets?.checks || []).filter((one) => one.is_handed_in === mayFinish || !one.is_handed_in).map((one) => (one.is_handed_in
          ? need(`stores-check-${one.id}`, `${checkName(one)} is handed in`, `${one.check_no}. Look at what is missing, and finish it`, 'stores-asset-check', { check: one.id })
          : need(`stores-check-${one.id}`, `${checkName(one)} is not finished`, `${checkProgress(one)}, ${one.check_no}`, 'stores-asset-check', { check: one.id }))),
        ...(assets?.due && !assets.checks.length ? [need('stores-assets-due', `The asset register is due for its yearly check`, `${count(assets.due, 'line was', 'lines were')} not looked at for a year`, 'stores-asset-checks')] : []),
        ...(assets?.missing ? [need('stores-assets-missing', `${resultInWords({ missing: assets.missing })} since the last check`, 'Look for it, or write it off as lost', 'stores-assets', { show: 'missing' })] : []),
        ...(uncounted ? [need('stores-uncounted', `${count(uncounted, 'item is', 'items are')} not counted yet`, 'Until then the app cannot say how much there is', 'stores-first-count')] : []),
      ],
    };
  },
};

export default [store];
