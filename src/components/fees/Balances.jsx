import { SearchX, Users, Wallet } from 'lucide-react';
import { isBoarder } from '../../lib/feeBalance';
import { categoryOf } from '../../lib/feeWork';
import { count, kes, money, nameOf } from '../../lib/format';
import { classOf, EVERY, onPage, ORDERS, pageOf } from '../../lib/useFeeList';
import { sum } from '../../modules/finance/amounts';
import { Button, EmptyState, Section, Table } from '../../ui';
import Pager from '../common/Pager';
import FeeFilters, { LookEverywhere, TermSelect } from './FeeFilters';

// Finance, Fee balances: what each learner was charged, has paid and still owes.
export default function Balances({ school, book, list, mayEdit, onOpen, onPay }) {
  const { fees, facts, year } = book;
  const { show } = list;
  const term = show.term === EVERY ? null : Number(show.term);
  const all = list.rows.map((learner) => {
    if (!term) return { learner, id: learner.id, billed: fees.billedFor(learner), paid: fees.paidFor(learner), off: fees.concessionFor(learner), balance: fees.balanceFor(learner) };
    const row = fees.breakdownFor(learner).terms[term];
    return { learner, id: learner.id, billed: row.owed, paid: row.paid, off: row.concession, balance: row.balance };
  });
  if (show.sort === 'balance') all.sort((a, b) => b.balance - a.balance);
  const page = pageOf(show.page, all);
  const owing = all.filter((row) => row.balance > 0.005);
  const ahead = all.filter((row) => row.balance < -0.005);

  const columns = [
    {
      key: 'name', label: 'Learner',
      render: ({ learner, off }) => (
        <>
          <button type="button" className="ui-link" onClick={() => onOpen(learner)}>{nameOf(learner)}</button>
          <span className="ui-small">{learner.adm_no}, {classOf(learner, book)}{off > 0.005 && <>. {money(off)} taken off</>}</span>
        </>
      ),
    },
    { key: 'category', label: 'Pays as', isWide: true, render: ({ learner }) => categoryOf(learner, facts, isBoarder(learner)).name },
    { key: 'billed', label: 'Billed', align: 'right', isWide: true, render: (row) => money(row.billed) },
    { key: 'paid', label: 'Paid', align: 'right', isWide: true, render: (row) => money(row.paid) },
    { key: 'balance', label: 'Still owed', align: 'right', render: (row) => (row.balance < -0.005 ? <span className="fe-ahead">{money(-row.balance)} ahead</span> : <strong>{money(row.balance)}</strong>) },
    ...(mayEdit ? [{ key: 'pay', label: <span className="sr-only">Record a payment</span>, align: 'right', render: ({ learner }) => <span className="fe-pay"><Button small icon={Wallet} aria-label={`Payment for ${nameOf(learner)}`} onClick={() => onPay(learner)}>Pay</Button></span> }] : []),
  ];
  return (
    <>
      <FeeFilters {...{ school, book, list }} orders={{ ...ORDERS, balance: 'Most owed' }}>
        <TermSelect label="Fees of" value={show.term} onChange={(event) => list.change({ term: event.target.value })} />
      </FeeFilters>
      <Section
        title={list.where}
        description={all.length > 0 && `${count(all.length, 'learner')}. ${owing.length ? `${owing.length === all.length && all.length > 1 ? 'All of them owe' : `${owing.length} of them ${owing.length === 1 ? 'owes' : 'owe'}`} ${kes(sum(owing, (row) => row.balance))}` : 'Nobody owes anything'} for ${term ? `Term ${term} of ` : ''}${year}${ahead.length ? `, and ${ahead.length} ${ahead.length === 1 ? 'has' : 'have'} paid ${kes(-sum(ahead, (row) => row.balance))} ahead` : ''}.`}
      >
        {!all.length ? (
          <EmptyState icon={list.find ? SearchX : Users} title={list.find ? `Nobody here matches “${list.find}”` : 'There are no learners here'} action={<LookEverywhere list={list} />}>{list.elsewhere > 0 && 'Only the classes chosen above are searched.'}</EmptyState>
        ) : (
          <>
            <Table label="Fee balances" columns={columns} rows={onPage(page, all)} />
            <Pager page={page} atOnce={50} of={all.length} onPage={(next) => list.change({ page: next })} />
          </>
        )}
      </Section>
    </>
  );
}
