import { ChevronRight, House, Menu } from 'lucide-react';
import { Link } from 'react-router';
import { addressOf } from '../modules';
import { fetchPage } from './pageFiles';
import { initials } from './words';

// A link to a page. Its file is fetched as soon as the pointer, a finger or the keyboard
// is on the link, so the page is usually there when the link is pressed. open: what to show
// there, such as { learner: id }.
export function PageLink({ page, open, children, ...rest }) {
  const ahead = () => { if (page.load) fetchPage(page.load).catch(() => {}); };
  return <Link to={addressOf(page, open)} onPointerEnter={ahead} onFocus={ahead} {...rest}>{children}</Link>;
}

export const SchoolMark = ({ name }) => <span className="sh-mark" aria-hidden="true">{initials(name)}</span>;

// The dark bar on the left, for people who work in more than one department.
export function DepartmentBar({ access, department, page, school }) {
  const home = access.find('home');
  return (
    <nav className="ui sh-bar" aria-label="Departments">
      <SchoolMark name={school.schoolName} />
      <PageLink page={home} className="sh-bar-link" aria-current={page === home ? 'page' : undefined}>
        <House size={22} strokeWidth={1.8} />Home
      </PageLink>
      {access.departments.map((d) => {
        const Icon = d.icon;
        return (
          <PageLink key={d.key} page={d.groups[0].pages[0]} className="sh-bar-link" data-department={d.key} aria-current={d.key === department?.key ? 'true' : undefined}>
            <Icon size={22} strokeWidth={1.8} />{d.label}
          </PageLink>
        );
      })}
    </nav>
  );
}

// The pages of one department. Someone who works in one department only has Home here
// too, and at the end the pages they may open in other departments.
export function PageMenu({ access, department, page, school }) {
  const alone = access.works.length < 2;
  const own = alone ? access.works[0] : department;
  if (!own && !alone) return null;

  const front = own?.groups.find((group) => group.pages[0].overview);
  const sections = !alone ? own.groups : [
    { label: school.schoolName, pages: [access.find('home'), ...(front?.pages || [])] },
    ...(own?.groups || []).filter((group) => group !== front),
    ...access.departments.filter((d) => d !== own).map((d) => ({ label: d.label, pages: d.groups.flatMap((group) => group.pages) })),
  ];

  return (
    <nav className="ui sh-menu" aria-label="Pages">
      {own && <p className="sh-menu-title">{own.label}</p>}
      {sections.map((group) => (
        <div key={group.label || 'front'} className="sh-menu-group">
          {group.label && <p className="sh-menu-label">{group.label}</p>}
          {group.pages.map((item) => (
            <PageLink key={item.id} page={item} className="sh-menu-link" aria-current={item.id === page?.id ? 'page' : item.id === page?.under ? 'true' : undefined}>{item.label}</PageLink>
          ))}
        </div>
      ))}
    </nav>
  );
}

// The bar at the bottom of a phone: Home, the three things this person needs most, and More.
export function BottomBar({ access, department, page }) {
  const home = { ...access.find('home'), icon: House };
  const more = { ...access.find('more'), icon: Menu };
  const middle = access.works.length > 1
    ? access.departments.slice(0, 3).map((d) => ({ ...d.pages.find((item) => item.path === d.path), label: d.label, icon: d.icon, isOpen: d.key === department?.key }))
    : (access.works[0]?.pages || []).filter((item) => item.main).slice(0, 3);
  const items = [home, ...middle, more].map((item) => ({ ...item, isOpen: item.isOpen ?? [page?.id, page?.under].includes(item.id) }));
  // A page that has no place of its own down here was opened from More.
  if (page && !items.some((item) => item.isOpen)) items.at(-1).isOpen = true;

  return (
    <nav className="ui sh-bottom" aria-label="Main">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <PageLink key={item.id} page={item} className="sh-bottom-link" aria-current={item.isOpen ? (item.id === page?.id ? 'page' : 'true') : undefined}>
            <Icon size={22} strokeWidth={1.8} />{item.label}
          </PageLink>
        );
      })}
    </nav>
  );
}

// Pages as a list of rows, for More and for the front of a department.
export function PageRows({ pages, about = false }) {
  return (
    <div className="sh-rows">
      {pages.map((item) => (
        <PageLink key={item.id} page={item} className="sh-row">
          <span>
            <span className="sh-row-label">{item.label}</span>
            {about && item.about && <span className="sh-row-about">{item.about}</span>}
          </span>
          <ChevronRight size={19} />
        </PageLink>
      ))}
    </div>
  );
}
