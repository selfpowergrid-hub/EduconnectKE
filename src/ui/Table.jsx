// columns: [{ key, label, align: 'right', width, render: (row) => ... }]
// The first column names the row, so screen readers say it with every cell.
export default function Table({ label, columns, rows, rowKey = (row) => row.id }) {
  const side = (column) => (column.align === 'right' ? 'ui-right' : undefined);
  return (
    <div className="ui-table-scroll">
      <table className="ui-table" aria-label={label}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className={side(column)} style={{ width: column.width }}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column, i) => {
                const Cell = i === 0 ? 'th' : 'td';
                return (
                  <Cell key={column.key} scope={i === 0 ? 'row' : undefined} className={side(column)}>
                    {column.render ? column.render(row) : row[column.key]}
                  </Cell>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
