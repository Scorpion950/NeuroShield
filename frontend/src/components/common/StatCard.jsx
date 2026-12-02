import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

export default function StatCard({ title, value, icon: Icon, color = 'blue', change, suffix = '', loading }) {
  const colorMap = {
    critical: 'var(--critical)',
    blue: 'var(--accent-blue)',
    green: 'var(--accent-green)',
    purple: 'var(--accent-purple)',
    orange: 'var(--high)',
  };
  const iconColor = colorMap[color] || 'var(--text-secondary)';

  return (
    <div className="card stat-card">
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '0.85rem', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          {loading ? (
            <div className="skeleton" style={{ width: 72, height: 34, marginBottom: 8 }} />
          ) : (
            <div className="stat-value">
              {value}
              {suffix}
            </div>
          )}
          <div className="stat-label">{title}</div>
        </div>
        <div className="stat-icon" style={{ flexShrink: 0 }}>
          {Icon && <Icon size={18} color={iconColor} aria-hidden="true" />}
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
