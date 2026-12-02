import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUp,
  ArrowUpRight,
  Database,
  Globe,
  KeyRound,
  Layers,
  Menu,
  ScanSearch,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BrandLogo from '../components/brand/BrandLogo';
import HeroSection from '../components/landing/HeroSection';
import InteractiveConsolePreview from '../components/landing/InteractiveConsolePreview';
import SecurityOrbit from '../components/landing/SecurityOrbit';
import ScrollReveal from '../components/landing/ScrollReveal';
import EclipseAnimation from '../components/landing/EclipseAnimation';
import SecurityWorkflowsCarousel from '../components/landing/SecurityWorkflowsCarousel';
import './home.css';

const CAPABILITIES = [
  {
    n: '01',
    title: 'Collect application events',
    text: 'Register each service, issue an ingestion API key, and send structured JSON logs from your backend over HTTPS.',
    icon: Database,
  },
  {
    n: '02',
    title: 'Detect suspicious behavior',
    text: 'Evaluate incoming events against rules for brute-force logins, SQL injection, XSS, privilege escalation, and request spikes.',
    icon: ScanSearch,
  },
  {
    n: '03',
    title: 'Investigate and respond',
    text: 'Review alert context, read structured remediation guidance, group events into incidents, and maintain blocked IP records.',
    icon: ShieldCheck,
  },
];

const QUESTIONS = [
  [
    'What does NeuroShield monitor?',
    'NeuroShield ingests structured logs and security events sent by registered applications. It runs rule-based detectors for brute force, SQL injection, XSS, unauthorized admin access, privilege escalation, and abnormal request patterns, then stores alerts and incident records in one console.',
  ],
  [
    'How do I connect an application?',
    'Sign in as the configured owner, register an application on the Applications page, and copy its generated ingestion key on the API Keys page. Send logs from your server with the X-API-Key header rather than placing keys in client-side code.',
  ],
  [
    'Is MiniBank a real banking system?',
    'No. MiniBank is a built-in simulated environment used solely to test and demonstrate threat detection workflows. It contains no real customer accounts or funds.',
  ],
  [
    'Does NeuroShield automatically block traffic in my app?',
    'NeuroShield maintains the active IP blocklist and exposes an authenticated check endpoint (GET /api/blocked-ips/check/:ip). Enforcing blocks at runtime requires integrating that check into your firewall, proxy, or application middleware.',
  ],
];

