import React from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { format } from 'date-fns';
import { BarChart3, PieChart as PieChartIcon, LayoutGrid } from 'lucide-react';

const SEVERITY_COLORS = {
  critical: '#e56b6f',
  high: '#e6955c',
  medium: '#d9b05b',
  low: '#4db884',
};

const CHART_COLORS = ['#6c8ebf', '#4db884', '#d9b05b', '#e6955c', '#9f98db', '#88a4cc', '#e56b6f'];

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: '#14161a',
        border: '1px solid #363c46',
        borderRadius: 7,
        padding: '0.6rem 0.85rem',
        fontSize: '0.79rem',
        boxShadow: '0 10px 28px rgba(0, 0, 0, 0.5)',
      }}
    >
      {label && <div style={{ color: '#a0a6af', marginBottom: 5, fontWeight: 600 }}>{label}</div>}
      {payload.map((p, i) => (
        <div key={i} style={{ color: '#f1f3f5', display: 'flex', gap: '0.5rem', alignItems: 'center', lineHeight: 1.5 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: p.color, display: 'inline-block' }} />
          <span style={{ color: '#a0a6af' }}>{p.name}:</span>
          <strong>{p.value}</strong>
        </div>
      ))}
    </div>
  );
};

export function SeverityTimelineChart({ data }) {
  const formatted =
    data?.map((d) => ({
      ...d,
      time: d.hour ? format(new Date(d.hour), 'MM/dd HH:mm') : d.time,
      total: Number(d.critical || 0) + Number(d.high || 0) + Number(d.medium || 0) + Number(d.low || 0),
    })) || [];

  if (formatted.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '2rem' }}>
        <div className="empty-state-icon">
          <BarChart3 size={34} strokeWidth={1.6} />
        </div>
        <h3>No timeline data</h3>
        <p>Threat activity will appear here as alerts are detected.</p>
      </div>
    );
  }

  const showPointDots = formatted.length <= 2 ? { r: 4, strokeWidth: 1.5 } : false;

  return (
    <div className="chart-container" style={{ minWidth: 0 }}>
      <ResponsiveContainer width="100%" height={240}>
        <AreaChart data={formatted} margin={{ top: 10, right: 10, left: -16, bottom: 4 }}>
          <defs>
            {Object.entries(SEVERITY_COLORS).map(([key, color]) => (
              <linearGradient key={key} id={`grad-${key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={color} stopOpacity={0.26} />
                <stop offset="95%" stopColor={color} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255, 255, 255, 0.045)" />
          <XAxis dataKey="time" interval="preserveStartEnd" tick={{ fill: '#737b87', fontSize: 10.5 }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fill: '#737b87', fontSize: 10.5 }} axisLine={false} tickLine={false} />
          <Tooltip content={<CustomTooltip />} />
          <Legend wrapperStyle={{ fontSize: '11px', color: '#a0a6af', paddingTop: 4 }} />
          <Area type="monotone" dataKey="critical" name="Critical" stackId="1" stroke={SEVERITY_COLORS.critical} fill="url(#grad-critical)" strokeWidth={2} dot={showPointDots} activeDot={{ r: 5, stroke: '#f1f3f5', strokeWidth: 1.5 }} />
          <Area type="monotone" dataKey="high" name="High" stackId="1" stroke={SEVERITY_COLORS.high} fill="url(#grad-high)" strokeWidth={2} dot={showPointDots} activeDot={{ r: 5, stroke: '#f1f3f5', strokeWidth: 1.5 }} />
          <Area type="monotone" dataKey="medium" name="Medium" stackId="1" stroke={SEVERITY_COLORS.medium} fill="url(#grad-medium)" strokeWidth={2} dot={showPointDots} activeDot={{ r: 5, stroke: '#f1f3f5', strokeWidth: 1.5 }} />
          <Area type="monotone" dataKey="low" name="Low" stackId="1" stroke={SEVERITY_COLORS.low} fill="url(#grad-low)" strokeWidth={2} dot={showPointDots} activeDot={{ r: 5, stroke: '#f1f3f5', strokeWidth: 1.5 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AttackTypeChart({ data }) {
  const formatted =
    data?.map((d, i) => ({
      name: (d.attack_type || 'Unknown').replace(' Attack', '').replace('Cross-Site Scripting', 'XSS'),
      count: Number(d.count || 0),
      fill: CHART_COLORS[i % CHART_COLORS.length],
    })) || [];

  if (formatted.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '2rem' }}>
        <div className="empty-state-icon">
          <BarChart3 size={34} strokeWidth={1.6} />
        </div>
        <h3>No attack category data</h3>
        <p>Counts by rule category will appear here.</p>
      </div>
    );
  }

  return (
    <div className="chart-container" style={{ minWidth: 0 }}>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={formatted} margin={{ top: 10, right: 12, left: 0, bottom: 4 }} layout="vertical">
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255, 255, 255, 0.045)" horizontal={false} />
          <XAxis allowDecimals={false} type="number" tick={{ fill: '#737b87', fontSize: 10.5 }} axisLine={false} tickLine={false} />
          <YAxis dataKey="name" type="category" tick={{ fill: '#a0a6af', fontSize: 10.5 }} axisLine={false} tickLine={false} width={96} />
          <Tooltip cursor={{ fill: 'rgba(108, 142, 191, 0.08)' }} content={<CustomTooltip />} />
          <Bar dataKey="count" name="Alerts" radius={[0, 4, 4, 0]}>
            {formatted.map((entry, index) => (
              <Cell key={index} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SeverityPieChart({ data }) {
  const formatted =
    data?.map((d) => ({
      name: d.severity ? d.severity.charAt(0).toUpperCase() + d.severity.slice(1) : 'Unknown',
      value: Number(d.count || 0),
      color: SEVERITY_COLORS[d.severity] || '#9baec7',
    })) || [];

  const total = formatted.reduce((sum, d) => sum + d.value, 0);

  if (formatted.length === 0 || total === 0) {
    return (
      <div className="empty-state" style={{ padding: '2rem' }}>
        <div className="empty-state-icon">
          <PieChartIcon size={34} strokeWidth={1.6} />
        </div>
        <h3>No severity data</h3>
        <p>Severity shares will display once alerts are recorded.</p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap', justifyContent: 'center' }}>
      <div style={{ width: 150, height: 150, flexShrink: 0 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={formatted} cx="50%" cy="50%" innerRadius={42} outerRadius={68} dataKey="value" paddingAngle={3}>
              {formatted.map((entry, index) => (
                <Cell key={index} fill={entry.color} stroke="var(--bg-card)" strokeWidth={2} />
              ))}
            </Pie>
            <Tooltip content={<CustomTooltip />} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div style={{ flex: '1 1 160px', minWidth: 0 }}>
        {formatted.map((d, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.45rem', fontSize: '0.82rem' }}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: d.color, flexShrink: 0 }} />
            <span style={{ color: 'var(--text-secondary)', flex: 1 }}>{d.name}</span>
            <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{d.value}</span>
            <span style={{ color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
              ({total > 0 ? Math.round((d.value / total) * 100) : 0}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AppDistributionChart({ data }) {
  const formatted =
    data?.map((d, i) => ({
      name: d.source_app || 'Unknown',
      count: Number(d.count || 0),
      fill: CHART_COLORS[i % CHART_COLORS.length],
    })) || [];

  if (formatted.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '2rem' }}>
        <div className="empty-state-icon">
          <LayoutGrid size={34} strokeWidth={1.6} />
        </div>
        <h3>No application data</h3>
        <p>Alerts grouped by source application will appear here.</p>
      </div>
    );
  }

  return (
    <div className="chart-container" style={{ minWidth: 0 }}>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={formatted} margin={{ top: 8, right: 10, left: -16, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255, 255, 255, 0.045)" vertical={false} />
          <XAxis dataKey="name" interval="preserveStartEnd" tick={{ fill: '#737b87', fontSize: 10.5 }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fill: '#737b87', fontSize: 10.5 }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: 'rgba(108, 142, 191, 0.08)' }} content={<CustomTooltip />} />
          <Bar dataKey="count" name="Alerts" radius={[4, 4, 0, 0]}>
            {formatted.map((entry, index) => (
              <Cell key={index} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
