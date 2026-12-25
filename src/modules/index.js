// The departments, and who may open what.
//
// The bar, the menus, Home, search, the setup guide and help are all built from the
// files listed here. A new department is one folder with a file like these, one line
// in DEPARTMENTS below, and its colour in src/ui/ui.css.
//
// A department
//   key, path, label, icon, about
//   roles     who works here. Someone who works in one department has its menu in place
//             of the department bar
//   needs     what the school must have chosen at registration, if anything
//   groups    the menu: [{ label, pages }]
//   search    what the search window finds besides pages: [{ roles, find(text, about) }]
//   setup     steps of the setup guide: the page that does it, and the table that is no
//             longer empty when it is done (only: counting just the rows with these values)
//   help      fetches its help texts
//
// A page
//   id, path, label, about    about is the line under the title
//   title     the title, when it is not the label
//   words     what else people may type to find it, such as its name before the redesign
//   roles     who may open it besides the admin. Without roles: the admin only
//   load      fetches the page when it is first opened. Pages that are parts of one file
//             share one load, so what was chosen on one is still there on the next
//   tab       which part of the file to show
//   icon      with main: true, for the bar at the bottom of a phone
//   main      one of the few that Home and the phone show first
//   overview  the department's front page. It is also Home for those who work there
//   hidden    can be opened, but is not in the menu
//   plan      the lowest plan that includes it, when not all of them do
import { matchPath } from 'react-router';
import people from './people';
import academics from './academics';
import finance from './finance';
import settings from './settings';

export const DEPARTMENTS = [people, academics, finance, settings];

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

// What one person can open.
//   departments   the ones with a page for this person, each with its menu and all its pages
//   works         the ones they work in
//   pages         every page they can open; find(id) and at(address) look one up
//   exists        whether an address is a page of the app at all
export function accessFor(role, features) {
  const isAdmin = role === 'admin';
  const may = (page) => isAdmin || !!page.roles?.includes(role);
  const worksIn = (department) => isAdmin || !!department.roles?.includes(role);

  const departments = DEPARTMENTS
    // Someone who works in a department has it even if the school did not choose it.
    .filter((d) => !d.needs || features?.includes(d.needs) || (!isAdmin && worksIn(d)))
    .map((d) => {
      const groups = d.groups.map((group) => ({ ...group, pages: group.pages.filter(may).map((page) => ({ ...page, department: d.key })) }));
      const pages = groups.flatMap((group) => group.pages);
      // A department without a front page of its own gets one that lists its pages.
      if (pages.length && !pages.some((page) => page.path === d.path)) {
        pages.unshift({ id: d.key, path: d.path, label: d.label, about: d.about, department: d.key, hidden: true });
      }
      const menu = groups.map((group) => ({ ...group, pages: group.pages.filter((page) => !page.hidden) })).filter((group) => group.pages.length);
      return { ...d, groups: menu, pages };
    })
    .filter((d) => d.groups.length);

  const pages = [HOME, MORE, ...(isAdmin ? [SETUP] : []), ...departments.flatMap((d) => d.pages)];
  return {
    departments,
    works: departments.filter(worksIn),
    pages,
    find: (id) => pages.find((page) => page.id === id) || null,
    at: (address) => pageAt(pages, address),
    exists: (address) => !!pageAt([SETUP, ...DEPARTMENTS, ...DEPARTMENTS.flatMap((d) => d.groups.flatMap((group) => group.pages))], address),
    sources: departmentsWithSearch(isAdmin, role),
  };
}

// Search is not tied to the pages someone can open: a bursar finds a learner's fees by
// the learner's name, without the Learners page.
const departmentsWithSearch = (isAdmin, role) => DEPARTMENTS.flatMap((d) => d.search || []).filter((source) => isAdmin || source.roles.includes(role));

// The steps of the setup guide, the school itself first.
export const setupSteps = (departments) => [...departments]
  .sort((a, b) => (b.key === 'settings') - (a.key === 'settings'))
  .flatMap((d) => (d.setup || []).map((step) => ({ ...step, department: d.key })));

export const ROLE_NAMES = {
  admin: 'Administrator',
  teacher: 'Teacher',
  exams_officer: 'Exams officer',
  accountant: 'Accountant',
  bursar: 'Bursar',
  auditor: 'Auditor',
};
