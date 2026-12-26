import { useState } from 'react';
import { FileText, Printer } from 'lucide-react';
import { METHODS } from '../../lib/feeWork';
import { kes, longDate, money } from '../../lib/format';
import { plainLabel, printReceipt, printStatement } from '../../lib/printParent';
import { isMore } from '../../modules/finance/amounts';
import { Button, Field, Section, Table, useToast } from '../../ui';

// found: what the server said. fees: of found.year, as get_student_fee_summary() gives them.
// due: what is owed up to the term it is now. onYear(year) asks for another year.
export default function ParentFees({ fees, found, child, due, busy, onYear }) {
  const say = useToast();
  const [wanted, setWanted] = useState(null); // the year that is on its way
  const { year, term, working_year: workingYear } = found;
  const { payments } = fees;
  const concessions = fees.concession_items || [];
  const about = { school: found.school, child, fees, year };

  const print = (opened) => { if (!opened) say('Your browser stopped the new window. Allow pop-ups for this page, then press the button again.', 'bad'); };
  const choose = async (next) => { setWanted(next); await onYear(next); setWanted(null); };
  const years = [...new Set([year, ...Array.from({ length: 6 }, (_, i) => workingYear + 1 - i)])].sort((a, b) => b - a);

  return (
    <>
      <Section
        title={`Fees of ${year}`}
        description={fees.is_boarder ? 'Boarder' : 'Day scholar'}
        actions={<Button icon={FileText} disabled={busy} onClick={() => print(printStatement(about))}>Statement</Button>}
      >
        <div className="ui-filters">
          <Field as="select" label="Year" value={wanted ?? year} disabled={busy} onChange={(event) => choose(Number(event.target.value))}>
            {years.map((one) => <option key={one} value={one}>{one}</option>)}
          </Field>
        </div>
        <Sums fees={fees} year={year} term={term} due={due} />
      </Section>

      <Section title="Payments">
        {payments.length ? (
          <Table
            label={`Payments for ${year}`}
            rows={payments}
            columns={[
              { key: 'paid_at', label: 'Paid on', render: (p) => <>{longDate(p.paid_at)}<span className="ui-small">{[METHODS[p.method] || p.method, p.reference].filter(Boolean).join(', ')}</span></> },
              { key: 'receipt_no', label: 'Receipt number', isWide: true, render: (p) => p.receipt_no || '–' },
              { key: 'amount', label: 'Amount', align: 'right', render: (p) => money(p.amount) },
              { key: 'print', label: 'Print', align: 'right', render: (p) => <Button small icon={Printer} aria-label={`Receipt of ${longDate(p.paid_at)}`} onClick={() => print(printReceipt({ ...about, payment: p }))}>Receipt</Button> },
            ]}
          />
        ) : <p className="ui-lead">No payment for {year} yet.</p>}
      </Section>

      {concessions.length > 0 && (
        <Section title="Bursaries and discounts">
          <Table
            label={`Bursaries and discounts of ${year}`}
            rows={concessions.map((line, i) => ({ id: i, ...line }))}
            columns={[
              { key: 'label', label: 'What', render: (line) => <>{plainLabel(line.label)}{line.date && <span className="ui-small">{longDate(line.date)}</span>}</> },
              { key: 'amount', label: 'Amount', align: 'right', render: (line) => money(line.amount) },
            ]}
          />
        </Section>
      )}
    </>
  );
}

// The fees of a year as one sum: what was billed, what came off, and what is left.
function Sums({ fees, year, term, due }) {
  const extra = (n) => (fees.extra_items || []).filter((item) => Number(item.term) === n).map((item) => `${item.label} ${money(item.amount)}`);
  const terms = [1, 2, 3].map((n) => ({
    id: n, name: `Term ${n}`, amount: Number(fees[`billed_t${n}`]),
    notes: [n > term && 'Still to come', extra(n).length > 0 && `With ${extra(n).join(', ')}`],
  }));
  const off = [['paid', 'Paid'], ['concessions', 'Bursaries and discounts'], ['credit', 'Paid ahead, from before']]
    .map(([id, name]) => ({ id, name, amount: -Number(fees[id] || 0) })).filter((row) => row.id === 'paid' || isMore(-row.amount));
  const balance = Number(fees.balance);
  const columns = [
    { key: 'name', label: String(year), render: (row) => <>{row.name}{row.notes?.filter(Boolean).map((note) => <span key={note} className="ui-small">{note}</span>)}</> },
    { key: 'amount', label: 'KES', align: 'right', render: (row) => (row.amount < 0 ? `− ${money(-row.amount)}` : money(row.amount)) },
  ];
  return (
    <>
      <Table
        label={`Fees of ${year}`} columns={columns} rows={[...terms, ...off]}
        total={{ id: 'all', name: isMore(-balance) ? 'Paid ahead' : `Still to pay for ${year}`, amount: Math.abs(balance) }}
      />
      {isMore(balance, due) && (
        <p className="ui-note">{isMore(due) ? `Of this, ${kes(due)} was due up to Term ${term}. The rest is for later terms.` : `Nothing is due up to Term ${term}. What is left is for later terms.`}</p>
      )}
    </>
  );
}
