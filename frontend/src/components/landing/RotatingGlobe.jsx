import React, { useEffect, useId, useRef } from 'react';

const MERIDIAN_COUNT = 12;
const LATITUDE_ANGLES = [-60, -40, -20, 0, 20, 40, 60].map((deg) => (deg * Math.PI) / 180);
const NODE_COORDS = [
  { lat: 0.42, lon: 0.4 },
  { lat: -0.28, lon: 1.1 },
  { lat: 0.65, lon: 2.0 },
  { lat: -0.52, lon: 2.7 },
  { lat: 0.18, lon: 3.6 },
  { lat: 0.54, lon: 4.5 },
  { lat: -0.35, lon: 5.2 },
  { lat: 0.08, lon: 5.9 },
];

const CX = 320;
const CY = 320;
const RADIUS = 248;
const AXIAL_TILT = -0.32;
const BASE_PITCH = 0.24;

function projectPoint(lat, lon, yaw, pitch) {
  const cosLat = Math.cos(lat);
  const sinLat = Math.sin(lat);
  const x0 = cosLat * Math.sin(lon + yaw);
  const y0 = sinLat;
  const z0 = cosLat * Math.cos(lon + yaw);

  // Apply fixed axial obliquity around Z
  const cosTilt = Math.cos(AXIAL_TILT);
  const sinTilt = Math.sin(AXIAL_TILT);
  const x1 = x0 * cosTilt - y0 * sinTilt;
  const y1 = x0 * sinTilt + y0 * cosTilt;
  const z1 = z0;

  // Apply elevation/pointer pitch around X
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  const y2 = y1 * cosPitch - z1 * sinPitch;
  const z2 = y1 * sinPitch + z1 * cosPitch;

  // Subtle 3D perspective projection
  const perspective = 1 / (1 - z2 * 0.14);
  const px = CX + x1 * RADIUS * perspective;
  const py = CY - y2 * RADIUS * perspective;

  return { x: px, y: py, z: z2 };
}

