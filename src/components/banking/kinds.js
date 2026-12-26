import { Banknote, Landmark, Smartphone } from 'lucide-react';

// The kinds of account that a school has.
//   fees    what it means when fees go to this one     number  what its number is called
export const KINDS = {
  bank: { name: 'Bank account', icon: Landmark, fees: 'Fees that are paid at the bank go here', number: 'Account number', example: 'Such as KCB fees account' },
  mpesa: { name: 'M-PESA', icon: Smartphone, fees: 'Fees that are paid by M-PESA go here', number: 'Paybill or till number', example: 'Such as M-PESA paybill' },
  petty_cash: { name: 'Cash', icon: Banknote, fees: 'Fees that are paid in cash go here', example: 'Such as petty cash box' },
};

// Where an entry in the ledger comes from.
export const SOURCES = {
  fees: 'Fees', manual: 'Entry by hand', bank_transfer: 'Moved between accounts',
  ap_bill: 'Bill', ap_bill_void: 'Bill made void', ap_payment: 'Supplier', ap_payment_void: 'Supplier payment made void',
  petty_expense: 'Petty cash', petty_expense_void: 'Petty cash made void', payroll: 'Payroll', payroll_payment: 'Salaries',
  statutory: 'Tax and funds', statutory_void: 'Tax and funds made void', year_close: 'End of the year', year_close_reversal: 'End of the year taken back',
};
export const sourceOf = (type) => SOURCES[type] || String(type || '').replace(/_/g, ' ');
