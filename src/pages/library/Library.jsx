import { useState } from 'react';
import { BookCopy, BookX, LibraryBig, PackagePlus, Tags } from 'lucide-react';
import { Bars } from '../../components/Bars';
import '../../components/finance/finance.css';
import '../../components/library/library.css';
import { ago, count, dayOf, money } from '../../lib/format';
import { bookClasses, books, classesOf, KINDS, SOURCES, total } from '../../lib/library';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { together, useLoad } from '../../lib/useLoad';
import { useTitles } from '../../lib/useTitles';
import { PageLink } from '../../shell/Menus';
import { EmptyState, Notice, Section, StatTile, Table, Waiting } from '../../ui';

// Library, Overview: what the school has, what came and what left.
export default function Library({ school, access }) {
  const today = dayOf();
  const list = useTitles(school.id);
  const [figures, setFigures] = useState(null);
  const own = useLoad(`${school.id} ${today}`, () => get(supabase.rpc('get_library_figures', { p_school_id: school.id, p_today: today })), setFigures);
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
  const { stock, shelf, unmarked, unpriced, received, left, latest } = figures;
  return (
    <div className="ui ui-page" data-department="library">
      <div className="ui-tiles">
        <StatTile as={PageLink} page={page('library-titles')} icon={BookCopy} label="Books in stock" value={stock} note={stock === shelf ? 'all on the shelf' : `${money(shelf)} on the shelf`} />
        <StatTile as={PageLink} page={page('library-titles')} icon={Tags} label="Titles in use" value={figures.titles} />
        <StatTile as={PageLink} page={page('library-received')} icon={PackagePlus} label="Came in this year" value={received} note={received ? undefined : 'nothing yet'} />
        <StatTile as={PageLink} page={page('library-reports')} open={{ report: 'left' }} icon={BookX} label="Left this year" value={Math.max(0, left)} note={left > 0 ? 'lost, worn out or given away' : 'none so far'} />
      </div>
      {mayEdit && unmarked > 0 && <Notice>{count(unmarked, 'book has', 'books have')} no number written in yet. Without it nobody can tell which book a learner has. <PageLink page={page('library-titles')} open={{ show: 'unmarked' }} className="ui-link">See which</PageLink></Notice>}
      {mayEdit && unpriced > 0 && <Notice>{count(unpriced, 'title has', 'titles have')} no price. It is needed when a learner loses a book. <PageLink page={page('library-titles')} open={{ show: 'unpriced' }} className="ui-link">Fill them in</PageLink></Notice>}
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
