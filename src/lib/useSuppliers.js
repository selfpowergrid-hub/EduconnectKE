import { useState } from 'react';
import { sum } from '../modules/finance/amounts';
import { get } from './saving';
import { supabase } from './supabase';
import { answer, useLoad } from './useLoad';

// Everything about the money that goes to suppliers: who they are, their bills, what was paid,
// the orders, and petty cash. The lists are whole, and what is still owed is worked out from
// them here, so that no two places on the page can say something else. In a school that uses Stores
// it also knows which goods were accepted.

export const BILL = {
  draft: { name: 'Draft', tone: 'neutral' }, posted: { name: 'Not paid', tone: 'warn' }, part_paid: { name: 'Part paid', tone: 'warn' },
  paid: { name: 'Paid', tone: 'good' }, void: { name: 'Void', tone: 'bad' },
};
// How far the goods are. 'in' is what should be.
export const GOODS = { not: { name: 'Goods not here yet', tone: 'warn' }, part: { name: 'Part of the goods is here', tone: 'warn' }, in: { name: 'Goods accepted', tone: 'good' } };
export const ORDER = { open: { name: 'Open', tone: 'info' }, billed: { name: 'Billed', tone: 'good' }, cancelled: { name: 'Cancelled', tone: 'bad' } };

const byName = (a, b) => a.name.localeCompare(b.name);
const cents = (amount) => Math.round(amount * 100) / 100;
const isOwed = (bill) => bill.status === 'posted' || bill.status === 'part_paid';
const latest = (...keys) => (a, b) => { const key = keys.find((one) => a[one] !== b[one]); return key ? (a[key] < b[key] ? 1 : -1) : 0; };

export function useSuppliers(schoolId) {
  const [data, setData] = useState(null);
  const ask = async () => {
    const of = (table, columns = '*') => get(supabase.from(table).select(columns).eq('school_id', schoolId));
    const [suppliers, bills, payments, orders, vouchers, banks, ledger, goods] = await Promise.all([
      of('suppliers'),
      of('supplier_invoices', '*, supplier_payment_allocations(amount, payment_id)'),
      of('supplier_payments', '*, supplier_payment_allocations(amount, invoice_id)'),
      of('purchase_orders'), of('expense_vouchers'),
      of('bank_accounts', 'id, name, kind, gl_account_id, is_active'),
      of('gl_accounts', 'id, code, name, type, is_active'),
      answer(supabase.rpc('get_goods_for_bills', { p_school_id: schoolId })),
    ]);
    return { suppliers, bills, payments, orders, vouchers, banks, ledger, goods };
  };
  const load = useLoad(schoolId, ask, setData);
  if (!data) return { load, schoolId };

  const bills = data.bills.map((bill) => {
    const paid = cents(sum(bill.supplier_payment_allocations, (row) => Number(row.amount)));
    return { ...bill, total: Number(bill.total), paid, open: isOwed(bill) ? cents(bill.total - paid) : 0 };
  }).sort(latest('bill_date', 'created_at'));
  const payments = data.payments.map((payment) => ({
    ...payment, amount: Number(payment.amount), ahead: payment.status === 'active' ? cents(payment.amount - sum(payment.supplier_payment_allocations, (row) => Number(row.amount))) : 0,
  })).sort(latest('paid_at', 'created_at'));
  const find = (rows) => { const all = new Map(rows.map((row) => [row.id, row])); return (id) => all.get(id); };
  const [bill, order, bank, head] = [bills, data.orders, data.banks, data.ledger].map(find);
  const suppliers = data.suppliers.map((one) => ({
    ...one, owed: cents(sum(bills.filter((row) => row.supplier_id === one.id), (row) => row.open)), ahead: cents(sum(payments.filter((row) => row.supplier_id === one.id), (row) => row.ahead)),
  })).sort(byName);
  const goods = data.goods || { is_on: false, needs_goods: false, items: [], orders: [], bills: [], waiting: [], requests: [] };
  const [item, orderGoods, billGoods] = [goods.items, goods.orders, goods.bills].map(find);
  const isBank = new Set(data.banks.map((one) => one.gl_account_id));

  return {
    load, schoolId, suppliers, bills, payments, bill, order, bank, head,
    supplier: find(suppliers),
    orders: [...data.orders].sort(latest('order_date', 'created_at')),
    vouchers: [...data.vouchers].sort(latest('expense_date', 'created_at')),
    banks: data.banks.filter((one) => one.is_active).sort(byName),
    // What can be bought. Money that moves to another account is no cost: see Banking and cash.
    heads: data.ledger.filter((one) => one.is_active && ['expense', 'asset'].includes(one.type) && !isBank.has(one.id)).sort((a, b) => (a.code < b.code ? -1 : 1)),
    // An order can have several bills. The last one closes it. The oldest stands first.
    billsOf: (orderId) => bills.filter((one) => one.purchase_order_id === orderId && one.status !== 'void').reverse(),
    // isOn: the school uses Stores. waiting: deliveries that no bill charges for yet
    goods: {
      requests: goods.requests || [], // what the store asks for and is on no order yet
      isOn: goods.is_on, isRule: goods.needs_goods, items: goods.items, item, waiting: goods.waiting,
      ofOrder: (id) => orderGoods(id), ofBill: (id) => billGoods(id), isMissing: (id) => ['not', 'part'].includes(billGoods(id)?.goods),
    },
    // After a save. When this fails, the save did not: the page says that the list is old.
    refresh: load.reload,
    fresh: async (table, columns) => get(supabase.from(table).select(columns || '*').eq('school_id', schoolId)),
  };
}

// How overdue the bills were on a day, by supplier. Only what was paid until that day counts.
export function overdueOn(day, { suppliers, bills, payments }) {
  const paidOn = new Map(payments.map((one) => [one.id, one.paid_at]));
  const age = (bill) => Math.round((new Date(`${day}T00:00Z`) - new Date(`${bill.due_date || bill.bill_date}T00:00Z`)) / 86400000);
  const column = (days) => (days <= 0 ? 'current' : days <= 30 ? 'd1_30' : days <= 60 ? 'd31_60' : days <= 90 ? 'd61_90' : 'd90_plus');
  return suppliers.map((one) => {
    const row = { id: one.id, name: one.name, current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90_plus: 0, total: 0 };
    bills.filter((bill) => bill.supplier_id === one.id && !['draft', 'void'].includes(bill.status) && bill.bill_date <= day).forEach((bill) => {
      const open = cents(bill.total - sum(bill.supplier_payment_allocations.filter((part) => paidOn.get(part.payment_id) <= day), (part) => Number(part.amount)));
      row[column(age(bill))] += open;
      row.total += open;
    });
    return row;
  }).filter((row) => row.total > 0.005);
}
