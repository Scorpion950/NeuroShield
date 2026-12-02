import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

export default function StatCard({ title, value, icon: Icon, color = 'blue', change, suffix = '', loading }) {
  const colorMap = {
    critical: { bg: 'var(--critical-dim)', color: 'var(--critical)' },
    blue: { bg: 'var(--accent-blue-dim)', color: 'var(--accent-blue)' },
    green: { bg: 'var(--low-dim)', color: 'var(--accent-green)' },
    purple: { bg: 'rgba(182, 177, 239, 0.14)', color: '#b6b1ef' },
    orange: { bg: 'var(--high-dim)', color: 'var(--high)' },
  };
  const c = colorMap[color] || colorMap.blue;

  return (
    <div className={`card stat-card ${color}`}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '1rem', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          {loading ? (
            <div className="skeleton" style={{ width: 80, height: 36, marginBottom: 8 }} />
          ) : (
            <div className="stat-value">
              {value}
              {suffix}
            </div>
          )}
          <div className="stat-label">{title}</div>
        </div>
        <div className="stat-icon" style={{ background: c.bg, flexShrink: 0 }}>
          {Icon && <Icon size={21} color={c.color} aria-hidden="true" />}
        </div>
      </div>
      {change !== undefined && (
        <div
          className={`stat-change ${change > 0 ? 'up' : change < 0 ? 'down' : 'neutral'}`}
          style={{ display: 'flex', alignItems: 'center', gap: 4 }}
        >
          {change > 0 ? <TrendingUp size={13} /> : change < 0 ? <TrendingDown size={13} /> : <Minus size={13} />}
          <span>{change > 0 ? '+' : ''}{change}% from yesterday</span>
        </div>
      )}
    </div>
  );
}
