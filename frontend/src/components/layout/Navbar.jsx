import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useAlerts } from '../../context/AlertContext';
import { Bell, LogOut, ChevronDown, Menu, X, ShieldCheck, Settings2, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';

const LABELS = {
  '/dashboard': 'Dashboard',
  '/alerts': 'Live alerts',
  '/analytics': 'Threat analytics',
  '/insights': 'AI intelligence',
  '/applications': 'Applications',
  '/incidents': 'Incident history',
  '/blocked-ips': 'Blocked IPs',
  '/minibank': 'MiniBank lab',
  '/apikeys': 'API keys',
  '/settings': 'Settings',
};

function timeAgo(value) {
  if (!value || Number.isNaN(new Date(value).getTime())) return 'Recently';
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  return minutes < 1
    ? 'Just now'
    : minutes < 60
    ? `${minutes}m ago`
    : minutes < 1440
    ? `${Math.floor(minutes / 60)}h ago`
    : `${Math.floor(minutes / 1440)}d ago`;
}

export default function Navbar({ onOpenMenu, menuButtonRef }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { liveAlerts, connectionState, clearLiveAlerts, reconnect } = useAlerts();
  const [showProfile, setShowProfile] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  const activeNotifications = liveAlerts.filter((a) => a.status === 'active' || !a.status);
  const unreadCount = activeNotifications.length;
  const initials = user?.username?.slice(0, 2).toUpperCase() || 'NS';

  useEffect(() => {
    const closeOutside = (event) => {
      if (notifRef.current && !notifRef.current.contains(event.target)) setShowNotifs(false);
      if (profileRef.current && !profileRef.current.contains(event.target)) setShowProfile(false);
    };
    const closeEscape = (event) => {
      if (event.key === 'Escape') {
        setShowNotifs(false);
        setShowProfile(false);
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeEscape);
    };
  }, []);

  useEffect(() => {
    setShowNotifs(false);
    setShowProfile(false);
  }, [pathname]);

  const handleLogout = () => {
    setShowProfile(false);
    logout();
    toast.success('Signed out successfully');
    navigate('/login', { replace: true });
  };

  return (
    <header className="navbar">
      <div className="navbar-left">
        <button
          ref={menuButtonRef}
          type="button"
          className="mobile-menu icon-control"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
          aria-controls="primary-sidebar"
        >
          <Menu size={20} />
        </button>
        <div className="navbar-breadcrumb">
          <span className="breadcrumb-root">Workspace</span>
          <span className="breadcrumb-separator">/</span>
          <strong>{LABELS[pathname] || 'Overview'}</strong>
        </div>
      </div>

      <div className="navbar-right">
        {connectionState === 'failed' && (
          <div className="navbar-stream-warning" role="status" aria-live="polite">
            <AlertTriangle size={14} aria-hidden="true" />
            <span className="navbar-stream-warning-text">Live updates unavailable</span>
            <button type="button" className="ns-live-retry" onClick={reconnect}>
              Retry
            </button>
          </div>
        )}

        <div className="navbar-dropdown-anchor" ref={notifRef}>
          <button
            type="button"
            id="notif-bell-btn"
            className="icon-control notification-trigger"
            aria-label={`Notifications, ${unreadCount} active alerts`}
            aria-expanded={showNotifs}
            aria-controls="notif-panel"
            onClick={() => {
              setShowNotifs((v) => !v);
              setShowProfile(false);
            }}
          >
            <Bell size={19} />
            {unreadCount > 0 && <span className="notif-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
          </button>

          {showNotifs && (
            <div id="notif-panel" className="dropdown-panel notification-panel">
              <div className="dropdown-header">
                <div>
                  <strong>Notifications</strong>
                  <span>{unreadCount ? `${unreadCount} active alert(s)` : 'You are all caught up'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNotifs(false)}
                  aria-label="Close notifications"
                  className="icon-control"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="notification-list">
                {unreadCount === 0 ? (
                  <div className="notification-empty">
                    <ShieldCheck size={28} />
                    <strong>No active alerts</strong>
                    <span>Security events will appear here.</span>
                  </div>
                ) : (
                  activeNotifications.slice(0, 25).map((alert, i) => (
                    <div className="notification-row" key={alert.id || i}>
                      <span className={`severity-indicator severity-${alert.severity || 'medium'}`} />
                      <div>
                        <strong>{alert.title || 'Security event'}</strong>
                        <p>{alert.description || alert.source_app || 'Review this event in Live alerts.'}</p>
                        <small>
                          {alert.severity || 'info'} · {timeAgo(alert.created_at)}
                        </small>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="dropdown-footer">
                {unreadCount > 0 && (
                  <button type="button" onClick={clearLiveAlerts} className="text-action">
                    Clear notifications
                  </button>
                )}
                <Link onClick={() => setShowNotifs(false)} to="/alerts">
                  View all alerts
                </Link>
              </div>
            </div>
          )}
        </div>

        <div className="navbar-dropdown-anchor" ref={profileRef}>
          <button
            type="button"
            id="profile-menu-btn"
            className="profile-trigger"
            aria-expanded={showProfile}
            aria-controls="profile-menu"
            onClick={() => {
              setShowProfile((v) => !v);
              setShowNotifs(false);
            }}
          >
            <span className="avatar">{initials}</span>
            <span className="profile-name">{user?.username || 'Owner'}</span>
            <ChevronDown size={15} aria-hidden="true" />
          </button>

          {showProfile && (
            <div id="profile-menu" className="dropdown-panel profile-panel" role="menu" aria-label="Account menu">
              <div className="profile-info">
                <div className="profile-info-row">
                  <span className="avatar">{initials}</span>
                  <div>
                    <strong>{user?.username || 'Owner'}</strong>
                    <span>{user?.role === 'super_admin' ? 'Owner · Super Admin' : user?.role || 'Owner'}</span>
                  </div>
                </div>
              </div>
              <Link to="/settings" className="profile-item" role="menuitem" onClick={() => setShowProfile(false)}>
                <Settings2 size={16} aria-hidden="true" />
                <span>Settings</span>
              </Link>
              <button type="button" className="profile-item profile-item-danger" role="menuitem" onClick={handleLogout}>
                <LogOut size={16} aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