function buildHemispherePaths(samples) {
  let front = '';
  let back = '';
  let prevFront = false;
  let prevBack = false;

  for (let i = 0; i < samples.length; i += 1) {
    const pt = samples[i];
    const coord = `${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    if (pt.z >= -0.02) {
      front += prevFront ? ` L${coord}` : ` M${coord}`;
      prevFront = true;
    } else {
      prevFront = false;
    }

    if (pt.z <= 0.02) {
      back += prevBack ? ` L${coord}` : ` M${coord}`;
      prevBack = true;
    } else {
      prevBack = false;
    }
  }

  return { front: front.trim(), back: back.trim() };
}

export default function RotatingGlobe({ className = '', pointerSourceRef = null }) {
  const uid = useId().replace(/:/g, '');
  const containerRef = useRef(null);
  const frontMeridianRefs = useRef([]);
  const backMeridianRefs = useRef([]);
  const frontParallelRefs = useRef([]);
  const backParallelRefs = useRef([]);
  const nodeRefs = useRef([]);
  const orbitGroupRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = mediaQuery.matches;
    const targetPointer = { yaw: 0, pitch: 0 };
    const currentPointer = { yaw: 0, pitch: 0 };
    let yawAngle = 0.45;
    let inView = true;
    let rafId = 0;
    let lastTime = performance.now();

    const renderFrame = (yaw, pitch) => {
      for (let m = 0; m < MERIDIAN_COUNT; m += 1) {
        const lon = (m * Math.PI * 2) / MERIDIAN_COUNT;
        const pts = [];
        for (let s = 0; s <= 32; s += 1) {
          const lat = -Math.PI / 2 + (s * Math.PI) / 32;
          pts.push(projectPoint(lat, lon, yaw, pitch));
        }
        const { front, back } = buildHemispherePaths(pts);
        if (frontMeridianRefs.current[m]) frontMeridianRefs.current[m].setAttribute('d', front);
        if (backMeridianRefs.current[m]) backMeridianRefs.current[m].setAttribute('d', back);
      }

      for (let p = 0; p < LATITUDE_ANGLES.length; p += 1) {
        const lat = LATITUDE_ANGLES[p];
        const pts = [];
        for (let s = 0; s <= 48; s += 1) {
          const lon = (s * Math.PI * 2) / 48;
          pts.push(projectPoint(lat, lon, yaw, pitch));
        }
        const { front, back } = buildHemispherePaths(pts);
        if (frontParallelRefs.current[p]) frontParallelRefs.current[p].setAttribute('d', front);
        if (backParallelRefs.current[p]) backParallelRefs.current[p].setAttribute('d', back);
      }

      for (let n = 0; n < NODE_COORDS.length; n += 1) {
        const nodeEl = nodeRefs.current[n];
        if (!nodeEl) continue;
        const pt = projectPoint(NODE_COORDS[n].lat, NODE_COORDS[n].lon, yaw, pitch);
        nodeEl.setAttribute('cx', pt.x.toFixed(1));
        nodeEl.setAttribute('cy', pt.y.toFixed(1));
        const vis = pt.z > 0.05 ? Math.min(0.95, 0.25 + pt.z * 0.8) : 0;
        nodeEl.setAttribute('opacity', vis.toFixed(2));
      }

      if (orbitGroupRef.current) {
        const tiltDeg = ((pitch - BASE_PITCH) * 18).toFixed(2);
        const shiftDeg = (currentPointer.yaw * 14).toFixed(2);
        orbitGroupRef.current.setAttribute(
          'transform',
          `rotate(${(-24 + Number(shiftDeg) * 0.35).toFixed(2)} ${CX} ${CY}) skewY(${(Number(tiltDeg) * 0.2).toFixed(2)})`
        );
      }
    };

    renderFrame(yawAngle, BASE_PITCH);
    container.dataset.motionMode = reducedMotion ? 'static' : 'animated';

    const pointerTarget = pointerSourceRef?.current || container;
    const handlePointerMove = (e) => {
      if (reducedMotion || e.pointerType === 'touch') return;
      const rect = pointerTarget.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2));
      targetPointer.yaw = nx * 0.16;
      targetPointer.pitch = ny * 0.13;
    };

    const handlePointerLeave = () => {
      targetPointer.yaw = 0;
      targetPointer.pitch = 0;
    };

    pointerTarget.addEventListener('pointermove', handlePointerMove, { passive: true });
    pointerTarget.addEventListener('pointerleave', handlePointerLeave, { passive: true });

    let observer;
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          inView = Boolean(entry?.isIntersecting);
          if (inView && !reducedMotion && !rafId) {
            lastTime = performance.now();
            rafId = requestAnimationFrame(tick);
          }
        },
        { threshold: 0.05 }
      );
      observer.observe(container);
    }

    const tick = (now) => {
      if (!inView || reducedMotion) {
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // Continuous rotation: ~44s per revolution
      yawAngle = (yawAngle + dt * 0.142) % (Math.PI * 2);

      // Smooth exponential damping for pointer responsiveness
      const damp = 1 - Math.exp(-dt * 5.2);
      currentPointer.yaw += (targetPointer.yaw - currentPointer.yaw) * damp;
      currentPointer.pitch += (targetPointer.pitch - currentPointer.pitch) * damp;

      renderFrame(yawAngle + currentPointer.yaw, BASE_PITCH + currentPointer.pitch);
      rafId = requestAnimationFrame(tick);
    };

    const onMotionChange = (e) => {
      reducedMotion = e.matches;
      container.dataset.motionMode = reducedMotion ? 'static' : 'animated';
      if (reducedMotion) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        renderFrame(0.45, BASE_PITCH);
      } else if (inView && !rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    mediaQuery.addEventListener?.('change', onMotionChange);

    if (!reducedMotion) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      mediaQuery.removeEventListener?.('change', onMotionChange);
      pointerTarget.removeEventListener('pointermove', handlePointerMove);
      pointerTarget.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [pointerSourceRef]);

  return (
    <div ref={containerRef} className={`ns-globe-stage ${className}`.trim()} aria-hidden="true">
      <svg className="ns-globe-svg" viewBox="0 0 640 640" fill="none">
        <defs>
          <radialGradient id={`globe-fill-${uid}`} cx="42%" cy="28%" r="68%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
            <stop offset="68%" stopColor="#EFF4FA" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#DCE6F3" stopOpacity="0.24" />
          </radialGradient>
        </defs>

        {/* Restrained outer axial guide ring */}
        <circle
          cx={CX}
          cy={CY}
          r={294}
          stroke="#CBD7E7"
          strokeWidth="1"
          strokeDasharray="2 8"
          opacity="0.72"
        />

        {/* Subtle tilted orbital meridian ring (empty center) */}
        <g ref={orbitGroupRef} transform={`rotate(-24 ${CX} ${CY})`}>
          <ellipse
            cx={CX}
            cy={CY}
            rx={292}
            ry={102}
            stroke="#94AAC8"
            strokeWidth="1.05"
            strokeDasharray="3 7"
            opacity="0.62"
          />
        </g>

        {/* Sphere base surface */}
        <circle
          cx={CX}
          cy={CY}
          r={RADIUS}
          fill={`url(#globe-fill-${uid})`}
          stroke="#B5C5DA"
          strokeWidth="1.2"
          opacity="0.82"
        />

        {/* Back hemisphere wireframe (subtle pale slate for 3D depth separation) */}
        <g stroke="#CDD9E8" strokeWidth="0.85" strokeLinecap="round" opacity="0.68">
          {Array.from({ length: MERIDIAN_COUNT }).map((_, i) => (
            <path key={`bm-${i}`} ref={(el) => { backMeridianRefs.current[i] = el; }} />
          ))}
          {LATITUDE_ANGLES.map((_, i) => (
            <path key={`bp-${i}`} ref={(el) => { backParallelRefs.current[i] = el; }} />
          ))}
        </g>

        {/* Front hemisphere wireframe (crisp restrained slate-blue lines keeping hero copy legible) */}
        <g stroke="#5F80AE" strokeWidth="1.15" strokeLinecap="round" opacity="0.62">
          {Array.from({ length: MERIDIAN_COUNT }).map((_, i) => (
            <path key={`fm-${i}`} ref={(el) => { frontMeridianRefs.current[i] = el; }} />
          ))}
          {LATITUDE_ANGLES.map((_, i) => (
            <path
              key={`fp-${i}`}
              stroke={i === 3 ? '#2B466E' : '#6486B5'}
              strokeWidth={i === 3 ? '1.3' : '1.1'}
              opacity={i === 3 ? '0.52' : '0.62'}
              ref={(el) => { frontParallelRefs.current[i] = el; }}
            />
          ))}
        </g>

        {/* Sparse telemetry coordinate nodes on surface (strictly away from center icon clutter) */}
        <g>
          {NODE_COORDS.map((_, i) => (
            <circle
              key={`node-${i}`}
              ref={(el) => { nodeRefs.current[i] = el; }}
              r="3"
              fill="#152849"
              stroke="#FFFFFF"
              strokeWidth="1.2"
              opacity="0"
            />
          ))}
        </g>

        {/* Outer sphere crisp perimeter */}
        <circle cx={CX} cy={CY} r={RADIUS} stroke="#6486B5" strokeWidth="1.1" opacity="0.55" />
      </svg>
    </div>
  );
}
