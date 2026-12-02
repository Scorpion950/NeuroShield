import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BrandLogo from '../components/brand/BrandLogo';

export default function NotFound() {
  const { isAuthenticated } = useAuth();

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: 'var(--bg-primary)',
        color: 'var(--text-primary)',
        padding: 'clamp(24px, 5vw, 56px)',
      }}
    >
      <header>
        <Link to="/" aria-label="NeuroShield home" style={{ display: 'inline-flex', textDecoration: 'none' }}>
          <BrandLogo variant="wordmark" theme="dark" size={32} />
        </Link>
      </header>

      <main
        style={{
          maxWidth: 560,
          margin: 'auto 0',
          paddingBlock: 48,
        }}
      >
        <div className="console-kicker">HTTP 404 / NOT FOUND</div>
        <h1 style={{ fontSize: 'clamp(2rem, 4.5vw, 3.25rem)', marginBottom: 14 }}>
          Page not found
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1rem', marginBottom: 28 }}>
          The requested path does not match a public page or operations route in NeuroShield.
        </p>

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Link to="/" className="btn btn-secondary">
            <ArrowLeft size={16} aria-hidden="true" />
            Public landing page
          </Link>
          <Link to={isAuthenticated ? '/dashboard' : '/login'} className="btn btn-primary">
            {isAuthenticated ? 'Open console' : 'Sign in to console'}
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </main>

      <footer style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
        © {new Date().getFullYear()} NeuroShield
      </footer>
    </div>
  );
}
