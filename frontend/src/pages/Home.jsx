import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Ban,
  BarChart3,
  Bell,
  Database,
  Globe,
  KeyRound,
  Layers,
  LockKeyhole,
  Menu,
  ScanSearch,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BrandLogo from '../components/brand/BrandLogo';
import HeroSection from '../components/landing/HeroSection';
import SecurityOrbit from '../components/landing/SecurityOrbit';
import ScrollReveal from '../components/landing/ScrollReveal';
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

const WORKFLOWS = [
  {
    id: 'minibank',
    label: '01 / MiniBank laboratory',
    title: 'Controlled attack simulation',
    text: 'Trigger brute-force, SQL injection, suspicious login, and privilege-escalation scenarios in an isolated demo app and inspect the resulting alerts.',
    icon: LockKeyhole,
  },
  {
    id: 'ingestion',
    label: '02 / API integration',
    title: 'Scoped application telemetry',
    text: 'Generate revocable ingestion keys per application, verify connectivity without creating noise, and stream structured logs in real time.',
    icon: Terminal,
  },
  {
    id: 'investigation',
    label: '03 / Operations console',
    title: 'Incident triage & IP records',
    text: 'Track alert status from active to resolved, consult AI-assisted security analysis, and query active IP blocklists from your middleware.',
    icon: Activity,
  },
];

