import { checkName, placeInWords } from '../../lib/assets';
import { countName } from '../../lib/counts';
import { longDate } from '../../lib/format';
import { toInWords } from '../../lib/issues';
import { amountInWords } from '../../lib/stores';
import { supabase } from '../../lib/supabase';

// Items, by any part of their name, kind or place.
export const items = {
  needs: 'stores.see',
  finds: 'item in the store',
  type: 'its name',
  async find(text, { schoolId }) {
    if (text.trim().length < 2) return [];
    const { data, error } = await supabase.rpc('find_in_stores', { p_school_id: schoolId, p_text: text });
    if (error) throw error;
    return data.map((one) => ({
      key: `item ${one.id}`, label: one.name, hint: [one.kind, !one.is_active ? 'no longer used' : one.quantity === null ? 'not counted yet' : amountInWords(one, one.quantity)].join(', '),
      page: 'stores-item', open: { item: one.id },
    }));
  },
};

// Deliveries, by their number, the delivery note, the order or who brought them.
export const deliveries = {
  needs: 'stores.see',
  finds: 'delivery',
  type: 'the number of its note',
  async find(text, { schoolId }) {
    if (text.trim().length < 3) return [];
    const { data, error } = await supabase.rpc('find_store_deliveries', { p_school_id: schoolId, p_text: text });
    if (error) throw error;
    return data.map((one) => ({
      key: `delivery ${one.id}`, label: one.grn_no, hint: [one.from || 'from the school farm', longDate(one.day), one.is_void && 'taken back'].filter(Boolean).join(', '),
      page: 'stores-deliveries', open: { delivery: one.id },
    }));
  },
};

// Issue vouchers, by their number, who got it, who took it, or the page in the signed book.
export const issues = {
  needs: 'stores.see',
  finds: 'issue voucher',
  type: 'its number, or who got it',
  async find(text, { schoolId }) {
    if (text.trim().length < 3) return [];
    const { data, error } = await supabase.rpc('find_store_issues', { p_school_id: schoolId, p_text: text });
    if (error) throw error;
    return data.map((one) => ({
      key: `issue ${one.id}`, label: one.siv_no, hint: [toInWords(one), longDate(one.day), one.is_void && 'taken back'].filter(Boolean).join(', '),
      page: 'stores-give', open: { issue: one.id },
    }));
  },
};

// Requests to order, by their number, their note or an item.
export const requests = {
  needs: 'stores.see',
  finds: 'request to order',
  type: 'its number, or an item',
  async find(text, { schoolId }) {
    if (text.trim().length < 3) return [];
    const { data, error } = await supabase.rpc('find_store_requests', { p_school_id: schoolId, p_text: text });
    if (error) throw error;
    return data.map((one) => ({
      key: `request ${one.id}`, label: one.req_no, hint: [one.items, longDate(one.day), one.is_void && 'taken back'].filter(Boolean).join(', '),
      page: 'stores-orders', open: { request: one.id },
    }));
  },
};

// Stock counts, checks of the asset register and what was written off, by their number, an item or the note.
export const checks = {
  needs: 'stores.see',
  finds: 'stock count, or what was written off',
  type: 'its number, or an item',
  async find(text, { schoolId }) {
    if (text.trim().length < 3) return [];
    const { data, error } = await supabase.rpc('find_store_checks', { p_school_id: schoolId, p_text: text });
    if (error) throw error;
    return data.map((one) => ({
      key: `${one.what} ${one.id}`, label: one.no, hint: [one.what === 'count' ? countName(one) : one.what === 'asset_check' ? checkName({ room: one.place }) : `Written off: ${one.items}`, longDate(one.day), one.is_void && 'taken back'].filter(Boolean).join(', '),
      ...(one.what === 'count' ? { page: 'stores-count', open: { count: one.id } } : one.what === 'asset_check' ? { page: 'stores-asset-check', open: { check: one.id } } : { page: 'stores-write-offs', open: { off: one.id } }),
    }));
  },
};

// Things on the asset register, by name, number, serial number, room or who answers for them.
export const assets = {
  needs: 'stores.see',
  finds: 'thing on the asset register',
  type: 'its name or number',
  async find(text, { schoolId }) {
    if (text.trim().length < 2) return [];
    const { data, error } = await supabase.rpc('find_store_assets', { p_school_id: schoolId, p_text: text });
    if (error) throw error;
    return data.map((one) => ({
      key: `asset ${one.id}`, label: one.name, hint: [one.asset_no, !one.quantity ? 'written off' : placeInWords(one), one.quantity > 1 && `${one.quantity} of them`].filter(Boolean).join(', '),
      page: 'stores-assets', open: { asset: one.id },
    }));
  },
};
