import React, { useEffect, useRef } from 'react';

const MAX_DPR = 2;

function getGridConfig(width) {
  if (width >= 1120) return { cols: 84, rows: 13, baseRadius: 1.55 };
  if (width >= 768) return { cols: 60, rows: 10, baseRadius: 1.4 };
  return { cols: 40, rows: 8, baseRadius: 1.25 };
}

/**
 * Monochrome 3D perspective dot-wave ribbons rendered along upper/lower and outer
 * hero regions, keeping the central headline and CTA corridor clear.
 */
export default function ParticleWaveBackground({ className = '', pointerSourceRef = null }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let isReduced = mediaQuery.matches;
    let inView = true;
    let tabVisible = document.visibilityState !== 'hidden';
    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let time = 0;
    let lastNow = performance.now();

    const targetPointer = { x: 0, y: 0 };
    const pointer = { x: 0, y: 0 };

    const updateCanvasSize = () => {
      const parent = canvas.parentElement || canvas;
      const rect = parent.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawRibbon = (t, isTop, grid, pointerX, pointerY) => {
      const { cols, rows, baseRadius } = grid;
      const isCompact = width < 768;

      for (let r = 0; r < rows; r += 1) {
        const v = r / Math.max(1, rows - 1); // 0 = far, 1 = near
        const perspective = 0.62 + v * 0.56;
        const depthFactor = 0.35 + v * 0.65;

        for (let c = 0; c < cols; c += 1) {
          const u = c / Math.max(1, cols - 1); // 0..1 across width

          // Gentle horizontal edge taper so particles fade softly at viewport edges
          const edgeFade = Math.sin(u * Math.PI);
          if (edgeFade <= 0.02) continue;

          // Keep central headline & CTA zone quiet, favoring outer flanks and top/bottom crests
          const distFromCenterX = Math.abs(u - 0.5) * 2; // 0 at center -> 1 at sides
          const wingBias = isCompact
            ? 0.28 + 0.72 * Math.pow(distFromCenterX, 1.05)
            : 0.08 + 0.92 * Math.pow(distFromCenterX, 1.45);

          // Traveling harmonic surface wave
          const dir = isTop ? 1 : -1;
          const phase = u * (isTop ? 6.8 : 7.4) - t * 0.85 * dir + v * 2.25;
          const wave1 = Math.sin(phase) * (isCompact ? 13 : 21);
          const wave2 = Math.cos(u * 11.4 + t * 0.52 * dir - v * 3.1) * (isCompact ? 6.5 : 10.5);
          const wave3 = Math.sin((u + v) * 4.2 + t * 0.35) * 5;
          const elevation = (wave1 + wave2 + wave3) * perspective;

          // Vertical baseline curves gently deeper into the corners and recesses toward center
          const cornerSweep = Math.pow(distFromCenterX, 1.35) * (isCompact ? 18 : 38);
          const depthOffset = (v - 0.45) * (isCompact ? 42 : 76) * perspective;

          const baseY = isTop
            ? height * (isCompact ? 0.14 : 0.17) + depthOffset + cornerSweep * 0.45
            : height * (isCompact ? 0.87 : 0.85) - depthOffset - cornerSweep * 0.55;

          const spreadX = (u - 0.5) * (width * (0.94 + v * 0.16));
          const x = width * 0.5 + spreadX + pointerX * (8 * (v - 0.2));
          const y = baseY + elevation + pointerY * (6 * (isTop ? 1 : -1) * v);

          if (x < -8 || x > width + 8 || y < -8 || y > height + 8) continue;

          // Extra protection for the centered copy box (headline + lead + CTA buttons)
          const normX = (x - width * 0.5) / (width * (isCompact ? 0.42 : 0.32));
          const normY = (y - height * 0.53) / (height * 0.30);
          const centerDist = Math.hypot(normX, normY);
          const centerClearMask = Math.max(0, Math.min(1, (centerDist - 0.72) / 0.65));

          const crestBoost = 0.65 + 0.35 * ((wave1 / 21 + 1) * 0.5);
          const alpha = Math.min(
            0.46,
            0.42 * depthFactor * edgeFade * wingBias * crestBoost * centerClearMask
          );
          if (alpha < 0.015) continue;

          // Strictly monochrome charcoal-graphite shades (dark ink near crests, mid gray in depth)
          const tone = Math.round(24 + (1 - depthFactor) * 78);
          const radius = Math.max(0.75, baseRadius * (0.56 + v * 0.68));

          ctx.fillStyle = `rgba(${tone}, ${tone + 3}, ${tone + 7}, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const drawFrame = (t) => {
      if (!width || !height) return;
      ctx.clearRect(0, 0, width, height);
      const grid = getGridConfig(width);
      drawRibbon(t, true, grid, pointer.x, pointer.y);
      drawRibbon(t, false, grid, pointer.x, pointer.y);
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now) => {
      if (!inView || !tabVisible || isReduced) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      time = (time + dt) % (Math.PI * 200);

      const damp = 1 - Math.exp(-dt * 4.5);
      pointer.x += (targetPointer.x - pointer.x) * damp;
      pointer.y += (targetPointer.y - pointer.y) * damp;

      drawFrame(time);
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!isReduced && inView && tabVisible && !rafId) {
        lastNow = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    updateCanvasSize();
    drawFrame(time);
    canvas.dataset.motionMode = isReduced ? 'static' : 'animated';

    let resizeObserver;
    const targetParent = canvas.parentElement;
    if ('ResizeObserver' in window && targetParent) {
      resizeObserver = new ResizeObserver(() => {
        updateCanvasSize();
        drawFrame(time);
      });
      resizeObserver.observe(targetParent);
    } else {
      window.addEventListener('resize', updateCanvasSize, { passive: true });
    }

    let intersectionObserver;
    if ('IntersectionObserver' in window) {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          inView = Boolean(entries[0]?.isIntersecting);
          if (inView) startLoop();
          else stopLoop();
        },
        { threshold: 0.02 }
      );
      intersectionObserver.observe(canvas);
    }

    const pointerTarget = pointerSourceRef?.current || canvas.parentElement;
    const onPointerMove = (e) => {
      if (e.pointerType === 'touch' || !pointerTarget) return;
      const rect = pointerTarget.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetPointer.x = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2));
      targetPointer.y = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2));
    };
    const onPointerLeave = () => {
      targetPointer.x = 0;
      targetPointer.y = 0;
    };
    pointerTarget?.addEventListener('pointermove', onPointerMove, { passive: true });
    pointerTarget?.addEventListener('pointerleave', onPointerLeave, { passive: true });

    const onVisibilityChange = () => {
      tabVisible = document.visibilityState !== 'hidden';
      if (tabVisible) startLoop();
      else stopLoop();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const onMotionChange = (e) => {
      isReduced = e.matches;
      canvas.dataset.motionMode = isReduced ? 'static' : 'animated';
      if (isReduced) {
        stopLoop();
        pointer.x = 0;
        pointer.y = 0;
        drawFrame(0);
      } else {
        startLoop();
      }
    };
    mediaQuery.addEventListener?.('change', onMotionChange);

    startLoop();

    return () => {
      stopLoop();
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener('resize', updateCanvasSize);
      pointerTarget?.removeEventListener('pointermove', onPointerMove);
      pointerTarget?.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      mediaQuery.removeEventListener?.('change', onMotionChange);
    };
  }, [pointerSourceRef]);

  return (
    <canvas
      ref={canvasRef}
      className={`ns-hero-particles ${className}`.trim()}
      aria-hidden="true"
    />
  );
}
