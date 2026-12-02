import React, { useEffect, useId, useRef } from 'react';

const VIEWBOX_SIZE = 440;
const CX = 220;
const CY = 220;
const RING_RADIUS = 168;
const OUTER_RING_RADIUS = 186;
// ~10.5 seconds per full counterclockwise revolution
const ANGULAR_SPEED_RAD_PER_SEC = (Math.PI * 2) / 10.5;
const INITIAL_ANGLE = -Math.PI * 0.72;

function polarPoint(cx, cy, r, angleRad) {
  return {
    x: cx + Math.cos(angleRad) * r,
    y: cy + Math.sin(angleRad) * r,
  };
}

/**
 * Builds an SVG arc path starting at `headAngle` and sweeping clockwise
 * by `spanRad` behind a counterclockwise-moving point.
 */
function describeTrailingArc(cx, cy, r, headAngle, spanRad) {
  const start = polarPoint(cx, cy, r, headAngle);
  const end = polarPoint(cx, cy, r, headAngle + spanRad);
  const largeArc = spanRad > Math.PI ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export default function EclipseAnimation({ className = '' }) {
  const uid = useId().replace(/:/g, '');
  const stageRef = useRef(null);
  const trailOuterRef = useRef(null);
  const trailMidRef = useRef(null);
  const trailLeadRef = useRef(null);
  const trailGradOuterRef = useRef(null);
  const trailGradMidRef = useRef(null);
  const trailGradLeadRef = useRef(null);
  const crescentBloomRef = useRef(null);
  const ambientBloomRef = useRef(null);
  const flareGroupRef = useRef(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let isReduced = mediaQuery.matches;
    let inView = true;
    let rafId = 0;
    let lastTime = performance.now();
    let angle = INITIAL_ANGLE;

    const renderAtAngle = (theta, timePhase = 0) => {
      const head = polarPoint(CX, CY, RING_RADIUS, theta);
      const tailOuterEnd = polarPoint(CX, CY, RING_RADIUS, theta + 1.55);
      const tailMidEnd = polarPoint(CX, CY, RING_RADIUS, theta + 0.92);
      const tailLeadEnd = polarPoint(CX, CY, RING_RADIUS, theta + 0.48);

      // Gentle celestial luminosity variation around the orbit (~0.86 -> 1.0)
      const pulse = 0.93 + 0.07 * Math.sin(theta * 2 + timePhase * 0.45);

      if (trailOuterRef.current) {
        trailOuterRef.current.setAttribute('d', describeTrailingArc(CX, CY, RING_RADIUS, theta, 1.55));
        trailOuterRef.current.setAttribute('opacity', (0.68 * pulse).toFixed(3));
      }
      if (trailMidRef.current) {
        trailMidRef.current.setAttribute('d', describeTrailingArc(CX, CY, RING_RADIUS, theta, 0.92));
        trailMidRef.current.setAttribute('opacity', (0.85 * pulse).toFixed(3));
      }
      if (trailLeadRef.current) {
        trailLeadRef.current.setAttribute('d', describeTrailingArc(CX, CY, RING_RADIUS, theta, 0.48));
        trailLeadRef.current.setAttribute('opacity', (0.98 * pulse).toFixed(3));
      }

      if (trailGradOuterRef.current) {
        trailGradOuterRef.current.setAttribute('x1', head.x.toFixed(1));
        trailGradOuterRef.current.setAttribute('y1', head.y.toFixed(1));
        trailGradOuterRef.current.setAttribute('x2', tailOuterEnd.x.toFixed(1));
        trailGradOuterRef.current.setAttribute('y2', tailOuterEnd.y.toFixed(1));
      }
      if (trailGradMidRef.current) {
        trailGradMidRef.current.setAttribute('x1', head.x.toFixed(1));
        trailGradMidRef.current.setAttribute('y1', head.y.toFixed(1));
        trailGradMidRef.current.setAttribute('x2', tailMidEnd.x.toFixed(1));
        trailGradMidRef.current.setAttribute('y2', tailMidEnd.y.toFixed(1));
      }
      if (trailGradLeadRef.current) {
        trailGradLeadRef.current.setAttribute('x1', head.x.toFixed(1));
        trailGradLeadRef.current.setAttribute('y1', head.y.toFixed(1));
        trailGradLeadRef.current.setAttribute('x2', tailLeadEnd.x.toFixed(1));
        trailGradLeadRef.current.setAttribute('y2', tailLeadEnd.y.toFixed(1));
      }

      if (crescentBloomRef.current) {
        const innerBias = polarPoint(CX, CY, RING_RADIUS - 18, theta + 0.12);
        crescentBloomRef.current.setAttribute('cx', innerBias.x.toFixed(2));
        crescentBloomRef.current.setAttribute('cy', innerBias.y.toFixed(2));
        crescentBloomRef.current.setAttribute('opacity', (0.72 * pulse).toFixed(3));
      }

      if (ambientBloomRef.current) {
        ambientBloomRef.current.setAttribute('cx', head.x.toFixed(2));
        ambientBloomRef.current.setAttribute('cy', head.y.toFixed(2));
        ambientBloomRef.current.setAttribute('opacity', (0.68 * pulse).toFixed(3));
      }

      if (flareGroupRef.current) {
        const tangentDeg = ((theta + Math.PI / 2) * 180) / Math.PI;
        const flareScale = (0.96 + 0.06 * pulse).toFixed(3);
        flareGroupRef.current.setAttribute(
          'transform',
          `translate(${head.x.toFixed(2)} ${head.y.toFixed(2)}) rotate(${tangentDeg.toFixed(2)}) scale(${flareScale})`
        );
        flareGroupRef.current.setAttribute('opacity', (0.97 * pulse).toFixed(3));
      }
    };

    renderAtAngle(angle, 0);

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now) => {
      if (!inView || isReduced) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // Decreasing theta in SVG (+Y down) yields smooth counterclockwise motion
      angle -= dt * ANGULAR_SPEED_RAD_PER_SEC;
      if (angle < -Math.PI * 2) {
        angle += Math.PI * 2;
      }

      renderAtAngle(angle, now / 1000);
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!isReduced && inView && !rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    let observer;
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          inView = Boolean(entry?.isIntersecting);
          if (inView) startLoop();
          else stopLoop();
        },
        { threshold: 0.05 }
      );
      observer.observe(stage);
    }

    const handleMotionPref = (e) => {
      isReduced = e.matches;
      stage.dataset.motionMode = isReduced ? 'static' : 'animated';
      if (isReduced) {
        stopLoop();
        renderAtAngle(INITIAL_ANGLE, 0);
      } else {
        startLoop();
      }
    };

    stage.dataset.motionMode = isReduced ? 'static' : 'animated';
    mediaQuery.addEventListener?.('change', handleMotionPref);
    startLoop();

    return () => {
      stopLoop();
      observer?.disconnect();
      mediaQuery.removeEventListener?.('change', handleMotionPref);
    };
  }, []);

  return (
    <div
      ref={stageRef}
      className={`ns-eclipse-stage ${className}`.trim()}
      aria-hidden="true"
    >
      <svg
        className="ns-eclipse-svg"
        viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {/* Interior seamless blend into #F1F4F8 with ultra-subtle surface depth */}
          <radialGradient id={`eclipse-disc-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F1F4F8" stopOpacity="1" />
            <stop offset="78%" stopColor="#EEF3F9" stopOpacity="1" />
            <stop offset="94%" stopColor="#E4ECF6" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#D6E2F0" stopOpacity="0.92" />
          </radialGradient>

          {/* Clipped inner crescent illumination following the orbital apex */}
          <clipPath id={`eclipse-clip-${uid}`}>
            <circle cx={CX} cy={CY} r={RING_RADIUS - 0.8} />
          </clipPath>

          <radialGradient id={`eclipse-crescent-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
            <stop offset="32%" stopColor="#DCEBFF" stopOpacity="0.46" />
            <stop offset="68%" stopColor="#6486B5" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#6486B5" stopOpacity="0" />
          </radialGradient>

          {/* Ambient atmospheric scatter hugging the leading edge */}
          <radialGradient id={`eclipse-bloom-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="28%" stopColor="#CBE0FC" stopOpacity="0.54" />
            <stop offset="62%" stopColor="#6486B5" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#6486B5" stopOpacity="0" />
          </radialGradient>

          {/* Clean optical lens flare core without harsh bullseye borders */}
          <radialGradient id={`eclipse-core-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
            <stop offset="22%" stopColor="#F8FBFF" stopOpacity="0.96" />
            <stop offset="48%" stopColor="#9EBCE9" stopOpacity="0.58" />
            <stop offset="76%" stopColor="#4F73A6" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#152849" stopOpacity="0" />
          </radialGradient>

          {/* Razor-thin tangential optical lens flare */}
          <linearGradient id={`eclipse-streak-${uid}`} x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#6486B5" stopOpacity="0" />
            <stop offset="22%" stopColor="#6486B5" stopOpacity="0.34" />
            <stop offset="40%" stopColor="#B8D2F5" stopOpacity="0.78" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
            <stop offset="60%" stopColor="#B8D2F5" stopOpacity="0.78" />
            <stop offset="78%" stopColor="#6486B5" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#6486B5" stopOpacity="0" />
          </linearGradient>

          {/* User-space curved rim wake gradients (tapered illumination around circumference) */}
          <linearGradient id={`eclipse-trail-outer-${uid}`} ref={trailGradOuterRef} gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4A6FA5" stopOpacity="0.56" />
            <stop offset="45%" stopColor="#7C9EC8" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#CBD7E7" stopOpacity="0" />
          </linearGradient>

          <linearGradient id={`eclipse-trail-mid-${uid}`} ref={trailGradMidRef} gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B5E92" stopOpacity="0.78" />
            <stop offset="38%" stopColor="#6486B5" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#9EBCE9" stopOpacity="0" />
          </linearGradient>

          <linearGradient id={`eclipse-trail-lead-${uid}`} ref={trailGradLeadRef} gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
            <stop offset="30%" stopColor="#E1EEFF" stopOpacity="0.92" />
            <stop offset="68%" stopColor="#7DA2D1" stopOpacity="0.44" />
            <stop offset="100%" stopColor="#6486B5" stopOpacity="0" />
          </linearGradient>

          <filter
            id={`eclipse-soft-blur-${uid}`}
            filterUnits="userSpaceOnUse"
            x="0"
            y="0"
            width={VIEWBOX_SIZE}
            height={VIEWBOX_SIZE}
          >
            <feGaussianBlur stdDeviation="5.5" />
          </filter>
        </defs>

        {/* Subtle outer orbital horizon ring echoing the wireframe earth hairline */}
        <circle
          cx={CX}
          cy={CY}
          r={OUTER_RING_RADIUS}
          stroke="#D7E0EC"
          strokeWidth="0.9"
          strokeDasharray="2 7"
          opacity="0.72"
        />

        {/* Stationary geometric eclipse disc & thin refined outline */}
        <circle
          cx={CX}
          cy={CY}
          r={RING_RADIUS}
          fill={`url(#eclipse-disc-${uid})`}
          stroke="#B4C5DC"
          strokeWidth="1.15"
        />

        {/* Directional inner crescent light wash clipped cleanly inside the eclipse disc */}
        <g clipPath={`url(#eclipse-clip-${uid})`}>
          <circle
            ref={crescentBloomRef}
            r="108"
            fill={`url(#eclipse-crescent-${uid})`}
          />
        </g>

        {/* Trailing eclipse illumination along the circumference */}
        <path
          ref={trailOuterRef}
          stroke={`url(#eclipse-trail-outer-${uid})`}
          strokeWidth="6.5"
          strokeLinecap="round"
          filter={`url(#eclipse-soft-blur-${uid})`}
        />
        <path
          ref={trailMidRef}
          stroke={`url(#eclipse-trail-mid-${uid})`}
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          ref={trailLeadRef}
          stroke={`url(#eclipse-trail-lead-${uid})`}
          strokeWidth="2.0"
          strokeLinecap="round"
        />

        {/* Synchronized atmospheric scatter on circumference */}
        <circle
          ref={ambientBloomRef}
          r="34"
          fill={`url(#eclipse-bloom-${uid})`}
        />

        {/* Concentrated illuminated point + thin optical blue-white lens flare */}
        <g ref={flareGroupRef}>
          <rect
            x="-46"
            y="-2.4"
            width="92"
            height="4.8"
            rx="2.4"
            fill={`url(#eclipse-streak-${uid})`}
            opacity="0.34"
          />
          <rect
            x="-38"
            y="-0.8"
            width="76"
            height="1.6"
            rx="0.8"
            fill={`url(#eclipse-streak-${uid})`}
          />
          <circle r="13" fill={`url(#eclipse-core-${uid})`} />
          <circle r="2.2" fill="#FFFFFF" opacity="0.96" />
        </g>
      </svg>
    </div>
  );
}