export default function Home() {
  const { isAuthenticated } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('platform');
  const menuBtnRef = useRef(null);
  const drawerCloseRef = useRef(null);

  const ctaPath = isAuthenticated ? '/dashboard' : '/login';

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = setTimeout(() => {
      drawerCloseRef.current?.focus();
    }, 30);

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        requestAnimationFrame(() => menuBtnRef.current?.focus());
      }
    };
    const onResize = () => {
      if (window.innerWidth >= 768) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [menuOpen]);

  const closeMobileMenu = (restoreFocus = false) => {
    setMenuOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => menuBtnRef.current?.focus());
    }
  };

  useEffect(() => {
    const sections = ['platform', 'workflows', 'integration', 'faq']
      .map((id) => document.getElementById(id))
      .filter(Boolean);
    if (!sections.length || !('IntersectionObserver' in window)) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target?.id) {
          setActiveSection(visible.target.id);
        }
      },
      { rootMargin: '-28% 0px -55% 0px', threshold: [0.1, 0.35, 0.6] }
    );

    sections.forEach((sec) => observer.observe(sec));
    return () => observer.disconnect();
  }, []);

  const navItems = [
    ['platform', 'Platform'],
    ['workflows', 'Workflows'],
    ['integration', 'Integration'],
    ['faq', 'FAQ'],
  ];

  return (
    <div className="ns-home">
      <a className="ns-skip" href="#home-main">
        Skip to content
      </a>

      <header className="ns-header">
        <div className="ns-nav">
          <Link className="ns-brand" to="/" aria-label="NeuroShield home" onClick={() => closeMobileMenu(false)}>
            <BrandLogo variant="wordmark" theme="light" size={30} />
          </Link>

          <nav className="ns-nav-center" aria-label="Primary navigation">
            <div className="ns-nav-items">
              {navItems.map(([id, label]) => (
                <a
                  key={id}
                  href={`#${id}`}
                  className={activeSection === id ? 'is-active' : undefined}
                  onClick={() => setActiveSection(id)}
                >
                  {label}
                </a>
              ))}
            </div>
          </nav>

          <div className="ns-nav-right">
            <Link to={ctaPath} className="ns-nav-cta">
              {isAuthenticated ? 'Console' : 'Sign in'}
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>

            <button
              ref={menuBtnRef}
              type="button"
              className="ns-menu"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              aria-controls="public-mobile-drawer"
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div
          className="ns-mobile-backdrop"
          aria-hidden="true"
          onClick={() => closeMobileMenu(true)}
        />
      )}

      <nav
        id="public-mobile-drawer"
        className={`ns-mobile-drawer ${menuOpen ? 'open' : ''}`.trim()}
        aria-label="Mobile navigation"
        aria-hidden={!menuOpen}
      >
        <div className="ns-mobile-drawer-head">
          <BrandLogo variant="wordmark" theme="light" size={26} />
          <button
            ref={drawerCloseRef}
            type="button"
            className="ns-mobile-close"
            onClick={() => closeMobileMenu(true)}
            aria-label="Close navigation menu"
          >
            <X size={19} />
          </button>
        </div>

        <div className="ns-mobile-links">
          {navItems.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              tabIndex={menuOpen ? 0 : -1}
              className={activeSection === id ? 'is-active' : undefined}
              onClick={() => {
                setActiveSection(id);
                closeMobileMenu(false);
              }}
            >
              {label}
            </a>
          ))}
        </div>

        <Link
          to={ctaPath}
          tabIndex={menuOpen ? 0 : -1}
          className="ns-nav-cta ns-mobile-cta"
          onClick={() => closeMobileMenu(false)}
        >
          {isAuthenticated ? 'Open console' : 'Sign in to console'}
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </nav>

      <main id="home-main">
        {/* Top Hero + Independent Rotating Wireframe Globe */}
        <HeroSection ctaPath={ctaPath} isAuthenticated={isAuthenticated} />

        {/* Lower Independent Circular Orbital Composition of Rectangular Capability Cards */}
        <SecurityOrbit />

        {/* 01 / Platform Overview & Console Preview */}
        <section id="platform" className="ns-section ns-platform">
          <div className="ns-inner">
            <ScrollReveal className="ns-section-id">
              <span>01 / THE PLATFORM</span>
              <span className="ns-rule" aria-hidden="true" />
            </ScrollReveal>

            <ScrollReveal as="h2" className="ns-statement" delay={60}>
              NeuroShield connects incoming application logs to rule-based detection, alert triage, and incident tracking.
            </ScrollReveal>

            <div className="ns-capabilities">
              {CAPABILITIES.map(({ n, title, text, icon: Icon }, idx) => (
                <ScrollReveal as="article" key={n} className="ns-cap-card" delay={idx * 70}>
                  <div className="ns-cap-top">
                    <span className="ns-cap-icon" aria-hidden="true">
                      <Icon size={22} strokeWidth={1.65} />
                    </span>
                    <span className="ns-cap-num">{n}</span>
                  </div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </ScrollReveal>
              ))}
            </div>

            {/* Interactive Operations Console Demonstration */}
            <ScrollReveal className="ns-preview-wrap" delay={90}>
              <InteractiveConsolePreview />
            </ScrollReveal>
          </div>
        </section>

        {/* 02 / Security Workflows */}
        <section id="workflows" className="ns-section">
          <div className="ns-inner">
            <ScrollReveal className="ns-section-id">
              <span>02 / SECURITY WORKFLOWS</span>
              <span className="ns-rule" aria-hidden="true" />
            </ScrollReveal>

            <SecurityWorkflowsCarousel />
          </div>
        </section>

        {/* 03 / Application Integration */}
        <section id="integration" className="ns-section ns-integration">
          <div className="ns-inner ns-split">
            <ScrollReveal className="ns-architecture">
              <div className="ns-arch-label">INGESTION PIPELINE</div>
              <div className="ns-node">
                <Globe size={18} aria-hidden="true" />
                <span>Registered applications</span>
              </div>
              <div className="ns-connector" aria-hidden="true" />
              <div className="ns-node">
                <KeyRound size={18} aria-hidden="true" />
                <span>Authenticated API key verification</span>
              </div>
              <div className="ns-connector" aria-hidden="true" />
              <div className="ns-node primary">
                <ScanSearch size={18} aria-hidden="true" />
                <span>Rule &amp; AI threat analysis</span>
              </div>
              <div className="ns-connector" aria-hidden="true" />
              <div className="ns-node">
                <Layers size={18} aria-hidden="true" />
                <span>Alerts, incidents &amp; blocked IPs</span>
              </div>
            </ScrollReveal>

            <ScrollReveal className="ns-integration-copy" delay={80}>
              <div className="ns-section-id">
                <span>03 / INTEGRATION</span>
                <span className="ns-rule" aria-hidden="true" />
              </div>
              <h2>Connect your server in minutes.</h2>
              <p>
                Forward application logs with an active key in the <code>X-API-Key</code> header. Verify credentials anytime via{' '}
                <code>GET /api/ingest/verify</code> without generating test noise.
              </p>
              <pre className="ns-code">
                <code>{`POST /api/ingest/log\nX-API-Key: YOUR_API_KEY\nContent-Type: application/json\n\n${JSON.stringify(
                  {
                    level: 'warn',
                    message: 'Repeated failed login attempt',
                    endpoint: '/api/auth/login',
                    method: 'POST',
                    status_code: 401,
                  },
                  null,
                  2
                )}`}</code>
              </pre>
              <Link to={ctaPath} className="ns-textlink">
                Manage application keys
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </ScrollReveal>
          </div>
        </section>

        {/* 04 / Frequently Asked Questions */}
        <section id="faq" className="ns-section">
          <div className="ns-inner ns-faq">
            <ScrollReveal>
              <div className="ns-section-id">
                <span>04 / QUESTIONS</span>
                <span className="ns-rule" aria-hidden="true" />
              </div>
              <h2>Operational details.</h2>
              <p>What to know before connecting your applications to NeuroShield.</p>
            </ScrollReveal>

            <ScrollReveal className="ns-faq-list" delay={70}>
              {QUESTIONS.map(([question, answer]) => (
                <details key={question}>
                  <summary>
                    <span>{question}</span>
                    <span className="ns-faq-plus" aria-hidden="true">
                      +
                    </span>
                  </summary>
                  <p>{answer}</p>
                </details>
              ))}
            </ScrollReveal>
          </div>
        </section>

        {/* Final CTA */}
        <section className="ns-final">
          <div className="ns-inner ns-final-inner">
            <ScrollReveal className="ns-final-copy">
              <div className="ns-section-id">
                <span>PRIVATE OPERATIONS CONSOLE</span>
                <span className="ns-rule" aria-hidden="true" />
              </div>
              <h2>Open your security console.</h2>
              <p>Sign in with owner credentials to review applications, live alerts, and blocked IP records.</p>
              <Link className="ns-primary" to={ctaPath}>
                {isAuthenticated ? 'Go to dashboard' : 'Sign in to console'}
                <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
            </ScrollReveal>

            <div className="ns-final-visual">
              <EclipseAnimation />
            </div>
          </div>
        </section>
      </main>

      <footer className="ns-footer">
        <div className="ns-inner ns-footer-inner">
          <Link className="ns-brand" to="/" aria-label="NeuroShield home">
            <BrandLogo variant="wordmark" theme="light" size={26} />
          </Link>

          <div className="ns-footer-links">
            <a href="#platform">Platform</a>
            <a href="#workflows">Workflows</a>
            <a href="#integration">Integration</a>
            <a href="#faq">FAQ</a>
            <Link to={ctaPath}>{isAuthenticated ? 'Console' : 'Sign in'}</Link>
          </div>

          <div className="ns-footer-meta">
            <span>© {new Date().getFullYear()} NeuroShield</span>
            <a href="#home-main" className="ns-back-top">
              Back to top <ArrowUp size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
