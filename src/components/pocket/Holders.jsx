import { SearchX } from 'lucide-react';
import { count, kes, money, nameOf } from '../../lib/format';
import { classOf, EVERY, LEVEL, onPage, ORDERS, pageOf } from '../../lib/useFeeList';
import { sum } from '../../modules/finance/amounts';
import { EmptyState, Field, Section, Table } from '../../ui';
import ClassSelect from '../common/ClassSelect';
import Pager from '../common/Pager';
import { LookEverywhere } from '../fees/FeeFilters';

// Pocket money, Learners: how much of their own money the school keeps for each.
export default function Holders({ school, book, list, onOpen }) {
  const { show, change } = list;
  const rows = list.rows.map((learner) => ({ learner, id: learner.id, has: book.balanceOf(learner.id) }));
  if (show.sort === 'most') rows.sort((a, b) => b.has - a.has);
  const page = pageOf(show.page, rows);
  return (
    <>
      <div className="ui-filters">
        <Field label="Find" type="search" placeholder="Name or admission number" value={show.find} onChange={(event) => change({ find: event.target.value })} />
        <ClassSelect schoolType={school.schoolType} label="Classes" value={show.classes} onChange={(event) => change({ classes: event.target.value, stream: EVERY })}>
          <option value={EVERY}>Every class</option>
          {list.levels.length > 1 && list.levels.map((one) => <option key={one} value={LEVEL + one}>All of {one}</option>)}
        </ClassSelect>
        <Field as="select" label="In order of" value={show.sort} onChange={(event) => change({ sort: event.target.value })}>{Object.entries({ most: 'Most money', ...ORDERS }).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>
      </div>
      <Section title={list.where} description={rows.length > 0 && `${count(rows.length, 'learner')} with ${kes(sum(rows, (row) => row.has))} together.`}>
        {!rows.length ? <EmptyState icon={SearchX} title={list.find ? `Nobody here matches “${list.find}”` : 'There are no learners here'} action={<LookEverywhere list={list} />} /> : (
          <>
            <Table label="Pocket money by learner" rows={onPage(page, rows)} columns={[
              { key: 'name', label: 'Learner', render: ({ learner }) => <><button type="button" className="ui-link" onClick={() => onOpen(learner.id)}>{nameOf(learner)}</button><span className="ui-small">{learner.adm_no}, {classOf(learner, book)}</span></> },
              { key: 'has', label: 'Has', align: 'right', render: (row) => (row.has ? <strong>{money(row.has)}</strong> : '–') },
            ]} />
            <Pager page={page} atOnce={50} of={rows.length} onPage={(next) => change({ page: next })} />
          </>
        )}
      </Section>
    </>
  );
}
