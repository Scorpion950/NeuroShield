import React, { useState, useEffect, useCallback } from 'react';
import {
  SeverityTimelineChart,
  AttackTypeChart,
  SeverityPieChart,
  AppDistributionChart,
} from '../components/charts/Charts';
import { insightsApi, applicationsApi } from '../api/client';
import ErrorBanner from '../components/common/ErrorBanner';
import { BarChart3, Clock, Download, RotateCcw, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';

const TIME_RANGES = [
  { label: '1 Hour', value: 1 },
  { label: '6 Hours', value: 6 },
  { label: '24 Hours', value: 24 },
  { label: '7 Days', value: 168 },
];

const SEVERITIES = ['critical', 'high', 'medium', 'low'];
const ATTACK_TYPES = [
  'Brute Force Attack',
  'SQL Injection',
  'API Abuse',
  'Unauthorized Admin Access',
  'Privilege Escalation',
  'Suspicious Login',
  'Excessive Requests',
  'Abnormal User Behavior',
  'Cross-Site Scripting (XSS)',
];

function escapeCsvCell(value) {
  const s = String(value ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function ThreatAnalytics() {
  const [trends, setTrends] = useState(null);
  const [apps, setApps] = useState([]);
  const [timeRange, setTimeRange] = useState(24);
  const [appFilter, setAppFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [attackFilter, setAttackFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    applicationsApi
      .getAll()
      .then((res) => setApps(res.applications || []))
      .catch(() => {});
  }, []);

  const fetchTrends = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { hours: timeRange };
      if (appFilter) params.app = appFilter;
      if (severityFilter) params.severity = severityFilter;
      if (attackFilter) params.attack_type = attackFilter;

      const res = await insightsApi.getTrends(params);
      setTrends(res);
    } catch (err) {
      setError(err.message || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, [timeRange, appFilter, severityFilter, attackFilter]);

  useEffect(() => {
    fetchTrends();
  }, [fetchTrends]);

  const hasCustomFilters = timeRange !== 24 || appFilter || severityFilter || attackFilter;

  const resetFilters = () => {
    setTimeRange(24);
    setAppFilter('');
    setSeverityFilter('');
    setAttackFilter('');
  };

  const handleExportCsv = () => {
    if (!trends?.hourlyTrends?.length && !trends?.attackDistribution?.length) {
      toast.error('No analytics data available to export.');
      return;
    }

    const rows = [
      ['Section', 'Label', 'Total', 'Critical', 'High', 'Medium', 'Low'],
      ...(trends.hourlyTrends || []).map((t) => [
        'Hourly Timeline',
        t.hour,
        t.total,
        t.critical,
        t.high,
        t.medium,
        t.low,
      ]),
      ...(trends.attackDistribution || []).map((a) => ['Attack Category', a.attack_type, a.count, '', '', '', '']),
      ...(trends.severityDistribution || []).map((s) => ['Severity', s.severity, s.count, '', '', '', '']),
      ...(trends.appDistribution || []).map((app) => ['Application', app.source_app || 'Unknown', app.count, '', '', '', '']),
    ];

    const csv = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `neuroshield-analytics-${timeRange}h.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success('Analytics exported as CSV');
  };

  const totalAlertsInWindow = (trends?.severityDistribution || []).reduce(
    (sum, item) => sum + Number(item.count || 0),
    0
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="console-kicker">DETECTION / ANALYTICS</div>
          <h1>Threat Analytics</h1>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
            {loading ? 'Loading metrics…' : `${totalAlertsInWindow} alert(s) matching current window and filters`}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={fetchTrends} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCsv} disabled={loading}>
            <Download size={14} />
            Export CSV
          </button>
          {hasCustomFilters && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
              <RotateCcw size={14} />
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="filters-bar" style={{ marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          {TIME_RANGES.map((r) => (
            <button
              type="button"
              key={r.value}
              className={`filter-chip ${timeRange === r.value ? 'active' : ''}`}
              onClick={() => setTimeRange(r.value)}
            >
              <Clock size={12} />
              {r.label}
            </button>
          ))}
        </div>

        <select
          className="input"
          aria-label="Filter by application"
          style={{ width: 'auto', minHeight: 38, padding: '0.35rem 0.75rem' }}
          value={appFilter}
          onChange={(e) => setAppFilter(e.target.value)}
        >
          <option value="">All Applications</option>
          {apps.map((a) => (
            <option key={a.id} value={a.name}>
              {a.name}
            </option>
          ))}
        </select>

        <select
          className="input"
          aria-label="Filter by severity"
          style={{ width: 'auto', minHeight: 38, padding: '0.35rem 0.75rem' }}
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
        >
          <option value="">All Severities</option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>

        <select
          className="input"
          aria-label="Filter by attack category"
          style={{ width: 'auto', minHeight: 38, padding: '0.35rem 0.75rem' }}
          value={attackFilter}
          onChange={(e) => setAttackFilter(e.target.value)}
        >
          <option value="">All Attack Categories</option>
          {ATTACK_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div style={{ marginBottom: '1.25rem' }}>
          <ErrorBanner title="Analytics unavailable" message={error} onRetry={fetchTrends} />
        </div>
      )}

      {loading ? (
        <div className="responsive-two">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton" style={{ height: 280, borderRadius: 'var(--radius-lg)' }} />
          ))}
        </div>
      ) : (
        <>
          <div className="card" style={{ marginBottom: '1rem' }}>
            <div className="card-header">
              <span className="card-title">
                <BarChart3 size={16} /> Threat Activity Timeline
              </span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Last {timeRange === 168 ? '7 days' : `${timeRange}h`}
              </span>
            </div>
            <SeverityTimelineChart data={trends?.hourlyTrends} />
          </div>

          <div className="charts-grid" style={{ marginBottom: '1rem' }}>
            <div className="card">
              <div className="card-header">
                <span className="card-title">Attack Type Breakdown</span>
              </div>
              <AttackTypeChart data={trends?.attackDistribution} />
            </div>
            <div className="card">
              <div className="card-header">
                <span className="card-title">Severity Distribution</span>
              </div>
              <SeverityPieChart data={trends?.severityDistribution} />
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <span className="card-title">Alerts by Application</span>
            </div>
            <AppDistributionChart data={trends?.appDistribution} />
          </div>
        </>
      )}
    </div>
  );
}
