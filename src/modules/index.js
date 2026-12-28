// The departments, and who may open what.
//
// The bar, the menus, Home, search, the setup guide and help are all built from the
// files listed here. A new department is one folder with a file like these, one line
// in DEPARTMENTS below, and its colour in src/ui/ui.css.
//
// A department
//   key, path, label, icon, about
//   works     the ability that makes this someone's work. Someone who works in one
//             department has its menu in place of the department bar
//   groups    the menu: [{ label, pages }]
//   home      what it adds to Home: parts, see below
//   learner   what it adds to the page of a learner: { needs, load }, see pages/Learner.jsx
//   search    what the search window finds besides pages: [{ needs, finds, type, find(text,
//             { schoolId }) }]. finds: what it is, such as 'learner'. type: what to type for it
//   setup     steps of the setup guide: the page that does it, and the table that is no
//             longer empty when it is done (only: counting just the rows with these values)
//   help      fetches its help texts
//
// A page
//   id, path, label, about    about is the line under the title. A path can have a gap, as
//             in /people/learners/:learner; go('learner', { learner: id }) fills it
//   title     the title, when it is not the label
//   words     what else people may type to find it, such as its name before the redesign
//   with      another department that has to be switched on too, such as 'library'
//   needs     the ability to open it, such as 'finance.see', or several of which one is
//             enough. The database gives everyone their abilities, and they are listed in
//             supabase/migrations/20261225130000, and for a later department in its own
//   edits     the ability to change something there. Without it, the page says so
//   load      fetches the page when it is first opened. Pages that are parts of one file
//             share one load, so what was chosen on one is still there on the next
//   tab       which part of the file to show
//   main      someone who works in this department only has it at the bottom of a phone, with
//             this icon. Up to three
//   overview  the department's front page
//   hidden    can be opened, but is not in the menu
//   under     the page in the menu that it belongs to, when it is not in the menu itself
//   ownTitle  shows its title itself, because it is about one learner, for example
//   parts     departments add to it: the name of what they add, such as 'learner'
//   plan      the lowest plan that includes it, when not all of them do
//
// A part of Home
//   id, needs, with   like a page
//   tiles        [{ id, label, page, open }], as they stand while the figures are on their
//                way. main: the one tile for someone who works in many departments
//   ask(about)   asks for the figures, throws if they do not arrive, and gives back
//                  tiles  { id: { value, note } }, with label, page or open if they differ
//                  needs  what has to be done: [{ id, title, note, button, page, open }].
//                         Left out when the part cannot know
//                  news   what has happened: [{ id, at, title, page, open }]
//   about        { schoolId, classes, teaches, today, year, term, weekAgo, can(ability) }
//                classes: codes such as 'g8', of the school or, for a teacher, their own
//                teaches: whether they enter marks of any subject
import { generatePath, matchPath } from 'react-router';
import { withParts } from '../shell/pageFiles';
import people from './people';
import academics from './academics';
import finance from './finance';
import library from './library';
import sports from './sports';
import settings from './settings';

export const DEPARTMENTS = [people, academics, finance, library, sports, settings];

// Pages of no department.
const HOME = { id: 'home', path: '/', label: 'Home' };
const MORE = { id: 'more', path: '/more', label: 'More', title: 'Everything you can open' };
const SETUP = {
  id: 'getting-started', path: '/setup', label: 'Getting started',
  about: 'What to fill in first. A step is ticked by itself once it is done.',
  words: 'setup guide checklist finish',
  load: () => import('../pages/GettingStarted'),
};

const pageAt = (pages, address) => pages.find((page) => matchPath(page.path, address)) || null;

// A page about one thing, such as a learner. It cannot be opened from a list of pages.
export const isAboutOne = (page) => page.path.includes(':');

// The address of a page. open says what to show there: { learner: '5' } fills the gap in
// the path, or else comes after a question mark, where the page finds it with useWanted.
export function addressOf(page, open = {}) {
  const rest = Object.entries(open).filter(([name, value]) => value != null && !page.path.includes(`:${name}`));
  return { pathname: generatePath(page.path, open), search: rest.length ? `?${new URLSearchParams(rest)}` : '' };
}

