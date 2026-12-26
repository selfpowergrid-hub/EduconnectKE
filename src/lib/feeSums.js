// The sums behind feeBalance.js: from the rows of the database to what each learner was
// charged, has paid and still owes. Nothing here asks the database for anything.
//
// The database works out the same for invoices and for the parent portal, in fee_amounts()
// (migration 20261226110000): change one, change both.

// The rows that count, from the answers to feeQueries().
export function feeFacts(got) {
  const paid = {}; // learner -> everything paid
  (got.payments || []).forEach(p => {
    if (p.status === 'voided') return;
    paid[p.student_id] = (paid[p.student_id] || 0) + Number(p.amount);
  });
  return {
    structures: (got.structures || []).filter(r => (r.status || 'published') === 'published'),
    voteheads: Object.fromEntries((got.voteheads || []).map(v => [v.id, v])),
    categories: got.categories || [],
    studentCategories: got.studentCategories || [],
    studentCharges: got.studentCharges || [],
    openingBalances: got.openingBalances || [],
    openingCredits: got.openingCredits || [],
    extras: got.extras || [],
    paid,
    adjustments: got.adjustments || [],
    bursaries: got.bursaries || [],
    invoices: got.invoices || [],
    lines: got.lines || [],
    allocationMode: got.settings?.allocation_mode || 'priority',
    currentTerm: got.settings?.current_term ? String(got.settings.current_term) : '', // '' = by calendar
  };
}

// The rows of each learner, so that nobody's are looked for among everyone's: rowsOf(learner)
function byLearner(rows) {
  const found = {};
  rows.forEach(r => { (found[r.student_id] ||= []).push(r); });
  return (s) => found[s.id] || [];
}

// Boarder = the explicit boarding_status (falls back to dorm for old rows).
export const isBoarder = (s) => (s.boarding_status || (s.dorm_id ? 'boarder' : 'day')) === 'boarder';

