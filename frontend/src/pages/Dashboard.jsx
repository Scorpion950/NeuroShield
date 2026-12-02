import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import StatCard from '../components/common/StatCard';
import ConfirmDialog from '../components/common/ConfirmDialog';
import ErrorBanner from '../components/common/ErrorBanner';
import AlertCard from '../components/alerts/AlertCard';
import {
  SeverityTimelineChart,
  AttackTypeChart,
  SeverityPieChart,
  AppDistributionChart,
} from '../components/charts/Charts';
import { dashboardApi, insightsApi, applicationsApi, alertsApi } from '../api/client';
import { useAlerts } from '../context/AlertContext';
import { useAuth } from '../context/AuthContext';
import {
  AlertTriangle,
  Shield,
  Globe,
  RefreshCw,
  Activity,
  TrendingUp,
  Zap,
  Ban,
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    liveAlerts,
    alertVersion,
    syncAlertStatus,
    removeLiveAlert,
    isRecentlyDeleted,
  } = useAlerts();
  const [stats, setStats] = useState(null);
  const [health, setHealth] = useState(null);
  const [recentAlerts, setRecentAlerts] = useState([]);
  const [trends, setTrends] = useState(null);
  const [apps, setApps] = useState([]);
  const [appFilter, setAppFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const reqSeqRef = useRef(0);

  const refreshIntervalSec = Number(user?.preferences?.refreshIntervalSec ?? 30);

  const fetchData = useCallback(
    async (isInitial = false) => {
      const seq = ++reqSeqRef.current;
      if (isInitial) setLoading(true);
      setError('');
      try {
        const [statsRes, alertsRes, trendsRes, healthRes] = await Promise.all([
          dashboardApi.getStats(),
          dashboardApi.getRecentAlerts(),
          insightsApi.getTrends({ hours: 24 }),
          dashboardApi.getSystemHealth(),
        ]);
        if (seq !== reqSeqRef.current) return;
        setStats(statsRes.stats);
        setRecentAlerts((alertsRes.alerts || []).filter((a) => !isRecentlyDeleted(a.id)));
        setTrends(trendsRes);
        setHealth(healthRes.health || null);
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        const msg = err.message || 'Failed to load dashboard telemetry.';
        setError(msg);
        if (!isInitial) toast.error(msg);
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isRecentlyDeleted]
  );

  useEffect(() => {
    fetchData(true);
  }, [fetchData]);

  useEffect(() => {
    applicationsApi
      .getAll()
      .then((res) => setApps(res.applications || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!refreshIntervalSec || refreshIntervalSec <= 0) return undefined;
    const interval = setInterval(() => fetchData(false), refreshIntervalSec * 1000);
    return () => clearInterval(interval);
  }, [fetchData, refreshIntervalSec]);

  // Real-time synchronization whenever alerts are created, updated, or deleted anywhere
  const initialVersionRef = useRef(alertVersion);
  useEffect(() => {
    if (alertVersion === initialVersionRef.current) return undefined;
    const timer = setTimeout(() => fetchData(false), 180);
    return () => clearTimeout(timer);
  }, [alertVersion, fetchData]);

  const displayAlerts = [...liveAlerts.slice(0, 5), ...recentAlerts]
    .filter((alert, idx, arr) => !isRecentlyDeleted(alert.id) && arr.findIndex((a) => a.id === alert.id) === idx)
    .slice(0, 10);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchData(false);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    const target = deleteTarget;
    setDeleting(true);
    try {
      await alertsApi.deleteAlert(target.id);
      removeLiveAlert([target.id]);
      setRecentAlerts((prev) => prev.filter((a) => a.id !== target.id));
      setDeleteTarget(null);
      toast.success('Alert deleted');
      await fetchData(false);
    } catch (err) {
      toast.error(err.message || 'Failed to delete alert');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 style={{ marginBottom: '0.25rem' }}>Security Dashboard</h1>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            Live application event monitoring, rule-based detections, and system health
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.55rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/alerts')}>
            <AlertTriangle size={15} />
            View All Alerts
          </button>
        </div>
      </div>

      {error && (
        <div style={{ marginBottom: '1.25rem' }}>
          <ErrorBanner title="Dashboard telemetry unavailable" message={error} onRetry={() => fetchData(true)} />
        </div>
      )}

      {/* Primary KPIs */}
      <div className="stats-grid" style={{ marginBottom: '1rem' }}>
        <StatCard
          title="Total Alerts (24h)"
          value={stats?.total_alerts_today ?? 0}
          icon={AlertTriangle}
          color="blue"
          loading={loading}
        />
        <StatCard
          title="Critical Threats (24h)"
          value={stats?.critical_threats ?? 0}
          icon={Zap}
          color="critical"
          loading={loading}
        />
        <StatCard
          title="Apps Monitored"
          value={stats?.apps_monitored ?? 0}
          icon={Globe}
          color="green"
          loading={loading}
        />
        <StatCard
          title="Active Blocked IPs"
          value={stats?.blocked_ips_active ?? 0}
          icon={Ban}
          color="orange"
          loading={loading}
        />
      </div>

      {/* Unified Operations Telemetry Strip */}
      <div className="metric-strip">
        <div className="metric-strip-cell">
          <span className="metric-strip-label">Resolved Today</span>
          <strong className="metric-strip-value" style={{ color: 'var(--accent-green)' }}>
            {loading ? '—' : stats?.resolved_today ?? 0}
          </strong>
        </div>
        <div className="metric-strip-cell">
          <span className="metric-strip-label">Active Alerts</span>
          <strong className="metric-strip-value" style={{ color: 'var(--medium)' }}>
            {loading ? '—' : stats?.active_alerts ?? 0}
          </strong>
        </div>
        <div className="metric-strip-cell">
          <span className="metric-strip-label">Logs Processed (24h)</span>
          <strong className="metric-strip-value" style={{ color: 'var(--text-bright)' }}>
            {loading ? '—' : stats?.logs_processed_today ?? 0}
          </strong>
        </div>
        <div className="metric-strip-cell">
          <span className="metric-strip-label">Detection Engine</span>
          <strong style={{ fontSize: '0.92rem', color: 'var(--text-bright)', fontWeight: 650 }}>
            {health ? (health.detection_engine === 'active' ? 'Operational' : 'Degraded') : 'Checking…'}
          </strong>
          <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
            {health
              ? `${health.logs_per_minute ?? 0} logs/min · ${health.ai_provider_configured ? 'Gemini AI ready' : 'Rule-based analysis'}`
              : 'Loading status'}
          </span>
        </div>
      </div>

      {/* Charts */}
      <div className="charts-grid" style={{ marginBottom: '1rem' }}>
        <div className="card">
          <div className="card-header">
            <span className="card-title">
              <TrendingUp size={16} /> Threat Activity Timeline (24h)
            </span>
          </div>
          <SeverityTimelineChart data={trends?.hourlyTrends} />
        </div>
        <div className="card">
          <div className="card-header">
            <span className="card-title">
              <Activity size={16} /> Attack Type Distribution
            </span>
          </div>
          <AttackTypeChart data={trends?.attackDistribution} />
        </div>
      </div>

      <div className="charts-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="card">
          <div className="card-header">
            <span className="card-title">
              <Shield size={16} /> Severity Distribution
            </span>
          </div>
          <SeverityPieChart data={trends?.severityDistribution} />
        </div>
        <div className="card">
          <div className="card-header">
            <span className="card-title">
              <Globe size={16} /> Alerts by Application
            </span>
          </div>
          <AppDistributionChart data={trends?.appDistribution} />
        </div>
      </div>

      {/* Quick Navigation Strip */}
      <div className="metric-strip" style={{ marginBottom: '1rem' }}>
        <div className="metric-strip-cell">
          <span className="metric-strip-label">Operations</span>
          <button type="button" className="text-action" style={{ textAlign: 'left', color: 'var(--text-bright)', fontWeight: 600, fontSize: '0.86rem' }} onClick={() => navigate('/applications')}>
            Manage Applications →
          </button>
        </div>
        <div className="metric-strip-cell">
          <span className="metric-strip-label">Blocklist</span>
          <button type="button" className="text-action" style={{ textAlign: 'left', color: 'var(--text-bright)', fontWeight: 600, fontSize: '0.86rem' }} onClick={() => navigate('/blocked-ips')}>
            Blocked IP Records →
          </button>
        </div>
        <div className="metric-strip-cell">
          <span className="metric-strip-label">Credentials</span>
          <button type="button" className="text-action" style={{ textAlign: 'left', color: 'var(--text-bright)', fontWeight: 600, fontSize: '0.86rem' }} onClick={() => navigate('/apikeys')}>
            API Ingestion Keys →
          </button>
        </div>
        <div className="metric-strip-cell">
          <span className="metric-strip-label">Simulation</span>
          <button type="button" className="text-action" style={{ textAlign: 'left', color: 'var(--text-bright)', fontWeight: 600, fontSize: '0.86rem' }} onClick={() => navigate('/minibank')}>
            Open MiniBank Lab →
          </button>
        </div>
      </div>

      {/* Live Threat Feed */}
      <div className="card">
        <div className="card-header">
          <span className="card-title">
            <Activity size={16} />
            Recent &amp; Live Alerts
          </span>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            {apps.length > 0 && (
              <select
                className="input"
                aria-label="Filter recent alerts by application"
                style={{ width: 'auto', padding: '0.32rem 0.65rem', fontSize: '0.8rem', minHeight: 36 }}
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
            )}
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/alerts')}>
              View All →
            </button>
          </div>
        </div>

        {(() => {
          const filtered = displayAlerts
            .filter((a) => !appFilter || a.source_app === appFilter)
            .sort((a, b) => {
              const order = { active: 0, investigating: 1, resolved: 2, false_positive: 3 };
              return (order[a.status] ?? 0) - (order[b.status] ?? 0);
            });

          if (loading) {
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {[1, 2, 3].map((i) => (
                  <div key={i} className="skeleton" style={{ height: 92 }} />
                ))}
              </div>
            );
          }

          return filtered.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">
                <Shield size={36} strokeWidth={1.6} />
              </div>
              <h3>{appFilter ? `No threats from ${appFilter}` : 'No alerts recorded'}</h3>
              <p>Incoming detections from monitored applications and the MiniBank lab will appear here.</p>
            </div>
          ) : (
            <div>
              {filtered.map((alert) => (
                <AlertCard
                  key={alert.id}
                  alert={alert}
                  disabled={deleting}
                  onStatusChange={(id, status) => {
                    setRecentAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
                    syncAlertStatus(id, status);
                    fetchData(false);
                  }}
                  onDelete={(item) => setDeleteTarget(item)}
                  onViewInsight={(item) => navigate(`/insights?alertId=${item.id}`)}
                />
              ))}
            </div>
          );
        })()}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete alert?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}" from the database? Raw ingested logs remain intact.`
            : ''
        }
        confirmLabel="Delete Alert"
        variant="danger"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
