import { useState } from 'react';
import { Wheat } from 'lucide-react';
import './finance.css';
import Listing from '../common/Listing';
import SheetButtons from '../common/SheetButtons';
import { broughtInWords, countedInWords, goodsSheet, printGoods } from '../../lib/feeGoods';
import { className, dayOf, longDate, money } from '../../lib/format';
import { FEE_STATES } from '../../lib/issues';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useLogo } from '../../lib/useTransport';
import { Badge, Button, EmptyState, Section, Table, Waiting } from '../../ui';
import FeeGoodsWindow from './FeeGoodsWindow';

const Who = ({ one, onOpen }) => <><button type="button" className="ui-link" onClick={() => onOpen(one)}>{one.name}</button><span className="ui-small">{[one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span></>;

// What families brought in place of fees: Finance says what it is worth, and it is a payment then.
export default function FeeGoods({ school, access }) {
  const mayEdit = access.can('finance.edit');
  const [data, setData] = useState(null); // { year, term, accounts, rows }
  const load = useLoad(school.id, () => get(supabase.rpc('get_store_fee_goods', { p_school_id: school.id })), setData);
  const { logo } = useLogo(school.id);
  const [openId, setOpenId] = useState(null);
  if (!data) return <Waiting label="Loading what was brought" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>What was brought did not load.</Waiting>;
  const waiting = data.rows.filter((one) => one.state === 'waiting');
  const decided = data.rows.filter((one) => one.state !== 'waiting');
  const viewed = data.rows.find((one) => one.id === openId);
  const open = (one) => setOpenId(one.id);
  const year = dayOf().slice(0, 4);
  return (
    <>
      {load.status === 'failed' && <Waiting failed onRetry={load.reload}>The list did not load again, so what you see may be old.</Waiting>}
      <Section title="To decide" description={waiting.length > 0 && 'Say what it is worth. It is then a payment of fees, with a receipt. It never counts as cash or money in the bank.'}>
        {!waiting.length ? <EmptyState icon={Wheat} title="Nothing to decide">When a family brings maize, beans or firewood instead of fees, the storekeeper takes it in under Deliveries. Then it comes here.</EmptyState> : (
          <Table
            label="To decide" rows={waiting}
            columns={[
              { key: 'name', label: 'Learner', render: (one) => <><Who one={one} onOpen={open} /><span className="ui-small ui-phone-only">{broughtInWords(one.lines)}</span></> },
              { key: 'what', label: 'What they brought', isWide: true, render: (one) => broughtInWords(one.lines) },
              { key: 'day', label: 'Came on', isWide: true, render: (one) => <>{longDate(one.day)}<span className="ui-small">{one.grn_no}</span></> },
              ...(mayEdit ? [{ key: 'do', label: <span className="sr-only">Decide</span>, align: 'right', render: (one) => <Button small aria-label={`Decide about what ${one.name} brought`} onClick={() => open(one)}>Decide</Button> }] : []),
            ]}
          />
        )}
      </Section>
      <Listing
        title={`Decided in ${year}`} label="Decided" rows={decided} placeholder="Name, goods or receipt"
        textOf={(one) => [one.name, one.adm_no, className(one.level_id, one.stream), one.grn_no, one.receipt_no, ...one.lines.map((line) => line.name)].join(' ')}
        filter={{ label: 'Show', start: 'all', options: { all: { name: 'Everything' }, counted: { name: 'Counted as fees', test: (one) => one.state === 'counted', none: 'Nothing was counted yet.' }, declined: { name: 'Not counted', test: (one) => one.state === 'declined', none: 'Everything was counted.' } } }}
        describe={countedInWords}
        actions={(rows) => <SheetButtons school={school} disabled={!rows.length} sheet={() => ({ ...goodsSheet(rows), onPrint: () => printGoods({ school, logo, rows, year }) })} />}
        empty={{ icon: Wheat, title: 'Nothing was decided this year' }}
        columns={[
          { key: 'name', label: 'Learner', render: (one) => <Who one={one} onOpen={open} /> },
          { key: 'what', label: 'What they brought', isWide: true, render: (one) => <>{broughtInWords(one.lines)}<span className="ui-small">{longDate(one.day)}, {one.grn_no}</span></> },
          { key: 'state', label: 'What was decided', render: (one) => <><Badge tone={FEE_STATES[one.state].tone}>{FEE_STATES[one.state].name}</Badge><span className="ui-small">{one.receipt_no || one.reason}</span></> },
          { key: 'amount', label: 'Amount', align: 'right', render: (one) => (one.amount ? <strong>{money(one.amount)}</strong> : '–') },
        ]}
      />
      {viewed && <FeeGoodsWindow key={`${viewed.id} ${viewed.state}`} {...{ school, access, mayEdit, data }} one={viewed} onClose={() => setOpenId(null)} onChanged={load.reload} />}
    </>
  );
}
