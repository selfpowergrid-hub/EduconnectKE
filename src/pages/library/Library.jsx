import { useState } from 'react';
import { BookCopy, BookX, LibraryBig, PackagePlus, UsersRound } from 'lucide-react';
import { Bars } from '../../components/Bars';
import '../../components/finance/finance.css';
import '../../components/library/library.css';
import { ago, className, count, dayOf, inWords, kes, money } from '../../lib/format';
import { bookClasses, books, classesOf, KINDS, SOURCES, total } from '../../lib/library';
import { get } from '../../lib/saving';
import { byClass } from '../../lib/schoolLevels';
import { progressOf } from '../../lib/stockCount';
import { supabase } from '../../lib/supabase';
import { together, useLoad } from '../../lib/useLoad';
import { useTitles } from '../../lib/useTitles';
import { PageLink } from '../../shell/Menus';
import { EmptyState, Notice, Section, StatTile, Table, Waiting } from '../../ui';

// Library, Overview: what the school has, who has it, what came and what left.
export default function Library({ school, access }) {
  const today = dayOf();
  const list = useTitles(school.id);
  const [figures, setFigures] = useState(null);
  const own = useLoad(`${school.id} ${today}`, async () => {
    const [counts, readers, openYears, missing, stockCounts] = await Promise.all([
      get(supabase.rpc('get_library_figures', { p_school_id: school.id, p_today: today })),
      get(supabase.rpc('get_library_classes', { p_school_id: school.id })),
      get(supabase.rpc('get_library_open_years', { p_school_id: school.id })),
      get(supabase.rpc('get_library_follow_up', { p_school_id: school.id, p_today: today })),
      get(supabase.rpc('get_library_counts', { p_school_id: school.id })),
    ]);
    return { ...counts, readers, openYears, missing, stockCounts };
  }, setFigures);
  const load = together(list.load, own);
  const page = (id) => access.find(id);
  const mayEdit = access.can('library.edit');
  if (load.status !== 'ready') return <div className="ui ui-page" data-department="library"><Waiting label="Loading the figures" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The figures did not load.</Waiting></div>;

  const { titles } = list;
  if (!titles.length) {
    return (
      <div className="ui ui-page" data-department="library">
        <EmptyState icon={LibraryBig} title="The library has no books yet" action={mayEdit && <PageLink page={page('library-titles')} className="ui-button ui-button-primary">Add the first titles</PageLink>}>
          {mayEdit ? 'Bring in the titles from Excel with how many there are of each, or add them one by one. From then on the app keeps count.' : 'The librarian has not added any books yet.'}
        </EmptyState>
      </div>
    );
  }

  const byKind = Object.entries(KINDS).map(([key, kind]) => { const some = titles.filter((one) => one.kind === key); return { id: key, name: kind.many, titles: some.length, stock: total(some, (one) => one.stock) }; }).filter((one) => one.titles);
  // A book for two classes stands on a line of its own, so that none is counted twice.
  const order = bookClasses(school.schoolType);
  const place = (one) => Math.min(...one.level_ids.map((code) => order.indexOf(code)));
  const groups = new Map();
  titles.filter((one) => one.kind === 'textbook' && one.stock).sort((a, b) => place(a) - place(b) || a.level_ids.length - b.level_ids.length).forEach((one) => {
    const name = classesOf(one, order) || 'No class';
    groups.set(name, (groups.get(name) || 0) + one.stock);
  });
  const classes = [...groups].map(([label, value]) => ({ label, value, text: money(value) }));
  const { stock, shelf, unmarked, unpriced, received, left, latest, missing } = figures;
  const readers = figures.readers.filter((one) => one.level_id).sort(byClass).map((one) => ({ ...one, id: `${one.level_id} ${one.stream_id}` }));
  const out = stock - shelf;
  const give = page('library-give');
  const counting = figures.stockCounts.filter((one) => !one.finished_at);
  return (
    <div className="ui ui-page" data-department="library">
      <div className="ui-tiles">
        <StatTile as={PageLink} page={page('library-titles')} icon={BookCopy} label="Books in stock" value={stock} note={`of ${count(figures.titles, 'title')}`} />
        <StatTile as={PageLink} page={page('library-out')} icon={UsersRound} label="Given out" value={out} note={`${money(shelf)} on the shelf${missing.staff ? `, ${money(missing.staff)} with staff` : ''}`} />
        <StatTile as={PageLink} page={page('library-received')} icon={PackagePlus} label="Came in this year" value={received} note={received ? undefined : 'nothing yet'} />
        <StatTile as={PageLink} page={page('library-reports')} open={{ report: 'left' }} icon={BookX} label="Left this year" value={Math.max(0, left)} note={left > 0 ? 'lost, missing or taken out' : 'none so far'} />
      </div>
      {access.can('library.setup') && figures.openYears.length > 0 && <Notice tone="warn">The textbook report of {inWords([...figures.openYears].sort(), 9)} is not closed yet. Close it before the learners move to their new classes. <PageLink page={page('library-year')} open={{ year: Math.min(...figures.openYears) }} className="ui-link">Open the report</PageLink></Notice>}
      {counting.map((one) => <Notice key={one.id}>“{one.name}” is being counted: {progressOf(one)} so far. <PageLink page={page('library-count')} open={{ count: one.id }} className="ui-link">{mayEdit ? 'Go on counting' : 'Open it'}</PageLink></Notice>)}
      {mayEdit && unmarked > 0 && <Notice>{count(unmarked, 'book has', 'books have')} no number written in yet. Without it nobody can tell which book a learner has. <PageLink page={page('library-titles')} open={{ show: 'unmarked' }} className="ui-link">See which</PageLink></Notice>}
      {mayEdit && unpriced > 0 && <Notice>{count(unpriced, 'title has', 'titles have')} no price. It is needed when a learner loses a book. <PageLink page={page('library-titles')} open={{ show: 'unpriced' }} className="ui-link">Fill them in</PageLink></Notice>}
      {missing.open > 0 && <Notice tone="warn">{count(missing.open, 'lost book is', 'lost books are')} waiting for a decision{missing.worth > 0 && `, worth ${kes(missing.worth)}`}: found, replaced or paid for? <PageLink page={page('library-lost')} className="ui-link">Open the list</PageLink></Notice>}
      {missing.late > 0 && <Notice tone="warn">{count(missing.late, 'library book is', 'library books are')} late, of {money(missing.lent)} that {missing.lent === 1 ? 'is' : 'are'} lent. <PageLink page={page('library-desk') || page('library-reports')} open={page('library-desk') ? undefined : { report: 'lent', show: 'late' }} className="ui-link">See who has {missing.late === 1 ? 'it' : 'them'}</PageLink></Notice>}
      {missing.old > 0 && <Notice>{count(missing.old, 'textbook was', 'textbooks were')} given in an earlier year, and {missing.old === 1 ? 'is' : 'are'} not back yet. <PageLink page={page('library-out')} open={{ show: 'old' }} className="ui-link">See who has {missing.old === 1 ? 'it' : 'them'}</PageLink></Notice>}
      {readers.length > 0 && (
        <Section title="Books with each class" description={out ? undefined : 'No class has any books yet.'}>
          <Table
            label="Books with each class" rows={readers} most={10} total={{ id: 'all', learners: total(readers, (one) => one.learners), books: total(readers, (one) => one.books), without: total(readers, (one) => one.without) }}
            columns={[
              { key: 'class', label: 'Class', render: (one) => (!one.level_id ? 'All classes' : give ? <PageLink page={give} open={{ class: one.level_id, stream: one.stream_id }}>{className(one.level_id, one.stream)}</PageLink> : <PageLink page={page('library-reports')} open={{ report: 'issued', class: one.level_id, stream: one.stream_id }}>{className(one.level_id, one.stream)}</PageLink>) },
              { key: 'learners', label: 'Learners', isWide: true, align: 'right', render: (one) => money(one.learners) },
              { key: 'without', label: 'Have no textbook', align: 'right', render: (one) => (one.without ? money(one.without) : '–') },
              { key: 'books', label: 'Books', align: 'right', render: (one) => <strong>{one.books ? money(one.books) : '–'}</strong> },
            ]}
          />
        </Section>
      )}
      <div className="fi-two">
        <Section title="What there is">
          <Table
            label="What there is" rows={byKind} total={{ id: 'all', name: 'Together', titles: titles.length, stock }}
            columns={[
              { key: 'name', label: 'Kind' },
              { key: 'titles', label: 'Titles', align: 'right', render: (one) => money(one.titles) },
              { key: 'stock', label: 'Books', align: 'right', render: (one) => <strong>{money(one.stock)}</strong> },
            ]}
          />
        </Section>
        {classes.length > 0 && <Section title="Textbooks by class"><Bars label="Textbooks by class" most={Math.max(...classes.map((one) => one.value))} rows={classes} /></Section>}
      </div>
      <Section title="Latest deliveries">
        {!latest.length ? <EmptyState icon={PackagePlus} title="No books recorded yet" /> : (
          <Table
            label="Latest deliveries" rows={latest}
            columns={[
              { key: 'title', label: 'Books', render: (one) => <><PageLink page={page('library-received')} open={{ receipt: one.id }} className="ui-link">{one.title}{one.titles > 1 && ` and ${count(one.titles - 1, 'other')}`}</PageLink><span className="ui-small">{one.is_opening ? 'Here before the app' : SOURCES[one.source]}</span></> },
              { key: 'at', label: 'Recorded', isWide: true, render: (one) => ago(one.at) },
              { key: 'quantity', label: 'How many', align: 'right', render: (one) => <strong>{books(one.quantity)}</strong> },
            ]}
          />
        )}
      </Section>
    </div>
  );
}
