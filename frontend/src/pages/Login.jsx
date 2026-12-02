import React, { useState } from 'react';
import { Navigate, useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  LockKeyhole,
  UserRound,
  ArrowRight,
  Loader2,
  Eye,
  EyeOff,
  Activity,
  ScanSearch,
  BarChart3,
  ShieldAlert,
  Check,
} from 'lucide-react';
import { BrandMark } from '../components/brand/BrandLogo';
import toast from 'react-hot-toast';

const FEATURES = [
  { icon: Activity, label: 'Live threat telemetry', description: 'Follow incoming alerts as rules evaluate events.' },
  { icon: ScanSearch, label: 'Structured investigation', description: 'Inspect evidence, timelines, and remediation steps.' },
  { icon: BarChart3, label: 'One command center', description: 'Manage applications, API keys, and blocked IP records.' },
];

function resolveRedirectTarget(fromLocation) {
  if (!fromLocation?.pathname) return '/dashboard';
  const path = `${fromLocation.pathname}${fromLocation.search || ''}`;
  if (!path.startsWith('/') || path.startsWith('//') || path.startsWith('/login')) {
    return '/dashboard';
  }
  return path;
}

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const { login, isAuthenticated, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const targetPath = resolveRedirectTarget(location.state?.from);

  if (!loading && isAuthenticated) {
    return <Navigate to={targetPath} replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isLoading) return;
    if (!username.trim() || !password) {
      setError('Enter both your username and password.');
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      await login(username.trim(), password);
      toast.success('Signed in to NeuroShield');
      navigate(targetPath, { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Unable to sign in. Check your credentials and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <aside className="auth-story">
        <div className="auth-story-inner">
          <div className="auth-brand">
            <span className="brand-symbol">
              <BrandMark variant="app-icon" size={44} />
            </span>
            <span className="brand-copy">
              <strong>
                Neuro<span>Shield</span>
              </strong>
              <small>SECURITY OPERATIONS</small>
            </span>
          </div>

          <div className="auth-story-copy">
            <div className="eyebrow">
              <span className="eyebrow-line" />
              YOUR SECURITY COMMAND CENTER
            </div>
            <h1>
              Monitor application
              <br />
              <span>security events.</span>
            </h1>
            <p>Review incoming logs, investigate alerts, and manage your applications from one console.</p>
            <div className="auth-feature-list">
              {FEATURES.map(({ icon: Icon, label, description }) => (
                <div className="auth-feature" key={label}>
                  <span className="auth-feature-icon">
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <div>
                    <strong>{label}</strong>
                    <small>{description}</small>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="auth-story-footer">
            <ShieldAlert size={17} aria-hidden="true" />
            <span>Owner-authenticated security operations</span>
          </div>
        </div>
        <div className="auth-orbit auth-orbit-one" aria-hidden="true" />
        <div className="auth-orbit auth-orbit-two" aria-hidden="true" />
      </aside>

      <main className="auth-main">
        <div className="auth-mobile-brand">
          <span className="brand-symbol">
            <BrandMark variant="app-icon" size={38} />
          </span>
          <span className="brand-copy">
            <strong>
              Neuro<span>Shield</span>
            </strong>
            <small>SECURITY OPERATIONS</small>
          </span>
        </div>

        <div className="auth-form-container">
          <Link to="/" className="auth-home-link">
            ← Back to NeuroShield
          </Link>
          <div className="auth-welcome-icon">
            <LockKeyhole size={25} strokeWidth={1.8} aria-hidden="true" />
          </div>
          <div className="eyebrow auth-eyebrow">AUTHORIZED ACCESS</div>
          <h2>Welcome back</h2>
          <p className="auth-intro">Sign in to your security workspace to continue.</p>

          <form onSubmit={handleSubmit} className="auth-form" noValidate>
            {error && (
              <div className="auth-error" role="alert">
                <ShieldAlert size={18} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="form-field">
              <label htmlFor="login-username">Username</label>
              <div className="auth-input-wrap">
                <UserRound size={19} aria-hidden="true" />
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Enter your username"
                  required
                  aria-invalid={Boolean(error)}
                  autoFocus
                />
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="login-password">Password</label>
              <div className="auth-input-wrap">
                <LockKeyhole size={19} aria-hidden="true" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Enter your password"
                  required
                  aria-invalid={Boolean(error)}
                />
                <button
                  className="password-toggle"
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </div>

            <button id="login-submit" type="submit" className="btn btn-primary auth-submit" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="animate-spin" size={19} />
                  Signing in…
                </>
              ) : (
                <>
                  Sign in to console
                  <ArrowRight size={19} />
                </>
              )}
            </button>
          </form>

          <div className="auth-security-note">
            <span>
              <Check size={16} aria-hidden="true" />
            </span>
            <p>Access is restricted to the configured owner account. Sessions expire automatically on password rotation.</p>
          </div>
        </div>

        <footer className="auth-footer">
          <span>© {new Date().getFullYear()} NeuroShield</span>
          <span>Secure operations console</span>
        </footer>
      </main>
    </div>
  );
}
