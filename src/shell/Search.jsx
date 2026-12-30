import { useEffect, useId, useRef, useState } from 'react';
import { LayoutGrid } from 'lucide-react';
import { isAboutOne } from '../modules';
import { Button, ModuleArt, Notice } from '../ui';
import { PageIcon } from './Menus';
import { searchWords } from './words';

// Pages by their name, by the name they had before, or by module. Every word typed has to
// begin a word there. The nearest name comes first. In an open module it finds the pages of
// that module only. Without a text: all of them.
function findPages(access, text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const departments = Object.fromEntries(access.departments.map((d) => [d.key, d.label]));
  return (access.department?.pages || access.pages)
    .filter((page) => !isAboutOne(page))
    .map((page) => {
      const label = ` ${page.label} `.toLowerCase();
      const all = `${label}${page.words || ''} ${departments[page.department] || ''}`.toLowerCase();
      const fits = words.every((word) => all.includes(` ${word}`));
      return { page, rank: !fits ? 0 : label.startsWith(` ${words[0]}`) ? 3 : words.some((word) => label.includes(` ${word}`)) ? 2 : 1 };
    })
    .filter(({ rank }) => rank > 0)
    .sort((a, b) => b.rank - a.rank)
    .map(({ page }) => ({
      key: `page ${page.id}`,
      label: page.overview ? page.title : page.label,
      hint: departments[page.department] && !access.department && !page.overview ? `Page in ${departments[page.department]}` : 'Page',
      page: page.id,
    }));
}

// The window that finds a learner, a receipt, a book or a page (Ctrl K). In a module it finds
// what is in that module, and on the page with all modules what is in any of someone's own.
export default function Search({ open, onClose, access, schoolId, go }) {
  const box = useRef(null);
  useEffect(() => {
    if (open && !box.current.open) box.current.showModal();
    if (!open && box.current.open) box.current.close();
  }, [open]);

  return (
    <dialog ref={box} className="ui sh-search" aria-label={access.department ? `Search in ${access.department.label}` : 'Search'} onClose={onClose} onClick={(event) => { if (event.target === box.current) onClose(); }}>
      {open && <Finder {...{ access, schoolId, go, onClose }} />}
    </dialog>
  );
}

// Several modules can find the same learner. The first one that does shows them: the whole
// record in People, or else the module that has them.
function rowsOf(found, { sources, department }) {
  const rows = found.flatMap(({ value }, i) => (value || []).map((row) => ({ ...row, hint: department ? row.hint : [row.hint, sources[i].department.label].filter(Boolean).join(', ') })));
  return rows.filter((row, i) => rows.findIndex((other) => other.key === row.key) === i);
}

// The picture of the module for its front page, and otherwise the icon of the page that opens.
// A page about one, such as one learner, has the icon of the list it is in.
function RowIcon({ page, find }) {
  if (page?.overview) return <ModuleArt name={page.department} size={40} />;
  const shown = page?.icon ? page : find(page?.under);
  return <span className="ui-link-tile-icon" data-department={page?.department}>{shown?.icon ? <PageIcon page={shown} /> : <LayoutGrid size={19} />}</span>;
}

function Finder({ access, schoolId, go, onClose }) {
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState({ text: '', attempt: 0, rows: [], failed: false });
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState(0);
  const list = useRef(null);
  const id = useId();

  const words = searchWords(access.sources);
  const wanted = text.trim();
  const pages = findPages(access, wanted).slice(0, wanted ? 6 : undefined);
  const answered = answer.text === wanted && answer.attempt === attempt;
  const rows = answered ? [...pages, ...answer.rows] : pages;
  const chosen = Math.min(active, rows.length - 1);

  // Learners, receipts and books come from the database, once the typing has paused.
  useEffect(() => {
    if (wanted.length < 2) return undefined;
    let isWanted = true;
    const timer = setTimeout(async () => {
      const found = await Promise.allSettled(access.sources.map((source) => source.find(wanted, { schoolId })));
      if (!isWanted) return; // something else has been typed since
      found.filter((result) => result.reason).forEach((result) => console.error('Search failed:', result.reason));
      setAnswer({ text: wanted, attempt, rows: rowsOf(found, access), failed: found.some((result) => result.reason) });
    }, 250);
    return () => { isWanted = false; clearTimeout(timer); };
  }, [wanted, access, schoolId, attempt]);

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
          placeholder={words.type}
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
            <RowIcon page={access.find(row.page)} find={access.find} />
            <span className="sh-search-label">{row.label}</span>
            <span className="sh-search-hint">{row.hint}</span>
          </div>
        ))}
      </div>
      {answered && answer.failed && wanted && (
        <Notice tone="bad" action={<Button small onClick={() => setAttempt(attempt + 1)}>Try again</Button>}>
          {words.all} could not be searched. Check your internet connection.
        </Notice>
      )}
      <p className="sh-search-status" role="status">{status}</p>
    </>
  );
}
