import { useState } from 'react';
import { Link } from 'react-router-dom';
import BrandMark from '../components/BrandMark.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import './LandingPage.css';

function DashboardPreview() {
  const [pointer, setPointer] = useState({ x: '50%', y: '50%', tiltX: '0deg', tiltY: '0deg' });

  function movePreview(event) {
    if (event.pointerType === 'touch') return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    setPointer({
      x: `${x * 100}%`,
      y: `${y * 100}%`,
      tiltX: `${(0.5 - y) * 3}deg`,
      tiltY: `${(x - 0.5) * 4}deg`,
    });
  }

  function resetPreview() {
    setPointer({ x: '50%', y: '50%', tiltX: '0deg', tiltY: '0deg' });
  }

  return (
    <div
      className="landing-preview-wrap"
      onPointerLeave={resetPreview}
      onPointerMove={movePreview}
      style={{
        '--light-x': pointer.x,
        '--light-y': pointer.y,
        '--tilt-x': pointer.tiltX,
        '--tilt-y': pointer.tiltY,
      }}
    >
      <div className="preview-glow preview-glow-blue" />
      <div className="preview-glow preview-glow-violet" />
      <section className="dashboard-preview" aria-label="Illustrative PlacementTrack dashboard preview, not live account data">
        <aside className="preview-sidebar" aria-hidden="true">
          <BrandMark />
          <span className="preview-nav is-active">Overview</span>
          <span className="preview-nav">DSA Tracker</span>
          <span className="preview-nav">Coding</span>
          <span className="preview-nav">Projects</span>
          <span className="preview-nav">Internships</span>
        </aside>
        <div className="preview-main">
          <div className="preview-topbar">
            <span>PLACEMENTTRACK / OVERVIEW</span>
            <span className="preview-demo-pill">DEMO PREVIEW</span>
          </div>
          <div className="preview-heading">
            <div><span>YOUR WORKSPACE</span><h2>Progress, in one place.</h2></div>
            <span className="preview-avatar">P</span>
          </div>
          <div className="preview-cards">
            <article className="preview-card preview-card-dsa"><span>DSA PRACTICE</span><strong>24 <small>solved</small></strong><i><b /></i><small>Example activity</small></article>
            <article className="preview-card preview-card-code"><span>CODING</span><strong><i /> Ready to run</strong><small>Personal workspace</small><code>function solve() {'{'} ... {'}'}</code></article>
            <article className="preview-card preview-card-project"><span>PROJECTS</span><strong>3 <small>in progress</small></strong><div className="preview-project-bars"><i /><i /><i /></div><small>Example projects</small></article>
            <article className="preview-card preview-card-internship"><span>INTERNSHIPS</span><strong>2 <small>follow-ups</small></strong><div className="preview-followup"><i /> Next steps, tracked</div><small>Example pipeline</small></article>
          </div>
          <div className="preview-activity">
            <div><span>WEEKLY ACTIVITY</span><small>Illustrative data</small></div>
            <div className="preview-bars" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></div>
          </div>
        </div>
      </section>
      <p className="preview-caption">Illustrative interface · example values only</p>
    </div>
  );
}

export default function LandingPage() {
  const { user, loading } = useAuth();
  const primaryHref = user ? '/dashboard' : '/signup';
  const primaryText = user ? 'Open Dashboard' : 'Get Started';

  return (
    <main className="landing-page">
      <header className="landing-header">
        <Link className="landing-brand" to="/" aria-label="PlacementTrack home">
          <BrandMark />
          <span>PlacementTrack</span>
        </Link>
        <nav className="landing-actions" aria-label="Account navigation">
          {!user && <Link className="landing-login" to="/login">Login</Link>}
          <Link className="landing-button landing-button-small" to={primaryHref}>
            {primaryText}<span aria-hidden="true">↗</span>
          </Link>
        </nav>
      </header>

      <section className="landing-hero" aria-labelledby="landing-title">
        <div className="landing-hero-copy">
          <p className="landing-eyebrow"><span /> YOUR PREPARATION WORKSPACE</p>
          <h1 id="landing-title">Your Placement<br className="landing-mobile-break" /> Journey,<br /><em>Under Control.</em></h1>
          <p className="landing-lede">Practice DSA, build coding confidence, track projects, and keep internship applications moving — all in one focused workspace.</p>
          <div className="landing-hero-actions">
            <Link className="landing-button" to={primaryHref}>{primaryText}<span aria-hidden="true">↗</span></Link>
            <Link className="landing-button landing-button-outline" to="/dashboard">Explore Dashboard<span aria-hidden="true">→</span></Link>
          </div>
          <div className="landing-proof">
            <span className="proof-line" />
            <span>Plan with clarity. Practice with purpose. Keep moving.</span>
          </div>
        </div>
        <DashboardPreview />
      </section>

      <footer className="landing-footer">
        <Link className="landing-brand" to="/"><BrandMark /><span>PlacementTrack</span></Link>
        <span className="landing-footer-note">A calmer way to prepare for what comes next.</span>
        <span className="landing-footer-links">
          <Link to="/login">Login</Link>
          <Link to="/signup">Create account</Link>
        </span>
        {loading && <span className="sr-only">Checking account status…</span>}
      </footer>
    </main>
  );
}
