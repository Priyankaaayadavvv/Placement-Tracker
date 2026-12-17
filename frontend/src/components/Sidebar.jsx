import { Link } from 'react-router-dom';
import NavigationItem from './NavigationItem.jsx';
import { navigationItems } from '../utils/navigation.js';
import BrandMark from './BrandMark.jsx';

export default function Sidebar({ isOpen, onNavigate }) {
  return (
    <aside className={`sidebar${isOpen ? ' is-open' : ''}`} aria-label="Application sidebar">
      <Link className="brand" to="/dashboard" onClick={onNavigate}>
        <BrandMark />
        <span className="brand-copy">
          <span className="brand-name">PlacementTrack</span>
          <span className="brand-caption">PREPARATION WORKSPACE</span>
        </span>
      </Link>

      <p className="nav-heading">WORKSPACE</p>
      <nav className="primary-nav" aria-label="Main navigation">
        {navigationItems.map((item) => (
          <NavigationItem key={item.to} item={item} onNavigate={onNavigate} />
        ))}
      </nav>

      <div className="sidebar-note">
        <span className="note-kicker">PLAN · PRACTICE · PROGRESS</span>
        <p>Build momentum through focused practice and consistent preparation.</p>
      </div>
      <p className="sidebar-footer">PLACEMENTTRACK</p>
    </aside>
  );
}