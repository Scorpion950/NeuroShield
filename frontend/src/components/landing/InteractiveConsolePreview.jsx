import React, { useMemo, useState } from 'react';
import {
  Ban,
  BarChart3,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  KeyRound,
  LayoutDashboard,
  ScanSearch,
  Search,
  ShieldAlert,
} from 'lucide-react';
import BrandLogo from '../brand/BrandLogo';

const PREVIEW_TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'alerts', label: 'Live alerts', icon: Bell },
  { id: 'analytics', label: 'Threat analytics', icon: BarChart3 },
  { id: 'apikeys', label: 'API keys', icon: KeyRound },
  { id: 'blocked', label: 'Blocked IPs', icon: Ban },
];

const INITIAL_DEMO_ALERTS = [
  {
    id: 'demo-a1',
    severity: 'critical',
    title: 'Privilege Escalation Pattern',
    category: 'Privilege Escalation',
    app: 'Customer Portal API',
    ip: '203.0.113.42',
    endpoint: '/api/admin/roles',
    time: '2m ago',
    status: 'Active',
    summary: 'Role claim mismatch observed across three consecutive POST requests from documentation test peer.',
  },
  {
    id: 'demo-a2',
    severity: 'high',
    title: 'SQL Injection Signature',
    category: 'SQL Injection',
    app: 'Checkout Service',
    ip: '198.51.100.17',
    endpoint: '/api/orders/search',
    time: '9m ago',
    status: 'Investigating',
    summary: 'Encoded boolean predicate detected inside query parameter `sort_filter`.',
  },
  {
    id: 'demo-a3',
    severity: 'high',
    title: 'Repeated Failed Authentication',
    category: 'Brute Force Attack',
    app: 'MiniBank Lab',
    ip: '192.0.2.88',
    endpoint: '/auth/login',
    time: '18m ago',
    status: 'Blocked IP',
    summary: 'Ten failed sign-in attempts recorded within a 4-minute simulated evaluation window.',
  },
  {
    id: 'demo-a4',
    severity: 'medium',
    title: 'Request Rate Threshold Exceeded',
    category: 'Excessive Requests',
    app: 'Public Gateway',
    ip: '203.0.113.105',
    endpoint: '/api/v1/catalog',
    time: '34m ago',
    status: 'Resolved',
    summary: 'Automated burst of 64 req/min from sample client IP; normalized after backoff.',
  },
];

const ANALYTICS_SERIES = {
  '24h': {
    points: [
      { label: '00:00', critical: 1, high: 3, medium: 4 },
      { label: '04:00', critical: 0, high: 2, medium: 5 },
      { label: '08:00', critical: 2, high: 5, medium: 6 },
      { label: '12:00', critical: 3, high: 6, medium: 7 },
      { label: '16:00', critical: 2, high: 4, medium: 6 },
      { label: '20:00', critical: 4, high: 7, medium: 8 },
    ],
    categories: [
      { label: 'SQL Injection', count: 18 },
      { label: 'Brute Force Attack', count: 14 },
      { label: 'Excessive Requests', count: 11 },
      { label: 'Privilege Escalation', count: 7 },
    ],
    severity: [
      { label: 'Critical', count: 12, tone: 'critical' },
      { label: 'High', count: 27, tone: 'high' },
      { label: 'Medium', count: 36, tone: 'medium' },
      { label: 'Low', count: 15, tone: 'low' },
    ],
  },
  '7d': {
    points: [
      { label: 'Mon', critical: 4, high: 12, medium: 18 },
      { label: 'Tue', critical: 6, high: 15, medium: 22 },
      { label: 'Wed', critical: 5, high: 11, medium: 19 },
      { label: 'Thu', critical: 8, high: 18, medium: 24 },
      { label: 'Fri', critical: 7, high: 16, medium: 21 },
      { label: 'Sat', critical: 3, high: 9, medium: 14 },
      { label: 'Sun', critical: 4, high: 11, medium: 16 },
    ],
    categories: [
      { label: 'Brute Force Attack', count: 96 },
      { label: 'SQL Injection', count: 82 },
      { label: 'Excessive Requests', count: 64 },
      { label: 'Privilege Escalation', count: 28 },
    ],
    severity: [
      { label: 'Critical', count: 37, tone: 'critical' },
      { label: 'High', count: 92, tone: 'high' },
      { label: 'Medium', count: 134, tone: 'medium' },
      { label: 'Low', count: 59, tone: 'low' },
    ],
  },
};

