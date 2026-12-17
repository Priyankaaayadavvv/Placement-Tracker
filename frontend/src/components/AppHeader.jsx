import { useState } from 'react';
import { Link } from 'react-router-dom';
import { navigationItems } from '../utils/navigation.js';
import { useAuth } from '../context/AuthContext.jsx';
import BrandMark from './BrandMark.jsx';

export default function AppHeader({ title, onMenuClick, isMenuOpen }) {
  const currentIndex = navigationItems.find((item) => item.label === title)?.index;
  const { user, signOut } = useAuth();
  const [signOutError, setSignOutError] = useState('');

  async function handleSignOut() {
    setSignOutError('');
    try {
      await signOut();
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Sign out could not be completed.');
    }
  }

  return (
    <header className="topbar">
      <button
        aria-expanded={isMenuOpen}
        aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
        className="menu-toggle"
        onClick={onMenuClick}
        type="button"
      >
        <span aria-hidden="true">{isMenuOpen ? '×' : '☰'}</span>
      </button>
      <Link className="mobile-brand" to="/dashboard">
        <BrandMark />
        <span>PlacementTrack</span>
      </Link>
      <div className="breadcrumb" aria-label="Current page">
        <span>Workspace</span><span aria-hidden="true">/</span><strong>{title}</strong>
      </div>
      <div className="account-actions">
        <span className="account-email">{user?.email ?? 'Account'}</span>
        <button className="button button-secondary" onClick={handleSignOut} type="button">Sign out</button>
      </div>
      {signOutError && <span className="account-error" role="alert">{signOutError}</span>}
      <span className="sr-only">Section {currentIndex}</span>
    </header>
  );
}