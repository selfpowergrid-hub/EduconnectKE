import { useEffect, useId, useRef, useState } from 'react';
import { Button, Notice } from '../ui';

// Pages by their name, by the name they had before, or by department. Every word typed
// has to begin a word there. The nearest name comes first, then the open department.
// Without a text: all of them.
function findPages(access, department, text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const departments = Object.fromEntries(access.departments.map((d) => [d.key, d.label]));
  return access.pages
    .filter((page) => page.id !== 'more')
    .map((page) => {
      const label = ` ${page.label} `.toLowerCase();
      const all = `${label}${page.words || ''} ${departments[page.department] || ''}`.toLowerCase();
      const fits = words.every((word) => all.includes(` ${word}`));
      return { page, rank: !fits ? 0 : label.startsWith(` ${words[0]}`) ? 3 : words.some((word) => label.includes(` ${word}`)) ? 2 : 1 };
    })
    .filter(({ rank }) => rank > 0)
    .sort((a, b) => b.rank - a.rank || (b.page.department === department) - (a.page.department === department))
    .map(({ page }) => ({
      key: `page ${page.id}`,
      label: page.label,
      hint: departments[page.department] ? `Page in ${departments[page.department]}` : 'Page',
      page: page.id,
    }));
}

// The window that finds a learner, a receipt or a page (Ctrl K).
export default function Search({ open, onClose, access, department, schoolId, go }) {
  const box = useRef(null);
  useEffect(() => {
    if (open && !box.current.open) box.current.showModal();
    if (!open && box.current.open) box.current.close();
  }, [open]);

  return (
    <dialog ref={box} className="ui sh-search" aria-label="Search" onClose={onClose} onClick={(event) => { if (event.target === box.current) onClose(); }}>
      {open && <Finder {...{ access, department, schoolId, go, onClose }} />}
    </dialog>
  );
}

function Finder({ access, department, schoolId, go, onClose }) {
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState({ text: '', attempt: 0, rows: [], failed: false });
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState(0);
  const list = useRef(null);
  const id = useId();

  const wanted = text.trim();
  const pages = findPages(access, department, wanted).slice(0, wanted ? 6 : undefined);
  const answered = answer.text === wanted && answer.attempt === attempt;
  const rows = answered ? [...pages, ...answer.rows] : pages;
  const chosen = Math.min(active, rows.length - 1);

  // Learners and receipts come from the database, once the typing has paused.
  useEffect(() => {
    if (wanted.length < 2) return undefined;
    let isWanted = true;
    const timer = setTimeout(async () => {
      const about = { schoolId, department, canOpen: (page) => !!access.find(page) };
      const found = await Promise.allSettled(access.sources.map((source) => source.find(wanted, about)));
      if (!isWanted) return; // something else has been typed since
      found.filter((result) => result.reason).forEach((result) => console.error('Search failed:', result.reason));
      setAnswer({ text: wanted, attempt, rows: found.flatMap((result) => result.value || []), failed: found.some((result) => result.reason) });
    }, 250);
    return () => { isWanted = false; clearTimeout(timer); };
  }, [wanted, access, department, schoolId, attempt]);

  useEffect(() => {
    list.current?.children[chosen]?.scrollIntoView({ block: 'nearest' });
  }, [chosen]);

  const openRow = (row) => { onClose(); go(row.page, row.open); };
  const press = (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && rows.length) {
      event.preventDefault();
      setActive((chosen + step + rows.length) % rows.length);
    } else if (event.key === 'Enter' && rows[chosen]) {
      event.preventDefault();
      openRow(rows[chosen]);
    }
  };

  const isSearching = wanted.length >= 2 && !answered;
  const status = isSearching ? 'Searching…' : wanted && !rows.length && !answer.failed ? `Nothing found for “${wanted}”` : '';
  return (
    <>
      <div className="sh-search-top">
        <input
          type="text" role="combobox" autoFocus autoComplete="off" spellCheck={false} enterKeyHint="go"
          aria-label="Search" aria-expanded={rows.length > 0} aria-controls={id} aria-autocomplete="list"
          aria-activedescendant={rows[chosen] && `${id}-${chosen}`}
          placeholder={access.sources.length > 1 ? 'Type a name, a receipt number or a page' : 'Type a name or a page'}
          value={text} onKeyDown={press}
          onChange={(event) => { setText(event.target.value); setActive(0); }}
        />
        <Button onClick={onClose}>Close</Button>
      </div>
      <div className="sh-search-rows" role="listbox" id={id} aria-label="Results" ref={list}>
        {rows.map((row, i) => (
          <div
            key={row.key} id={`${id}-${i}`} role="option" aria-selected={i === chosen} className="sh-search-row"
            onPointerMove={() => { if (i !== chosen) setActive(i); }} onClick={() => openRow(row)}
          >
            <span>{row.label}</span>
            <span>{row.hint}</span>
          </div>
        ))}
      </div>
      {answered && answer.failed && wanted && (
        <Notice tone="bad" action={<Button small onClick={() => setAttempt(attempt + 1)}>Try again</Button>}>
          {access.sources.length > 1 ? 'Learners and receipts' : 'Learners'} could not be searched. Check your internet connection.
        </Notice>
      )}
      <p className="sh-search-status" role="status">{status}</p>
    </>
  );
}
