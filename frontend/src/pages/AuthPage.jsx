import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import BrandMark from '../components/BrandMark.jsx';

export default function AuthPage({ mode }) {
  const isSignUp = mode === 'signup';
  const { user, loading, error: sessionError, configError, signIn, signUp } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const returnTo = location.state?.from?.pathname ?? '/dashboard';

  if (loading) {
    return <main className="auth-loading" role="status">Restoring your session…</main>;
  }

  if (user) return <Navigate to={returnTo} replace />;

  async function submit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      if (isSignUp) {
        const result = await signUp(email.trim(), password, fullName.trim());
        if (result.session) {
          navigate(returnTo, { replace: true });
        } else {
          setNotice('Your account was created. Check your email to confirm it, then sign in.');
        }
      } else {
        await signIn(email.trim(), password);
        navigate(returnTo, { replace: true });
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Authentication could not be completed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section aria-labelledby="auth-title" className="auth-card">
        <Link className="auth-brand" to="/">
          <BrandMark />
          <span><strong>PlacementTrack</strong><small>PLAN · PRACTICE · PROGRESS</small></span>
        </Link>
        <p className="eyebrow">{isSignUp ? 'CREATE YOUR WORKSPACE' : 'WELCOME BACK'}</p>
        <h1 id="auth-title">{isSignUp ? 'Create your account' : 'Sign in to PlacementTrack'}</h1>
        <p className="page-description">
          {isSignUp ? 'Your practice and application records are saved to your account.' : 'Continue planning, practicing, and tracking your progress.'}
        </p>

        {configError && <p className="notice notice-error" role="alert">{configError}</p>}
        {!configError && sessionError && <p className="notice notice-error" role="alert">{sessionError}</p>}
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        {notice && <p className="notice" role="status">{notice}</p>}

        {!configError && (
          <form className="auth-form" onSubmit={submit}>
            {isSignUp && (
              <label className="form-field">
                <span>Name</span>
                <input autoComplete="name" onChange={(event) => setFullName(event.target.value)} required value={fullName} />
              </label>
            )}
            <label className="form-field">
              <span>Email</span>
              <input autoComplete="email" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
            </label>
            <label className="form-field">
              <span>Password</span>
              <input
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                minLength={6}
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </label>
            <button className="button button-primary auth-submit" disabled={submitting} type="submit">
              {submitting ? 'Please wait…' : isSignUp ? 'Create account' : 'Sign in'}
            </button>
          </form>
        )}

        <p className="auth-switch">
          {isSignUp ? 'Already have an account?' : 'New to PlacementTrack?'}{' '}
          <Link to={isSignUp ? '/login' : '/signup'}>{isSignUp ? 'Sign in' : 'Create an account'}</Link>
        </p>
      </section>
    </main>
  );
}
