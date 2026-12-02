import React from 'react';
import { CircleX, RefreshCw } from 'lucide-react';

export default function ErrorBanner({ title = 'Unable to load data', message, onRetry }) {
  return (
    <div className="card key-error" role="alert" style={{ borderColor: 'var(--critical-border)' }}>
      <CircleX size={20} style={{ color: 'var(--critical)', flexShrink: 0 }} aria-hidden="true" />
      <div style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: 'block', color: 'var(--text-bright)', fontSize: '0.92rem' }}>{title}</strong>
        <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 2 }}>
          {message || 'Check your server connection and try again.'}
        </p>
      </div>
      {onRetry && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          <RefreshCw size={14} aria-hidden="true" />
          Retry
        </button>
      )}
    </div>
  );
}