const DEMO_KEYS = [
  {
    id: 'dk-1',
    name: 'Portal Telemetry Key',
    app: 'Customer Portal API',
    masked: 'ns_demo_a48c••••••••••29f1',
    status: 'Active',
    created: '2026-11-14',
    lastUsed: '1m ago',
  },
  {
    id: 'dk-2',
    name: 'Checkout Server Ingest',
    app: 'Checkout Service',
    masked: 'ns_demo_71d0••••••••••8c3a',
    status: 'Active',
    created: '2026-11-20',
    lastUsed: '9m ago',
  },
  {
    id: 'dk-3',
    name: 'MiniBank Sandbox Key',
    app: 'MiniBank Lab',
    masked: 'ns_demo_3f9b••••••••••41e2',
    status: 'Active',
    created: '2026-11-28',
    lastUsed: '18m ago',
  },
  {
    id: 'dk-4',
    name: 'Legacy Edge Collector',
    app: 'Public Gateway',
    masked: 'ns_demo_90c2••••••••••77b0',
    status: 'Revoked',
    created: '2026-10-03',
    lastUsed: '14d ago',
  },
];

const DEMO_BLOCKED_IPS = [
  {
    ip: '203.0.113.42',
    reason: 'Repeated admin role probe (RFC 5737 test IP)',
    app: 'Customer Portal API',
    status: 'Active',
    created: '14m ago',
  },
  {
    ip: '198.51.100.17',
    reason: 'SQL injection payload threshold (TEST-NET-2)',
    app: 'Checkout Service',
    status: 'Active',
    created: '31m ago',
  },
  {
    ip: '192.0.2.88',
    reason: 'Simulated brute-force login lockout (TEST-NET-1)',
    app: 'MiniBank Lab',
    status: 'Active',
    created: '1h ago',
  },
  {
    ip: '203.0.113.210',
    reason: 'Temporary rate-limit record expired',
    app: 'Public Gateway',
    status: 'Expired',
    created: '2d ago',
  },
];

/**
 * Self-contained interactive operations console demonstration using exclusively
 * synthetic records and RFC 5737 documentation IPs. Never calls backend APIs.
 */
