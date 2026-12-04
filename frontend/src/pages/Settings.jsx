import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { User, Shield, Bell, Crown, Save, KeyRound, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';

function SectionCard({ icon: Icon, iconColor, title, children }) {
  return (
    <div className="card" style={{ marginBottom: '1.25rem' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          marginBottom: '1.35rem',
          paddingBottom: '0.9rem',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: 8,
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon size={18} color={iconColor} aria-hidden="true" />
        </div>
        <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-bright)' }}>{title}</h2>
      </div>
      {children}
    </div>
  );
}

function Toggle({ checked, onChange, label, disabled }) {
  return (
    <button
      type="button"
      onClick={() => !disabled && onChange(!checked)}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      style={{
        width: 52,
        height: 44,
        borderRadius: 12,
        background: 'transparent',
        border: 'none',
        position: 'relative',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 10,
          left: 2,
          width: 48,
          height: 24,
          borderRadius: 12,
          background: checked ? 'var(--accent-blue)' : '#536576',
          transition: 'background 0.2s',
        }}
      />
      <span
        style={{
          position: 'absolute',
          top: 12,
          left: checked ? 27 : 4,
          width: 20,
          height: 20,
          borderRadius: '50%',
          background: checked ? '#f1f3f5' : '#ffffff',
          transition: 'left 0.2s',
        }}
      />
    </button>
  );
}

export default function Settings() {
  const { user, updateProfile, changePassword, updatePreferences } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin';

  // Owner email profile
  const [email, setEmail] = useState(user?.email || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Password change
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  // Backend-persisted workspace preferences
  const [notifyCritical, setNotifyCritical] = useState(() => user?.preferences?.notifyCritical !== false);
  const [refreshIntervalSec, setRefreshIntervalSec] = useState(() => Number(user?.preferences?.refreshIntervalSec ?? 30));
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    setEmail(user?.email || '');
    if (user?.preferences) {
      setNotifyCritical(user.preferences.notifyCritical !== false);
      setRefreshIntervalSec(Number(user.preferences.refreshIntervalSec ?? 30));
    }
  }, [user]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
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

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (pwdForm.newPassword.length < 12) {
      toast.error('New password must be at least 12 characters');
      return;
    }
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      toast.error('New password confirmation does not match');
      return;
    }
    setSavingPassword(true);
    try {
      await changePassword({
        currentPassword: pwdForm.currentPassword,
        newPassword: pwdForm.newPassword,
      });
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success('Owner password updated and prior sessions invalidated');
    } catch (err) {
      toast.error(err.message || 'Unable to update password');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSavePreferences = async (nextNotify, nextInterval) => {
    setSavingPrefs(true);
    try {
      const saved = await updatePreferences({
        notifyCritical: nextNotify,
        refreshIntervalSec: nextInterval,
      });
      setNotifyCritical(saved.notifyCritical);
      setRefreshIntervalSec(saved.refreshIntervalSec);
      toast.success('Preferences saved');
    } catch (err) {
      toast.error(err.message || 'Failed to save preferences');
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <div style={{ maxWidth: 820 }}>
      <div className="page-header">
        <div>
          <h1 style={{ marginBottom: '0.25rem' }}>Platform Settings</h1>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
            Manage owner profile, password rotation, and console preferences
          </p>
        </div>
      </div>

      {/* Owner Profile */}
      <SectionCard icon={User} iconColor="var(--accent-blue)" title="Owner Profile">
        <form onSubmit={handleSaveProfile}>
          <div className="responsive-two" style={{ marginBottom: '1rem' }}>
            <div>
              <label className="field-label" htmlFor="settings-username">Username</label>
              <input
                id="settings-username"
                className="input"
                type="text"
                disabled
                value={user?.username || ''}
                style={{ opacity: 0.7, cursor: 'not-allowed' }}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="settings-email">Contact Email</label>
              <input
                id="settings-email"
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@example.com"
              />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.35rem 0.75rem',
                background: 'var(--accent-blue-dim)',
                border: '1px solid var(--border-bright)',
                borderRadius: 6,
              }}
            >
              {isSuperAdmin ? <Crown size={13} color="var(--accent-blue)" /> : <Shield size={13} color="var(--accent-blue)" />}
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--accent-blue)' }}>
                {isSuperAdmin ? 'Owner · Super Admin' : user?.role || 'Owner'}
              </span>
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingProfile}>
              <Save size={14} />
              {savingProfile ? 'Saving…' : 'Save Profile'}
            </button>
          </div>
        </form>
      </SectionCard>

      {/* Password Management */}
      <SectionCard icon={KeyRound} iconColor="var(--accent-blue)" title="Password & Session Security">
        <form onSubmit={handlePasswordChange} style={{ display: 'grid', gap: '0.9rem' }}>
          <div className="responsive-two">
            <div>
              <label className="field-label" htmlFor="settings-cur-pwd">Current Password</label>
              <input
                id="settings-cur-pwd"
                className="input"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="current-password"
                value={pwdForm.currentPassword}
                onChange={(e) => setPwdForm((p) => ({ ...p, currentPassword: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="settings-new-pwd">New Password (12–72 chars)</label>
              <input
                id="settings-new-pwd"
                className="input"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                value={pwdForm.newPassword}
                onChange={(e) => setPwdForm((p) => ({ ...p, newPassword: e.target.value }))}
                required
                minLength={12}
              />
            </div>
          </div>

          <div style={{ maxWidth: 380 }}>
            <label className="field-label" htmlFor="settings-confirm-pwd">Confirm New Password</label>
            <input
              id="settings-confirm-pwd"
              className="input"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="new-password"
              value={pwdForm.confirmPassword}
              onChange={(e) => setPwdForm((p) => ({ ...p, confirmPassword: e.target.value }))}
              required
              minLength={12}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingPassword}>
              <KeyRound size={14} />
              {savingPassword ? 'Updating…' : 'Update Password'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowPasswords((v) => !v)}
            >
              {showPasswords ? <EyeOff size={14} /> : <Eye size={14} />}
              {showPasswords ? 'Hide passwords' : 'Show passwords'}
            </button>
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>
            Updating your password rotates your session signature immediately, signing out all other active tokens while keeping this browser authenticated.
          </p>
        </form>
      </SectionCard>

      {/* Persisted Workspace Preferences */}
      <SectionCard icon={Bell} iconColor="var(--medium)" title="Workspace Preferences">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
              flexWrap: 'wrap',
              padding: '1rem 1.15rem',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border)',
              borderRadius: 8,
            }}
          >
            <div style={{ flex: '1 1 200px', minWidth: 0 }}>
              <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.2rem' }}>
                Critical Alert Toast Notifications
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Display immediate toast alerts in the console when critical threats arrive over SSE
              </div>
            </div>
            <Toggle
              checked={notifyCritical}
              disabled={savingPrefs}
              label="Critical Alert Toast Notifications"
              onChange={(val) => handleSavePreferences(val, refreshIntervalSec)}
            />
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
              flexWrap: 'wrap',
              padding: '1rem 1.15rem',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border)',
              borderRadius: 8,
            }}
          >
            <div style={{ flex: '1 1 200px', minWidth: 0 }}>
              <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.2rem' }}>
                Dashboard Auto-Refresh Interval
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Controls background polling cadence for aggregate dashboard KPIs and charts
              </div>
            </div>
            <select
              className="input"
              aria-label="Dashboard auto-refresh interval"
              style={{ flex: '0 1 200px', width: '100%', maxWidth: 220 }}
              disabled={savingPrefs}
              value={refreshIntervalSec}
              onChange={(e) => handleSavePreferences(notifyCritical, Number(e.target.value))}
            >
              <option value={15}>Every 15 seconds</option>
              <option value={30}>Every 30 seconds</option>
              <option value={60}>Every 60 seconds</option>
              <option value={0}>Manual only</option>
            </select>
          </div>
        </div>
      </SectionCard>

      {/* Owner Access Policy */}
      <SectionCard icon={Shield} iconColor="var(--accent-blue)" title="Owner-Only Access Policy">
        <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
          Only the configured owner account can authenticate to this console. Public sign-up and additional administrator accounts are disabled at the server layer.
        </p>
        <div className="owner-settings-row">
          <strong>{user?.username}</strong>
          <span>Owner · Active</span>
        </div>
      </SectionCard>
    </div>
  );
}
