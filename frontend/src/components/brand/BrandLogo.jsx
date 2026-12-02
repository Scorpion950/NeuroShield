import React from 'react';

const PALETTES = {
  light: {
    shieldFill: '#F1F4F8',
    shieldStroke: '#152849',
    nStroke: '#152849',
    nodeFill: '#6486B5',
    nodeCore: '#FFFFFF',
    wordmark: '#152849',
    wordmarkAccent: '#466796',
    subtitle: '#59697E',
  },
  dark: {
    shieldFill: '#14233C',
    shieldStroke: '#E4EAF4',
    nStroke: '#F4F7FB',
    nodeFill: '#9EBCE9',
    nodeCore: '#0D1B30',
    wordmark: '#F4F7FB',
    wordmarkAccent: '#9EBCE9',
    subtitle: '#9BAEC7',
  },
};

export function BrandMark({ size = 32, theme = 'light', variant = 'mark', className = '' }) {
  const palette = PALETTES[theme] || PALETTES.light;

  if (variant === 'app-icon') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="9" fill="#0D1B30" />
        <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="8.25" stroke="#2B3A50" strokeWidth="1.5" />
        <path
          d="M20 6.5L31 10.5V19.5C31 26.1 26.2 31.1 20 33.7C13.8 31.1 9 26.1 9 19.5V10.5L20 6.5Z"
          fill="#152849"
          stroke="#E4EAF4"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M15 24.5V15.5L25 24.5V15.5"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="15" cy="15.5" r="1.7" fill="#9EBCE9" />
        <circle cx="20" cy="20" r="1.9" fill="#9EBCE9" />
        <circle cx="25" cy="24.5" r="1.7" fill="#9EBCE9" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M18 3L30.5 7.5V17.5C30.5 24.8 25.1 30.2 18 33C10.9 30.2 5.5 24.8 5.5 17.5V7.5L18 3Z"
        fill={palette.shieldFill}
        stroke={palette.shieldStroke}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M12.5 23.25V12.75L23.5 23.25V12.75"
        stroke={palette.nStroke}
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12.5" cy="12.75" r="1.85" fill={palette.nodeFill} />
      <circle cx="18" cy="18" r="2.1" fill={palette.nodeFill} />
      <circle cx="18" cy="18" r="0.75" fill={palette.nodeCore} />
      <circle cx="23.5" cy="23.25" r="1.85" fill={palette.nodeFill} />
    </svg>
  );
}

export default function BrandLogo({
  variant = 'wordmark',
  theme = 'light',
  size = 32,
  subtitle = '',
  className = '',
  wordmarkSize,
}) {
  const palette = PALETTES[theme] || PALETTES.light;

  if (variant === 'mark' || variant === 'app-icon') {
    return <BrandMark size={size} theme={theme} variant={variant} className={className} />;
  }

  const fontSize = wordmarkSize || Math.round(size * 0.62);

  return (
    <span
      className={`ns-brand-lockup ${className}`.trim()}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: Math.max(8, Math.round(size * 0.3)),
        lineHeight: 1,
        verticalAlign: 'middle',
      }}
    >
      <BrandMark size={size} theme={theme} />
      <span
        style={{
          display: 'inline-flex',
          flexDirection: 'column',
          gap: subtitle ? 3 : 0,
          minWidth: 0,
        }}
      >
        <span
          style={{
            fontSize,
            fontWeight: 700,
            letterSpacing: '-0.035em',
            color: palette.wordmark,
            lineHeight: 1.05,
            whiteSpace: 'nowrap',
          }}
        >
          Neuro<span style={{ color: palette.wordmarkAccent }}>Shield</span>
        </span>
        {subtitle ? (
          <span
            style={{
              fontSize: '0.58rem',
              fontWeight: 700,
              letterSpacing: '0.16em',
              color: palette.subtitle,
              textTransform: 'uppercase',
              whiteSpace: 'nowrap',
            }}
          >
            {subtitle}
          </span>
        ) : null}
      </span>
    </span>
  );
}
