import { useState } from 'react';
import { Button } from './Button';

// columns: [{ key, label, align: 'right', width, render: (row) => ..., isWide }]
// The first column names the row, so screen readers say it with every cell.
// isWide: a column that a phone has no room for. isPhone: one that only a phone has.
// total: one more row, at the foot of the table.
// most: about how many rows to show at first. The others come with a button.
export default function Table({ label, columns, rows, rowKey = (row) => row.id, total, most = Infinity }) {
  const [isAll, setIsAll] = useState(false);
  const isLong = rows.length > most + 2; // a button for one or two more rows saves nothing
  const shown = isLong && !isAll ? rows.slice(0, most) : rows;
  const side = (column) => [column.align === 'right' && 'ui-right', column.isWide && 'ui-wide-only', column.isPhone && 'ui-phone-only'].filter(Boolean).join(' ') || undefined;
  const cells = (row) => columns.map((column, i) => {
    const Cell = i === 0 ? 'th' : 'td';
    return (
      <Cell key={column.key} scope={i === 0 ? 'row' : undefined} className={side(column)}>
        {column.render ? column.render(row) : row[column.key]}
      </Cell>
    );
  });
  const table = (
    <div className="ui-table-scroll">
      <table className="ui-table" aria-label={label}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className={side(column)} style={{ width: column.width }}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>{shown.map((row) => <tr key={rowKey(row)}>{cells(row)}</tr>)}</tbody>
        {total && <tfoot><tr>{cells(total)}</tr></tfoot>}
      </table>
    </div>
  );
  if (!isLong) return table;
  return (
    <div className="ui-table-long">
      {table}
      <Button small variant="quiet" aria-expanded={isAll} onClick={() => setIsAll(!isAll)}>{isAll ? 'Show fewer' : `Show all ${rows.length}`}</Button>
    </div>
  );
}
