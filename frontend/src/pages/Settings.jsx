import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  User, Shield, Bell, Database, UserPlus, Trash2,
  Eye, EyeOff, CheckCircle, XCircle, Crown, Save, RefreshCw
} from 'lucide-react';
import toast from 'react-hot-toast';

function SectionCard({ icon: Icon, iconColor, title, children }) {
  return (
    <div className="card" style={{ marginBottom: '1.25rem' }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: '0.75rem',
        marginBottom: '1.5rem', paddingBottom: '1rem',
        borderBottom: '1px solid var(--border)'
      }}>
        <div style={{
          width: 36, height: 36, borderRadius: 10,
          background: 'var(--accent-blue-dim)', border: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <Icon size={18} color={iconColor} />
        </div>
        <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-bright)' }}>{title}</h2>
      </div>
      {children}
    </div>
  );
}

function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      style={{
        width: 52, height: 44, borderRadius: 12,
        background: 'transparent',
        border: 'none', cursor: 'pointer', position: 'relative',
        transition: 'background 0.2s', flexShrink: 0
      }}
    >
      <span style={{ position: 'absolute', top: 10, left: 2, width: 48, height: 24, borderRadius: 12, background: checked ? 'var(--accent-blue)' : '#536576' }} />
      <span style={{
        position: 'absolute', top: 12,
        left: checked ? 27 : 4,
        width: 20, height: 20, borderRadius: '50%',
        background: checked ? '#0d2924' : 'white', transition: 'left 0.2s',
        boxShadow: '0 1px 4px rgba(0,0,0,0.3)'
      }} />
    </button>
  );
}

export default function Settings() {
  const { user, updateProfile } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin';

  // Profile state
  const [email, setEmail] = useState(user?.email || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      await updateProfile({ email: email.trim() });
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err.message || 'Unable to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  // Notifications
  const [notifCritical, setNotifCritical] = useState(() => localStorage.getItem('ns_notify_critical') !== 'false');
  const [notifDigest, setNotifDigest] = useState(() => localStorage.getItem('ns_notify_digest') === 'true');

  useEffect(() => {
    localStorage.setItem('ns_notify_critical', String(notifCritical));
    localStorage.setItem('ns_notify_digest', String(notifDigest));
  }, [notifCritical, notifDigest]);

  return (
    <div style={{ maxWidth: 800 }}>
      <div className="page-header">
        <div>
          <div className="console-kicker">WORKSPACE / PREFERENCES</div><h1 style={{ marginBottom: '0.25rem' }}>Platform Settings</h1>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
            Manage your NeuroShield configuration and preferences
          </p>
        </div>
      </div>

      {/* Profile */}
      <SectionCard icon={User} iconColor="var(--accent-blue)" title="Profile Settings">
        <div className="responsive-two" style={{ marginBottom: '1rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Username</label>
            <input className="input" type="text" disabled value={user?.username || ''} style={{ opacity: 0.6, cursor: 'not-allowed' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Email</label>
            <input className="input" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="your@email.com" />
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.3rem 0.75rem', background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.25)', borderRadius: 20 }}>
            {isSuperAdmin ? <Crown size={13} color="var(--accent-purple)" /> : <Shield size={13} color="var(--accent-purple)" />}
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--accent-purple)' }}>
              {isSuperAdmin ? 'Super Admin' : user?.role || 'Admin'}
            </span>
          </div>
          <button
            className="btn btn-primary btn-sm"
            disabled={savingProfile}
            onClick={handleSaveProfile}
          >
            <Save size={14} />
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </SectionCard>

      {/* Notifications */}
      <SectionCard icon={Bell} iconColor="var(--accent-orange)" title="Notification Preferences">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {[
            { label: 'Critical Alert Notifications', desc: 'Receive immediate notifications for critical severity threats', val: notifCritical, set: setNotifCritical },
            { label: 'Daily Security Digest', desc: 'Remember your digest preference on this device (scheduled delivery is not configured)', val: notifDigest, set: setNotifDigest },
          ].map(({ label, desc, val, set }) => (
            <div key={label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1rem 1.25rem', background: 'rgba(15,23,42,0.5)', border: '1px solid var(--border)', borderRadius: 10 }}>
              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.2rem' }}>{label}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{desc}</div>
              </div>
              <Toggle checked={val} onChange={set} label={label} />
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Data Management */}
      <SectionCard icon={Database} iconColor="var(--accent-green)" title="Data Management">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1rem 1.25rem', background: 'rgba(15,23,42,0.5)', border: '1px solid var(--border)', borderRadius: 10 }}>
          <div>
            <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.2rem' }}>Log Retention Period</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>How long logs and alerts are stored before archiving</div>
          </div>
          <select className="input" style={{ width: 'auto' }} disabled aria-label="Log retention period (not yet configurable)" title="Log retention is managed by the server and cannot be changed here yet">
            <option>30 Days</option>
            <option>90 Days</option>
            <option>1 Year</option>
            <option>Indefinite</option>
          </select>
        </div>
      </SectionCard>

      <SectionCard icon={Shield} iconColor="var(--accent-blue)" title="Owner access">
        <p>This installation permits only its configured owner to sign in. Additional administrator accounts cannot be created here.</p>
        <div className="owner-settings-row"><strong>{user?.username}</strong><span>Owner · Active</span></div>
        <p style={{fontSize:'.85rem'}}>To change the owner password, use the server-side password reset command in the README.</p>
      </SectionCard>
    </div>
  );
}
