import React from 'react';

const STATUS_META = {
  connected: { label: 'Live feed connected', shortLabel: 'Live', tone: 'connected', pulse: true },
  connecting: { label: 'Connecting…', shortLabel: 'Connecting', tone: 'reconnecting', pulse: true },
  reconnecting: { label: 'Reconnecting…', shortLabel: 'Reconnecting', tone: 'reconnecting', pulse: true },
  disconnected: { label: 'Disconnected', shortLabel: 'Offline', tone: 'offline', pulse: false },
  failed: { label: 'Feed failed', shortLabel: 'Failed', tone: 'failed', pulse: false },
};

/**
 * Reusable live-feed connection indicator with mathematically centered ring pulse.
 */
export default function LiveFeedStatus({
  state = 'disconnected',
  onReconnect = null,
  indicatorOnly = false,
  compactOnMobile = false,
  className = '',
}) {
  const meta = STATUS_META[state] || STATUS_META.disconnected;
  const canRetry = Boolean(onReconnect) && (state === 'disconnected' || state === 'failed');

  return (
    <div
      className={`ns-live-status ${meta.tone} ${compactOnMobile ? 'compact-mobile' : ''} ${className}`.trim()}
      role="status"
      aria-live="polite"
      aria-label={meta.label}
      title={meta.label}
    >
      <span className={`ns-live-dot-box ${meta.pulse ? 'is-pulsing' : ''}`} aria-hidden="true">
        {meta.pulse && <span className="ns-live-ring" />}
        <span className="ns-live-core" />
      </span>

      {!indicatorOnly && <span className="ns-live-label">{meta.label}</span>}

      {canRetry && !indicatorOnly && (
        <button
          type="button"
          className="ns-live-retry"
          onClick={onReconnect}
        >
          Retry
        </button>
      )}
    </div>
  );
}
