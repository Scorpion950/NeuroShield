import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Ban,
  BarChart3,
  Bell,
  BrainCircuit,
  Database,
  Globe,
  KeyRound,
  ScanSearch,
} from 'lucide-react';
import OrbitCard from './OrbitCard';

const ALL_CAPABILITIES = [
  { id: 'ingestion', title: 'Event Ingestion', icon: Database, code: '01' },
  { id: 'detection', title: 'Threat Detection', icon: ScanSearch, code: '02' },
  { id: 'alerts', title: 'Live Security Alerts', icon: Bell, code: '03' },
  { id: 'analytics', title: 'Threat Analytics', icon: BarChart3, code: '04' },
  { id: 'ai-insights', title: 'AI Security Insights', icon: BrainCircuit, code: '05' },
  { id: 'incidents', title: 'Incident Investigation', icon: Activity, code: '06' },
  { id: 'api-keys', title: 'API Key Management', icon: KeyRound, code: '07' },
  { id: 'ip-blocking', title: 'IP Blocking', icon: Ban, code: '08' },
  { id: 'apps', title: 'Application Monitoring', icon: Globe, code: '09' },
];

const TABLET_IDS = new Set(['ingestion', 'detection', 'alerts', 'ai-insights', 'incidents', 'ip-blocking']);
const PHABLET_IDS = new Set(['ingestion', 'detection', 'alerts', 'incidents']);
const MOBILE_IDS = new Set(['ingestion', 'detection', 'alerts']);

function getModeForWidth(stageWidth) {
  if (stageWidth >= 1060) return 'desktop-wide';
  if (stageWidth >= 860) return 'desktop-compact';
  if (stageWidth >= 680) return 'tablet';
  if (stageWidth >= 460) return 'phablet';
  return 'mobile';
}

