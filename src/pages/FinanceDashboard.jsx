import React, { useState, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { GRADE_CODE_TO_NAME } from '../lib/schoolLevels';
import { answer, answers, together, useLoad } from '../lib/useLoad';
import { feeLines, feePayments, receiptOf } from '../lib/feeBalance';
import { LoadNotice } from '../components/common/Loading';

const ACCOUNT_LABEL = {
  AR: 'Accounts Receivable',
  FEE_INCOME: 'Fee Income',
  CASH: 'Cash Collected',
  CONCESSION: 'Discounts & Waivers',
  BURSARY: 'Bursaries',
};

const kes = (n) => `KES ${Math.round(Number(n) || 0).toLocaleString()}`;

const sumOf = (amounts) => Object.values(amounts).reduce((sum, amount) => sum + Number(amount), 0);

const FinanceDashboard = ({ schoolConfig }) => {
  const [year, setYear] = useState(null); // the school's working year from Finance Settings, or this year
  const [invoices, setInvoices] = useState([]);
  const [lines, setLines] = useState([]);         // paid and waived per invoice (feeLines)
  const [payments, setPayments] = useState([]);
  const [students, setStudents] = useState([]);
  const [ledgerTotals, setLedgerTotals] = useState([]);
  const [glTotals, setGlTotals] = useState([]);   // GL trial balance for the year (income/expense strip)

  const id = schoolConfig?.id || null;
  const yearLoad = useLoad(id, () => answer(
    supabase.from('fee_settings').select('working_year').eq('school_id', id).maybeSingle()
  ), (settings) => setYear(settings?.working_year || new Date().getFullYear()));

  const figuresLoad = useLoad(id && year && `${id} ${year}`, () => {
    const inYear = { p_school_id: id, p_from: `${year}-01-01`, p_to: `${year}-12-31` };
    return answers({
      invoices: supabase.from('fee_invoices').select('id, student_id, term, total, status')
        .eq('school_id', id).eq('year', year),
      lines: feeLines(id, year),
      payments: feePayments(id, year),
      students: supabase.from('students').select('id, adm_no, first_name, last_name, level_id')
        .eq('school_id', id),
      ledger: supabase.rpc('get_fee_ledger_totals', inYear),
      gl: supabase.rpc('get_gl_trial_balance', inYear),
    });
  }, (got) => {
    setInvoices((got.invoices || []).filter(i => i.status !== 'cancelled'));
    setLines(got.lines || []);
    setPayments(got.payments || []);
    setStudents(got.students || []);
    setLedgerTotals(got.ledger || []);
    setGlTotals(Array.isArray(got.gl) ? got.gl : []);
  });
  const load = together(yearLoad, figuresLoad);

  const stats = useMemo(() => {
    const expected = invoices.reduce((s, i) => s + Number(i.total), 0);
    const collected = payments.filter(p => p.status === 'active').reduce((s, p) => s + Number(p.amount), 0);
    const concessions = lines.reduce((s, l) => s + sumOf(l.concessions), 0);
    const settled = lines.reduce((s, l) => s + sumOf(l.cash), concessions);
    const outstanding = expected - settled;
    const rate = expected > 0 ? Math.min(100, Math.round((settled / expected) * 100)) : 0;
    return { expected, collected, concessions, outstanding, rate };
  }, [invoices, lines, payments]);

  // Outstanding per grade (top 6, biggest arrears first)
  const arrearsByGrade = useMemo(() => {
    const studentById = Object.fromEntries(students.map(s => [s.id, s]));
    const expectedByGrade = {};
    invoices.forEach(i => {
      const g = studentById[i.student_id]?.level_id || '?';
      expectedByGrade[g] = (expectedByGrade[g] || 0) + Number(i.total);
    });
    const settledByGrade = {};
    lines.filter(l => l.status !== 'cancelled').forEach(l => {
      const g = studentById[l.student_id]?.level_id || '?';
      settledByGrade[g] = (settledByGrade[g] || 0) + sumOf(l.cash) + sumOf(l.concessions);
    });
    return Object.entries(expectedByGrade)
      .map(([g, exp]) => ({ grade: g, expected: exp, outstanding: exp - (settledByGrade[g] || 0) }))
      .filter(r => r.outstanding > 0.005)
      .sort((a, b) => b.outstanding - a.outstanding)
      .slice(0, 6);
  }, [invoices, lines, students]);

  const studentById = useMemo(() => Object.fromEntries(students.map(s => [s.id, s])), [students]);
  const recentPayments = payments.slice(0, 8);

  const ledgerBalanced = useMemo(() => {
    const d = ledgerTotals.reduce((s, r) => s + Number(r.debits), 0);
    const c = ledgerTotals.reduce((s, r) => s + Number(r.credits), 0);
    return { debits: d, credits: c, ok: Math.abs(d - c) < 0.01 };
  }, [ledgerTotals]);

  // Income vs expenses per the general ledger (Final Accounts Phase E strip).
  const glSummary = useMemo(() => {
    let income = 0, expense = 0;
    glTotals.forEach(r => {
      const net = Number(r.debits) - Number(r.credits);
      if (r.type === 'income') income -= net;       // income = net credit
      else if (r.type === 'expense') expense += net;
    });
    return { income, expense, surplus: income - expense };
  }, [glTotals]);

  // No figures at all rather than zeros that look like figures.
  if (load.status !== 'ready') return <LoadNotice load={load} />;

  return (
    <div style={{ paddingBottom: 40 }}>
      <p style={{ margin: '0 0 14px', fontSize: 14, color: '#51606F' }}>
        Figures for {year}. They change as invoices, payments and discounts are recorded.
      </p>

      {/* Stat tiles */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14, marginBottom: 20 }}>
        <Tile label="Expected (invoiced)" value={kes(stats.expected)} color="#1A5F9C" icon="🧾" />
        <Tile label="Cash collected" value={kes(stats.collected)} color="#1B6B3A" icon="💵" />
        <Tile label="Bursaries & discounts" value={kes(stats.concessions)} color="#6C3483" icon="🎁" />
        <Tile label="Outstanding" value={kes(stats.outstanding)} color="#C0392B" icon="⏳" />
        <Tile label="Collection rate" value={`${stats.rate}%`} color="#8A6A1F" icon="📈"
          sub={<div style={{ marginTop: 6, height: 6, background: '#F0F2F5', borderRadius: 3 }}>
            <div style={{ width: `${stats.rate}%`, height: '100%', background: '#1B6B3A', borderRadius: 3 }} />
          </div>} />
      </div>

      {/* Income vs expenses (general ledger) */}
      {(glSummary.income !== 0 || glSummary.expense !== 0) && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14, marginBottom: 20 }}>
          <Tile label={`Income ${year} (ledger)`} value={kes(glSummary.income)} color="#1B6B3A" icon="📥" />
          <Tile label={`Expenses ${year} (ledger)`} value={kes(glSummary.expense)} color="#C0392B" icon="📤" />
          <Tile label={glSummary.surplus >= 0 ? 'Surplus to date' : 'Deficit to date'}
            value={kes(Math.abs(glSummary.surplus))}
            color={glSummary.surplus >= 0 ? '#1B6B3A' : '#C0392B'} icon={glSummary.surplus >= 0 ? '✅' : '⚠️'} />
        </div>
      )}

      <div className="grid-1" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
        {/* Arrears by grade */}
        <div style={{ background: '#fff', border: '1px solid #E8EAF0', borderRadius: 12, padding: 18 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: '#8A8FA8', textTransform: 'uppercase', marginBottom: 12 }}>Top arrears by grade</div>
          {arrearsByGrade.length === 0 ? (
            <div style={{ color: '#8A8FA8', fontSize: 13, padding: '14px 0' }}>No outstanding balances on issued invoices. 🎉</div>
          ) : arrearsByGrade.map(r => (
            <div key={r.grade} style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 3 }}>
                <span style={{ fontWeight: 700, color: '#2a2421' }}>{GRADE_CODE_TO_NAME[r.grade] || r.grade}</span>
                <span style={{ fontWeight: 700, color: '#C0392B', fontFamily: 'monospace' }}>{kes(r.outstanding)}</span>
              </div>
              <div style={{ height: 6, background: '#F0F2F5', borderRadius: 3 }}>
                <div style={{ width: `${Math.min(100, (r.outstanding / r.expected) * 100)}%`, height: '100%', background: '#C0392B', borderRadius: 3, opacity: 0.75 }} />
              </div>
            </div>
          ))}
        </div>

        {/* Recent payments feed */}
        <div style={{ background: '#fff', border: '1px solid #E8EAF0', borderRadius: 12, padding: 18 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: '#8A8FA8', textTransform: 'uppercase', marginBottom: 12 }}>Recent payments</div>
          {recentPayments.length === 0 ? (
            <div style={{ color: '#8A8FA8', fontSize: 13, padding: '14px 0' }}>No payments recorded yet this year.</div>
          ) : recentPayments.map(p => {
            const s = studentById[p.student_id];
            const voided = p.status === 'voided';
            return (
              <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', borderBottom: '1px solid #F7F8FA', opacity: voided ? 0.55 : 1 }}>
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: '#2a2421' }}>
                    {s ? `${s.first_name || ''} ${s.last_name || ''}`.trim() : '—'}
                    {voided && <span style={{ marginLeft: 6, fontSize: 9, fontWeight: 800, color: '#C0392B' }}>VOID</span>}
                  </div>
                  <div style={{ fontSize: 10.5, color: '#8A8FA8' }}>
                    {new Date(p.paid_at).toLocaleDateString()} · {(p.method || '—').toUpperCase()}
                    {receiptOf(p) ? ` · ${receiptOf(p).receipt_no}` : ''}
                  </div>
                </div>
                <div style={{ fontWeight: 700, fontFamily: 'monospace', fontSize: 12.5, color: voided ? '#8A8FA8' : '#1B6B3A', textDecoration: voided ? 'line-through' : 'none' }}>
                  {kes(p.amount)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Ledger strip */}
      <div style={{ background: '#fff', border: '1px solid #E8EAF0', borderRadius: 12, padding: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: '#8A8FA8', textTransform: 'uppercase' }}>Double-entry ledger · {year}</div>
          <span style={{
            padding: '4px 12px', borderRadius: 999, fontSize: 11, fontWeight: 800,
            background: ledgerBalanced.ok ? '#E8F5EE' : '#FDF0ED',
            color: ledgerBalanced.ok ? '#1B6B3A' : '#C0392B',
          }}>
            {ledgerBalanced.ok ? '✓ Ledger balanced' : '⚠ Ledger imbalance — investigate'}
            {' '}(DR {Math.round(ledgerBalanced.debits).toLocaleString()} / CR {Math.round(ledgerBalanced.credits).toLocaleString()})
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
          {ledgerTotals.map(r => (
            <div key={r.account} style={{ padding: '10px 14px', background: '#F8FAFC', borderRadius: 10 }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: '#8A8FA8', textTransform: 'uppercase' }}>{ACCOUNT_LABEL[r.account] || r.account}</div>
              <div style={{ fontSize: 12, fontFamily: 'monospace', marginTop: 4, color: '#2a2421' }}>
                DR {Math.round(Number(r.debits)).toLocaleString()} · CR {Math.round(Number(r.credits)).toLocaleString()}
              </div>
            </div>
          ))}
          {ledgerTotals.length === 0 && (
            <div style={{ color: '#8A8FA8', fontSize: 13 }}>No ledger entries yet — they post automatically as you invoice and receipt.</div>
          )}
        </div>
      </div>
    </div>
  );
};

const Tile = ({ label, value, color, icon, sub }) => (
  <div style={{ background: '#fff', border: '1px solid #E8EAF0', borderRadius: 12, padding: '16px 18px' }}>
    <div style={{ fontSize: 11, fontWeight: 800, color: '#8A8FA8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{icon} {label}</div>
    <div style={{ fontSize: 20, fontWeight: 800, color, marginTop: 6, fontFamily: 'monospace' }}>{value}</div>
    {sub}
  </div>
);

export default FinanceDashboard;
