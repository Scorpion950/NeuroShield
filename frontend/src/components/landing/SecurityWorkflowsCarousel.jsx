import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, KeyRound, ShieldAlert, Terminal } from 'lucide-react';
import ScrollReveal from './ScrollReveal';

const TRANSITION_MS = 500;
const SWIPE_THRESHOLD_PX = 42;

const WORKFLOWS = [
  {
    id: 'minibank',
    step: '01',
    label: '01 / MiniBank laboratory',
    title: 'Controlled attack simulation',
    description:
      'Trigger brute-force, SQL injection, suspicious login, and privilege-escalation scenarios in an isolated demo app and inspect the resulting alerts.',
    meta: [
      { term: 'Environment', detail: 'Isolated MiniBank lab' },
      { term: 'Pipeline', detail: 'Simulation -> Rule engine' },
    ],
  },
  {
    id: 'ingestion',
    step: '02',
    label: '02 / API integration',
    title: 'Scoped application telemetry',
    description:
      'Generate revocable ingestion keys per application, verify connectivity without creating noise, and stream structured logs in real time.',
    meta: [
      { term: 'Verify', detail: 'GET /api/ingest/verify' },
      { term: 'Ingest', detail: 'POST /api/ingest/log' },
    ],
  },
  {
    id: 'investigation',
    step: '03',
    label: '03 / Operations console',
    title: 'Incident triage & IP records',
    description:
      'Track alert status from active to resolved, consult AI-assisted security analysis, and query active IP blocklists from your middleware.',
    meta: [
      { term: 'Lifecycle', detail: 'Active -> Investigating -> Resolved' },
      { term: 'Middleware check', detail: 'GET /api/blocked-ips/check/:ip' },
    ],
  },
];

function MiniBankIllustration() {
  return (
    <div className="ns-wf-diagram" aria-hidden="true">
      <div className="ns-wf-diagram-head">
        <span className="ns-wf-diagram-tag">
          <ShieldAlert size={13} strokeWidth={1.9} />
          SANDBOX SIMULATION VECTORS
        </span>
        <span className="ns-wf-diagram-status">Isolated scope</span>
      </div>

      <div className="ns-wf-vector-list">
        <div className="ns-wf-vector-row is-emphasis">
          <div>
            <span className="ns-wf-vector-name">Brute-force authentication</span>
            <span className="ns-wf-vector-sub">Repeated failed sign-ins on synthetic account</span>
          </div>
          <code>auth_failure</code>
        </div>
        <div className="ns-wf-vector-row">
          <div>
            <span className="ns-wf-vector-name">SQL injection probe</span>
            <span className="ns-wf-vector-sub">Malformed query payload inspection</span>
          </div>
          <code>sql_injection</code>
        </div>
        <div className="ns-wf-vector-row">
          <div>
            <span className="ns-wf-vector-name">Privilege escalation</span>
            <span className="ns-wf-vector-sub">Unauthorized admin role transition attempt</span>
          </div>
          <code>privilege_escalation</code>
        </div>
      </div>

      <svg className="ns-wf-connector-svg" viewBox="0 0 400 34" fill="none">
        <line x1="200" y1="0" x2="200" y2="26" stroke="#3c5e8e" strokeWidth="1.5" strokeDasharray="3 3" />
        <path d="M194 21L200 28L206 21" stroke="#6486b5" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      <div className="ns-wf-output-bar">
        <div className="ns-wf-output-dot" />
        <div className="ns-wf-output-copy">
          <strong>Rule engine evaluation</strong>
          <span>Generates inspectable workspace alert in MiniBank feed</span>
        </div>
        <span className="ns-wf-output-code">Active</span>
      </div>
    </div>
  );
}

function IngestionIllustration() {
  return (
    <div className="ns-wf-diagram" aria-hidden="true">
      <div className="ns-wf-diagram-head">
        <span className="ns-wf-diagram-tag">
          <KeyRound size={13} strokeWidth={1.9} />
          AUTHENTICATED LOG INGESTION
        </span>
        <span className="ns-wf-diagram-status">X-API-Key scoped</span>
      </div>

      <div className="ns-wf-verify-strip">
        <div className="ns-wf-verify-route">
          <span className="ns-wf-method">GET</span>
          <code>/api/ingest/verify</code>
        </div>
        <span className="ns-wf-verify-ok">200 · No test noise</span>
      </div>

      <div className="ns-wf-payload-card">
        <div className="ns-wf-payload-bar">
          <span>
            <Terminal size={12} strokeWidth={1.9} />
            POST /api/ingest/log
          </span>
          <span>application/json</span>
        </div>
        <pre className="ns-wf-payload-pre">
          <code>{`{
  "eventType": "suspicious_login",
  "severity":  "high",
  "sourceIp":  "203.0.113.42",
  "endpoint":  "/api/session"
}`}</code>
        </pre>
      </div>

      <div className="ns-wf-output-bar">
        <div className="ns-wf-output-dot" />
        <div className="ns-wf-output-copy">
          <strong>SHA-256 hashed key check</strong>
          <span>Revocable per application with SSE stream dispatch</span>
        </div>
        <span className="ns-wf-output-code">Streamed</span>
      </div>
    </div>
  );
}

