import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  CreditCard,
  LogIn,
  LogOut,
  DollarSign,
  ArrowRightLeft,
  AlertTriangle,
  Zap,
  Shield,
  User,
  Lock,
  RefreshCw,
  Globe,
  ArrowUp,
  Activity,
  Play,
  ArrowUpRight,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { minibankApi } from '../api/client';

const SIMS = [
  { key: 'brute-force', label: 'Brute Force', color: 'var(--critical)', icon: Lock, desc: 'Repeated failed logins' },
  { key: 'sql-injection', label: 'SQL Injection', color: 'var(--high)', icon: Shield, desc: 'SQL payloads on endpoints' },
  { key: 'suspicious-login', label: 'Suspicious Login', color: 'var(--medium)', icon: Globe, desc: 'Login from flagged country' },
  { key: 'api-abuse', label: 'API Abuse', color: '#b6b1ef', icon: Zap, desc: 'Rapid automated requests' },
  { key: 'unauthorized-admin', label: 'Unauthorized Admin', color: 'var(--critical)', icon: User, desc: 'Admin path access attempts' },
  { key: 'privilege-escalation', label: 'Privilege Escalation', color: 'var(--accent-blue)', icon: ArrowUp, desc: 'Role escalation payloads' },
  { key: 'abnormal-behavior', label: 'Abnormal Behavior', color: 'var(--accent-green)', icon: Activity, desc: 'Multi-IP erratic patterns' },
  { key: 'all', label: 'All Attacks', color: 'var(--critical)', icon: AlertTriangle, desc: 'Run all scenarios sequentially' },
];

