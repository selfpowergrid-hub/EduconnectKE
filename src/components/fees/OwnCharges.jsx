import { useState } from 'react';
import { Pencil, Plus, SearchX, UserCheck } from 'lucide-react';
import { TERM_KEYS } from '../../lib/feeWork';
import { count, inWords, money, nameOf } from '../../lib/format';
import { classOf, onPage, ORDERS, pageOf } from '../../lib/useFeeList';
import { sum } from '../../modules/finance/amounts';
import { Button, Dialog, EmptyState, IconButton, Section, Table } from '../../ui';
import Pager from '../common/Pager';
import FeeFilters from './FeeFilters';
import LearnerPick from './LearnerPick';

const total = (row) => sum(TERM_KEYS, (key) => Number(row?.[key]) || 0);

// Finance, Fees for one learner: who pays something else than their class. onChange(learner)
// opens the window with their amounts.
export default function OwnCharges({ school, book, list, mayEdit, onChange }) {
  const { facts, fees, year } = book;
  const [picking, setPicking] = useState({ turn: 0 });
  const pick = () => setPicking((was) => ({ turn: was.turn + 1, isOpen: true }));
  const stop = () => setPicking((was) => ({ ...was, isOpen: false }));
  const own = new Map(); // learner id -> their rows
  facts.studentCharges.filter((row) => facts.voteheads[row.votehead_id]?.is_active !== false).forEach((row) => own.set(row.student_id, [...(own.get(row.student_id) || []), row]));
  const rows = list.rows.filter((learner) => own.has(learner.id)).map((learner) => {
    const base = fees.baseRowsFor(learner);
    return { id: learner.id, learner, own: own.get(learner.id), more: sum(own.get(learner.id), (row) => total(row) - total(base.get(row.votehead_id))) };
  });
  const page = pageOf(list.show.page, rows);
  const isNarrow = own.size > rows.length;

  return (
    <>
      <FeeFilters {...{ school, book, list }} orders={ORDERS} />
      <Section
        title={list.where} actions={mayEdit && <Button icon={Plus} variant="primary" onClick={pick}>Change the fees of a learner</Button>}
        description={rows.length > 0 && `${count(rows.length, 'learner pays', 'learners pay')} something else than their class in ${year}.`}
      >
        {!rows.length ? (
          <EmptyState icon={isNarrow ? SearchX : UserCheck} title={isNarrow ? 'Nobody here pays something else than their class' : `In ${year} everyone pays what their class pays`}>
            {isNarrow ? `In the whole school ${count(own.size, 'learner does', 'learners do')}.` : 'Such as transport for some learners, or lunch that one learner does not take.'}
          </EmptyState>
        ) : (
          <>
            <Table label="Fees for one learner" rows={onPage(page, rows)} columns={[
              { key: 'name', label: 'Learner', render: ({ learner }) => <>{nameOf(learner)}<span className="ui-small">{learner.adm_no}, {classOf(learner, book)}</span></> },
              { key: 'what', label: 'Different', render: (row) => <>{inWords(row.own.map((one) => `${facts.voteheads[one.votehead_id]?.description || 'a votehead'}${total(one) ? '' : ' (nothing to pay)'}`))}{row.own.some((one) => one.notes) && <span className="ui-small">{row.own.map((one) => one.notes).filter(Boolean).join(', ')}</span>}</> },
              { key: 'more', label: 'Beside the class', align: 'right', isWide: true, render: ({ more }) => (Math.abs(more) < 0.005 ? 'The same' : `${money(Math.abs(more))} ${more > 0 ? 'more' : 'less'}`) },
              ...(mayEdit ? [{ key: 'change', label: <span className="sr-only">Change</span>, align: 'right', render: ({ learner }) => <span className="ui-row-actions"><IconButton icon={Pencil} label={`Change the fees of ${nameOf(learner)}`} onClick={() => onChange(learner)} /></span> }] : []),
            ]} />
            <Pager page={page} atOnce={50} of={rows.length} onPage={(next) => list.change({ page: next })} />
          </>
        )}
      </Section>
      {picking.turn > 0 && (
        <Dialog key={picking.turn} open={!!picking.isOpen} title="Whose fees?" onClose={stop} footer={<Button onClick={stop}>Cancel</Button>}>
          <LearnerPick book={book} value="" onChange={(id) => { stop(); onChange(book.learner(id)); }} />
        </Dialog>
      )}
    </>
  );
}
