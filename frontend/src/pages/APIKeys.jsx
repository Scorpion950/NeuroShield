import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiKeysApi, applicationsApi } from '../api/client';
import ConfirmDialog from '../components/common/ConfirmDialog';
import ErrorBanner from '../components/common/ErrorBanner';
import {
  KeyRound,
  Plus,
  Copy,
  Check,
  RefreshCw,
  Shield,
  X,
  Plug,
  CircleCheck,
  CircleX,
  ArrowUpRight,
  Trash2,
  RotateCw,
  Lock,
} from 'lucide-react';
import toast from 'react-hot-toast';

const BLANK_FORM = { name: '', application_id: '', expires_at: '' };
const formatDate = (value) => (value ? new Date(value).toLocaleString() : 'Never');

export default function APIKeys() {
  const [keys, setKeys] = useState([]);
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(BLANK_FORM);
  const [showCreate, setShowCreate] = useState(false);
  const [oneTimeSecret, setOneTimeSecret] = useState(null);
  // Holds newly created/rotated secrets in transient component memory ONLY until closed/navigated away
  const [sessionSecrets, setSessionSecrets] = useState({});
  const [verifyInputs, setVerifyInputs] = useState({});
  const [verifyRowOpen, setVerifyRowOpen] = useState(null);
  const [standaloneVerifyKey, setStandaloneVerifyKey] = useState('');
  const [standaloneResult, setStandaloneResult] = useState(null);
  const [busy, setBusy] = useState(null);
  const [results, setResults] = useState({});
  const [confirmState, setConfirmState] = useState(null);
  const [copiedExample, setCopiedExample] = useState(false);

  const integrationSnippet = `# curl\ncurl -X POST "${window.location.origin}/api/ingest/log" \\\n  -H "X-API-Key: YOUR_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"level":"info","message":"Application health check"}'\n\n# PowerShell\nInvoke-RestMethod -Method Post -Uri "${window.location.origin}/api/ingest/log" \\\n  -Headers @{ "X-API-Key" = "YOUR_API_KEY" } \\\n  -ContentType "application/json" \\\n  -Body '{"level":"info","message":"Application health check"}'`;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [k, a] = await Promise.all([apiKeysApi.getAll(), applicationsApi.getAll()]);
      const keyList = k.apiKeys ?? k.keys;
      if (!Array.isArray(keyList) || !Array.isArray(a.applications)) {
        throw new Error('Unexpected server response.');
      }
      setKeys(keyList);
      setApps(a.applications);
    } catch (err) {
      setError(err.message || 'Unable to load API keys.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const copySecret = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied API key to clipboard');
    } catch {
      toast.error('Clipboard unavailable. Select and copy the key manually.');
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setBusy('create');
    try {
      const payload = {
        name: form.name.trim(),
        application_id: form.application_id,
        ...(form.expires_at ? { expires_at: new Date(form.expires_at).toISOString() } : {}),
      };
      const res = await apiKeysApi.createKey(payload);
      if (!res.key?.key_value) {
        throw new Error('Key was not returned by the server. Refresh before retrying.');
      }
      setOneTimeSecret(res.key);
      setSessionSecrets((prev) => ({ ...prev, [res.key.id]: res.key.key_value }));
      setShowCreate(false);
      setForm(BLANK_FORM);
      toast.success('API key generated');
      await load();
    } catch (err) {
      toast.error(err.message || 'Could not generate key');
    } finally {
      setBusy(null);
    }
  };

  const verifyCredential = async (keyId, rawKey, expectedAppId = null) => {
    const trimmed = (rawKey || '').trim();
    if (!trimmed) {
      const msg = 'Enter an API key to verify.';
      if (keyId) setResults((r) => ({ ...r, [keyId]: { ok: false, message: msg } }));
      else setStandaloneResult({ ok: false, message: msg });
      return;
    }

    setBusy(keyId || 'standalone-verify');
    try {
      const response = await apiKeysApi.verifyKey(trimmed);
      if (!response.success || !response.application?.id) {
        throw new Error('Unexpected verification response from server.');
      }
      if (expectedAppId && response.application.id !== expectedAppId) {
        throw new Error(`This key belongs to "${response.application.name}", not this record.`);
      }
      const successPayload = {
        ok: true,
        message: `Verified (HTTP 200) · Application: ${response.application.name}`,
      };
      if (keyId) {
        setResults((r) => ({ ...r, [keyId]: successPayload }));
        setVerifyRowOpen(null);
      } else {
        setStandaloneResult(successPayload);
      }
      await load();
    } catch (err) {
      const statusText = err.status ? ` (HTTP ${err.status})` : '';
      const errPayload = {
        ok: false,
        message: `${err.message || 'Verification failed'}${statusText}`,
      };
      if (keyId) setResults((r) => ({ ...r, [keyId]: errPayload }));
      else setStandaloneResult(errPayload);
    } finally {
      setBusy(null);
    }
  };

  const executeConfirmedAction = async () => {
    if (!confirmState) return;
    const { key, action } = confirmState;
    setBusy(key.id);
    try {
      if (action === 'rotate') {
        const res = await apiKeysApi.rotateKey(key.id);
        if (!res.key?.key_value) throw new Error('New key was not returned.');
        setOneTimeSecret(res.key);
        setSessionSecrets((prev) => {
          const next = { ...prev };
          delete next[key.id];
          next[res.key.id] = res.key.key_value;
          return next;
        });
        toast.success('Key rotated; previous key revoked');
      } else if (action === 'revoke') {
        await apiKeysApi.revokeKey(key.id);
        toast.success('API key revoked');
      } else if (action === 'activate') {
        await apiKeysApi.activateKey(key.id);
        toast.success('API key activated');
      } else if (action === 'delete') {
        await apiKeysApi.deleteKey(key.id);
        toast.success('API key deleted');
      }
      setResults((r) => {
        const next = { ...r };
        delete next[key.id];
        return next;
      });
      setConfirmState(null);
      await load();
    } catch (err) {
      toast.error(err.message || 'Could not update API key');
    } finally {
      setBusy(null);
    }
  };

  const activeApps = apps.filter((a) => a.status === 'active');
  const activeKeyCount = keys.filter(
    (k) =>
      Number(k.is_active) === 1 &&
      (!k.expires_at || new Date(k.expires_at).getTime() > Date.now()) &&
      apps.some((a) => a.id === k.application_id && a.status === 'active')
  ).length;
  const revokedCount = keys.filter((k) => Number(k.is_active) !== 1).length;

  return (
    <div className="keys-page">
      <div className="page-header">
        <div>
          <h1>API keys</h1>
          <p>Issue, rotate, verify, and revoke SHA-256 hashed credentials for application log ingestion.</p>
        </div>
        <div>
          <button type="button" className="btn btn-secondary" disabled={loading} onClick={load}>
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setShowCreate((v) => !v)}>
            <Plus size={16} />
            Generate key
          </button>
        </div>
      </div>

      {/* Summary Bar */}
      <div className="keys-summary">
        <div>
          <span>Active keys</span>
          <strong>{activeKeyCount}</strong>
        </div>
        <div>
          <span>Revoked keys</span>
          <strong>{revokedCount}</strong>
        </div>
        <div>
          <span>Active applications</span>
          <strong>{activeApps.length}</strong>
        </div>
      </div>

      {error && (
        <div style={{ marginBottom: '1.25rem' }}>
          <ErrorBanner title="Could not load credentials" message={error} onRetry={load} />
        </div>
      )}

      {/* Create Key Form */}
      {showCreate && (
        <form className="card key-form" onSubmit={handleCreate}>
          <div className="key-title">
            <h2>Generate an ingestion credential</h2>
            <button
              type="button"
              className="btn btn-secondary btn-icon"
              aria-label="Close generate key form"
              onClick={() => setShowCreate(false)}
            >
              <X size={18} />
            </button>
          </div>
          <div className="responsive-two">
            <label>
              Key name
              <input
                className="input"
                value={form.name}
                maxLength={120}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
                placeholder="e.g. Production Ingestion"
              />
            </label>
            <label>
              Application
              <select
                className="input"
                required
                value={form.application_id}
                onChange={(e) => setForm((f) => ({ ...f, application_id: e.target.value }))}
              >
                <option value="">Select active application</option>
                {activeApps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label style={{ maxWidth: 320, marginBottom: '1rem' }}>
            Expiration (optional)
            <input
              type="datetime-local"
              className="input"
              value={form.expires_at}
              onChange={(e) => setForm((f) => ({ ...f, expires_at: e.target.value }))}
            />
          </label>
          {!activeApps.length && (
            <p style={{ marginBottom: '1rem', fontSize: '0.85rem' }}>
              Register an active application first. <Link to="/applications">Manage applications</Link>
            </p>
          )}
          <button className="btn btn-primary" disabled={busy !== null || !activeApps.length} type="submit">
            <KeyRound size={16} />
            {busy === 'create' ? 'Generating…' : 'Generate key'}
          </button>
        </form>
      )}

      {/* One-time secret reveal */}
      {oneTimeSecret && (
        <section className="card key-created" role="status" style={{ borderColor: 'var(--accent-blue)' }}>
          <div className="key-title">
            <h2 style={{ color: 'var(--accent-green)' }}>
              <Check size={19} /> Save your new API key now
            </h2>
            <button
              type="button"
              className="btn btn-secondary btn-icon"
              aria-label="Dismiss one-time key display"
              onClick={() => setOneTimeSecret(null)}
            >
              <X size={18} />
            </button>
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            NeuroShield stores only a cryptographic SHA-256 hash after creation. This raw key will not be shown again once dismissed.
          </p>
          <code className="generated-key">{oneTimeSecret.key_value}</code>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary" onClick={() => copySecret(oneTimeSecret.key_value)}>
              <Copy size={16} />
              Copy key
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy !== null}
              onClick={() => verifyCredential(oneTimeSecret.id, oneTimeSecret.key_value, oneTimeSecret.application_id)}
            >
              <Plug size={16} />
              Test connection now
            </button>
          </div>
        </section>
      )}

      {/* Key List */}
      <section className="card key-list">
        <div className="key-title key-list-head">
          <h2>Application credentials</h2>
          <span>{keys.length} total</span>
        </div>

        {loading ? (
          <div className="key-empty" role="status">
            Loading credentials…
          </div>
        ) : !keys.length && !error ? (
          <div className="key-empty">
            <KeyRound size={32} />
            <h3>No credentials yet</h3>
            <p>Generate a key for a registered application.</p>
          </div>
        ) : (
          keys.map((key) => {
            const app = apps.find((a) => a.id === key.application_id);
            const enabled = Number(key.is_active) === 1;
            const expired = Boolean(key.expires_at && new Date(key.expires_at).getTime() <= Date.now());
            const usable = enabled && !expired && app?.status === 'active';
            const sessionSecret = sessionSecrets[key.id];

            return (
              <article className="key-row" key={key.id}>
                <div className="key-row-main">
                  <div className="key-title">
                    <div className="key-name">
                      <KeyRound size={18} />
                      <strong>{key.name}</strong>
                      <span className={usable ? 'key-state live' : 'key-state'}>
                        {usable ? 'Active' : expired ? 'Expired' : enabled ? 'Application unavailable' : 'Revoked'}
                      </span>
                    </div>
                    <span className="key-app">{app?.name || 'Application removed'}</span>
                  </div>

                  <div className="key-secret">
                    <code>{key.masked_key || `${key.key_prefix || 'ns-'}••••••••••••••${key.key_last4 || ''}`}</code>
                    {sessionSecret ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => copySecret(sessionSecret)}
                        title="Copy key from current session"
                      >
                        <Copy size={14} /> Copy
                      </button>
                    ) : (
                      <span
                        title="Key hashes are one-way; raw values are shown once at creation"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.75rem', color: 'var(--text-muted)', paddingInline: 6 }}
                      >
                        <Lock size={12} aria-hidden="true" /> Hashed
                      </span>
                    )}
                  </div>

                  <div className="key-meta">
                    <span>Created {formatDate(key.created_at)}</span>
                    <span>Last used {formatDate(key.last_used)}</span>
                    {key.expires_at && <span>Expires {formatDate(key.expires_at)}</span>}
                  </div>

                  {verifyRowOpen === key.id && (
                    <form
                      style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem', flexWrap: 'wrap' }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        verifyCredential(key.id, verifyInputs[key.id], key.application_id);
                      }}
                    >
                      <input
                        type="password"
                        className="input"
                        style={{ flex: '1 1 220px', minHeight: 38 }}
                        placeholder="Paste full ns-... key to test GET /api/ingest/verify"
                        value={verifyInputs[key.id] || ''}
                        onChange={(e) => setVerifyInputs((v) => ({ ...v, [key.id]: e.target.value }))}
                      />
                      <button type="submit" className="btn btn-primary btn-sm" disabled={busy === key.id}>
                        {busy === key.id ? 'Testing…' : 'Run verify'}
                      </button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setVerifyRowOpen(null)}>
                        Cancel
                      </button>
                    </form>
                  )}

                  {results[key.id] && (
                    <p role="status" className={results[key.id].ok ? 'key-test-ok' : 'key-test-bad'}>
                      {results[key.id].ok ? <CircleCheck size={16} /> : <CircleX size={16} />}
                      {results[key.id].message}
                    </p>
                  )}
                </div>

                <div className="key-row-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busy !== null}
                    onClick={() => {
                      if (sessionSecret) {
                        verifyCredential(key.id, sessionSecret, key.application_id);
                      } else {
                        setVerifyRowOpen((cur) => (cur === key.id ? null : key.id));
                      }
                    }}
                  >
                    <Plug size={15} />
                    {busy === key.id ? 'Working…' : 'Test connection'}
                  </button>

                  {key.id !== 'key-minibank-001' && app?.status === 'active' && key.can_activate !== false && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busy !== null}
                      onClick={() => setConfirmState({ key, action: 'rotate' })}
                    >
                      <RotateCw size={14} />
                      Rotate
                    </button>
                  )}

                  {enabled ? (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busy !== null}
                      onClick={() => setConfirmState({ key, action: 'revoke' })}
                    >
                      Revoke
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busy !== null || app?.status !== 'active' || key.id === 'key-minibank-001' || key.can_activate === false || expired}
                      onClick={() => setConfirmState({ key, action: 'activate' })}
                    >
                      Activate
                    </button>
                  )}

                  {key.id !== 'key-minibank-001' && !enabled && (
                    <button
                      type="button"
                      className="btn btn-danger btn-icon btn-sm"
                      aria-label="Delete revoked key"
                      disabled={busy !== null}
                      onClick={() => setConfirmState({ key, action: 'delete' })}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>

      {/* Standalone Live Endpoint Verification */}
      <section className="card key-integration">
        <div className="key-title">
          <h2>Verify any credential against live ingestion auth</h2>
        </div>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
          Tests a raw <code>X-API-Key</code> directly against <code>GET /api/ingest/verify</code> without writing logs or alerts.
        </p>
        <form
          style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.75rem' }}
          onSubmit={(e) => {
            e.preventDefault();
            verifyCredential(null, standaloneVerifyKey);
          }}
        >
          <input
            type="password"
            className="input"
            style={{ flex: '1 1 260px' }}
            placeholder="Paste X-API-Key (ns-...)"
            value={standaloneVerifyKey}
            onChange={(e) => setStandaloneVerifyKey(e.target.value)}
            aria-label="API key to verify"
          />
          <button type="submit" className="btn btn-secondary" disabled={busy === 'standalone-verify'}>
            <Plug size={15} />
            {busy === 'standalone-verify' ? 'Verifying…' : 'Verify key'}
          </button>
        </form>
        {standaloneResult && (
          <p role="status" className={standaloneResult.ok ? 'key-test-ok' : 'key-test-bad'}>
            {standaloneResult.ok ? <CircleCheck size={16} /> : <CircleX size={16} />}
            {standaloneResult.message}
          </p>
        )}
      </section>

      {/* Integration Commands */}
      <section className="card key-integration">
        <div className="key-title">
          <h2>Send events from your server</h2>
          <Link to="/applications">
            Applications <ArrowUpRight size={15} />
          </Link>
        </div>
        <p>Run either example from your backend or terminal. Replace the placeholder with your saved key.</p>
        <div className="key-integration-code">
          <div className="key-integration-bar">
            <span>Server ingestion examples</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ minHeight: 30, padding: '0.25rem 0.65rem' }}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(integrationSnippet);
                  setCopiedExample(true);
                  toast.success('Integration commands copied');
                  setTimeout(() => setCopiedExample(false), 2000);
                } catch {
                  toast.error('Clipboard unavailable');
                }
              }}
            >
              {copiedExample ? <Check size={13} /> : <Copy size={13} />}
              {copiedExample ? 'Copied' : 'Copy code'}
            </button>
          </div>
          <pre>
            <code>{integrationSnippet}</code>
          </pre>
        </div>
        <div className="key-security">
          <Shield size={18} />
          <span>
            Always send keys from server environments over HTTPS, never in browser JavaScript or Git repositories. Revoke or rotate any key immediately if exposed.
          </span>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={
          confirmState?.action === 'rotate'
            ? `Rotate "${confirmState.key.name}"?`
            : confirmState?.action === 'revoke'
            ? `Revoke "${confirmState.key.name}"?`
            : confirmState?.action === 'activate'
            ? `Activate "${confirmState.key.name}"?`
            : `Delete "${confirmState?.key?.name}"?`
        }
        description={
          confirmState?.action === 'rotate'
            ? 'This revokes the existing credential immediately and issues a fresh replacement key.'
            : confirmState?.action === 'revoke'
            ? 'Applications using this key will immediately receive HTTP 403 on log ingestion until reactivated.'
            : confirmState?.action === 'activate'
            ? 'Re-enables ingestion for this credential while its linked application remains active.'
            : 'Permanently deletes this revoked credential record. Historical logs and alerts remain preserved.'
        }
        confirmLabel={
          confirmState?.action === 'rotate'
            ? 'Rotate key'
            : confirmState?.action === 'revoke'
            ? 'Revoke key'
            : confirmState?.action === 'activate'
            ? 'Activate key'
            : 'Delete permanently'
        }
        variant={confirmState?.action === 'activate' ? 'primary' : 'danger'}
        busy={Boolean(busy)}
        onConfirm={executeConfirmedAction}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