export default function MiniBank() {
  const [mbUser, setMbUser] = useState(null);
  const [form, setForm] = useState({ username: '', password: '' });
  const [logging, setLogging] = useState(false);
  const [simRunning, setSimRunning] = useState(null);
  const [tab, setTab] = useState('dashboard');
  const [transactions, setTransactions] = useState([]);
  const [txLoading, setTxLoading] = useState(false);
  const [transferForm, setTransferForm] = useState({ to: '', amount: '', memo: '' });
  const [transferring, setTransferring] = useState(false);

  const loadTransactions = useCallback(async () => {
    setTxLoading(true);
    try {
      const res = await minibankApi.getTransactions();
      setTransactions(res.transactions || []);
    } catch {
      setTransactions([]);
    } finally {
      setTxLoading(false);
    }
  }, []);

  useEffect(() => {
    if (mbUser) loadTransactions();
  }, [mbUser, loadTransactions]);

  const handleTransfer = async (event) => {
    event.preventDefault();
    if (!transferForm.to.trim() || !Number.isFinite(Number(transferForm.amount)) || Number(transferForm.amount) <= 0) {
      toast.error('Enter a destination account and a valid positive amount.');
      return;
    }
    setTransferring(true);
    try {
      await minibankApi.transfer({
        from: mbUser.account,
        to: transferForm.to.trim(),
        amount: Number(transferForm.amount),
        memo: transferForm.memo,
      });
      toast.success('Simulated transfer completed. No real funds moved.');
      setTransferForm({ to: '', amount: '', memo: '' });
    } catch (err) {
      toast.error(err.message || 'Simulated transfer rejected.');
    } finally {
      setTransferring(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLogging(true);
    try {
      const data = await minibankApi.login(form);
      setMbUser(data.user);
      toast.success(`Signed into demo account: ${data.user.username}`);
    } catch (err) {
      toast.error(err.message || 'Invalid demo credentials');
    } finally {
      setLogging(false);
    }
  };

  const handleLogout = async () => {
    await minibankApi.logout().catch(() => {});
    setMbUser(null);
    setTransactions([]);
    setForm({ username: '', password: '' });
    toast('Signed out of MiniBank lab');
  };

  const runSim = async (sim) => {
    setSimRunning(sim.key);
    try {
      const defaults = {
        'brute-force': { attempts: 10, username: 'admin', interval_ms: 180 },
        'sql-injection': { count: 5 },
        'suspicious-login': { username: 'john.doe', country: 'CN', count: 3 },
        'api-abuse': { requests: 60 },
        'unauthorized-admin': { username: 'john.doe', count: 5 },
        'privilege-escalation': { username: 'bob.wilson' },
        'abnormal-behavior': { username: 'jane.smith', requests: 40 },
        all: {},
      };
      await minibankApi.simulate(sim.key, defaults[sim.key] || {});
      toast.success(`${sim.label} synthetic simulation started`, { duration: 4000 });
    } catch (err) {
      toast.error(`Simulation failed: ${err.message || 'Backend unavailable'}`);
    } finally {
      setTimeout(() => setSimRunning(null), 1500);
    }
  };

  const simNotice = (
    <div
      style={{
        marginBottom: '1.25rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        flexWrap: 'wrap',
        padding: '0.85rem 1rem',
        background: 'var(--medium-dim)',
        border: '1px solid var(--medium-border)',
        borderRadius: 'var(--radius-sm)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
        <AlertTriangle size={16} style={{ color: 'var(--medium)', flexShrink: 0 }} />
        <p style={{ fontSize: '0.8rem', color: 'var(--text-primary)', margin: 0 }}>
          <strong>Isolated Simulation Environment:</strong> MiniBank uses synthetic demo accounts and emits test security events only. No real bank accounts or funds exist.
        </p>
      </div>
      <Link to="/alerts" className="btn btn-secondary btn-sm">
        View Live Alerts <ArrowUpRight size={13} />
      </Link>
    </div>
  );

  if (!mbUser) {
    return (
      <div className="minibank-page">
        <div className="page-header">
          <div>
            <h1>MiniBank Security Lab</h1>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
              Test NeuroShield detection rules safely with isolated synthetic banking events
            </p>
          </div>
        </div>

        {simNotice}

        <div className="responsive-two" style={{ alignItems: 'start' }}>
          <div className="card">
            <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '1.15rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <LogIn size={16} style={{ color: 'var(--accent-green)' }} /> Sign In to Demo Bank
            </h2>
            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
              <div>
                <label className="field-label" htmlFor="mb-user">Demo Username</label>
                <div className="input-group">
                  <User size={14} className="input-icon" />
                  <input
                    id="mb-user"
                    className="input"
                    placeholder="john.doe"
                    value={form.username}
                    onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                    required
                  />
                </div>
              </div>
              <div>
                <label className="field-label" htmlFor="mb-pass">Demo Password</label>
                <div className="input-group">
                  <Lock size={14} className="input-icon" />
                  <input
                    id="mb-pass"
                    className="input"
                    type="password"
                    placeholder="••••••••"
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    required
                  />
                </div>
              </div>
              <button className="btn btn-primary" type="submit" disabled={logging} style={{ marginTop: 4 }}>
                {logging ? 'Signing in…' : 'Sign In'}
              </button>
            </form>

            <div style={{ marginTop: '1rem', borderTop: '1px solid var(--border)', paddingTop: '1rem' }}>
              <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>Demo laboratory accounts:</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                {[
                  ['john.doe', 'password123'],
                  ['jane.smith', 'securepass'],
                  ['admin', 'admin@minibank'],
                  ['bob.wilson', 'bob1234'],
                ].map(([u, p]) => (
                  <button
                    type="button"
                    key={u}
                    className="btn btn-secondary btn-sm"
                    onClick={() => setForm({ username: u, password: p })}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="card">
            <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Zap size={16} style={{ color: 'var(--medium)' }} /> Synthetic Attack Scenarios
            </h2>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              Emit controlled synthetic logs tagged to MiniBank
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {SIMS.map((sim) => (
                <button
                  type="button"
                  key={sim.key}
                  onClick={() => runSim(sim)}
                  disabled={Boolean(simRunning)}
                  className="btn btn-secondary"
                  style={{
                    justifyContent: 'flex-start',
                    gap: '0.75rem',
                    fontSize: '0.82rem',
                    whiteSpace: 'normal',
                    textAlign: 'left',
                    height: 'auto',
                    minHeight: 48,
                    padding: '0.65rem 0.85rem',
                    opacity: simRunning && simRunning !== sim.key ? 0.6 : 1,
                  }}
                >
                  <sim.icon size={16} style={{ color: sim.color, flexShrink: 0 }} aria-hidden="true" />
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: 1 }}>
                    <span style={{ fontWeight: 600, color: 'var(--text-bright)' }}>{sim.label}</span>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem', lineHeight: 1.35 }}>{sim.desc}</span>
                  </span>
                  {simRunning === sim.key && <RefreshCw size={13} className="animate-spin" style={{ flexShrink: 0 }} />}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="minibank-page">
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--low-dim)', border: '1px solid var(--low-border)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CreditCard size={20} color="var(--accent-green)" />
          </div>
          <div>
            <div style={{ fontWeight: 750, fontSize: '1.1rem', color: 'var(--text-bright)' }}>MiniBank Demo</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--accent-green)' }}>● Forwarding telemetry to NeuroShield</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{mbUser.username}</span> · {mbUser.role}
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
            <LogOut size={14} /> Logout
          </button>
        </div>
      </div>

      {simNotice}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', marginBottom: '1.25rem', background: 'var(--bg-card)', borderRadius: 8, padding: 4, border: '1px solid var(--border)', width: 'fit-content', maxWidth: '100%' }}>
        {['dashboard', 'transfer', 'simulate'].map((t) => (
          <button
            type="button"
            key={t}
            onClick={() => setTab(t)}
            style={{
              padding: '0.45rem 1rem',
              borderRadius: 6,
              border: 'none',
              fontSize: '0.82rem',
              fontWeight: 600,
              textTransform: 'capitalize',
              background: tab === t ? 'var(--navy-cta)' : 'transparent',
              color: tab === t ? 'var(--text-bright)' : 'var(--text-secondary)',
            }}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'dashboard' && (
        <div>
          <div className="three-col" style={{ marginBottom: '1.25rem' }}>
            {[
              { label: 'Simulated Balance', value: `$${mbUser.balance?.toLocaleString() || '15,000'}`, icon: DollarSign, color: 'var(--accent-green)' },
              { label: 'Demo Account', value: mbUser.account || 'ACC-001', icon: CreditCard, color: 'var(--accent-blue)' },
              { label: 'Account Status', value: 'Simulated', icon: Shield, color: 'var(--accent-green)' },
            ].map((s) => (
              <div key={s.label} className="card" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
                <div style={{ padding: '0.625rem', borderRadius: 8, background: 'var(--bg-secondary)' }}>
                  <s.icon size={20} style={{ color: s.color }} />
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{s.label}</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: 2 }}>{s.value}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border)', fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <span>Demo Ledger Transactions</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={loadTransactions} disabled={txLoading}>
                <RefreshCw size={13} className={txLoading ? 'animate-spin' : ''} /> Refresh
              </button>
            </div>
            {txLoading ? (
              <div style={{ padding: '1.5rem' }}>
                <div className="skeleton" style={{ height: 48 }} />
              </div>
            ) : transactions.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                No transactions loaded.
              </div>
            ) : (
              transactions.map((t, i) => (
                <div
                  key={t.id}
                  style={{
                    padding: '0.875rem 1.25rem',
                    borderBottom: i < transactions.length - 1 ? '1px solid var(--border)' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    minWidth: 0,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 8,
                        background: t.type === 'credit' ? 'var(--low-dim)' : 'var(--critical-dim)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <ArrowRightLeft size={16} style={{ color: t.type === 'credit' ? 'var(--accent-green)' : 'var(--critical)' }} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', overflowWrap: 'anywhere' }}>{t.description || t.desc}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>
                        {t.id} · {t.date ? new Date(t.date).toLocaleDateString() : ''}
                      </div>
                    </div>
                  </div>
                  <div style={{ fontWeight: 700, color: t.type === 'credit' ? 'var(--accent-green)' : 'var(--critical)', fontSize: '0.95rem', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
                    {t.type === 'credit' ? '+' : '-'}${Number(t.amount).toLocaleString()}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'transfer' && (
        <div className="card" style={{ padding: '1.5rem', maxWidth: 480 }}>
          <h3 style={{ fontWeight: 700, fontSize: '1rem', marginBottom: '1.25rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <ArrowRightLeft size={16} style={{ color: 'var(--accent-blue)' }} /> Simulated Transfer
          </h3>
          <form onSubmit={handleTransfer} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            <div>
              <label className="field-label" htmlFor="mb-from">From account</label>
              <input id="mb-from" className="input" value={mbUser.account || ''} readOnly />
            </div>
            <div>
              <label className="field-label" htmlFor="mb-to">To account</label>
              <input id="mb-to" className="input" value={transferForm.to} onChange={(e) => setTransferForm((f) => ({ ...f, to: e.target.value }))} required placeholder="ACC-002" />
            </div>
            <div>
              <label className="field-label" htmlFor="mb-amount">Amount ($)</label>
              <input id="mb-amount" className="input" type="number" min="0.01" step="0.01" value={transferForm.amount} onChange={(e) => setTransferForm((f) => ({ ...f, amount: e.target.value }))} required />
            </div>
            <div>
              <label className="field-label" htmlFor="mb-memo">Memo</label>
              <input id="mb-memo" className="input" value={transferForm.memo} onChange={(e) => setTransferForm((f) => ({ ...f, memo: e.target.value }))} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={transferring}>
              {transferring ? 'Processing demo…' : 'Simulate transfer'}
            </button>
          </form>
        </div>
      )}

      {tab === 'simulate' && (
        <div className="responsive-app-grid">
          {SIMS.map((sim) => (
            <div key={sim.key} className="card" style={{ padding: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.65rem' }}>
                <sim.icon size={22} style={{ color: sim.color, flexShrink: 0 }} aria-hidden="true" />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)' }}>{sim.label}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{sim.desc}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => runSim(sim)}
                disabled={Boolean(simRunning)}
                className="btn btn-secondary btn-sm"
                style={{
                  width: '100%',
                  borderColor: sim.color,
                  color: sim.color,
                  opacity: simRunning && simRunning !== sim.key ? 0.5 : 1,
                }}
              >
                {simRunning === sim.key ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" /> Running…
                  </>
                ) : (
                  <>
                    <Play size={13} /> Run {sim.label}
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