// What one person can open and do.
//   can(ability)  whether they may do this, such as can('people.edit')
//   uses(department)    whether the school has switched it on, such as uses('finance')
//   classes       the classes given to them: [{ level_id, stream_id, subject_id }]. Without a
//                 stream: the whole grade. Without a subject: they are the class teacher
//   teaches(learner)    whether the learner is in one of those classes
//   leads(learner)      whether they are the class teacher of this learner
//   seesClassOf(learner)   whether they get marks and registers of this learner. Someone may
//                       see every learner, but marks only of their own classes: without this,
//                       the other learners would look as if they had none
//   departments   the ones with a menu for this person, each with its menu and all its pages
//   works         the ones they work in
//   pages         every page they can open; find(id) and at(address) look one up
//   exists        whether an address is a page of the app at all
//   home          the parts of their Home, each with its department
//   sources       what their search window looks through
// abilities, classes: from get_my_access(). They are only about the departments that the
// school has switched on. switchedOn: the keys of those departments.
export function accessFor({ abilities, classes, switchedOn }) {
  const can = (ability) => abilities.includes(ability);
  const uses = (department) => switchedOn.includes(department);
  const may = ({ needs, with: other }) => [needs].flat().some(can) && (!other || uses(other));
  const isIn = (learner) => (c) => c.level_id === learner.level_id && (!c.stream_id || c.stream_id === learner.stream_id);
  const teaches = (learner) => classes.some(isIn(learner));
  // What the departments add to a page comes with it, in one go.
  const withWhatIsAdded = (page) => {
    if (!page.parts) return page;
    const added = DEPARTMENTS.filter((d) => d[page.parts] && may(d[page.parts])).map((d) => ({ ...d[page.parts], department: d }));
    return { ...page, load: withParts(page.load, added) };
  };

  const all = DEPARTMENTS.map((d) => {
    const groups = d.groups.map((group) => ({ ...group, pages: group.pages.filter(may).map((page) => withWhatIsAdded({ ...page, department: d.key })) }));
    const menu = groups.map((group) => ({ ...group, pages: group.pages.filter((page) => !page.hidden) })).filter((group) => group.pages.length);
    const pages = groups.flatMap((group) => group.pages);
    // A department without a front page of its own gets one that lists its pages.
    if (menu.length && !pages.some((page) => page.path === d.path)) {
      pages.unshift({ id: d.key, path: d.path, label: d.label, about: d.about, department: d.key, hidden: true });
    }
    return { ...d, groups: menu, pages };
  });
  const departments = all.filter((d) => d.groups.length);
  const works = departments.filter((d) => can(d.works));

  // Someone may open a page of a department that is not in their menu: a bursar has no
  // People department, but does open the page of a learner.
  const pages = [HOME, MORE, ...(can('settings') ? [SETUP] : []), ...all.flatMap((d) => d.pages)];
  return {
    can,
    uses,
    classes,
    teaches,
    leads: (learner) => classes.filter((c) => !c.subject_id).some(isIn(learner)),
    seesClassOf: (learner) => can('academics.see') || teaches(learner),
    departments,
    // Someone who can only look, in one department or in all: then that is their work.
    works: works.length ? works : departments,
    pages,
    find: (id) => pages.find((page) => page.id === id) || null,
    at: (address) => pageAt(pages, address),
    exists: (address) => !!pageAt([SETUP, ...DEPARTMENTS, ...DEPARTMENTS.flatMap((d) => d.groups.flatMap((group) => group.pages))], address),
    home: DEPARTMENTS.flatMap((d) => (d.home || []).filter(may).map((part) => ({ ...part, department: d }))),
    // Not tied to the menu: a bursar finds a learner by name, without the Learners page.
    sources: DEPARTMENTS.flatMap((d) => d.search || []).filter(may),
  };
}

// The steps of the setup guide, the school itself first.
export const setupSteps = (departments) => [...departments]
  .sort((a, b) => (b.key === 'settings') - (a.key === 'settings'))
  .flatMap((d) => (d.setup || []).map((step) => ({ ...step, department: d.key })));
