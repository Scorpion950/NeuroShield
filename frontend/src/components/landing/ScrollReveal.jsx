import React, { useEffect, useRef, useState } from 'react';

export default function ScrollReveal({
  as: Tag = 'div',
  children,
  className = '',
  delay = 0,
  threshold = 0.12,
  ...rest
}) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    const node = ref.current;
    if (!node || visible) return;
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold, rootMargin: '0px 0px -36px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visible, threshold]);

  const style = delay ? { transitionDelay: `${delay}ms`, ...rest.style } : rest.style;

  return (
    <Tag
      ref={ref}
      className={`ns-reveal ${visible ? 'is-visible' : ''} ${className}`.trim()}
      {...rest}
      style={style}
    >
      {children}
    </Tag>
  );
}
