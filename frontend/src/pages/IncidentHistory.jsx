import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { incidentsApi } from '../api/client';
import { parseTimestampSafe } from '../components/alerts/AlertCard';
import ConfirmDialog from '../components/common/ConfirmDialog';
import ErrorBanner from '../components/common/ErrorBanner';
import {
  Clock,
  CheckCircle,
  AlertTriangle,
  Search,
  RefreshCw,
  FileText,
  XCircle,
  Eye,
  X,
  Plus,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import toast from 'react-hot-toast';

const STATUS_MAP = {
  open: { label: 'Open', color: 'var(--medium)', bg: 'var(--medium-dim)', border: 'var(--medium-border)', icon: AlertTriangle },
  investigating: { label: 'Investigating', color: 'var(--accent-blue)', bg: 'var(--accent-blue-dim)', border: 'rgba(158,188,233,0.35)', icon: Eye },
  resolved: { label: 'Resolved', color: 'var(--accent-green)', bg: 'var(--low-dim)', border: 'var(--low-border)', icon: CheckCircle },
  closed: { label: 'Closed', color: 'var(--text-muted)', bg: 'rgba(100,116,139,0.1)', border: 'rgba(100,116,139,0.25)', icon: XCircle },
};

const SEV_COLORS = {
  critical: { color: 'var(--critical)', bg: 'var(--critical-dim)', border: 'var(--critical-border)' },
  high: { color: 'var(--high)', bg: 'var(--high-dim)', border: 'var(--high-border)' },
  medium: { color: 'var(--medium)', bg: 'var(--medium-dim)', border: 'var(--medium-border)' },
  low: { color: 'var(--low)', bg: 'var(--low-dim)', border: 'var(--low-border)' },
};

const LIMIT = 20;

export default function IncidentHistory() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [incidents, setIncidents] = useState([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState({ total: 0, open: 0, investigating: 0, resolved: 0, closed: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchInput, setSearchInput] = useState('');
  const [filters, setFilters] = useState({ search: '', status: '', severity: '' });
  const [page, setPage] = useState(0);

  const [selectedIncident, setSelectedIncident] = useState(null);
  const [editForm, setEditForm] = useState({ status: 'open', notes: '', assigned_to: '' });
  const [savingEdit, setSavingEdit] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({ title: '', description: '', severity: 'medium', notes: '', alert_ids: [] });
  const [creating, setCreating] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const reqSeqRef = useRef(0);

  useEffect(() => {
    const fromAlert = searchParams.get('alertId');
    const preTitle = searchParams.get('title');
    const preSev = searchParams.get('severity');
    if (fromAlert) {
      setCreateForm({
        title: preTitle ? `Incident: ${preTitle}` : 'Security Incident',
        description: `Escalated from alert ${fromAlert}`,
        severity: ['critical', 'high', 'medium', 'low'].includes(preSev) ? preSev : 'medium',
        notes: '',
        alert_ids: [fromAlert],
      });
      setShowCreate(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) => (prev.search === searchInput ? prev : { ...prev, search: searchInput }));
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!selectedIncident && !showCreate) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setSelectedIncident(null);
        setShowCreate(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedIncident, showCreate]);

  const fetchIncidents = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError('');
    try {
      const params = { limit: LIMIT, offset: page * LIMIT };
      if (filters.status) params.status = filters.status;
      if (filters.severity) params.severity = filters.severity;
      if (filters.search) params.search = filters.search;

      const res = await incidentsApi.getIncidents(params);
      if (seq !== reqSeqRef.current) return;
      const list = res.incidents || [];
      const serverTotal = res.total ?? list.length;
      if (list.length === 0 && page > 0 && serverTotal > 0) {
        setPage((p) => Math.max(0, p - 1));
        return;
      }
      setIncidents(list);
      setTotal(serverTotal);
      if (res.summary) setSummary(res.summary);
    } catch (err) {
      if (seq === reqSeqRef.current) setError(err.message || 'Failed to load incident history.');
    } finally {
      if (seq === reqSeqRef.current) setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    fetchIncidents();
  }, [fetchIncidents]);

  const openDetailModal = (incident) => {
    setSelectedIncident(incident);
    setEditForm({
      status: incident.status || 'open',
      notes: incident.notes || '',
      assigned_to: incident.assigned_to || '',
    });
  };

  const handleSaveIncident = async (e) => {
    e.preventDefault();
    if (!selectedIncident) return;
    setSavingEdit(true);
    try {
      const res = await incidentsApi.updateIncident(selectedIncident.id, editForm);
      toast.success('Incident updated');
      if (res.incident) setSelectedIncident(res.incident);
      await fetchIncidents();
    } catch (err) {
      toast.error(err.message || 'Failed to update incident');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateIncident = async (e) => {
    e.preventDefault();
    if (!createForm.title.trim()) {
      toast.error('Incident title is required');
      return;
    }
    setCreating(true);
    try {
      await incidentsApi.createIncident({
        title: createForm.title.trim(),
        description: createForm.description.trim(),
        severity: createForm.severity,
        notes: createForm.notes.trim(),
        alert_ids: createForm.alert_ids,
      });
      toast.success('Incident recorded');
      setShowCreate(false);
      setCreateForm({ title: '', description: '', severity: 'medium', notes: '', alert_ids: [] });
      await fetchIncidents();
    } catch (err) {
      toast.error(err.message || 'Failed to create incident');
    } finally {
      setCreating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await incidentsApi.deleteIncident(deleteTarget.id);
      toast.success('Incident deleted');
      setDeleteTarget(null);
      if (selectedIncident?.id === deleteTarget.id) setSelectedIncident(null);
      await fetchIncidents();
    } catch (err) {
      toast.error(err.message || 'Failed to delete incident');
    } finally {
      setDeleting(false);
    }
  };

  const hasFilters = Boolean(filters.search || filters.status || filters.severity);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 style={{ marginBottom: '0.25rem' }}>Incident History</h1>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
            Create, triage, document, and track security incidents from recorded evidence
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {hasFilters && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setSearchInput('');
                setFilters({ search: '', status: '', severity: '' });
                setPage(0);
              }}
            >
              <RotateCcw size={14} /> Reset
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={fetchIncidents} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setShowCreate(true)}>
            <Plus size={15} />
            New Incident
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="filters-bar" style={{ marginBottom: '1.25rem' }}>
        <div className="input-group" style={{ flex: '1 1 220px', minWidth: 0 }}>
          <Search size={15} className="input-icon" />
          <input
            className="input"
            aria-label="Search incidents"
            placeholder="Search titles, descriptions, or notes..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            style={{ paddingLeft: '2.25rem' }}
          />
        </div>

        <select
          className="input"
          aria-label="Filter by status"
          style={{ width: 'auto', minHeight: 38, padding: '0.35rem 0.75rem' }}
          value={filters.status}
          onChange={(e) => {
            setFilters((p) => ({ ...p, status: e.target.value }));
            setPage(0);
          }}
        >
          <option value="">All Statuses</option>
          {Object.entries(STATUS_MAP).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>

        <select
          className="input"
          aria-label="Filter by severity"
          style={{ width: 'auto', minHeight: 38, padding: '0.35rem 0.75rem' }}
          value={filters.severity}
          onChange={(e) => {
            setFilters((p) => ({ ...p, severity: e.target.value }));
            setPage(0);
          }}
        >
          <option value="">All Severities</option>
          {Object.keys(SEV_COLORS).map((sev) => (
            <option key={sev} value={sev}>
              {sev.charAt(0).toUpperCase() + sev.slice(1)}
            </option>
          ))}
        </select>
      </div>

      {/* Summary ledger strip */}
      <div className="metric-strip">
        {[
          { label: 'Total Incidents', count: summary.total, color: 'var(--text-bright)' },
          { label: 'Open', count: summary.open, color: 'var(--medium)' },
          { label: 'Investigating', count: summary.investigating, color: 'var(--accent-blue)' },
          { label: 'Resolved', count: summary.resolved, color: 'var(--accent-green)' },
        ].map(({ label, count, color }) => (
          <div key={label} className="metric-strip-cell">
            <span className="metric-strip-label">{label}</span>
            <strong className="metric-strip-value" style={{ color }}>
              {count}
            </strong>
          </div>
        ))}
      </div>

      {error && (
        <div style={{ marginBottom: '1.25rem' }}>
          <ErrorBanner title="Failed to load incidents" message={error} onRetry={fetchIncidents} />
        </div>
      )}

      {/* Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton" style={{ height: 60 }} />
            ))}
          </div>
        ) : incidents.length === 0 ? (
          <div className="empty-state" style={{ padding: '4rem 2rem' }}>
            <div className="empty-state-icon">
              <FileText size={36} />
            </div>
            <h3>No incidents found</h3>
            <p>{hasFilters ? 'No incidents match your current filters.' : 'Create an incident from an alert or using New Incident.'}</p>
          </div>
        ) : (
          <>
            <div className="desktop-table-wrap table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Incident</th>
                    <th>Severity</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {incidents.map((incident) => {
                    const sev = SEV_COLORS[incident.severity] || SEV_COLORS.low;
                    const stat = STATUS_MAP[incident.status] || STATUS_MAP.open;
                    const StatIcon = stat.icon;
                    const createdDate = parseTimestampSafe(incident.created_at);

                    return (
                      <tr key={incident.id}>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.875rem', marginBottom: '0.2rem' }}>
                            {incident.title}
                          </div>
                          {incident.description && (
                            <div
                              style={{
                                fontSize: '0.78rem',
                                color: 'var(--text-muted)',
                                maxWidth: 400,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {incident.description}
                            </div>
                          )}
                        </td>
                        <td>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '0.2rem 0.6rem',
                              background: sev.bg,
                              border: `1px solid ${sev.border}`,
                              borderRadius: 6,
                              color: sev.color,
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              letterSpacing: '0.03em',
                              textTransform: 'uppercase',
                            }}
                          >
                            {incident.severity}
                          </span>
                        </td>
                        <td>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              padding: '0.2rem 0.65rem',
                              background: stat.bg,
                              border: `1px solid ${stat.border}`,
                              borderRadius: 6,
                              color: stat.color,
                              fontSize: '0.78rem',
                              fontWeight: 600,
                            }}
                          >
                            <StatIcon size={11} />
                            {stat.label}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                            <Clock size={12} />
                            {createdDate ? formatDistanceToNow(createdDate, { addSuffix: true }) : '—'}
                          </div>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: '0.78rem' }}
                              onClick={() => openDetailModal(incident)}
                              aria-label={`View and update incident ${incident.title}`}
                            >
                              <Eye size={12} />
                              Inspect
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-icon btn-sm"
                              aria-label={`Delete incident ${incident.title}`}
                              onClick={() => setDeleteTarget(incident)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mobile-record-list">
              {incidents.map((incident) => {
                const sev = SEV_COLORS[incident.severity] || SEV_COLORS.low;
                const stat = STATUS_MAP[incident.status] || STATUS_MAP.open;
                const StatIcon = stat.icon;
                const createdDate = parseTimestampSafe(incident.created_at);

                return (
                  <article key={incident.id} className="mobile-record-card">
                    <div className="mobile-record-head">
                      <strong style={{ color: 'var(--text-bright)', fontSize: '0.9rem' }}>{incident.title}</strong>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          padding: '0.18rem 0.55rem',
                          background: sev.bg,
                          border: `1px solid ${sev.border}`,
                          borderRadius: 5,
                          color: sev.color,
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                        }}
                      >
                        {incident.severity}
                      </span>
                    </div>
                    {incident.description && (
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0 }}>{incident.description}</p>
                    )}
                    <div className="mobile-record-meta">
                      <span style={{ color: stat.color, display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                        <StatIcon size={11} />
                        {stat.label}
                      </span>
                      <span>{createdDate ? formatDistanceToNow(createdDate, { addSuffix: true }) : '—'}</span>
                    </div>
                    <div className="mobile-record-actions">
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => openDetailModal(incident)}>
                        <Eye size={13} /> Inspect
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        aria-label={`Delete incident ${incident.title}`}
                        onClick={() => setDeleteTarget(incident)}
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>

      {total > LIMIT && (
        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', marginTop: '1.25rem' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={page === 0}
          >
            ← Prev
          </button>
          <span style={{ padding: '0.4rem 0.75rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Page {page + 1} of {Math.ceil(total / LIMIT)} ({total} total)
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

      {/* Create Incident Modal */}
      {showCreate && (
        <div className="modal-overlay" onClick={() => !creating && setShowCreate(false)}>
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-incident-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 id="create-incident-title" className="modal-title">Record Security Incident</h2>
              <button type="button" className="btn btn-secondary btn-icon" aria-label="Close modal" onClick={() => setShowCreate(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateIncident} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div>
                <label className="field-label" htmlFor="inc-title">Title *</label>
                <input
                  id="inc-title"
                  className="input"
                  maxLength={200}
                  value={createForm.title}
                  onChange={(e) => setCreateForm((f) => ({ ...f, title: e.target.value }))}
                  required
                  placeholder="Summary of the incident"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="inc-severity">Severity</label>
                <select
                  id="inc-severity"
                  className="input"
                  value={createForm.severity}
                  onChange={(e) => setCreateForm((f) => ({ ...f, severity: e.target.value }))}
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="inc-desc">Description</label>
                <textarea
                  id="inc-desc"
                  className="input"
                  rows={3}
                  value={createForm.description}
                  onChange={(e) => setCreateForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Observed evidence, affected service, or trigger details"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="inc-notes">Initial Notes</label>
                <textarea
                  id="inc-notes"
                  className="input"
                  rows={2}
                  value={createForm.notes}
                  onChange={(e) => setCreateForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Containment or follow-up notes"
                />
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)} disabled={creating}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={creating}>
                  {creating ? 'Recording…' : 'Create Incident'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Inspect & Update Incident Modal */}
      {selectedIncident && (
        <div className="modal-overlay" onClick={() => !savingEdit && setSelectedIncident(null)}>
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="incident-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <h2 id="incident-modal-title" className="modal-title">
                Incident details
              </h2>
              <button
                type="button"
                className="btn btn-secondary btn-icon"
                aria-label="Close incident details"
                onClick={() => setSelectedIncident(null)}
              >
                <X size={18} />
              </button>
            </div>

            <h3 style={{ marginBottom: 10 }}>{selectedIncident.title}</h3>
            <p style={{ marginBottom: 18, fontSize: '0.9rem' }}>
              {selectedIncident.description || 'No description has been recorded for this incident.'}
            </p>

            <dl className="incident-detail-grid">
              <div>
                <dt>Severity</dt>
                <dd>
                  <span className={`badge badge-${selectedIncident.severity}`}>{selectedIncident.severity}</span>
                </dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>
                  {selectedIncident.created_at
                    ? parseTimestampSafe(selectedIncident.created_at)?.toLocaleString() || 'Unknown'
                    : 'Unknown'}
                </dd>
              </div>
              <div>
                <dt>Linked Alerts</dt>
                <dd>{Array.isArray(selectedIncident.alert_ids) ? selectedIncident.alert_ids.length : 0}</dd>
              </div>
              <div>
                <dt>Resolved At</dt>
                <dd>
                  {selectedIncident.resolved_at
                    ? parseTimestampSafe(selectedIncident.resolved_at)?.toLocaleString()
                    : 'Unresolved'}
                </dd>
              </div>
            </dl>

            <form onSubmit={handleSaveIncident} style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="responsive-two">
                <div>
                  <label className="field-label" htmlFor="edit-inc-status">Status</label>
                  <select
                    id="edit-inc-status"
                    className="input"
                    value={editForm.status}
                    onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}
                  >
                    {Object.entries(STATUS_MAP).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label" htmlFor="edit-inc-assigned">Assigned To</label>
                  <input
                    id="edit-inc-assigned"
                    className="input"
                    value={editForm.assigned_to}
                    onChange={(e) => setEditForm((f) => ({ ...f, assigned_to: e.target.value }))}
                    placeholder="Owner username"
                  />
                </div>
              </div>

              <div>
                <label className="field-label" htmlFor="edit-inc-notes">Investigation Notes</label>
                <textarea
                  id="edit-inc-notes"
                  className="input"
                  rows={3}
                  value={editForm.notes}
                  onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Document verified findings and containment steps..."
                />
              </div>

              {Array.isArray(selectedIncident.timeline) && selectedIncident.timeline.length > 0 && (
                <div className="incident-notes">
                  <strong>Recorded Activity Timeline</strong>
                  <ul>
                    {selectedIncident.timeline.map((item, i) => (
                      <li key={i}>
                        {item.event || 'Event'}
                        {item.time ? ` · ${new Date(item.time).toLocaleString()}` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => setDeleteTarget(selectedIncident)}
                  disabled={savingEdit}
                >
                  Delete
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setSelectedIncident(null)} disabled={savingEdit}>
                  Close
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                  {savingEdit ? 'Saving…' : 'Save Updates'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete incident "${deleteTarget?.title}"?`}
        description="Permanently deletes this incident record and its investigation timeline."
        confirmLabel="Delete Incident"
        variant="danger"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
