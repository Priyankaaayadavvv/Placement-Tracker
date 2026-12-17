import { NavLink } from 'react-router-dom';

export default function NavigationItem({ item, onNavigate }) {
  return (
    <NavLink
      className={({ isActive }) => `nav-item${isActive ? ' is-active' : ''}`}
      end={item.to === '/'}
      onClick={onNavigate}
      to={item.to}
    >
      <span className="nav-index" aria-hidden="true">{item.index}</span>
      <span>{item.label}</span>
    </NavLink>
  );
}