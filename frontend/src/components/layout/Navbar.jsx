import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useAlerts } from '../../context/AlertContext';
import { Bell, Wifi, WifiOff, LogOut, ChevronDown, Menu, X, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';

const LABELS = { '/dashboard': 'Dashboard', '/alerts': 'Live alerts', '/analytics': 'Threat analytics', '/insights': 'AI intelligence', '/applications': 'Applications', '/incidents': 'Incident history', '/blocked-ips': 'Blocked IPs', '/minibank': 'MiniBank lab', '/apikeys': 'API keys', '/settings': 'Settings' };

function timeAgo(value) {
  if (!value || Number.isNaN(new Date(value).getTime())) return 'Recently';
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  return minutes < 1 ? 'Just now' : minutes < 60 ? `${minutes}m ago` : minutes < 1440 ? `${Math.floor(minutes / 60)}h ago` : `${Math.floor(minutes / 1440)}d ago`;
}

export default function Navbar({ onOpenMenu }) {
  const { pathname } = useLocation();
  const { user, logout } = useAuth();
  const { liveAlerts, wsConnected, clearLiveAlerts } = useAlerts();
  const [showProfile, setShowProfile] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const notifRef = useRef(null);
  const profileRef = useRef(null);
  const unreadCount = liveAlerts.length;
  const initials = user?.username?.slice(0, 2).toUpperCase() || 'NS';

  useEffect(() => {
    const closeOutside = event => {
      if (notifRef.current && !notifRef.current.contains(event.target)) setShowNotifs(false);
      if (profileRef.current && !profileRef.current.contains(event.target)) setShowProfile(false);
    };
    const closeEscape = event => { if (event.key === 'Escape') { setShowNotifs(false); setShowProfile(false); } };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeEscape);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeEscape); };
  }, []);

  useEffect(() => { setShowNotifs(false); setShowProfile(false); }, [pathname]);

  const handleLogout = () => { setShowProfile(false); logout(); toast.success('Signed out successfully'); };

  return (
    <header className="navbar">
      <div className="navbar-left">
        <button className="mobile-menu icon-control" onClick={onOpenMenu} aria-label="Open navigation menu" aria-controls="primary-sidebar"><Menu size={21} /></button>
        <div className="navbar-breadcrumb"><span className="breadcrumb-root">Workspace</span><span className="breadcrumb-separator">/</span><strong>{LABELS[pathname] || 'Overview'}</strong></div>
      </div>
      <div className="navbar-right">
        <div className={`topbar-connection ${wsConnected ? 'connected' : ''}`} role="status">
          {wsConnected ? <Wifi size={15} /> : <WifiOff size={15} />}
          <span>{wsConnected ? 'Live connection' : 'Offline'}</span>
        </div>
        <span className="navbar-divider" aria-hidden="true" />
        <div className="navbar-dropdown-anchor" ref={notifRef}>
          <button id="notif-bell-btn" className="icon-control notification-trigger" aria-label={`Notifications, ${unreadCount} alerts`} aria-expanded={showNotifs} aria-controls="notif-panel" onClick={() => { setShowNotifs(v => !v); setShowProfile(false); }}>
            <Bell size={19} />
            {unreadCount > 0 && <span className="notif-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
          </button>
          {showNotifs && <div id="notif-panel" className="dropdown-panel notification-panel">
            <div className="dropdown-header"><div><strong>Notifications</strong><span>{unreadCount ? `${unreadCount} recent alerts` : 'You are all caught up'}</span></div><button onClick={() => setShowNotifs(false)} aria-label="Close notifications" className="icon-control"><X size={18}/></button></div>
            <div className="notification-list">
              {unreadCount === 0 ? <div className="notification-empty"><ShieldCheck size={28}/><strong>No new alerts</strong><span>Security events will appear here.</span></div> : liveAlerts.slice(0, 25).map((alert, i) => <div className="notification-row" key={alert.id || i}>
                <span className={`severity-indicator severity-${alert.severity || 'medium'}`} />
                <div><strong>{alert.title || 'Security event'}</strong><p>{alert.description || alert.source_app || 'Review this event in Live alerts.'}</p><small>{alert.severity || 'info'} · {timeAgo(alert.created_at)}</small></div>
              </div>)}
            </div>
            <div className="dropdown-footer">{unreadCount > 0 && <button onClick={clearLiveAlerts} className="text-action">Clear notifications</button>}<Link onClick={() => setShowNotifs(false)} to="/alerts">View all alerts</Link></div>
          </div>}
        </div>
        <div className="navbar-dropdown-anchor" ref={profileRef}>
          <button id="profile-menu-btn" className="profile-trigger" aria-expanded={showProfile} aria-controls="profile-menu" onClick={() => { setShowProfile(v => !v); setShowNotifs(false); }}>
            <span className="avatar">{initials}</span><span className="profile-name">{user?.username || 'Operator'}</span><ChevronDown size={15} aria-hidden="true" />
          </button>
          {showProfile && <div id="profile-menu" className="dropdown-panel profile-panel"><div className="profile-info"><strong>{user?.username || 'Operator'}</strong><span>{user?.role || 'Team member'}</span></div><Link to="/" className="profile-signout">Public website</Link><button className="profile-signout" onClick={handleLogout}><LogOut size={17} />Sign out</button></div>}
        </div>
      </div>
    </header>
  );
}
