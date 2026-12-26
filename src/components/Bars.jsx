import './Bars.css';

// Bars beside each other, to compare a few figures. Each has its figure in words at its end,
// so nothing depends on the length or the colour.
//   rows   [{ key, label, value, text }]. value null: not known, and text says so
//   most   the value of a full bar
export function Bars({ label, rows, most = 100 }) {
  return (
    <ul className="bars" aria-label={label}>
      {rows.map((row) => (
        <li key={row.key ?? row.label}>
          <span>{row.label}</span>
          <span className="bars-line" aria-hidden="true"><i style={{ width: `${Math.min(100, ((row.value || 0) / most) * 100)}%` }} /></span>
          <strong>{row.text}</strong>
        </li>
      ))}
    </ul>
  );
}

// The same for figures above and below a line in the middle.
export function BarsAround({ label, rows, most }) {
  return (
    <ul className="bars bars-around" aria-label={label}>
      {rows.map((row) => (
        <li key={row.key ?? row.label}>
          <span>{row.label}</span>
          <span className="bars-line" aria-hidden="true"><i className={row.value < 0 ? 'is-below' : undefined} style={{ width: `${Math.min(50, (Math.abs(row.value) / most) * 50)}%` }} /></span>
          <strong>{row.text}</strong>
        </li>
      ))}
    </ul>
  );
}
