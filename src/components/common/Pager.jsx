import { Button } from '../../ui';

// Under a list that is shown a page at a time: which rows these are, and the way to the others.
export default function Pager({ page, atOnce, of, onPage }) {
  const last = Math.ceil(of / atOnce);
  if (last <= 1) return null;
  const from = (page - 1) * atOnce;
  return (
    <nav className="ui-pages" aria-label="Pages of the list">
      <span>{from + 1} to {Math.min(from + atOnce, of)} of {of.toLocaleString('en-KE')}</span>
      <span className="ui-actions">
        <Button small disabled={page === 1} onClick={() => onPage(page - 1)}>Previous</Button>
        <Button small disabled={page === last} onClick={() => onPage(page + 1)}>Next</Button>
      </span>
    </nav>
  );
}
