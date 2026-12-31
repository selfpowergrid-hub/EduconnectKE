// The modules, and who may open what. On the screen they are called modules, and here
// departments: that is their name in the database too.
//
// The page with all modules, the menus, search, the setup guide and help are all built from the
// files listed here. A new department is one folder with a file like these, one line
// in DEPARTMENTS below, its colour in src/ui/ui.css and its picture in src/ui/ModuleArt.jsx.
//
// A department
//   key, path, label, icon, about
//   card      what stands on its card on the page with all modules
//   opens     the ability that opens it, or a function of can() that says so. Who does not have it
//             gets none of its pages, also not by typing the address
//   groups    the menu: [{ label, pages }]
//   today     what it shows on its front page about today: parts, see below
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
//   as        the page of another department that it stands in for: Academics and Finance have
//             a page of a learner of their own, with as: 'learner'. find() gives the one of
//             the module that is open
//   with      another department that has to be switched on too, such as 'library'
//   unless    an ability with which they have a better page for this in another module
//   needs     the ability to open it, such as 'finance.see', or several of which one is
//             enough. The database gives everyone their abilities, and they are listed in
//             supabase/migrations/20261225130000, and for a later department in its own
//   edits     the ability to change something there. Without it, the page says so
//   load      fetches the page when it is first opened. Pages that are parts of one file
//             share one load, so what was chosen on one is still there on the next
//   tab       which part of the file to show
//   icon      stands beside its name in the menu, and on the figures and tasks that lead to it
//   main      it is at the bottom of a phone, and on the card of the module. Up to three
//   overview  the department's front page. Without load, it lists the other pages
//   hidden    can be opened, but is not in the menu
//   under     the page in the menu that it belongs to, when it is not in the menu itself
//   ownTitle  shows its title itself, because it is about one learner, for example
//   parts     departments add to it: the name of what they add, such as 'learner'. The page in
//             People gets what each of someone's modules adds, the others only their own
//   plan      the lowest plan that includes it, when not all of them do
//
// A part of today
//   id, needs, with   like a page
//   tiles        [{ id, label, page, open }], as they stand while the figures are on their way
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
import transport from './transport';
import stores from './stores';
import settings from './settings';

export const DEPARTMENTS = [people, academics, finance, library, sports, transport, stores, settings];

// The page with all modules. Someone with one module goes straight into it.
const HOME = { id: 'home', path: '/', label: 'All modules' };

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
//   departments   the modules they have, each with its menu, all its pages, its front page and
//                 its parts of today
//   pages         every page they can open; at(address) looks one up
//   find(id)      a page by its id. In an open module its own page comes first, see as
//   exists        whether an address is a page of the app at all
//   sources       what their search window looks through: that of the open module, or of all
//   within(key)   the same, with this module open. department: the one that is open, or null
// abilities, classes: from get_my_access(). They are only about the departments that the
// school has switched on. switchedOn: the keys of those departments.
export function accessFor({ abilities, classes, switchedOn }) {
  const can = (ability) => abilities.includes(ability);
  const uses = (department) => switchedOn.includes(department);
  const may = ({ needs, with: other, unless }) => [needs].flat().some(can) && (!other || uses(other)) && !(unless && can(unless));
  const isIn = (learner) => (c) => c.level_id === learner.level_id && (!c.stream_id || c.stream_id === learner.stream_id);
  const teaches = (learner) => classes.some(isIn(learner));
  const having = DEPARTMENTS.filter(({ opens }) => (typeof opens === 'function' ? opens(can) : can(opens)));
  // What the departments add to a page comes with it, in one go.
  const withWhatIsAdded = (page) => {
    if (!page.parts) return page;
    const added = having.filter((d) => d[page.parts] && (page.department === 'people' || page.department === d.key) && may(d[page.parts])).map((d) => ({ ...d[page.parts], department: d }));
    return { ...page, load: withParts(page.load, added) };
  };

  const departments = having.map((d) => {
    const groups = d.groups.map((group) => ({ ...group, pages: group.pages.filter(may).map((page) => withWhatIsAdded({ ...page, department: d.key })) }));
    const menu = groups.map((group) => ({ ...group, pages: group.pages.filter((page) => !page.hidden) })).filter((group) => group.pages.length);
    const pages = groups.flatMap((group) => group.pages);
    return { ...d, groups: menu, pages, front: menu[0]?.pages[0], today: (d.today || []).filter(may), search: (d.search || []).filter(may) };
  }).filter((d) => d.front);

  const pages = [...(departments.length === 1 ? [] : [HOME]), ...departments.flatMap((d) => d.pages)];
  const findIn = (some, id) => some.find((page) => page.id === id) || some.find((page) => page.as === id);
  const all = {
    can,
    uses,
    classes,
    teaches,
    leads: (learner) => classes.filter((c) => !c.subject_id).some(isIn(learner)),
    seesClassOf: (learner) => can('academics.see') || teaches(learner),
    departments,
    pages,
    at: (address) => pageAt(pages, address),
    exists: (address) => !!pageAt(DEPARTMENTS.flatMap((d) => d.groups.flatMap((group) => group.pages)), address),
  };
  const within = (key) => {
    const department = departments.find((d) => d.key === key) || null;
    return {
      ...all, department, within,
      find: (id) => (id === 'home' && departments.length === 1 ? departments[0].front : (department && findIn(department.pages, id)) || findIn(pages, id) || null),
      sources: (department ? [department] : departments).flatMap((d) => d.search.map((source) => ({ ...source, department: d }))),
    };
  };
  return within(null);
}

// The steps of the setup guide, the school itself first.
export const setupSteps = (departments) => [...departments]
  .sort((a, b) => (b.key === 'settings') - (a.key === 'settings'))
  .flatMap((d) => (d.setup || []).map((step) => ({ ...step, department: d.key })));