export function feeBalances({
  structures, voteheads, categories, studentCategories, studentCharges, openingBalances, openingCredits, extras,
  paid, adjustments, bursaries, invoices, lines, allocationMode, currentTerm,
}) {
  const categoriesOf = byLearner(studentCategories);
  const chargesOf = byLearner(studentCharges);
  const openingOf = byLearner(openingBalances);
  const extrasOf = byLearner(extras);

  // A student's fee category. Rule: UNSPECIFIED students stay on the plain
  // "All students" sheet. Category pricing applies only via explicit
  // assignment, or the Boarder admission toggle (an explicit specification —
  // 'day' is merely the default and implies nothing).
  // A student's effective fee category FOR A GIVEN TERM. A special-category
  // assignment (student_fee_categories) applies only in the terms it covers
  // (t1/t2/t3), so a term-only special structure stops billing after that term.
  // Outside those terms — and for students with no assignment — we fall back to
  // the legacy standing field, then the boarder/day default.
  const categoryForTerm = (s, term) => {
    const sfc = categoriesOf(s).find(x => x[`t${term}`]);
    if (sfc) return sfc.category_id;
    if (s.fee_category_id) return s.fee_category_id;
    if (isBoarder(s)) return categories.find(c => c.kind === 'boarder')?.id || null;
    return null;
  };

  // Effective price sheet for a student: their grade's published rows where
  // the votehead is active and in scope, with a category-specific row
  // REPLACING the "All students" row for the same votehead.
  // The student's effective price sheet. Each votehead's t1/t2/t3 are resolved
  // INDEPENDENTLY per term against that term's category (categoryForTerm), so a
  // special structure that only charges e.g. Term 2 adds its amount to t2 only
  // and leaves t1/t3 on the student's normal category. For a student with no
  // special assignment this collapses to exactly the previous behaviour.
  // Class price sheet (shared + per-term category, scope-filtered) WITHOUT the
  // student's personal charges — term-aware baseline used by both the balance
  // math and the personal-charges modal.
  const baseRowsFor = (s) => {
    const merged = new Map(); // voteheadId -> { votehead_id, t1, t2, t3 }
    const ensure = (vhId) => {
      if (!merged.has(vhId)) merged.set(vhId, { votehead_id: vhId, t1: 0, t2: 0, t3: 0 });
      return merged.get(vhId);
    };
    [1, 2, 3].forEach(term => {
      const cat = categoryForTerm(s, term);
      // shared ("All students") first, then this term's category rows override.
      [false, true].forEach(specificPass => {
        structures.forEach(r => {
          if (r.fee_level !== s.level_id) return;
          const isSpecific = !!r.category_id;
          if (isSpecific !== specificPass) return;
          if (isSpecific && r.category_id !== cat) return;
          const vh = voteheads[r.votehead_id];
          if (vh) {
            if (vh.is_active === false) return;
            const scope = vh.applies_to || 'all';
            if (scope === 'boarders' && !isBoarder(s)) return;
            if (scope === 'day' && isBoarder(s)) return;
          }
          ensure(r.votehead_id)[`t${term}`] = Number(r[`t${term}`]) || 0;
        });
      });
    });
    return merged;
  };

  const effectiveRowsFor = (s) => {
    const merged = baseRowsFor(s);
    // student-specific overrides apply across all terms (personal charges).
    chargesOf(s).forEach(r => {
      const vh = voteheads[r.votehead_id];
      if (vh && vh.is_active !== false) {
        merged.set(r.votehead_id, {
          votehead_id: r.votehead_id,
          t1: Number(r.t1) || 0, t2: Number(r.t2) || 0, t3: Number(r.t3) || 0,
          fee_level: s.level_id,
        });
      }
    });
    // Manual opening balances (mid-year adoption): a lump per votehead, placed in the
    // term of the invoice it is on, or before that in the school's current working
    // term. 'replace' makes it the ONLY bill (the structure and any category are
    // ignored); 'add' bills it on top.
    const obs = openingOf(s);
    if (obs.length) {
      if (obs.some(o => o.mode === 'replace')) merged.clear();
      obs.forEach(o => {
        const vh = voteheads[o.votehead_id];
        if (!vh || vh.is_active === false) return;
        const tk = `t${Number(o.term) || Number(currentTerm) || 1}`;
        const row = merged.get(o.votehead_id) || { votehead_id: o.votehead_id, t1: 0, t2: 0, t3: 0, fee_level: s.level_id };
        row[tk] = Number(row[tk] || 0) + Number(o.amount);
        merged.set(o.votehead_id, row);
      });
    }
    return [...merged.values()];
  };

  // What was added to their invoices by hand. It is not part of the fee structure, so it is
  // not in effectiveRowsFor(), and an invoice that is still to be made does not have it.
  const extraFor = (s, term) => extrasOf(s).filter(e => Number(e.term) === term).reduce((sum, e) => sum + Number(e.amount), 0);

  const billedInTerm = (s, term) => effectiveRowsFor(s).reduce((sum, r) => sum + Number(r[`t${term}`]), 0) + extraFor(s, term);
  const billedFor = (s) => effectiveRowsFor(s)
    .reduce((sum, r) => sum + Number(r.t1) + Number(r.t2) + Number(r.t3), 0)
    + extrasOf(s).reduce((sum, e) => sum + Number(e.amount), 0);
  const paidFor = (s) => paid[s.id] || 0;

  // Active discounts/waivers + bursaries reduce the balance alongside cash.
  const concessions = {};
  adjustments.forEach(a => { if (a.status === 'active') concessions[a.student_id] = (concessions[a.student_id] || 0) + Number(a.amount); });
  bursaries.forEach(b => { if (b.status === 'active') concessions[b.student_id] = (concessions[b.student_id] || 0) + Number(b.amount); });
  const concessionFor = (s) => concessions[s.id] || 0;

  // Brought-forward prepayment (money on account) reduces the balance like a
  // settlement — same side as cash and concessions.
  const credits = {};
  openingCredits.forEach(c => { credits[c.student_id] = (credits[c.student_id] || 0) + Number(c.amount); });
  const openingCreditFor = (s) => credits[s.id] || 0;

  const balanceFor = (s) => billedFor(s) - paidFor(s) - concessionFor(s) - openingCreditFor(s);

  // The terms a student has real invoices for (non-cancelled).
  const invoiced = {};
  invoices.forEach(i => {
    if (i.status === 'cancelled') return;
    (invoiced[i.student_id] = invoiced[i.student_id] || new Set()).add(Number(i.term));
  });
  const invoicedTermsFor = (s) => invoiced[s.id] || new Set();

  // Real per-student, per-term, per-votehead settlement from the invoices.
  //   real[sid].cash[term][vhId], real[sid].conc[term][vhId]
  const settled = {};
  lines.forEach(({ student_id: sid, term, cash, concessions }) => {
    const bucket = (settled[sid] = settled[sid] || { cash: {}, conc: {} });
    const add = (kind, amounts) => Object.entries(amounts).forEach(([vhId, amount]) => {
      const t = (bucket[kind][term] = bucket[kind][term] || {});
      t[vhId] = (t[vhId] || 0) + Number(amount);
    });
    add('cash', cash);
    add('conc', concessions);
  });

  // The full per-student breakdown: owed / paid / balance by term and votehead.
  // Real settlement is used where invoices exist; the rest of the student's
  // cash is distributed virtually by the school's allocation mode.
  const breakdownFor = (s) => {
    const applicable = effectiveRowsFor(s)
      .map(r => ({ ...r, vh: voteheads[r.votehead_id] }))
      .filter(({ vh }) => !!vh)
      .sort((a, b) => (a.vh?.priority ?? 999) - (b.vh?.priority ?? 999)
        || (a.vh?.display_order ?? 0) - (b.vh?.display_order ?? 0));
    // Charges added by hand come last, in one line. "custom" is their name in feeLines().
    const added = extrasOf(s);
    if (added.length) {
      applicable.push({
        votehead_id: 'custom', t1: extraFor(s, 1), t2: extraFor(s, 2), t3: extraFor(s, 3),
        vh: { code: '', priority: 999 },
      });
    }
    const nameOfExtras = (term) => [...new Set(added.filter(e => Number(e.term) === term).map(e => e.description))].join(', ');

    // owed[term][vhId]
    const owed = { 1: {}, 2: {}, 3: {} };
    applicable.forEach(r => {
      owed[1][r.votehead_id] = Number(r.t1);
      owed[2][r.votehead_id] = Number(r.t2);
      owed[3][r.votehead_id] = Number(r.t3);
    });

    const real = settled[s.id] || { cash: {}, conc: {} };
    const cashReal = (t, vh) => (real.cash[t] && real.cash[t][vh]) || 0;
    const concReal = (t, vh) => (real.conc[t] && real.conc[t][vh]) || 0;

    // Virtual pool = total active cash not tied to real allocations.
    const totalCash = paidFor(s);
    let totalCashReal = 0;
    [1, 2, 3].forEach(t => Object.values(real.cash[t] || {}).forEach(v => { totalCashReal += v; }));
    let pool = Math.max(0, totalCash - totalCashReal);

    // Cells needing virtual cash: owed minus real cash minus concession, >0.
    const cells = [];
    applicable.forEach(r => {
      [1, 2, 3].forEach(t => {
        const remaining = (owed[t][r.votehead_id] || 0) - cashReal(t, r.votehead_id) - concReal(t, r.votehead_id);
        if (remaining > 0.005) cells.push({ term: t, vhId: r.votehead_id, priority: r.vh?.priority ?? 999, remaining });
      });
    });

    const virtual = { 1: {}, 2: {}, 3: {} };
    if (pool > 0.005 && cells.length) {
      if (allocationMode === 'percentage') {
        const totalRemaining = cells.reduce((sum, c) => sum + c.remaining, 0);
        cells.forEach(c => {
          const give = Math.min(c.remaining, Math.round((pool * c.remaining / totalRemaining) * 100) / 100);
          virtual[c.term][c.vhId] = (virtual[c.term][c.vhId] || 0) + give;
        });
      } else {
        // priority: term ascending, then votehead priority
        cells.sort((a, b) => a.term - b.term || a.priority - b.priority);
        cells.forEach(c => {
          if (pool <= 0.005) return;
          const give = Math.min(c.remaining, pool);
          virtual[c.term][c.vhId] = (virtual[c.term][c.vhId] || 0) + give;
          pool -= give;
        });
      }
    }

    // Assemble per-term rows + totals.
    const terms = {};
    [1, 2, 3].forEach(t => {
      const rows = applicable.map(r => {
        const o = owed[t][r.votehead_id] || 0;
        const cash = cashReal(t, r.votehead_id) + (virtual[t][r.votehead_id] || 0);
        const conc = concReal(t, r.votehead_id);
        return {
          vhId: r.votehead_id,
          code: r.vh?.code ?? '—',
          description: r.votehead_id === 'custom' ? nameOfExtras(t) || 'Other charges' : r.vh?.description || '—',
          owed: o, paid: cash, concession: conc,
          balance: o - cash - conc,
        };
      }).filter(row => row.owed > 0 || row.paid > 0 || row.concession > 0);
      const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
      terms[t] = {
        rows,
        owed: sum('owed'), paid: sum('paid'), concession: sum('concession'), balance: sum('balance'),
        isReal: invoicedTermsFor(s).has(t),
      };
    });

    const credit = openingCreditFor(s);
    const yr = {
      owed: billedFor(s), paid: totalCash, concession: concessionFor(s), credit,
      balance: billedFor(s) - totalCash - concessionFor(s) - credit,
    };
    yr.overpay = yr.balance < 0 ? -yr.balance : 0;
    return { terms, year: yr };
  };

  return { baseRowsFor, effectiveRowsFor, billedFor, billedInTerm, paidFor, concessionFor, balanceFor, invoicedTermsFor, breakdownFor };
}