export default function SecurityOrbit() {
  const stageRef = useRef(null);
  const planeRef = useRef(null);
  const cardRefs = useRef([]);

  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [layout, setLayout] = useState(() => {
    const w = typeof window !== 'undefined' ? Math.min(window.innerWidth, 1240) : 1200;
    return { width: w, mode: getModeForWidth(w) };
  });

  const cardHoverRef = useRef(false);
  const stageHoverRef = useRef(false);

  const visibleItems = useMemo(() => {
    if (layout.mode === 'desktop-wide') return ALL_CAPABILITIES;
    if (layout.mode === 'desktop-compact') return ALL_CAPABILITIES.slice(0, 8);
    if (layout.mode === 'tablet') return ALL_CAPABILITIES.filter((c) => TABLET_IDS.has(c.id));
    if (layout.mode === 'phablet') return ALL_CAPABILITIES.filter((c) => PHABLET_IDS.has(c.id));
    return ALL_CAPABILITIES.filter((c) => MOBILE_IDS.has(c.id));
  }, [layout.mode]);

  const geometry = useMemo(() => {
    const w = layout.width;
    if (layout.mode === 'desktop-wide') {
      const cardW = 192;
      const rx = Math.min(440, Math.max(380, (w - cardW - 48) / 2));
      const ry = 236;
      return { rx, ry, cardW, cardH: 54, stageH: 580 };
    }
    if (layout.mode === 'desktop-compact') {
      const cardW = 180;
      const rx = Math.min(360, Math.max(310, (w - cardW - 44) / 2));
      const ry = 212;
      return { rx, ry, cardW, cardH: 52, stageH: 520 };
    }
    if (layout.mode === 'tablet') {
      const cardW = 166;
      const rx = Math.min(266, Math.max(230, (w - cardW - 28) / 2));
      const ry = 178;
      return { rx, ry, cardW, cardH: 48, stageH: 440 };
    }
    if (layout.mode === 'phablet') {
      const cardW = 152;
      const rx = Math.max(124, (w - cardW - 24) / 2);
      const ry = 130;
      return { rx, ry, cardW, cardH: 48, stageH: 340 };
    }
    // Mobile (<460px stage): 3 unclipped cards on a clean 120deg orbital ellipse
    const cardW = w < 320 ? 128 : 144;
    const rx = Math.max(74, (w - cardW - 14) / 2);
    const ry = 98;
    return { rx, ry, cardW, cardH: 46, stageH: 274 };
  }, [layout]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotionChange = () => setReducedMotion(mq.matches);
    mq.addEventListener?.('change', onMotionChange);

    const stage = stageRef.current;
    if (!stage) return () => mq.removeEventListener?.('change', onMotionChange);

    let ro;
    const measure = () => {
      const width = stage.clientWidth || window.innerWidth;
      const mode = getModeForWidth(width);
      setLayout((prev) =>
        Math.abs(prev.width - width) < 4 && prev.mode === mode ? prev : { width, mode }
      );
    };

    measure();
    if ('ResizeObserver' in window) {
      ro = new ResizeObserver(measure);
      ro.observe(stage);
    } else {
      window.addEventListener('resize', measure, { passive: true });
    }

    return () => {
      mq.removeEventListener?.('change', onMotionChange);
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  useEffect(() => {
    if (reducedMotion) return undefined;
    const stage = stageRef.current;
    if (!stage) return undefined;

    const count = visibleItems.length;
    const { rx, ry, stageH } = geometry;
    const centerY = stageH / 2;
    const isMobile = layout.mode === 'mobile' || layout.mode === 'phablet';

    // Full continuous orbit ~38 seconds
    const baseOmega = (Math.PI * 2) / 38;
    let phase = -Math.PI / 2;
    let speedFactor = 1;
    let scrollVelocity = 0;
    let lastScrollY = window.scrollY;
    let inView = true;
    let rafId = 0;
    let lastTime = performance.now();

    const targetTilt = { x: 0, y: 0 };
    const currentTilt = { x: 0, y: 0 };

    const updateCards = (currentPhase) => {
      for (let i = 0; i < count; i += 1) {
        const el = cardRefs.current[i];
        if (!el) continue;

        const theta = currentPhase + (i * Math.PI * 2) / count;
        const x = Math.cos(theta) * rx;
        const y = Math.sin(theta) * ry;

        // Depth: sin(theta) maps -1 (top/back) -> 0, +1 (bottom/front) -> 1
        const depth = (Math.sin(theta) + 1) * 0.5;
        const scale = isMobile ? 0.92 + 0.08 * depth : 0.9 + 0.12 * depth;
        const opacity = isMobile ? 0.8 + 0.2 * depth : 0.76 + 0.24 * depth;
        const zIndex = Math.round(10 + depth * 20);

        el.style.transform = `translate3d(calc(-50% + ${x.toFixed(2)}px), calc(-50% + ${y.toFixed(2)}px), 0) scale(${scale.toFixed(4)})`;
        el.style.opacity = opacity.toFixed(3);
        el.style.zIndex = String(zIndex);
        el.style.top = `${centerY}px`;
        el.style.left = '50%';
      }
    };

    const handleScroll = () => {
      const nextY = window.scrollY;
      const deltaY = nextY - lastScrollY;
      lastScrollY = nextY;
      // Inject gentle scroll-linked orbital momentum, capped for smoothness
      scrollVelocity = Math.max(-1.35, Math.min(1.35, scrollVelocity + deltaY * 0.0014));
    };

    const handlePointerMove = (e) => {
      if (isMobile || e.pointerType === 'touch') return;
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2));
      targetTilt.y = nx * 3.2;
      targetTilt.x = -ny * 2.6;
    };

    const handlePointerLeave = () => {
      stageHoverRef.current = false;
      targetTilt.x = 0;
      targetTilt.y = 0;
    };

    const handlePointerEnter = () => {
      stageHoverRef.current = true;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    stage.addEventListener('pointermove', handlePointerMove, { passive: true });
    stage.addEventListener('pointerenter', handlePointerEnter, { passive: true });
    stage.addEventListener('pointerleave', handlePointerLeave, { passive: true });

    let observer;
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => {
          inView = Boolean(entries[0]?.isIntersecting);
          if (inView && !rafId) {
            lastTime = performance.now();
            rafId = requestAnimationFrame(tick);
          }
        },
        { threshold: 0.02 }
      );
      observer.observe(stage);
    }

    const tick = (now) => {
      if (!inView) {
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const targetSpeed = cardHoverRef.current ? 0.22 : stageHoverRef.current ? 0.65 : 1.0;
      speedFactor += (targetSpeed - speedFactor) * (1 - Math.exp(-dt * 4.5));

      // Smoothly decay scroll-linked angular impulse
      scrollVelocity *= Math.exp(-dt * 4.2);
      if (Math.abs(scrollVelocity) < 0.0005) scrollVelocity = 0;

      phase = (phase + dt * (baseOmega * speedFactor + scrollVelocity)) % (Math.PI * 2);
      updateCards(phase);

      if (planeRef.current) {
        const tiltDamp = 1 - Math.exp(-dt * 5.5);
        currentTilt.x += (targetTilt.x - currentTilt.x) * tiltDamp;
        currentTilt.y += (targetTilt.y - currentTilt.y) * tiltDamp;
        planeRef.current.style.transform = isMobile
          ? 'none'
          : `perspective(1200px) rotateX(${currentTilt.x.toFixed(2)}deg) rotateY(${currentTilt.y.toFixed(2)}deg)`;
      }

      rafId = requestAnimationFrame(tick);
    };

    updateCards(phase);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('scroll', handleScroll);
      stage.removeEventListener('pointermove', handlePointerMove);
      stage.removeEventListener('pointerenter', handlePointerEnter);
      stage.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [geometry, layout.mode, reducedMotion, visibleItems]);

  if (reducedMotion) {
    return (
      <section id="capabilities" className="ns-orbit-section" aria-label="Platform capabilities">
        <div className="ns-inner">
          <div className="ns-orbit-head">
            <h2 className="ns-orbit-heading">Core security capabilities</h2>
            <p className="ns-orbit-sub">
              Every module in one architecture, from server-side ingestion to investigation and IP blocking.
            </p>
          </div>
          <div className="ns-orbit-static-grid">
            {ALL_CAPABILITIES.map((item) => (
              <OrbitCard
                key={item.id}
                icon={item.icon}
                title={item.title}
                indexLabel={item.code}
                isStatic
              />
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="capabilities" className="ns-orbit-section" aria-label="Platform capabilities">
      <div className="ns-inner">
        <div className="ns-orbit-head">
          <h2 className="ns-orbit-heading">Core security capabilities</h2>
          <p className="ns-orbit-sub">
            Continuous visibility across ingestion, rule-based detection, alert triage, and response.
          </p>
        </div>

        <div
          ref={stageRef}
          className={`ns-orbit-stage ${layout.mode === 'mobile' || layout.mode === 'phablet' ? 'is-mobile' : ''}`.trim()}
          style={{
            height: `${geometry.stageH}px`,
            '--orbit-card-w': `${geometry.cardW}px`,
          }}
        >
          <div ref={planeRef} className="ns-orbit-plane">
            {/* Clean circular/elliptical guide tracks with an intentionally empty interior */}
            <svg
              className="ns-orbit-guides"
              viewBox={`0 0 ${Math.max(1, layout.width)} ${geometry.stageH}`}
              aria-hidden="true"
            >
              <ellipse
                cx={Math.max(1, layout.width) / 2}
                cy={geometry.stageH / 2}
                rx={geometry.rx}
                ry={geometry.ry}
                fill="none"
                stroke="#D9E1EB"
                strokeWidth="1.15"
              />
              <ellipse
                cx={Math.max(1, layout.width) / 2}
                cy={geometry.stageH / 2}
                rx={Math.max(60, geometry.rx - 44)}
                ry={Math.max(30, geometry.ry - 28)}
                fill="none"
                stroke="#E4EAF2"
                strokeWidth="1"
                strokeDasharray="3 7"
              />
            </svg>

            {/* Accessible semantic list of orbiting rectangular capability cards */}
            <div className="ns-orbit-cards" role="list" aria-label="NeuroShield security modules">
              {visibleItems.map((item, idx) => (
                <div key={item.id} role="listitem" className="ns-orbit-listitem">
                  <OrbitCard
                    ref={(el) => {
                      cardRefs.current[idx] = el;
                    }}
                    icon={item.icon}
                    title={item.title}
                    indexLabel={layout.mode === 'mobile' || layout.mode === 'phablet' ? null : item.code}
                    onHoverChange={(hovering) => {
                      cardHoverRef.current = hovering;
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
