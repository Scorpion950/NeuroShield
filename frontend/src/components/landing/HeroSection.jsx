import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import RotatingGlobe from './RotatingGlobe';

export default function HeroSection({ ctaPath, isAuthenticated }) {
  const heroRef = useRef(null);

  return (
    <section ref={heroRef} className="ns-hero">
      <div className="ns-hero-globe-wrap" aria-hidden="true">
        <RotatingGlobe pointerSourceRef={heroRef} />
      </div>

      <div className="ns-inner ns-hero-inner">
        <div className="ns-hero-copy">
          <h1>Detect threats in your applications</h1>
          <p className="ns-lead">
            Monitor application events, detect suspicious activity, and investigate security incidents from a single console.
          </p>
          <div className="ns-actions">
            <Link className="ns-primary" to={ctaPath}>
              {isAuthenticated ? 'Open console' : 'Get started'}
              <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
            <a className="ns-secondary-btn" href="#platform">
              See how it works
              <ArrowDown size={16} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
