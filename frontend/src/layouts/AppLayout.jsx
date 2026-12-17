import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import AppHeader from '../components/AppHeader.jsx';
import LegacyDataNotice from '../components/LegacyDataNotice.jsx';
import Sidebar from '../components/Sidebar.jsx';
import { navigationItems } from '../utils/navigation.js';

export default function AppLayout() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const location = useLocation();
  const title = navigationItems.find((item) => item.to === location.pathname
    || (item.to !== '/' && location.pathname.startsWith(`${item.to}/`)))?.label ?? 'Dashboard';

  function closeMenu() {
    setIsMenuOpen(false);
  }

  return (
    <div className="app-shell">
      <Sidebar isOpen={isMenuOpen} onNavigate={closeMenu} />
      <main className="main-content">
        <AppHeader
          isMenuOpen={isMenuOpen}
          onMenuClick={() => setIsMenuOpen((open) => !open)}
          title={title}
        />
        <div className="page-content">
          <LegacyDataNotice />
          <Outlet />
        </div>
        <footer className="page-footer">
          <span>PLACEMENTTRACK</span>
          <span>Plan · Practice · Progress</span>
        </footer>
      </main>
    </div>
  );
}