function OperationsIllustration() {
  return (
    <div className="ns-wf-diagram" aria-hidden="true">
      <div className="ns-wf-diagram-head">
        <span className="ns-wf-diagram-tag">
          <CheckCircle2 size={13} strokeWidth={1.9} />
          TRIAGE &amp; BLOCKLIST RECORDS
        </span>
        <span className="ns-wf-diagram-status">Console state</span>
      </div>

      <div className="ns-wf-lifecycle">
        <div className="ns-wf-stage-node">
          <span className="ns-wf-node-ring" />
          <strong>Active</strong>
          <small>Rule match</small>
        </div>
        <div className="ns-wf-stage-track" />
        <div className="ns-wf-stage-node is-current">
          <span className="ns-wf-node-ring" />
          <strong>Investigating</strong>
          <small>AI remediation</small>
        </div>
        <div className="ns-wf-stage-track" />
        <div className="ns-wf-stage-node is-resolved">
          <span className="ns-wf-node-ring" />
          <strong>Resolved</strong>
          <small>Closed record</small>
        </div>
      </div>

      <div className="ns-wf-lookup-card">
        <div className="ns-wf-lookup-row">
          <span className="ns-wf-method">GET</span>
          <code>/api/blocked-ips/check/203.0.113.42</code>
        </div>
        <div className="ns-wf-lookup-result">
          <span>Middleware record check</span>
          <code>{`{ "blocked": true }`}</code>
        </div>
      </div>

      <div className="ns-wf-output-bar">
        <div className="ns-wf-output-dot" />
        <div className="ns-wf-output-copy">
          <strong>Incident grouping &amp; timeline</strong>
          <span>Consult rule context and blocklist entries in one console</span>
        </div>
        <span className="ns-wf-output-code">Synced</span>
      </div>
    </div>
  );
}

function WorkflowVisual({ id }) {
  if (id === 'minibank') return <MiniBankIllustration />;
  if (id === 'ingestion') return <IngestionIllustration />;
  return <OperationsIllustration />;
}

function getSlideStateClass(role, direction, entered) {
  if (role === 'outgoing') {
    if (!entered) return 'is-at-center';
    return direction > 0 ? 'is-exiting-left is-animating' : 'is-exiting-right is-animating';
  }
  if (role === 'incoming') {
    if (entered) return 'is-at-center is-animating';
    return direction > 0 ? 'is-entering-from-right' : 'is-entering-from-left';
  }
  return 'is-at-center';
}