export default function InteractiveConsolePreview() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [demoAlerts, setDemoAlerts] = useState(INITIAL_DEMO_ALERTS);
  const [severityFilter, setSeverityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedAlertId, setExpandedAlertId] = useState('demo-a1');
  const [analyticsRange, setAnalyticsRange] = useState('24h');
  const [hoveredBucket, setHoveredBucket] = useState(null);
  const [keyStatusNote, setKeyStatusNote] = useState(null);
  const [ipSearch, setIpSearch] = useState('');
  const [ipFilter, setIpFilter] = useState('all');

  const filteredAlerts = useMemo(
    () =>
      demoAlerts.filter((item) => {
        if (severityFilter !== 'all' && item.severity !== severityFilter) return false;
        if (statusFilter !== 'all' && item.status.toLowerCase() !== statusFilter) return false;
        return true;
      }),
    [demoAlerts, severityFilter, statusFilter]
  );

  const filteredIps = useMemo(() => {
    const q = ipSearch.trim().toLowerCase();
    return DEMO_BLOCKED_IPS.filter((entry) => {
      if (ipFilter !== 'all' && entry.status.toLowerCase() !== ipFilter) return false;
      if (!q) return true;
      return (
        entry.ip.toLowerCase().includes(q) ||
        entry.app.toLowerCase().includes(q) ||
        entry.reason.toLowerCase().includes(q)
      );
    });
  }, [ipSearch, ipFilter]);

  const series = ANALYTICS_SERIES[analyticsRange];
  const activePoint = hoveredBucket !== null ? series.points[hoveredBucket] : series.points[series.points.length - 1];
  const maxBarTotal = Math.max(
    1,
    ...series.points.map((p) => p.critical + p.high + p.medium)
  );

  const cycleAlertState = (id) => {
    const nextMap = { Active: 'Investigating', Investigating: 'Resolved', Resolved: 'Active', 'Blocked IP': 'Resolved' };
    setDemoAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: nextMap[a.status] || 'Investigating' } : a))
    );
  };

  return (
    <div className="ns-preview-shell" role="region" aria-label="Interactive operations console demonstration">
      <div className="ns-preview-bar">
        <span className="ns-preview-title">
          <BrandLogo variant="mark" theme="dark" size={20} />
          <span>Operations console preview</span>
          <span className="ns-demo-pill">Interactive Demo</span>
        </span>
        <span className="ns-preview-meta">Sample synthetic telemetry · Local UI state</span>
      </div>

      <div className="ns-preview-body">
        <div className="ns-preview-sidebar" role="tablist" aria-label="Preview console views">
          {PREVIEW_TABS.map(({ id, label, icon: Icon }) => {
            const isSelected = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={`preview-tab-${id}`}
                aria-selected={isSelected}
                aria-controls={`preview-panel-${id}`}
                className={`ns-preview-nav ${isSelected ? 'active' : ''}`}
                onClick={() => setActiveTab(id)}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div
          id={`preview-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`preview-tab-${activeTab}`}
          className="ns-preview-stage"
        >
          {activeTab === 'dashboard' && (
            <div className="ns-prev-pane">
              <div className="ns-prev-pane-head">
                <div>
                  <strong>Security overview</strong>
                  <small>Simulated real-time triage summary across 4 connected demo services</small>
                </div>
                <span className="ns-prev-stream">Live stream · Sample</span>
              </div>

              <div className="ns-prev-kpis">
                <div className="ns-prev-kpi">
                  <span>Events (24h)</span>
                  <strong>1,428</strong>
                </div>
                <div className="ns-prev-kpi">
                  <span>Active Alerts</span>
                  <strong>{demoAlerts.filter((a) => a.status === 'Active' || a.status === 'Investigating').length}</strong>
                </div>
                <div className="ns-prev-kpi">
                  <span>Monitored Apps</span>
                  <strong>4</strong>
                </div>
                <div className="ns-prev-kpi">
                  <span>Blocked Test IPs</span>
                  <strong>3</strong>
                </div>
              </div>

              <div className="ns-prev-mini-layout">
                <div className="ns-prev-subcard">
                  <div className="ns-prev-subhead">
                    <span>Recent detections</span>
                    <button type="button" className="ns-prev-link" onClick={() => setActiveTab('alerts')}>
                      Inspect alerts →
                    </button>
                  </div>
                  <div className="ns-prev-list">
                    {demoAlerts.slice(0, 3).map((row) => (
                      <button
                        key={row.id}
                        type="button"
                        className="ns-prev-row-btn"
                        onClick={() => {
                          setExpandedAlertId(row.id);
                          setActiveTab('alerts');
                        }}
                      >
                        <span className={`ns-sev ns-sev-${row.severity}`}>{row.severity}</span>
                        <span className="ns-prev-row-title">{row.title}</span>
                        <span className="ns-preview-muted">{row.app}</span>
                        <span className="ns-preview-status">{row.status}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="ns-prev-subcard">
                  <div className="ns-prev-subhead">
                    <span>Activity pulse (24h)</span>
                    <span className="ns-preview-muted">{activePoint?.label}</span>
                  </div>
                  <div className="ns-prev-mini-bars" aria-hidden="true">
                    {ANALYTICS_SERIES['24h'].points.map((pt) => {
                      const pct = Math.max(18, Math.round(((pt.critical + pt.high + pt.medium) / 17) * 100));
                      return (
                        <div className="ns-prev-mini-col" key={pt.label}>
                          <div className="ns-prev-mini-fill" style={{ height: `${pct}%` }} />
                          <span>{pt.label.slice(0, 2)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'alerts' && (
            <div className="ns-prev-pane">
              <div className="ns-prev-pane-head">
                <div>
                  <strong>Live alert queue</strong>
                  <small>Filter sample alerts or click any row to inspect details and toggle demo status</small>
                </div>
                <span className="ns-prev-stream">{filteredAlerts.length} shown</span>
              </div>

              <div className="ns-prev-controls">
                <div className="ns-prev-chips" role="group" aria-label="Filter preview alerts by severity">
                  {['all', 'critical', 'high', 'medium'].map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      className={`ns-prev-chip ${severityFilter === sev ? 'active' : ''}`}
                      onClick={() => setSeverityFilter(sev)}
                    >
                      {sev === 'all' ? 'All severities' : sev}
                    </button>
                  ))}
                </div>
                <select
                  className="ns-prev-select"
                  aria-label="Filter preview alerts by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="investigating">Investigating</option>
                  <option value="blocked ip">Blocked IP</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>

              <div className="ns-prev-alert-list">
                {filteredAlerts.length === 0 ? (
                  <div className="ns-prev-empty">No sample alerts match this filter combination.</div>
                ) : (
                  filteredAlerts.map((alert) => {
                    const isOpen = expandedAlertId === alert.id;
                    return (
                      <div key={alert.id} className={`ns-prev-alert-card ${isOpen ? 'expanded' : ''}`}>
                        <button
                          type="button"
                          className="ns-prev-alert-summary"
                          aria-expanded={isOpen}
                          onClick={() => setExpandedAlertId(isOpen ? null : alert.id)}
                        >
                          <div className="ns-prev-alert-main">
                            <span className={`ns-sev ns-sev-${alert.severity}`}>{alert.severity}</span>
                            <strong>{alert.title}</strong>
                            <span className="ns-preview-muted">{alert.app}</span>
                          </div>
                          <div className="ns-prev-alert-right">
                            <span className="ns-preview-status">{alert.status}</span>
                            {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                          </div>
                        </button>
                        {isOpen && (
                          <div className="ns-prev-alert-detail">
                            <p>{alert.summary}</p>
                            <div className="ns-prev-alert-meta">
                              <span>Category: <strong>{alert.category}</strong></span>
                              <span>Endpoint: <code>{alert.endpoint}</code></span>
                              <span>Test IP: <code>{alert.ip}</code></span>
                              <span>Observed: {alert.time}</span>
                              <button
                                type="button"
                                className="ns-prev-action-btn"
                                onClick={() => cycleAlertState(alert.id)}
                              >
                                Cycle status
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {activeTab === 'analytics' && (
            <div className="ns-prev-pane">
              <div className="ns-prev-pane-head">
                <div>
                  <strong>Threat analytics breakdown</strong>
                  <small>Hover or select time buckets to inspect synthetic alert distribution</small>
                </div>
                <div className="ns-prev-chips">
                  {['24h', '7d'].map((range) => (
                    <button
                      key={range}
                      type="button"
                      className={`ns-prev-chip ${analyticsRange === range ? 'active' : ''}`}
                      onClick={() => {
                        setAnalyticsRange(range);
                        setHoveredBucket(null);
                      }}
                    >
                      {range === '24h' ? 'Last 24h' : 'Last 7 days'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ns-prev-analytics-grid">
                <div className="ns-prev-subcard">
                  <div className="ns-prev-subhead">
                    <span>Timeline by severity</span>
                    {activePoint && (
                      <span className="ns-preview-muted">
                        {activePoint.label}: {activePoint.critical} crit · {activePoint.high} high · {activePoint.medium} med
                      </span>
                    )}
                  </div>
                  <div
                    className="ns-prev-chart-bars"
                    style={{ '--bar-count': series.points.length }}
                    role="group"
                    aria-label="Interactive sample threat chart"
                  >
                    {series.points.map((pt, idx) => {
                      const total = pt.critical + pt.high + pt.medium;
                      const heightPct = Math.max(14, Math.round((total / maxBarTotal) * 100));
                      const isFocused = (hoveredBucket ?? series.points.length - 1) === idx;
                      return (
                        <button
                          key={pt.label}
                          type="button"
                          className={`ns-prev-bar-col ${isFocused ? 'focused' : ''}`}
                          onMouseEnter={() => setHoveredBucket(idx)}
                          onFocus={() => setHoveredBucket(idx)}
                          onClick={() => setHoveredBucket(idx)}
                          aria-label={`${pt.label}: ${total} synthetic alerts`}
                        >
                          <span className="ns-prev-bar-val">{total}</span>
                          <div className="ns-prev-bar-track">
                            <div className="ns-prev-bar-stack" style={{ height: `${heightPct}%` }}>
                              <span
                                className="seg-crit"
                                style={{ flex: Math.max(pt.critical, 0.01) }}
                              />
                              <span
                                className="seg-high"
                                style={{ flex: Math.max(pt.high, 0.01) }}
                              />
                              <span
                                className="seg-med"
                                style={{ flex: Math.max(pt.medium, 0.01) }}
                              />
                            </div>
                          </div>
                          <span className="ns-prev-bar-lbl">{pt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="ns-prev-subcard">
                  <div className="ns-prev-subhead">
                    <span>Top attack rules</span>
                    <span className="ns-preview-muted">{analyticsRange}</span>
                  </div>
                  <div className="ns-prev-dist-list">
                    {series.categories.map((cat) => {
                      const maxCat = series.categories[0].count || 1;
                      const widthPct = Math.round((cat.count / maxCat) * 100);
                      return (
                        <div key={cat.label} className="ns-prev-dist-row">
                          <div className="ns-prev-dist-top">
                            <span>{cat.label}</span>
                            <strong>{cat.count}</strong>
                          </div>
                          <div className="ns-prev-dist-track">
                            <div className="ns-prev-dist-fill" style={{ width: `${widthPct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'apikeys' && (
            <div className="ns-prev-pane">
              <div className="ns-prev-pane-head">
                <div>
                  <strong>Scoped ingestion credentials</strong>
                  <small>Fictional masked identifiers demonstrating SHA-256 hashed API key layout</small>
                </div>
                <span className="ns-prev-stream">Demo masked keys</span>
              </div>

              {keyStatusNote && (
                <div className="ns-prev-feedback" role="status">
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <span>{keyStatusNote}</span>
                </div>
              )}

              <div className="ns-prev-record-stack">
                {DEMO_KEYS.map((item) => (
                  <div key={item.id} className="ns-prev-record-card">
                    <div className="ns-prev-record-top">
                      <div>
                        <strong>{item.name}</strong>
                        <span className="ns-preview-muted"> · {item.app}</span>
                      </div>
                      <span className={`ns-prev-badge ${item.status === 'Active' ? 'ok' : 'muted'}`}>
                        {item.status}
                      </span>
                    </div>
                    <div className="ns-prev-record-code">
                      <code>{item.masked}</code>
                      <button
                        type="button"
                        className="ns-prev-action-btn"
                        onClick={() =>
                          setKeyStatusNote(`Demo check: ${item.app} (${item.status}) format validated locally.`)
                        }
                      >
                        Simulate verify
                      </button>
                    </div>
                    <div className="ns-prev-record-meta">
                      <span>Created {item.created}</span>
                      <span>Last used {item.lastUsed}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'blocked' && (
            <div className="ns-prev-pane">
              <div className="ns-prev-pane-head">
                <div>
                  <strong>IP blocklist records</strong>
                  <small>Search sample entries from RFC 5737 reserved documentation IP ranges</small>
                </div>
                <span className="ns-prev-stream">
                  {filteredIps.length} record{filteredIps.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="ns-prev-controls">
                <div className="ns-prev-search">
                  <Search size={14} aria-hidden="true" />
                  <input
                    type="text"
                    placeholder="Filter IP, app, or reason..."
                    aria-label="Search demo blocked IPs"
                    value={ipSearch}
                    onChange={(e) => setIpSearch(e.target.value)}
                  />
                </div>
                <div className="ns-prev-chips">
                  {['all', 'active', 'expired'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`ns-prev-chip ${ipFilter === st ? 'active' : ''}`}
                      onClick={() => setIpFilter(st)}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ns-prev-record-stack">
                {filteredIps.length === 0 ? (
                  <div className="ns-prev-empty">No sample IP records match your search.</div>
                ) : (
                  filteredIps.map((entry) => (
                    <div key={entry.ip} className="ns-prev-record-card">
                      <div className="ns-prev-record-top">
                        <code className="ns-prev-ip">{entry.ip}</code>
                        <span className={`ns-prev-badge ${entry.status === 'Active' ? 'crit' : 'muted'}`}>
                          <ShieldAlert size={11} aria-hidden="true" />
                          {entry.status}
                        </span>
                      </div>
                      <p className="ns-prev-reason">{entry.reason}</p>
                      <div className="ns-prev-record-meta">
                        <span>{entry.app}</span>
                        <span>Recorded {entry.created}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
