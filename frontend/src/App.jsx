import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AlertProvider } from './context/AlertContext';

import Sidebar from './components/layout/Sidebar';
import Navbar from './components/layout/Navbar';
import AIChatbot from './components/AIChatbot';
import { BrandMark } from './components/brand/BrandLogo';

import Login from './pages/Login';
import Home from './pages/Home';
import NotFound from './pages/NotFound';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const LiveAlerts = lazy(() => import('./pages/LiveAlerts'));
const ThreatAnalytics = lazy(() => import('./pages/ThreatAnalytics'));
const Applications = lazy(() => import('./pages/Applications'));
const AIInsights = lazy(() => import('./pages/AIInsights'));
const IncidentHistory = lazy(() => import('./pages/IncidentHistory'));
const APIKeys = lazy(() => import('./pages/APIKeys'));
const Settings = lazy(() => import('./pages/Settings'));
const BlockedIPs = lazy(() => import('./pages/BlockedIPs'));
const MiniBank = lazy(() => import('./pages/MiniBank'));

class PageErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) console.error('[Page] Unable to render:', error, info);
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="card" role="alert" style={{ maxWidth: 580, margin: '45px auto', textAlign: 'center' }}>
          <h1 style={{ fontSize: '1.4rem', marginBottom: 12 }}>This page could not be displayed</h1>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 22 }}>
            An unexpected display issue occurred. You can try reloading, or use the navigation to visit another page.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Reload page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div
        style={{
          height: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--bg-primary)',
          color: 'var(--accent-blue)',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        <BrandMark variant="app-icon" size={46} />
        <div
          style={{
            width: 32,
            height: 32,
            border: '2px solid rgba(158,188,233,0.2)',
            borderTop: '2px solid var(--accent-blue)',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite',
          }}
        />
        <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Loading NeuroShield...</span>
      </div>
    );
  }

  return isAuthenticated ? children : <Navigate to="/login" state={{ from: location }} replace />;
};

const DashboardLayout = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const { pathname } = useLocation();

  useEffect(() => {
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [pathname]);

  const handleCloseDrawer = useCallback((restoreFocus = false) => {
    setMobileOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => menuButtonRef.current?.focus());
    }
  }, []);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const closeOnEscape = (event) => {
      if (event.key === 'Escape') handleCloseDrawer(true);
    };
    const closeOnDesktop = () => {
      if (window.innerWidth > 700) setMobileOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    window.addEventListener('resize', closeOnDesktop);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('resize', closeOnDesktop);
    };
  }, [mobileOpen, handleCloseDrawer]);

  return (
    <div className="app-layout">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <Sidebar
        collapsed={collapsed && !mobileOpen}
        mobileOpen={mobileOpen}
        onClose={() => handleCloseDrawer(true)}
        onToggle={() => setCollapsed((c) => !c)}
      />
      <div className={`main-content ${collapsed ? 'sidebar-collapsed' : ''}`}>
        <Navbar onOpenMenu={() => setMobileOpen(true)} menuButtonRef={menuButtonRef} />
        <main id="main-content" className="page-wrapper" tabIndex={-1}>
          <PageErrorBoundary key={pathname}>
            <Suspense
              fallback={
                <div className="page-loading" role="status">
                  <div className="skeleton" style={{ height: 42, width: 250, marginBottom: 25 }} />
                  <div className="stats-grid">
                    {[1, 2, 3, 4].map((i) => (
                      <div className="skeleton" key={i} style={{ height: 145 }} />
                    ))}
                  </div>
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </PageErrorBoundary>
        </main>
      </div>
      <AIChatbot />
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AlertProvider>
        <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Toaster
            position="top-right"
            toastOptions={{
              style: { background: '#1A1D22', color: '#F1F3F5', border: '1px solid #292D34', fontSize: '0.84rem' },
            }}
          />
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />

            <Route
              element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/alerts" element={<LiveAlerts />} />
              <Route path="/analytics" element={<ThreatAnalytics />} />
              <Route path="/applications" element={<Applications />} />
              <Route path="/insights" element={<AIInsights />} />
              <Route path="/incidents" element={<IncidentHistory />} />
              <Route path="/blocked-ips" element={<BlockedIPs />} />
              <Route path="/minibank" element={<MiniBank />} />
              <Route path="/apikeys" element={<APIKeys />} />
              <Route path="/settings" element={<Settings />} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </Router>
      </AlertProvider>
    </AuthProvider>
  );
}
