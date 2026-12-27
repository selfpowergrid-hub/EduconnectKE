import { useState } from 'react';
import { PackageOpen, PackagePlus } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/library/library.css';
import Listing from '../../components/common/Listing';
import ReceiptView from '../../components/library/ReceiptView';
import ReceiveWindow from '../../components/library/ReceiveWindow';
import { count, longDate, money } from '../../lib/format';
import { books, SOURCES, total } from '../../lib/library';
import { useTitles } from '../../lib/useTitles';
import { useWanted } from '../../lib/useWanted';
import { Badge, Button, Field, Notice, Waiting } from '../../ui';

const ALL = 'all';
const from = (source) => ({ name: SOURCES[source], test: (one) => !one.is_void && !one.is_opening && one.source === source, none: 'Nothing came from there.' });
const SHOW = {
  all: { name: 'All deliveries' },
  ministry: from('ministry'), bought: from('bought'), given: from('given'), replaced: from('replaced'),
  before: { name: 'Here before the app', test: (one) => !one.is_void && one.is_opening, none: 'No books were recorded as here before the app.' },
  void: { name: 'Taken back', test: (one) => one.is_void, none: 'No delivery was taken back.' },
};
const many = (receipt) => total(receipt.lines, (line) => line.quantity);

// Library, Books received: every delivery, and the books that were here before the app.
export default function Received({ school, access }) {
  const list = useTitles(school.id, { subjects: true, receipts: true, logo: true });
  const mayEdit = access.can('library.edit');
  const [year, setYear] = useState(ALL);
  const [window, setWindow] = useState({ turn: 0 });
  const show = (what, id) => setWindow((was) => ({ turn: was.turn + 1, what, id, isOpen: true }));
  const hide = () => setWindow((was) => ({ ...was, isOpen: false }));
  const [missing, setMissing] = useState(false);
  const isThere = !!list.titles;
  const [wanted, opened] = useWanted('receipt', 'new');
  if (wanted && isThere) {
    opened();
    const found = list.receipts.some((one) => one.id === wanted.receipt);
    setMissing(!!wanted.receipt && !found);
    if (found) show('view', wanted.receipt); else if (wanted.new && mayEdit) show('new');
  }
  if (!isThere) return <div className="ui ui-page" data-department="library"><Waiting label="Loading the deliveries" rows={8} failed={list.load.status === 'failed'} onRetry={list.refresh}>The deliveries did not load.</Waiting></div>;

  const { receipts } = list;
  const receipt = receipts.find((one) => one.id === window.id);
  const years = [...new Set(receipts.map((one) => one.received_on.slice(0, 4)))].sort().reverse();
  const inYear = (one) => year === ALL || one.received_on.startsWith(year);
  const options = Object.fromEntries(Object.entries(SHOW).map(([key, one]) => [key, { ...one, none: year === ALL ? one.none : `Nothing like this in ${year}.`, test: (row) => inYear(row) && (!one.test || one.test(row)) }]));
  const names = (one) => { const [first] = one.lines; const more = one.lines.length - 1; return `${list.title(first.title_id)?.name || 'A title'}${more ? ` and ${count(more, 'other')}` : ''}`; };
  return (
    <div className="ui ui-page" data-department="library">
      {list.load.status === 'failed' && <Waiting failed onRetry={list.refresh}>The deliveries did not load again, so what you see may be old.</Waiting>}
      {missing && <Notice tone="warn">That delivery is not in the list.</Notice>}
      <Listing
        title="Deliveries" rows={receipts} placeholder="Title, number or from whom" filter={{ label: 'Show', start: 'all', options }}
        textOf={(one) => [one.receipt_no, one.reference, one.from_whom, SOURCES[one.source], ...one.lines.map((line) => list.title(line.title_id)?.name)].join(' ')}
        describe={(rows) => { const good = rows.filter((one) => !one.is_void); return `${count(rows.length, 'delivery', 'deliveries')}, ${books(total(good, many))}.`; }}
        actions={mayEdit && <Button icon={PackagePlus} variant="primary" onClick={() => show('new')}>Record books</Button>}
        empty={{ icon: PackageOpen, title: 'No books recorded yet', text: mayEdit ? 'Record a delivery on the day it comes. Books that are here already are recorded in the same way.' : 'The librarian has not recorded any books yet.' }}
        columns={[
          { key: 'title', label: 'Books', render: (one) => <><button type="button" className="ui-link" onClick={() => show('view', one.id)}>{names(one)}</button><span className="ui-small">{one.receipt_no}<span className="ui-phone-only">, {longDate(one.received_on)}</span></span></> },
          { key: 'source', label: 'Where from', isWide: true, render: (one) => <>{SOURCES[one.source]}<span className="ui-small">{one.from_whom}</span></> },
          { key: 'day', label: 'Day', isWide: true, render: (one) => longDate(one.received_on) },
          { key: 'many', label: 'Books', align: 'right', render: (one) => <>{one.is_void ? <s>{money(many(one))}</s> : <strong>{money(many(one))}</strong>}{(one.is_void || one.is_opening) && <span className="fi-under"><Badge tone={one.is_void ? 'warn' : 'neutral'}>{one.is_void ? 'Taken back' : 'Here before'}</Badge></span>}</> },
        ]}
      >
        {years.length > 1 && (
          <Field as="select" label="Year" value={year} onChange={(event) => setYear(event.target.value)}>
            <option value={ALL}>All years</option>
            {years.map((one) => <option key={one}>{one}</option>)}
          </Field>
        )}
      </Listing>
      {window.what === 'new' && <ReceiveWindow key={window.turn} open={window.isOpen} {...{ list, school }} onClose={hide} onSaved={(id) => show('view', id)} />}
      {window.what === 'view' && receipt && <ReceiptView key={window.turn} open={window.isOpen} {...{ receipt, list, school, access }} onClose={hide} />}
    </div>
  );
}
