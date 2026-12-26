import { useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, HandCoins, Users } from 'lucide-react';
import Listing from '../components/common/Listing';
import '../components/finance/finance.css';
import Holders from '../components/pocket/Holders';
import MoneyWindow from '../components/pocket/MoneyWindow';
import PocketWindow from '../components/pocket/PocketWindow';
import { count, kes, longDate, money, nameOf } from '../lib/format';
import { classOf, useFeeList } from '../lib/useFeeList';
import { howOf, usePocket } from '../lib/usePocket';
import { sum } from '../modules/finance/amounts';
import { Badge, StatTile, Tabs, Waiting } from '../ui';

const TABS = [{ id: 'learners', label: 'Learners' }, { id: 'moves', label: 'In and out' }];
const isIn = (row) => row.status === 'active' && row.kind === 'deposit';
const isOut = (row) => row.status === 'active' && row.kind !== 'deposit';

// Finance, Pocket money: what parents gave the school to keep for their child. It is not part
// of the fees, and not of the accounts of the school.
export default function PocketMoney({ school, access }) {
  const book = usePocket(school.id);
  const list = useFeeList({ school, students: book.students || [], streams: book.streams || [], sort: 'most' });
  const mayEdit = access.can('finance.edit');
  const [tab, setTab] = useState('learners');
  const [window, setWindow] = useState({ turn: 0 });
  const show = (values) => setWindow((was) => ({ ...was, turn: was.turn + 1, isOpen: true, ...values }));
  const hide = () => setWindow((was) => ({ ...was, isOpen: false }));
  const learner = book.learner?.(window.id);
  const isThere = !!book.moves;
  const failed = book.load.status === 'failed';
  return (
    <div className="ui ui-page" data-department="finance">
      {failed && <Waiting failed onRetry={book.load.reload}>{isThere ? 'The list did not load again, so what you see may be old.' : 'The pocket money did not load.'}</Waiting>}
      {!isThere && !failed && <Waiting label="Loading the pocket money" rows={8} />}
      {isThere && (
        <>
          <div className="ui-tiles">
            <StatTile icon={HandCoins} label="The school keeps" value={kes(book.held)} />
            <StatTile icon={Users} label="Learners with money" value={book.holders} />
            <StatTile icon={ArrowDownToLine} label="Put in today" value={kes(book.today.in)} />
            <StatTile icon={ArrowUpFromLine} label="Given out today" value={kes(book.today.out)} />
          </div>
          <Tabs label="Pocket money" tabs={TABS} value={tab} onChange={setTab}>
            {tab === 'learners' ? <Holders {...{ school, book, list }} onOpen={(id) => show({ what: 'learner', id })} /> : (
              <Listing
                title="In and out" rows={book.moves} placeholder="Name, number or code" textOf={(row) => [nameOf(row.learner), row.learner?.adm_no, howOf(row)].join(' ')}
                filter={{ label: 'Which', start: 'all', options: { all: { name: 'All' }, in: { name: 'Put in', test: isIn }, out: { name: 'Given out', test: isOut }, void: { name: 'Void', test: (row) => row.status !== 'active', none: 'None is void.' } } }}
                describe={(rows) => `${count(rows.length, 'entry', 'entries')}. ${money(sum(rows.filter(isIn), (row) => row.amount))} put in, ${money(sum(rows.filter(isOut), (row) => row.amount))} given out.`}
                empty={{ icon: HandCoins, title: 'No pocket money yet', text: mayEdit && 'Open a learner to put money in.' }}
                columns={[
                  { key: 'who', label: 'Learner', render: (row) => <><button type="button" className="ui-link" onClick={() => show({ what: 'learner', id: row.student_id })}>{nameOf(row.learner)}</button><span className="ui-small">{longDate(row.txn_at)}, {classOf(row.learner, book)}<span className="ui-phone-only">{howOf(row) && `, ${howOf(row)}`}</span></span></> },
                  { key: 'how', label: 'How', isWide: true, render: howOf },
                  { key: 'amount', label: 'Amount', align: 'right', render: (row) => <>{row.kind === 'deposit' ? '+' : '–'} {money(row.amount)}{row.status !== 'active' && <span className="fi-under"><Badge tone="bad">Void</Badge></span>}</> },
                ]}
              />
            )}
          </Tabs>
        </>
      )}
      {learner && window.what === 'learner' && <PocketWindow key={window.turn} open={window.isOpen} {...{ school, book, learner, mayEdit }} onClose={hide} onMoney={(kind) => show({ what: 'money', kind })} />}
      {learner && window.what === 'money' && <MoneyWindow key={window.turn} open={window.isOpen} {...{ book, learner }} kind={window.kind} onClose={() => show({ what: 'learner' })} onSaved={() => show({ what: 'learner' })} />}
    </div>
  );
}
