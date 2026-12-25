// The last row of a table that shows only the beginning of a long list. It says so, and
// where the others are. A list never ends early without a word.
//
//   {rows.slice(0, 100).map(...)}
//   <MoreRows shown={100} of={rows.length} columns={7}>Search to find the others.</MoreRows>
//
// On a phone the table is wider than the screen. The words stay in the part that can be seen.
export default function MoreRows({ shown, of, columns, children }) {
  if (of <= shown) return null;
  return (
    <tr>
      <td colSpan={columns} style={{ padding: '14px 18px', fontSize: 12.5, color: '#4A4A6A', background: '#FFF8E6' }}>
        <div style={{ position: 'sticky', left: 18, width: 'fit-content', maxWidth: 'calc(100vw - 56px)' }}>
          The first {shown} of {of.toLocaleString()} are shown. {children}
        </div>
      </td>
    </tr>
  );
}