export default function SecurityWorkflowsCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [transition, setTransition] = useState(null);
  const touchStartRef = useRef(null);
  const transitionTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  // Trigger CSS transition on the frame after the incoming slide mounts at its off-center start offset.
  useEffect(() => {
    if (!transition || transition.entered) return undefined;

    let rafInner = 0;
    const rafOuter = window.requestAnimationFrame(() => {
      rafInner = window.requestAnimationFrame(() => {
        setTransition((prev) => (prev ? { ...prev, entered: true } : null));
      });
    });

    return () => {
      window.cancelAnimationFrame(rafOuter);
      if (rafInner) window.cancelAnimationFrame(rafInner);
    };
  }, [transition]);

  const navigateTo = useCallback(
    (targetIndex) => {
      if (transition !== null) return;
      if (targetIndex < 0 || targetIndex >= WORKFLOWS.length || targetIndex === activeIndex) {
        return;
      }

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const direction = targetIndex > activeIndex ? 1 : -1;
      const previousIndex = activeIndex;

      setActiveIndex(targetIndex);

      if (prefersReducedMotion) {
        return;
      }

      setTransition({
        fromIndex: previousIndex,
        toIndex: targetIndex,
        direction,
        entered: false,
      });

      if (transitionTimerRef.current) {
        window.clearTimeout(transitionTimerRef.current);
      }

      transitionTimerRef.current = window.setTimeout(() => {
        setTransition(null);
        transitionTimerRef.current = null;
      }, TRANSITION_MS);
    },
    [activeIndex, transition]
  );

  const handlePrevious = useCallback(() => {
    navigateTo(activeIndex - 1);
  }, [activeIndex, navigateTo]);

  const handleNext = useCallback(() => {
    navigateTo(activeIndex + 1);
  }, [activeIndex, navigateTo]);

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      handleNext();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      handlePrevious();
    }
  };

  const handleTouchStart = (event) => {
    if (event.touches.length !== 1) return;
    touchStartRef.current = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY,
    };
  };

  const handleTouchEnd = (event) => {
    if (!touchStartRef.current || event.changedTouches.length !== 1) return;
    const dx = event.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = event.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) < SWIPE_THRESHOLD_PX) return;
    if (Math.abs(dx) <= Math.abs(dy) * 1.3) return;

    if (dx < 0) {
      handleNext();
    } else {
      handlePrevious();
    }
  };

  const slidesToRender = [];
  if (transition) {
    slidesToRender.push({
      workflow: WORKFLOWS[transition.fromIndex],
      index: transition.fromIndex,
      role: 'outgoing',
      direction: transition.direction,
      entered: transition.entered,
    });
    slidesToRender.push({
      workflow: WORKFLOWS[transition.toIndex],
      index: transition.toIndex,
      role: 'incoming',
      direction: transition.direction,
      entered: transition.entered,
    });
  } else {
    slidesToRender.push({
      workflow: WORKFLOWS[activeIndex],
      index: activeIndex,
      role: 'settled',
      direction: 0,
      entered: true,
    });
  }

  return (
    <div
      className="ns-wf-carousel"
      role="region"
      aria-roledescription="carousel"
      aria-label="Security workflows"
      onKeyDown={handleKeyDown}
    >
      <ScrollReveal className="ns-heading-row ns-wf-heading-row" delay={60}>
        <h2>Built around daily security operations.</h2>

        <div className="ns-wf-controls">
          <span className="ns-wf-counter" aria-live="polite" aria-atomic="true">
            0{activeIndex + 1} / 0{WORKFLOWS.length}
          </span>
          <div className="ns-wf-arrows">
            <button
              type="button"
              className="ns-wf-arrow-btn"
              onClick={handlePrevious}
              disabled={activeIndex === 0}
              aria-label="Previous workflow"
            >
              <ArrowLeft size={16} />
            </button>
            <button
              type="button"
              className="ns-wf-arrow-btn"
              onClick={handleNext}
              disabled={activeIndex === WORKFLOWS.length - 1}
              aria-label="Next workflow"
            >
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </ScrollReveal>

      <div
        className="ns-wf-viewport"
        tabIndex={0}
        aria-label={`Workflow ${activeIndex + 1} of ${WORKFLOWS.length}: ${WORKFLOWS[activeIndex].title}. Use Left and Right arrow keys to change slide.`}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="ns-wf-stage">
          {slidesToRender.map(({ workflow, index, role, direction, entered }) => {
            const isOutgoing = role === 'outgoing';
            const stateClass = getSlideStateClass(role, direction, entered);

            return (
              <article
                key={`${workflow.id}-${role === 'outgoing' ? 'out' : 'in'}`}
                className={`ns-wf-slide ${stateClass}`}
                aria-hidden={isOutgoing ? 'true' : undefined}
                data-workflow-id={workflow.id}
                data-slide-index={index}
                data-slide-role={role}
              >
                <div className="ns-wf-slide-grid" aria-hidden="true" />

                <div className="ns-wf-slide-body">
                  <div className="ns-wf-copy-col">
                    <span className="ns-wf-eyebrow">{workflow.label}</span>
                    <h3>{workflow.title}</h3>
                    <p>{workflow.description}</p>

                    <dl className="ns-wf-meta-list">
                      {workflow.meta.map((item) => (
                        <div key={item.term} className="ns-wf-meta-item">
                          <dt>{item.term}</dt>
                          <dd>{item.detail}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>

                  <div className="ns-wf-visual-col">
                    <WorkflowVisual id={workflow.id} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <div className="ns-wf-indicators" role="tablist" aria-label="Select security workflow">
        {WORKFLOWS.map((item, idx) => {
          const isCurrent = idx === activeIndex;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              aria-label={`Slide ${item.step}: ${item.title}`}
              className={`ns-wf-indicator ${isCurrent ? 'is-active' : ''}`}
              onClick={() => navigateTo(idx)}
            >
              <span className="ns-wf-indicator-bar" aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
