import React, { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  Plus,
  Trash2,
  RefreshCw,
  Search,
  AlertTriangle,
  Clock,
  User,
  CheckCircle,
  XCircle,
  Plug,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { blockedIpsApi, applicationsApi } from '../api/client';
import { parseTimestampSafe } from '../components/alerts/AlertCard';
import ConfirmDialog from '../components/common/ConfirmDialog';
import ErrorBanner from '../components/common/ErrorBanner';

function timeAgo(dateStr) {
  const dt = parseTimestampSafe(dateStr);
  if (!dt) return 'Never';
  const s = Math.max(0, Math.floor((Date.now() - dt.getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function BlockedIPs() {
  const [blockedIPs, setBlockedIPs] = useState([]);
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ ip_address: '', reason: '', application_id: '', expires_at: '' });
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState('active');
  const [unblockTarget, setUnblockTarget] = useState(null);
  const [unblocking, setUnblocking] = useState(false);

  const [checkIpInput, setCheckIpInput] = useState('');
  const [checkResult, setCheckResult] = useState(null);
  const [checkingIp, setCheckingIp] = useState(false);

  useEffect(() => {
    applicationsApi
      .getAll()
      .then((res) => setApps(res.applications || []))
      .catch(() => {});
  }, []);

  const fetchBlockedIPs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await blockedIpsApi.getAll(filter !== 'all' ? { active: filter === 'active' } : {});
      setBlockedIPs(data.blocked_ips || []);
    } catch (err) {
      setError(err.message || 'Failed to load blocked IPs.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    fetchBlockedIPs();
  }, [fetchBlockedIPs]);

  const handleBlock = async (e) => {
    e.preventDefault();
    if (!form.ip_address.trim()) return toast.error('IP address is required');
    setAdding(true);
    try {
      await blockedIpsApi.block({
        ip_address: form.ip_address.trim(),
        reason: form.reason.trim() || 'Manual block',
        application_id: form.application_id || null,
        expires_at: form.expires_at ? new Date(form.expires_at).toISOString() : null,
      });
      toast.success(`IP ${form.ip_address.trim()} recorded on blocklist`);
      setForm({ ip_address: '', reason: '', application_id: '', expires_at: '' });
      setShowAdd(false);
      await fetchBlockedIPs();
    } catch (err) {
      toast.error(err.message || 'Failed to block IP');
    } finally {
      setAdding(false);
    }
  };

  const handleConfirmUnblock = async () => {
    if (!unblockTarget) return;
    setUnblocking(true);
    try {
      await blockedIpsApi.unblock(unblockTarget.id);
      toast.success(`IP ${unblockTarget.ip_address} unblocked`);
      setUnblockTarget(null);
      await fetchBlockedIPs();
    } catch (err) {
      toast.error(err.message || 'Failed to unblock IP');
    } finally {
      setUnblocking(false);
    }
  };

  const handleCheckIp = async (e) => {
    e.preventDefault();
    const target = checkIpInput.trim();
    if (!target) return;
    setCheckingIp(true);
    try {
      const res = await blockedIpsApi.check(target);
      setCheckResult({ ip: target, ...res });
    } catch (err) {
      setCheckResult({ ip: target, error: err.message || 'Check failed' });
    } finally {
      setCheckingIp(false);
    }
  };

  const filtered = blockedIPs.filter(
    (b) =>
      b.ip_address?.toLowerCase().includes(search.toLowerCase()) ||
      b.reason?.toLowerCase().includes(search.toLowerCase()) ||
      b.blocked_by?.toLowerCase().includes(search.toLowerCase()) ||
      b.source_app?.toLowerCase().includes(search.toLowerCase())
  );

  const activeCount = blockedIPs.filter((b) => Number(b.is_active) === 1).length;

  return (
    <div style={{ maxWidth: 1120 }}>
      <div className="page-header">
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Shield size={21} style={{ color: 'var(--critical)' }} />
            Blocked IPs
          </h1>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Maintain IP blocklist records for external firewall, proxy, or application middleware checks
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button type="button" className="btn btn-secondary btn-icon" onClick={fetchBlockedIPs} title="Refresh" aria-label="Refresh blocked IPs">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
          <button type="button" id="block-ip-btn" className="btn btn-primary" onClick={() => setShowAdd((v) => !v)}>
            <Plus size={16} />
            Block IP
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="keys-summary" style={{ marginBottom: '1.25rem' }}>
        <div>
          <span>Active Records</span>
          <strong style={{ color: 'var(--critical)' }}>{activeCount}</strong>
        </div>
        <div>
          <span>Displayed Entries</span>
          <strong>{blockedIPs.length}</strong>
        </div>
        <div>
          <span>Inactive / Expired</span>
          <strong style={{ color: 'var(--accent-green)' }}>
            {blockedIPs.filter((b) => Number(b.is_active) !== 1).length}
          </strong>
        </div>
      </div>

      {/* Add IP Form */}
      {showAdd && (
        <div className="card" style={{ padding: '1.25rem', marginBottom: '1.25rem', borderColor: 'var(--border-bright)' }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Plus size={16} style={{ color: 'var(--accent-blue)' }} />
            Add IP to Blocklist
          </h3>
          <form onSubmit={handleBlock} style={{ display: 'grid', gap: '0.85rem' }}>
            <div className="responsive-two">
              <div>
                <label className="field-label" htmlFor="block-ip-input">IPv4 or IPv6 Address *</label>
                <input
                  id="block-ip-input"
                  className="input"
                  type="text"
                  placeholder="e.g. 203.0.113.45 or 2001:db8::1"
                  value={form.ip_address}
                  onChange={(e) => setForm((f) => ({ ...f, ip_address: e.target.value }))}
                  required
                  autoFocus
                />
              </div>
              <div>
                <label className="field-label" htmlFor="block-ip-app">Associated Application (optional)</label>
                <select
                  id="block-ip-app"
                  className="input"
                  value={form.application_id}
                  onChange={(e) => setForm((f) => ({ ...f, application_id: e.target.value }))}
                >
                  <option value="">Global / All Applications</option>
                  {apps.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="responsive-two">
              <div>
                <label className="field-label" htmlFor="block-ip-reason">Reason</label>
                <input
                  id="block-ip-reason"
                  className="input"
                  type="text"
                  placeholder="e.g. Repeated failed logins"
                  value={form.reason}
                  onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="block-ip-expires">
                  <Clock size={11} style={{ display: 'inline', marginRight: 4 }} />
                  Expires (optional)
                </label>
                <input
                  id="block-ip-expires"
                  className="input"
                  type="datetime-local"
                  value={form.expires_at}
                  onChange={(e) => setForm((f) => ({ ...f, expires_at: e.target.value }))}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowAdd(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={adding}>
                {adding ? 'Recording…' : 'Block IP'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Search & Filter */}
      <div className="filters-bar" style={{ marginBottom: '1rem' }}>
        <div className="input-group" style={{ flex: '1 1 220px', minWidth: 0 }}>
          <Search size={14} className="input-icon" />
          <input
            className="input"
            aria-label="Search blocked IPs"
            type="text"
            placeholder="Search by IP, application, reason, or owner..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ paddingLeft: '2.25rem' }}
          />
        </div>
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          {['active', 'inactive', 'all'].map((f) => (
            <button
              type="button"
              key={f}
              className={`btn btn-sm ${filter === f ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setFilter(f)}
              style={{ textTransform: 'capitalize' }}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div style={{ marginBottom: '1rem' }}>
          <ErrorBanner title="Failed to load blocked IPs" message={error} onRetry={fetchBlockedIPs} />
        </div>
      )}

      {/* Records: Desktop Table + Mobile Card List */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton" style={{ height: 52 }} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state" style={{ padding: '3rem' }}>
            <div className="empty-state-icon">
              <Shield size={32} />
            </div>
            <h3>No blocked IP records</h3>
            <p>{search ? 'No entries match your search.' : 'Click "Block IP" to add an IP address to the blocklist.'}</p>
          </div>
        ) : (
          <>
            <div className="desktop-table-wrap responsive-scroll-table">
              <table>
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>IP Address</th>
                    <th>Application</th>
                    <th>Reason</th>
                    <th>Recorded By</th>
                    <th>Recorded</th>
                    <th>Expires</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((entry) => {
                    const isActive = Number(entry.is_active) === 1;
                    return (
                      <tr key={entry.id}>
                        <td>
                          <span className={`badge ${isActive ? 'badge-critical' : 'badge-resolved'}`}>
                            {isActive ? <XCircle size={11} /> : <CheckCircle size={11} />}
                            {isActive ? 'Blocked' : 'Inactive'}
                          </span>
                        </td>
                        <td>
                          <code
                            className="font-mono"
                            style={{
                              fontSize: '0.84rem',
                              fontWeight: 700,
                              color: isActive ? 'var(--critical)' : 'var(--text-secondary)',
                            }}
                          >
                            {entry.ip_address}
                          </code>
                        </td>
                        <td>{entry.source_app || 'Global'}</td>
                        <td style={{ maxWidth: 220 }}>{entry.reason || '—'}</td>
                        <td>
                          <div className="meta-with-icon" style={{ fontSize: '0.8rem' }}>
                            <User size={12} />
                            <span>{entry.blocked_by || 'system'}</span>
                          </div>
                        </td>
                        <td style={{ fontSize: '0.8rem' }}>{timeAgo(entry.created_at)}</td>
                        <td style={{ fontSize: '0.8rem', color: entry.expires_at ? 'var(--accent-blue)' : 'var(--text-muted)' }}>
                          {entry.expires_at ? new Date(entry.expires_at).toLocaleDateString() : 'Never'}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {isActive && (
                            <button
                              type="button"
                              className="btn btn-danger btn-icon btn-sm"
                              onClick={() => setUnblockTarget(entry)}
                              title={`Unblock ${entry.ip_address}`}
                              aria-label={`Unblock ${entry.ip_address}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mobile-record-list">
              {filtered.map((entry) => {
                const isActive = Number(entry.is_active) === 1;
                return (
                  <article key={entry.id} className="mobile-record-card">
                    <div className="mobile-record-head">
                      <code
                        className="font-mono"
                        style={{
                          fontSize: '0.9rem',
                          fontWeight: 700,
                          color: isActive ? 'var(--critical)' : 'var(--text-secondary)',
                        }}
                      >
                        {entry.ip_address}
                      </code>
                      <span className={`badge ${isActive ? 'badge-critical' : 'badge-resolved'}`}>
                        {isActive ? <XCircle size={11} /> : <CheckCircle size={11} />}
                        {isActive ? 'Blocked' : 'Inactive'}
                      </span>
                    </div>
                    {entry.reason && (
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0 }}>{entry.reason}</p>
                    )}
                    <div className="mobile-record-meta">
                      <span>App: {entry.source_app || 'Global'}</span>
                      <span>By: {entry.blocked_by || 'system'}</span>
                      <span>{timeAgo(entry.created_at)}</span>
                      <span>Expires: {entry.expires_at ? new Date(entry.expires_at).toLocaleDateString() : 'Never'}</span>
                    </div>
                    {isActive && (
                      <div className="mobile-record-actions">
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => setUnblockTarget(entry)}
                        >
                          <Trash2 size={13} /> Unblock IP
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Live Check Lookup */}
      <div className="card" style={{ marginTop: '1rem' }}>
        <h3 style={{ fontSize: '0.94rem', fontWeight: 650, color: 'var(--text-bright)', marginBottom: '0.5rem' }}>
          Verify middleware lookup (<code>GET /api/blocked-ips/check/:ip</code>)
        </h3>
        <form onSubmit={handleCheckIp} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.65rem' }}>
          <input
            className="input"
            style={{ flex: '1 1 220px' }}
            placeholder="Enter IP to query blocklist status..."
            value={checkIpInput}
            onChange={(e) => setCheckIpInput(e.target.value)}
            aria-label="IP address to check"
          />
          <button type="submit" className="btn btn-secondary" disabled={checkingIp}>
            <Plug size={15} />
            {checkingIp ? 'Checking…' : 'Check IP'}
          </button>
        </form>
        {checkResult && (
          <p role="status" className={checkResult.error || checkResult.blocked ? 'key-test-bad' : 'key-test-ok'}>
            {checkResult.error
              ? checkResult.error
              : checkResult.blocked
              ? `Blocked (${checkResult.reason || 'Recorded'})`
              : `${checkResult.ip} is not currently blocked`}
          </p>
        )}
      </div>

      {/* Scope clarification */}
      <div
        className="card"
        style={{
          marginTop: '1rem',
          padding: '0.95rem 1.15rem',
          background: 'var(--bg-secondary)',
          borderColor: 'var(--border)',
          display: 'flex',
          gap: '0.65rem',
          alignItems: 'flex-start',
        }}
      >
        <AlertTriangle size={16} style={{ color: 'var(--accent-blue)', flexShrink: 0, marginTop: 2 }} />
        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0 }}>
          <strong>Enforcement scope:</strong> NeuroShield records and expires blocklist entries in PostgreSQL; it does not reconfigure external network firewalls directly. Your proxy or application middleware enforces blocks by querying{' '}
          <code>GET /api/blocked-ips/check/:ip</code> with an active <code>X-API-Key</code>.
        </p>
      </div>

      <ConfirmDialog
        open={Boolean(unblockTarget)}
        title={`Unblock IP ${unblockTarget?.ip_address}?`}
        description="Marks this IP inactive on the blocklist so middleware checks immediately return blocked: false."
        confirmLabel="Unblock IP"
        variant="primary"
        busy={unblocking}
        onConfirm={handleConfirmUnblock}
        onCancel={() => setUnblockTarget(null)}
      />
    </div>
  );
}
