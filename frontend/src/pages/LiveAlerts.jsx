import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import AlertCard from '../components/alerts/AlertCard';
import ConfirmDialog from '../components/common/ConfirmDialog';
import ErrorBanner from '../components/common/ErrorBanner';
import { alertsApi, applicationsApi } from '../api/client';
import { useAlerts } from '../context/AlertContext';
import { Search, RefreshCw, CheckSquare, Trash2, X, Wifi, WifiOff } from 'lucide-react';
import toast from 'react-hot-toast';

const SEVERITIES = ['critical', 'high', 'medium', 'low'];
const STATUSES = ['active', 'investigating', 'resolved', 'false_positive'];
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

const CONNECTION_LABELS = {
  connected: { label: 'Live SSE connected', color: 'var(--accent-green)' },
  connecting: { label: 'Connecting to feed…', color: 'var(--medium)' },
  reconnecting: { label: 'Reconnecting…', color: 'var(--medium)' },
  disconnected: { label: 'Feed disconnected', color: 'var(--critical)' },
  failed: { label: 'Live feed failed', color: 'var(--critical)' },
};

export default function LiveAlerts() {
  const navigate = useNavigate();
  const { liveAlerts, connectionState, alertVersion, syncAlertStatus, removeLiveAlert, isRecentlyDeleted, reconnect } = useAlerts();
  const [alerts, setAlerts] = useState([]);
  const [apps, setApps] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(new Set());
  const [searchInput, setSearchInput] = useState('');
  const [filters, setFilters] = useState({ severity: '', status: '', attack_type: '', app: '', search: '', from: '', to: '' });
  const [page, setPage] = useState(0);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [deletingIds, setDeletingIds] = useState(() => new Set());
  const requestSeqRef = useRef(0);
  const mutationGuardRef = useRef(0);
  const LIMIT = 20;

  useEffect(() => {
    applicationsApi
      .getAll()
      .then((res) => setApps(res.applications || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) => (prev.search === searchInput ? prev : { ...prev, search: searchInput }));
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchAlerts = useCallback(
    async (silent = false) => {
      const seq = ++requestSeqRef.current;
      const mutationEpoch = mutationGuardRef.current;
      if (!silent) setLoading(true);
      setError('');
      try {
        const params = { limit: LIMIT, offset: page * LIMIT };
        if (filters.severity) params.severity = filters.severity;
        if (filters.status) params.status = filters.status;
        if (filters.attack_type) params.attack_type = filters.attack_type;
        if (filters.app) params.app = filters.app;
        if (filters.search) params.search = filters.search;
        if (filters.from) params.from = filters.from;
        if (filters.to) params.to = filters.to;

        const res = await alertsApi.getAlerts(params);
        if (seq !== requestSeqRef.current || mutationEpoch !== mutationGuardRef.current) {
          return;
        }
        const fetched = (res.alerts || []).filter((a) => !isRecentlyDeleted(a.id));
        const serverTotal = Number(res.total || 0);

        if (fetched.length === 0 && page > 0 && serverTotal > 0) {
          setPage((p) => Math.max(0, p - 1));
          return;
        }

        setAlerts(fetched);
        setTotal(serverTotal);
        setSelected((prev) => {
          const valid = new Set(fetched.map((a) => a.id));
          const next = new Set([...prev].filter((id) => valid.has(id)));
          return next.size === prev.size ? prev : next;
        });
      } catch (err) {
        if (seq === requestSeqRef.current) {
          setError(err.message || 'Failed to fetch alerts.');
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [filters, page, isRecentlyDeleted]
  );

  useEffect(() => {
    fetchAlerts(false);
  }, [fetchAlerts]);

  // Keep visible alerts in sync if another view/tab deletes or updates alerts over SSE
  const initialVersionRef = useRef(alertVersion);
  useEffect(() => {
    if (alertVersion === initialVersionRef.current) return undefined;
    const timer = setTimeout(() => fetchAlerts(true), 120);
    return () => clearTimeout(timer);
  }, [alertVersion, fetchAlerts]);

  const hasActiveFilters = Boolean(
    filters.severity || filters.status || filters.attack_type || filters.app || filters.search || filters.from || filters.to
  );

  const visibleLiveAlerts = liveAlerts.filter((la) => !isRecentlyDeleted(la.id) && !alerts.some((a) => a.id === la.id));
  const baseAlerts = (hasActiveFilters || page > 0 ? alerts : [...visibleLiveAlerts, ...alerts]).filter(
    (alert, idx, arr) => !isRecentlyDeleted(alert.id) && arr.findIndex((a) => a.id === alert.id) === idx
  );

  const handleSeverityFilter = (sev) => {
    setFilters((prev) => ({ ...prev, severity: prev.severity === sev ? '' : sev }));
    setPage(0);
  };

  const handleSelect = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleSelectAll = () => {
    if (selected.size === baseAlerts.length) setSelected(new Set());
    else setSelected(new Set(baseAlerts.map((a) => a.id)));
  };

  const clearFilters = () => {
    setSearchInput('');
    setFilters({ severity: '', status: '', attack_type: '', app: '', search: '', from: '', to: '' });
    setPage(0);
  };

  const applyLocalDeletion = (ids, removedCount) => {
    const idSet = new Set(ids);
    mutationGuardRef.current += 1;
    removeLiveAlert(ids);
    setAlerts((prev) => prev.filter((a) => !idSet.has(a.id)));
    setTotal((prev) => Math.max(0, prev - removedCount));
    setSelected((prev) => new Set([...prev].filter((id) => !idSet.has(id))));
  };

  const handleConfirmSingleDelete = async () => {
    if (!deleteTarget || deletingIds.has(deleteTarget.id)) return;
    const target = deleteTarget;
    setDeletingIds((prev) => new Set(prev).add(target.id));
    try {
      await alertsApi.deleteAlert(target.id);
      applyLocalDeletion([target.id], 1);
      setDeleteTarget(null);
      toast.success('Alert deleted');
      await fetchAlerts(true);
    } catch (err) {
      toast.error(err.message || 'Failed to delete alert');
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(target.id);
        return next;
      });
    }
  };

  const handleBulkAction = async (action, status) => {
    if (bulkBusy) return;
    if (selected.size === 0) {
      toast.error('No alerts selected');
      return;
    }
    setBulkBusy(true);
    try {
      const ids = [...selected];
      const res = await alertsApi.bulkAction({ ids, action, status });
      const affected = Number(res?.affectedCount ?? ids.length);
      if (action === 'delete') {
        applyLocalDeletion(ids, affected);
        setConfirmDeleteOpen(false);
        toast.success(`Deleted ${affected} alert(s)`);
      } else {
        const nextStatus = action === 'mark_false_positive' ? 'false_positive' : status;
        mutationGuardRef.current += 1;
        setAlerts((prev) => prev.map((a) => (ids.includes(a.id) ? { ...a, status: nextStatus } : a)));
        syncAlertStatus(ids, nextStatus);
        toast.success(`Updated ${affected} alert(s)`);
      }
      setSelected(new Set());
      await fetchAlerts(true);
    } catch (err) {
      toast.error(err.message || 'Bulk action failed');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleStatusChange = (id, status) => {
    mutationGuardRef.current += 1;
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
    syncAlertStatus(id, status);
  };

  const connInfo = CONNECTION_LABELS[connectionState] || CONNECTION_LABELS.disconnected;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 style={{ marginBottom: '0.25rem' }}>Live Alerts</h1>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <span>{total} matching alert(s)</span>
            <span>•</span>
            <span style={{ color: connInfo.color, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              {connectionState === 'connected' ? <Wifi size={13} /> : <WifiOff size={13} />}
              {connInfo.label}
              {(connectionState === 'failed' || connectionState === 'disconnected') && (
                <button type="button" className="text-action" onClick={reconnect} style={{ textDecoration: 'underline', marginLeft: 4 }}>
                  Retry stream
                </button>
              )}
            </span>
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {hasActiveFilters && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
              <X size={13} /> Clear Filters
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={() => fetchAlerts(false)} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="filters-bar">
        <div className="input-group" style={{ flex: '1 1 220px', minWidth: 200 }}>
          <Search size={15} className="input-icon" />
          <input
            className="input"
            aria-label="Search alerts"
            placeholder="Search alerts, IPs, usernames..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>

        {SEVERITIES.map((sev) => (
          <button
            type="button"
            key={sev}
            className={`filter-chip ${sev} ${filters.severity === sev ? 'active' : ''}`}
            onClick={() => handleSeverityFilter(sev)}
          >
            {sev.charAt(0).toUpperCase() + sev.slice(1)}
          </button>
        ))}

        <select
          className="input"
          aria-label="Filter by status"
          style={{ width: 'auto', minHeight: 36, padding: '0.32rem 0.75rem' }}
          value={filters.status}
          onChange={(e) => {
            setFilters((prev) => ({ ...prev, status: e.target.value }));
            setPage(0);
          }}
        >
          <option value="">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace('_', ' ')}
            </option>
          ))}
        </select>

        <select
          className="input"
          aria-label="Filter by attack type"
          style={{ width: 'auto', minHeight: 36, padding: '0.32rem 0.75rem' }}
          value={filters.attack_type}
          onChange={(e) => {
            setFilters((prev) => ({ ...prev, attack_type: e.target.value }));
            setPage(0);
          }}
        >
          <option value="">All Attack Types</option>
          {ATTACK_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        {apps.length > 0 && (
          <select
            className="input"
            aria-label="Filter by application"
            style={{ width: 'auto', minHeight: 36, padding: '0.32rem 0.75rem' }}
            value={filters.app}
            onChange={(e) => {
              setFilters((prev) => ({ ...prev, app: e.target.value }));
              setPage(0);
            }}
          >
            <option value="">All Apps</option>
            {apps.map((a) => (
              <option key={a.id} value={a.name}>
                {a.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <div style={{ marginBottom: '1rem' }}>
          <ErrorBanner title="Failed to load alerts" message={error} onRetry={() => fetchAlerts(false)} />
        </div>
      )}

      {/* Bulk actions */}
      {selected.size > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            flexWrap: 'wrap',
            padding: '0.7rem 0.95rem',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-bright)',
            borderRadius: 'var(--radius-sm)',
            marginBottom: '0.9rem',
          }}
        >
          <span style={{ fontSize: '0.84rem', color: 'var(--text-bright)', fontWeight: 600 }}>{selected.size} selected</span>
          <button type="button" className="btn btn-sm btn-success" disabled={bulkBusy} onClick={() => handleBulkAction('update_status', 'resolved')}>
            <CheckSquare size={13} /> Resolve Selected
          </button>
          <button type="button" className="btn btn-sm btn-secondary" disabled={bulkBusy} onClick={() => handleBulkAction('mark_false_positive')}>
            Mark False Positive
          </button>
          <button type="button" className="btn btn-sm btn-danger" disabled={bulkBusy} onClick={() => setConfirmDeleteOpen(true)}>
            <Trash2 size={13} /> Delete Selected
          </button>
          <button type="button" className="btn btn-sm btn-secondary" disabled={bulkBusy} onClick={() => setSelected(new Set())}>
            Clear
          </button>
        </div>
      )}

      {/* Select all */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.7rem' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          <input
            type="checkbox"
            checked={selected.size === baseAlerts.length && baseAlerts.length > 0}
            onChange={handleSelectAll}
            style={{ accentColor: 'var(--accent-blue)', width: 15, height: 15 }}
          />
          Select All
        </label>
        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          Showing {baseAlerts.length} of {total}
        </span>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: 112 }} />
          ))}
        </div>
      ) : baseAlerts.length === 0 ? (
        <div className="empty-state card">
          <div className="empty-state-icon">
            <CheckSquare size={34} strokeWidth={1.5} />
          </div>
          <h3>No alerts found</h3>
          <p>
            {hasActiveFilters
              ? 'No alerts match your current filters. Try adjusting or resetting the filters.'
              : 'No alerts recorded. Trigger simulated events in MiniBank Lab or forward logs from a connected application.'}
          </p>
          {hasActiveFilters && (
            <button type="button" className="btn btn-secondary" style={{ marginTop: '1rem' }} onClick={clearFilters}>
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div>
          {baseAlerts.map((alert) => (
            <AlertCard
              key={alert.id}
              alert={alert}
              selectable
              selected={selected.has(alert.id)}
              disabled={bulkBusy || deletingIds.has(alert.id)}
              onSelect={handleSelect}
              onStatusChange={handleStatusChange}
              onDelete={(item) => setDeleteTarget(item)}
              onViewInsight={(item) => navigate(`/insights?alertId=${item.id}`)}
            />
          ))}
        </div>
      )}

      {total > LIMIT && (
        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', alignItems: 'center', marginTop: '1.25rem' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={page === 0}
          >
            ← Prev
          </button>
          <span style={{ padding: '0.4rem 0.75rem', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Page {page + 1} of {Math.ceil(total / LIMIT)}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setPage((p) => p + 1)}
            disabled={(page + 1) * LIMIT >= total}
          >
            Next →
          </button>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete alert?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}" from the database? Raw ingested logs and incident records remain intact.`
            : ''
        }
        confirmLabel="Delete Alert"
        variant="danger"
        busy={deleteTarget ? deletingIds.has(deleteTarget.id) : false}
        onConfirm={handleConfirmSingleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Delete ${selected.size} selected alert(s)?`}
        description="Permanently deletes the selected alerts from the database. Raw ingested logs and incident records remain intact."
        confirmLabel="Delete Alerts"
        variant="danger"
        busy={bulkBusy}
        onConfirm={() => handleBulkAction('delete')}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
