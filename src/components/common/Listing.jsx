import { useState } from 'react';
import { SearchX } from 'lucide-react';
import { onPage, pageOf } from '../../lib/useFeeList';
import { EmptyState, Field, Section, Table } from '../../ui';
import Pager from './Pager';

// A long list with a box to search in it, and 50 rows on a page.
//   rows      all of them, in their order
//   textOf    what Find looks in: listing.textOf(row) -> 'PV-2026-000001 Kilimo'
//   filter    { label, start, options: { key: { name, test, sort } } }: which rows, if there is a choice
//   describe  a sentence about the rows that are found
//   isMany    there are four or more filters: two beside each other on a phone
//   actions   the buttons, or (rows that are found) => the buttons
//   empty     { icon, title, text }: when there is nothing at all
export default function Listing({ title, label, rows, columns, placeholder, textOf, filter, isMany, describe, actions, empty, children }) {
  const [show, setShow] = useState({ find: '', only: filter?.start, page: 1 });
  const change = (values) => setShow((was) => ({ ...was, page: 1, ...values }));
  const words = show.find.toLowerCase().split(/\s+/).filter(Boolean);
  const option = filter?.options[show.only];
  const some = option?.test ? rows.filter(option.test) : rows;
  const found = words.length ? some.filter((row) => { const text = textOf(row).toLowerCase(); return words.every((word) => text.includes(word)); }) : some;
  const sorted = option?.sort ? [...found].sort(option.sort) : found;
  const page = pageOf(show.page, sorted);
  return (
    <>
      {rows.length > 0 && (
        <div className={isMany ? 'ui-filters-many ui-find-first' : 'ui-filters'}>
          <Field label="Find" type="search" placeholder={placeholder} value={show.find} onChange={(event) => change({ find: event.target.value })} />
          {filter && (
            <Field as="select" label={filter.label} value={show.only} onChange={(event) => change({ only: event.target.value })}>
              {Object.entries(filter.options).map(([key, one]) => <option key={key} value={key}>{one.name}</option>)}
            </Field>
          )}
          {children}
        </div>
      )}
      <Section title={title} description={sorted.length > 0 && describe ? describe(sorted) : undefined} actions={typeof actions === 'function' ? actions(sorted) : actions}>
        {!rows.length ? <EmptyState icon={empty.icon} title={empty.title}>{empty.text}</EmptyState> : !sorted.length ? (
          <EmptyState icon={SearchX} title="Nothing matches">{option?.none && !words.length ? option.none : 'Look for another word, or in all of them.'}</EmptyState>
        ) : (
          <>
            <Table label={label || title} rows={onPage(page, sorted)} columns={columns} />
            <Pager page={page} atOnce={50} of={sorted.length} onPage={(next) => change({ page: next })} />
          </>
        )}
      </Section>
    </>
  );
}
