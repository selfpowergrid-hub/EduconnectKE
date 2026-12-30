import { ChevronRight, House, LayoutGrid } from 'lucide-react';
import { Link } from 'react-router';
import { addressOf } from '../modules';
import ModuleArt from '../ui/ModuleArt';
import { fetchPage } from './pageFiles';
import { initials } from './words';

// A link to a page. Its file is fetched as soon as the pointer, a finger or the keyboard
// is on the link, so the page is usually there when the link is pressed. open: what to show
// there, such as { learner: id }.
export function PageLink({ page, open, children, ...rest }) {
  const ahead = () => { if (page.load) fetchPage(page.load).catch(() => {}); };
  return <Link to={addressOf(page, open)} onPointerEnter={ahead} onFocus={ahead} {...rest}>{children}</Link>;
}

// The front page of every module has the same icon.
export function PageIcon({ page, size = 19 }) {
  const Icon = page.icon || House;
  return <Icon size={size} strokeWidth={1.9} />;
}

// The logo of the school, or the first letters of its name.
export const SchoolMark = ({ name, logo }) => (logo
  ? <span className="sh-mark sh-mark-logo"><img src={logo} alt="" /></span>
  : <span className="sh-mark" aria-hidden="true">{initials(name)}</span>);

// The dark menu on the left: the pages of the module that is open, and nothing of the others.
// Someone with more modules goes back to all of them from the top of it.
export function ModuleMenu({ access, page, school }) {
  const { department, departments } = access;
  if (!department) return null;
  return (
    <nav className="ui sh-menu" aria-label="Pages" data-department={department.key}>
      {departments.length > 1 && <PageLink page={access.find('home')} className="sh-menu-all"><LayoutGrid size={19} />All modules</PageLink>}
      <div className="sh-menu-head">
        <ModuleArt name={department.key} size={44} />
        <div>
          <p className="sh-menu-title">{department.label}</p>
          <p className="sh-menu-school">{school.schoolName}</p>
        </div>
      </div>
      {department.groups.map((group) => (
        <div key={group.label || 'front'} className="sh-menu-group" role={group.label && 'group'} aria-label={group.label}>
          {group.label && <p className="sh-menu-label" aria-hidden="true">{group.label}</p>}
          {group.pages.map((item) => (
            <PageLink key={item.id} page={item} className="sh-menu-link" aria-current={item.id === page?.id ? 'page' : item.id === page?.under ? 'true' : undefined}><PageIcon page={item} />{item.label}</PageLink>
          ))}
        </div>
      ))}
    </nav>
  );
}

// The bar at the bottom of a phone: all modules, the front page of this one, which lists all its
// pages, and the three pages that people need most.
export function BottomBar({ access, page }) {
  const { department, departments } = access;
  if (!department) return null;
  const { front, pages } = department;
  const items = [
    ...(departments.length > 1 ? [{ ...access.find('home'), icon: LayoutGrid }] : []),
    { ...front, icon: House },
    ...pages.filter((item) => item.main && item !== front).slice(0, 3),
  ].map((item) => ({ ...item, isOpen: [page?.id, page?.under].includes(item.id) }));
  // A page that has no place of its own down here was opened from the front page.
  if (page && !items.some((item) => item.isOpen)) items.find((item) => item.id === front.id).isOpen = true;

  return (
    <nav className="ui sh-bottom" aria-label="Main" data-department={department.key}>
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

// Pages as a list of rows, for the front page of a module.
export function PageRows({ pages, about = false }) {
  return (
    <div className="sh-rows">
      {pages.map((item) => (
        <PageLink key={item.id} page={item} className="sh-row">
          <span className="ui-link-tile-icon"><PageIcon page={item} size={20} /></span>
          <span className="sh-row-text">
            <span className="sh-row-label">{item.label}</span>
            {about && item.about && <span className="sh-row-about">{item.about}</span>}
          </span>
          <ChevronRight size={19} />
        </PageLink>
      ))}
    </div>
  );
}
