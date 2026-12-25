import { supabase } from '../../lib/supabase';

const nameOf = (learner) => (learner ? `${learner.first_name || ''} ${learner.last_name || ''}`.trim() : '');
const kes = (amount) => `KES ${Number(amount).toLocaleString('en-KE')}`;

// Fee payments, by any part of the receipt number or of the reference, such as an M-PESA code.
export default {
  roles: ['accountant', 'bursar', 'auditor'],
  async find(text, { schoolId }) {
    const code = text.replace(/[%*\\]/g, '').trim();
    // A name is not a code, and one or two signs would match almost everything.
    if (code.length < 3 || /\s/.test(code)) return [];

    const learner = 'students(first_name, last_name)';
    const [byNumber, byReference] = await Promise.all([
      supabase.from('fee_receipts').select(`receipt_no, is_void, fee_payments(id, year, amount, ${learner})`)
        .eq('school_id', schoolId).ilike('receipt_no', `%${code}%`).order('receipt_no', { ascending: false }).limit(5),
      supabase.from('fee_payments').select(`id, year, amount, reference, status, ${learner}`)
        .eq('school_id', schoolId).ilike('reference', `%${code}%`).order('paid_at', { ascending: false }).limit(5),
    ]);
    if (byNumber.error || byReference.error) throw byNumber.error || byReference.error;

    const row = (label, payment, isVoid) => ({
      key: `payment ${payment.id}`,
      label,
      hint: [isVoid && 'Void', kes(payment.amount), nameOf(payment.students)].filter(Boolean).join(', '),
      page: 'fee-payments',
      open: { receipt: payment.id, year: payment.year },
    });
    const found = [
      ...byNumber.data.filter((r) => r.fee_payments).map((r) => row(r.receipt_no, r.fee_payments, r.is_void)),
      ...byReference.data.map((p) => row(p.reference, p, p.status === 'voided')),
    ];
    // A payment can match by both; show it once.
    return found.filter((r, i) => found.findIndex((other) => other.key === r.key) === i);
  },
};