const PREVIEW_ROWS = [
  { severity: 'Critical', rule: 'Privilege Escalation', app: 'Customer Portal API', status: 'Active' },
  { severity: 'High', rule: 'SQL Injection Attempt', app: 'Checkout Service', status: 'Investigating' },
  { severity: 'High', rule: 'Brute Force Login', app: 'MiniBank Lab', status: 'Blocked IP' },
  { severity: 'Medium', rule: 'Excessive Request Rate', app: 'Public Gateway', status: 'Resolved' },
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

function WorkflowScene({ id, icon: Icon }) {
  return (
    <div className={`ns-scene ns-scene-${id}`} aria-hidden="true">
      <div className="ns-scene-grid" />
      <svg className="ns-scene-rings" viewBox="0 0 320 320" fill="none">
        <circle cx="160" cy="160" r="76" stroke="rgba(158,188,233,0.34)" strokeWidth="1" />
        <circle cx="160" cy="160" r="112" stroke="rgba(158,188,233,0.24)" strokeWidth="1" strokeDasharray="4 6" />
        <circle cx="160" cy="160" r="146" stroke="rgba(158,188,233,0.14)" strokeWidth="1" />
      </svg>
      <Icon className="ns-scene-icon" size={64} strokeWidth={1.1} />
      <span className="ns-scene-tag">NEUROSHIELD / {id.toUpperCase()}</span>
    </div>
  );
}

export default function Home() {
  const { isAuthenticated } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('platform');
  const [slide, setSlide] = useState(0);
  const slideRef = useRef(0);
  const railRef = useRef(null);
  const programmaticScrollUntilRef = useRef(0);

  const ctaPath = isAuthenticated ? '/dashboard' : '/login';

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth >= 768) setMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [menuOpen]);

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

  const getStopOffset = (rail, index) => {
    const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
    if (WORKFLOWS.length <= 1 || maxScroll === 0) return 0;
    return Math.round((index / (WORKFLOWS.length - 1)) * maxScroll);
  };

  const stepSlide = (delta) => {
    const next = Math.max(0, Math.min(WORKFLOWS.length - 1, slideRef.current + delta));
    const rail = railRef.current;
    slideRef.current = next;
    setSlide(next);
    if (!rail) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    programmaticScrollUntilRef.current = performance.now() + (reduced ? 50 : 550);
    rail.scrollTo({
      left: getStopOffset(rail, next),
      behavior: reduced ? 'auto' : 'smooth',
    });
  };

  const goToIndex = (index) => {
    stepSlide(index - slideRef.current);
  };

  const handleRailScroll = (e) => {
    if (performance.now() < programmaticScrollUntilRef.current) return;
    const rail = e.currentTarget;
    const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
    if (maxScroll === 0) return;

    const scrollLeft = rail.scrollLeft;
    let closestIndex = 0;
    let bestDist = Infinity;
    for (let i = 0; i < WORKFLOWS.length; i += 1) {
      const dist = Math.abs(getStopOffset(rail, i) - scrollLeft);
      if (dist < bestDist) {
        bestDist = dist;
        closestIndex = i;
      }
    }
    if (closestIndex !== slideRef.current) {
      slideRef.current = closestIndex;
      setSlide(closestIndex);
    }
  };

  useEffect(() => {
    const handleResize = () => {
      const rail = railRef.current;
      if (!rail) return;
      programmaticScrollUntilRef.current = performance.now() + 120;
      rail.scrollTo({ left: getStopOffset(rail, slideRef.current), behavior: 'auto' });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div className="ns-home">
      <a className="ns-skip" href="#home-main">
        Skip to content
      </a>

      <header className="ns-header">
        <div className="ns-nav">
          <Link className="ns-brand" to="/" aria-label="NeuroShield home" onClick={() => setMenuOpen(false)}>
            <BrandLogo variant="wordmark" theme="light" size={30} />
          </Link>

          <nav
            id="public-nav-links"
            className={`ns-navlinks ${menuOpen ? 'open' : ''}`.trim()}
            aria-label="Primary navigation"
          >
            <div className="ns-nav-items">
              {[
                ['platform', 'Platform'],
                ['workflows', 'Workflows'],
                ['integration', 'Integration'],
                ['faq', 'FAQ'],
              ].map(([id, label]) => (
                <a
                  key={id}
                  href={`#${id}`}
                  className={activeSection === id ? 'is-active' : undefined}
                  onClick={() => {
                    setActiveSection(id);
                    setMenuOpen(false);
                  }}
                >
                  {label}
                </a>
              ))}
            </div>
            <Link to={ctaPath} className="ns-nav-cta" onClick={() => setMenuOpen(false)}>
              {isAuthenticated ? 'Console' : 'Sign in'}
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </nav>

          <button
            type="button"
            className="ns-menu"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls="public-nav-links"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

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

            {/* Restrained Console Structure Preview */}
            <ScrollReveal className="ns-preview-shell" delay={90}>
              <div className="ns-preview-bar">
                <span className="ns-preview-title">
                  <BrandLogo variant="mark" theme="dark" size={20} />
                  <span>Operations console preview</span>
                </span>
                <span className="ns-preview-meta">Owner-authenticated workspace</span>
              </div>

              <div className="ns-preview-body">
                <div className="ns-preview-sidebar" aria-hidden="true">
                  <div className="ns-preview-nav active">
                    <BarChart3 size={14} /> Dashboard
                  </div>
                  <div className="ns-preview-nav">
                    <Bell size={14} /> Live alerts
                  </div>
                  <div className="ns-preview-nav">
                    <ScanSearch size={14} /> Threat analytics
                  </div>
                  <div className="ns-preview-nav">
                    <KeyRound size={14} /> API keys
                  </div>
                  <div className="ns-preview-nav">
                    <Ban size={14} /> Blocked IPs
                  </div>
                </div>

                <div className="ns-preview-table-wrap">
                  <div className="ns-preview-table-head">
                    <span>Alert rules &amp; triage workflow</span>
                    <span>SSE live stream</span>
                  </div>
                  <table className="ns-preview-table">
                    <thead>
                      <tr>
                        <th scope="col">Severity</th>
                        <th scope="col">Detection Rule</th>
                        <th scope="col">Application</th>
                        <th scope="col">State</th>
                      </tr>
                    </thead>
                    <tbody>
                      {PREVIEW_ROWS.map((row) => (
                        <tr key={row.rule}>
                          <td>
                            <span className={`ns-sev ns-sev-${row.severity.toLowerCase()}`}>{row.severity}</span>
                          </td>
                          <td>{row.rule}</td>
                          <td className="ns-preview-muted">{row.app}</td>
                          <td className="ns-preview-status">{row.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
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

            <ScrollReveal className="ns-heading-row" delay={60}>
              <h2>Built around daily security operations.</h2>
              <div className="ns-slider-controls">
                <span aria-live="polite">
                  {String(slide + 1).padStart(2, '0')} / {String(WORKFLOWS.length).padStart(2, '0')}
                </span>
                <button
                  type="button"
                  onClick={() => stepSlide(-1)}
                  disabled={slide === 0}
                  aria-label="Previous workflow"
                >
                  <ArrowLeft size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => stepSlide(1)}
                  disabled={slide === WORKFLOWS.length - 1}
                  aria-label="Next workflow"
                >
                  <ArrowRight size={17} />
                </button>
              </div>
            </ScrollReveal>

            <div
              className="ns-rail"
              ref={railRef}
              onScroll={handleRailScroll}
              tabIndex={0}
              role="region"
              aria-label="Security workflows carousel"
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  stepSlide(1);
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  stepSlide(-1);
                }
              }}
            >
              {WORKFLOWS.map(({ id, label, title, text, icon }, idx) => (
                <article
                  className={`ns-case ${slide === idx ? 'is-active' : ''}`.trim()}
                  key={id}
                  onClick={() => goToIndex(idx)}
                >
                  <WorkflowScene id={id} icon={icon} />
                  <div className="ns-case-copy">
                    <small>{label}</small>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </article>
              ))}
            </div>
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

            <svg className="ns-final-geometry" viewBox="0 0 360 360" fill="none" aria-hidden="true">
              <circle cx="180" cy="180" r="158" stroke="#CBD7E7" strokeWidth="1" />
              <circle cx="180" cy="180" r="118" stroke="#D9E1EB" strokeWidth="1" strokeDasharray="3 7" />
              <circle cx="180" cy="180" r="78" stroke="#CBD7E7" strokeWidth="1" />
            </svg>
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
