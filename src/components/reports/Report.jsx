import { useState } from 'react';
import { ChartColumn } from 'lucide-react';
import { money } from '../../lib/format';
import { onPage, pageOf } from '../../lib/useFeeList';
import { EmptyState, Section, Table } from '../../ui';
import Pager from '../common/Pager';
import SheetButtons from '../common/SheetButtons';

// One fee report: its list, 50 rows on a page, and the same list on paper and in Excel.
//   report  {
//     title, about     above the list
//     rows, columns    for the table; total: its last row
//     paper            the title on paper          file      the name of the Excel file
//     headings, line   (row) => its values there   foot      more rows at the end
//     order            the rows on paper, when they stand in another order there
//     onPrint          (title) => did the window open, when it has a paper of its own
//     none             { icon, title, text }: when there is nothing
//   }
export default function Report({ school, report: { title, about, rows, columns, total, paper, file, headings, line, foot = [], order = rows, onPrint, none } }) {
  const [page, setPage] = useState(1);
  const at = pageOf(page, rows);
  const sheet = () => ({ title: paper, name: file, headings, rows: [...order.map(line), ...foot], write: money, onPrint: onPrint && (() => onPrint(paper)) });
  return (
    <Section title={title} description={rows.length > 0 && about} actions={<SheetButtons school={school} sheet={sheet} disabled={!rows.length} />}>
      {!rows.length ? <EmptyState icon={none.icon || ChartColumn} title={none.title}>{none.text}</EmptyState> : (
        <>
          <Table label={title} rows={onPage(at, rows)} columns={columns} total={total} />
          <Pager page={at} atOnce={50} of={rows.length} onPage={setPage} />
        </>
      )}
    </Section>
  );
}
