import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { applicationsApi } from '../api/client';
import ConfirmDialog from '../components/common/ConfirmDialog';
import ErrorBanner from '../components/common/ErrorBanner';
import {
  Globe,
  Plus,
  Trash2,
  CheckCircle,
  Key,
  RefreshCw,
  X,
  Copy,
  Pencil,
  Power,
  ArrowUpRight,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import toast from 'react-hot-toast';

const APP_TYPES = ['web', 'api', 'mobile', 'banking', 'ecommerce', 'saas', 'other'];

function AppFormModal({ initialApp = null, onClose, onSaved }) {
  const isEdit = Boolean(initialApp);
  const [form, setForm] = useState({
    name: initialApp?.name || '',
    description: initialApp?.description || '',
    url: initialApp?.url || '',
    type: initialApp?.type || 'web',
    status: initialApp?.status || 'active',
  });
  const [loading, setLoading] = useState(false);
  const [keyInfo, setKeyInfo] = useState(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [loading, onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Application name is required');
      return;
    }
    setLoading(true);
    try {
      if (isEdit) {
        await applicationsApi.updateApplication(initialApp.id, {
          name: form.name.trim(),
          description: form.description.trim(),
          url: form.url.trim(),
          type: form.type,
          status: form.status,
        });
        toast.success('Application updated');
        onSaved?.();
        onClose();
      } else {
        const appRes = await applicationsApi.createApplication({
          name: form.name.trim(),
          description: form.description.trim(),
          url: form.url.trim(),
          type: form.type,
        });
        setKeyInfo(appRes.key);
        toast.success('Application registered');
        onSaved?.();
      }
    } catch (err) {
      toast.error(err.message || 'Operation failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={() => !loading && onClose()}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="app-modal-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="app-modal-title" className="modal-title">
            {keyInfo ? 'Application Registered' : isEdit ? 'Edit Application' : 'Register New Application'}
          </h2>
          <button type="button" className="btn btn-secondary btn-icon" aria-label="Close modal" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {!keyInfo ? (
          <form onSubmit={handleSubmit}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label className="field-label" htmlFor="app-name">Application Name *</label>
                <input
                  id="app-name"
                  className="input"
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Customer Portal API"
                  required
                />
              </div>
              <div>
                <label className="field-label" htmlFor="app-desc">Description</label>
                <input
                  id="app-desc"
                  className="input"
                  maxLength={500}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Brief service description"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="app-url">Base URL</label>
                <input
                  id="app-url"
                  className="input"
                  maxLength={500}
                  value={form.url}
                  onChange={(e) => setForm((p) => ({ ...p, url: e.target.value }))}
                  placeholder="https://example.com"
                />
              </div>
              <div className={isEdit ? 'responsive-two' : ''}>
                <div>
                  <label className="field-label" htmlFor="app-type">Type</label>
                  <select
                    id="app-type"
                    className="input"
                    value={form.type}
                    onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
                  >
                    {APP_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                {isEdit && !initialApp?.is_internal && (
                  <div>
                    <label className="field-label" htmlFor="app-status">Status</label>
                    <select
                      id="app-status"
                      className="input"
                      value={form.status}
                      onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                    >
                      <option value="active">active</option>
                      <option value="inactive">inactive</option>
                    </select>
                  </div>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? <RefreshCw size={14} className="animate-spin" /> : isEdit ? <CheckCircle size={14} /> : <Plus size={14} />}
                {isEdit ? 'Save changes' : 'Register'}
              </button>
            </div>
          </form>
        ) : (
          <div>
            <div
              style={{
                padding: '1rem',
                background: 'var(--low-dim)',
                border: '1px solid var(--low-border)',
                borderRadius: 'var(--radius-sm)',
                marginBottom: '1rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.6rem', color: 'var(--accent-green)' }}>
                <CheckCircle size={18} />
                <strong>One-time API key generated</strong>
              </div>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
                Copy and store this key securely now. For security, NeuroShield stores only its hash and cannot reveal this secret again.
              </p>
              <code className="generated-key">{keyInfo.key_value}</code>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ marginTop: '0.6rem' }}
                onClick={() => {
                  navigator.clipboard
                    .writeText(keyInfo.key_value)
                    .then(() => toast.success('API key copied'))
                    .catch(() => toast.error('Copy failed. Select the key manually.'));
                }}
              >
                <Copy size={14} /> Copy API Key
              </button>
            </div>

            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              <strong style={{ color: 'var(--text-primary)' }}>Integration header:</strong>
              <br />
              <code>X-API-Key: {keyInfo.key_value}</code>
              <br />
              <br />
              Endpoint: <code>POST /api/ingest/log</code>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-primary" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export default function Applications() {
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalApp, setModalApp] = useState(undefined); // undefined=closed, null=new, object=edit
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const fetchApps = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await applicationsApi.getApplications();
      setApps(res.applications || []);
    } catch (err) {
      setError(err.message || 'Failed to load applications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchApps();
  }, [fetchApps]);

  const handleToggleStatus = async (app) => {
    const nextStatus = app.status === 'active' ? 'inactive' : 'active';
    setBusyId(app.id);
    try {
      await applicationsApi.updateApplication(app.id, { status: nextStatus });
      toast.success(
        nextStatus === 'inactive'
          ? `${app.name} disabled and its API keys deactivated`
          : `${app.name} activated`
      );
      await fetchApps();
    } catch (err) {
      toast.error(err.message || 'Failed to update application status');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await applicationsApi.deleteApplication(deleteTarget.id);
      toast.success('Application removed; historical logs and alerts preserved');
      setDeleteTarget(null);
      await fetchApps();
    } catch (err) {
      toast.error(err.message || 'Failed to remove application');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="console-kicker">INTEGRATION / APPLICATIONS</div>
          <h1>Connected Applications</h1>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
            Register, configure, and monitor applications feeding telemetry into NeuroShield
          </p>
        </div>
        <div>
          <button type="button" className="btn btn-secondary" onClick={fetchApps} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setModalApp(null)}>
            <Plus size={16} />
            Register Application
          </button>
        </div>
      </div>

      {error && (
        <div style={{ marginBottom: '1.25rem' }}>
          <ErrorBanner title="Could not load applications" message={error} onRetry={fetchApps} />
        </div>
      )}

      {loading ? (
        <div className="responsive-app-grid">
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: 220, borderRadius: 'var(--radius-lg)' }} />
          ))}
        </div>
      ) : apps.length === 0 ? (
        <div className="empty-state card">
          <div className="empty-state-icon">
            <Globe size={40} strokeWidth={1.6} />
          </div>
          <h3>No applications connected</h3>
          <p>Register an application to receive an API ingestion key.</p>
          <button type="button" className="btn btn-primary" style={{ marginTop: '1rem' }} onClick={() => setModalApp(null)}>
            <Plus size={14} /> Register Application
          </button>
        </div>
      ) : (
        <div className="responsive-app-grid">
          {apps.map((app) => {
            const isActive = app.status === 'active';
            const activeKeyCount = app.api_keys?.filter((k) => Number(k.is_active) === 1).length || 0;

            return (
              <div key={app.id} className="card" style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                {Boolean(app.is_internal) && (
                  <span className="badge badge-info" style={{ position: 'absolute', top: '1rem', right: '1rem' }}>
                    Internal
                  </span>
                )}

                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--accent-blue-dim)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Globe size={20} color="var(--accent-blue)" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0, paddingRight: app.is_internal ? 64 : 0 }}>
                    <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>{app.name}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>
                      {app.description || app.url || 'No description'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span className={`badge ${isActive ? 'badge-active' : 'badge-resolved'}`}>● {app.status}</span>
                  <span className="badge badge-info">{app.type}</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div style={{ textAlign: 'center', padding: '0.55rem', background: 'var(--bg-secondary)', borderRadius: 6 }}>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--accent-blue)', fontVariantNumeric: 'tabular-nums' }}>
                      {app.total_alerts || 0}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Total Alerts</div>
                  </div>
                  <div style={{ textAlign: 'center', padding: '0.55rem', background: 'var(--bg-secondary)', borderRadius: 6 }}>
                    <div
                      style={{
                        fontSize: '1.25rem',
                        fontWeight: 800,
                        color: app.critical_alerts > 0 ? 'var(--critical)' : 'var(--text-secondary)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {app.critical_alerts || 0}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Critical</div>
                  </div>
                </div>

                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Key size={12} /> {activeKeyCount} active key(s)
                  </span>
                  <span>
                    {app.last_seen ? `Seen ${formatDistanceToNow(new Date(app.last_seen), { addSuffix: true })}` : 'No events yet'}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: 'auto', paddingTop: 4 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalApp(app)}>
                    <Pencil size={13} /> Edit
                  </button>
                  <Link to="/apikeys" className="btn btn-secondary btn-sm">
                    Keys <ArrowUpRight size={13} />
                  </Link>
                  {!app.is_internal && (
                    <>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busyId === app.id}
                        onClick={() => handleToggleStatus(app)}
                      >
                        <Power size={13} /> {isActive ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-icon btn-sm"
                        aria-label={`Remove ${app.name}`}
                        disabled={busyId === app.id}
                        onClick={() => setDeleteTarget(app)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalApp !== undefined && (
        <AppFormModal initialApp={modalApp} onClose={() => setModalApp(undefined)} onSaved={fetchApps} />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Remove "${deleteTarget?.name}"?`}
        description="Removing this application immediately deactivates all associated API keys so no further logs can be ingested. Historical alerts and logs are preserved for audit continuity."
        confirmLabel="Remove Application"
        variant="danger"
        busy={Boolean(busyId)}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
