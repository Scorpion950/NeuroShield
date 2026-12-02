import React, { useEffect, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import { useAlerts } from '../../context/AlertContext';
import {
  LayoutDashboard,
  Bell,
  BarChart3,
  Globe2,
  BrainCircuit,
  History,
  KeyRound,
  Settings2,
  PanelLeftClose,
  PanelLeftOpen,
  Ban,
  Landmark,
  X,
} from 'lucide-react';
import BrandLogo from '../brand/BrandLogo';
import LiveFeedStatus from '../common/LiveFeedStatus';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', icon: LayoutDashboard, path: '/dashboard', end: true },
      { label: 'Live alerts', icon: Bell, path: '/alerts', badge: true },
      { label: 'Threat analytics', icon: BarChart3, path: '/analytics' },
      { label: 'AI intelligence', icon: BrainCircuit, path: '/insights' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Applications', icon: Globe2, path: '/applications' },
      { label: 'Incident history', icon: History, path: '/incidents' },
      { label: 'Blocked IPs', icon: Ban, path: '/blocked-ips' },
      { label: 'MiniBank lab', icon: Landmark, path: '/minibank' },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { label: 'API keys', icon: KeyRound, path: '/apikeys' },
      { label: 'Settings', icon: Settings2, path: '/settings' },
    ],
  },
];

const TELEMETRY_LABELS = {
  connected: 'Stream active',
  connecting: 'Connecting…',
  reconnecting: 'Reconnecting…',
  failed: 'Stream failed',
  disconnected: 'Offline',
};

export default function Sidebar({ collapsed, onToggle, mobileOpen, onClose }) {
  const { liveAlerts, connectionState } = useAlerts();
  const activeCount = liveAlerts.filter((a) => a.status === 'active' || !a.status).length;
  const mobileCloseRef = useRef(null);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const t = setTimeout(() => {
      mobileCloseRef.current?.focus();
    }, 30);
    return () => clearTimeout(t);
  }, [mobileOpen]);

  return (
    <>
      {mobileOpen && (
        <button type="button" className="sidebar-scrim" onClick={onClose} aria-label="Close navigation" />
      )}
      <aside
        id="primary-sidebar"
        className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
        aria-label="Primary navigation"
      >
        <div className="sidebar-logo">
          <NavLink className="brand-link" to="/dashboard" aria-label="NeuroShield dashboard" onClick={onClose}>
            {collapsed ? (
              <BrandLogo variant="mark" theme="dark" size={28} />
            ) : (
              <BrandLogo variant="wordmark" theme="dark" size={30} subtitle="SECURITY OPERATIONS" />
            )}
          </NavLink>
          {mobileOpen && (
            <button
              ref={mobileCloseRef}
              type="button"
              className="mobile-close icon-control"
              onClick={onClose}
              aria-label="Close navigation"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <nav className="sidebar-nav" aria-label="Main sections">
          {NAV_GROUPS.map((group) => (
            <div className="nav-group" key={group.label}>
              {!collapsed && <div className="nav-section-title">{group.label}</div>}
              {group.items.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.end}
                  onClick={onClose}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                  title={collapsed ? item.label : undefined}
                  aria-label={collapsed ? item.label : undefined}
                >
                  <item.icon size={19} strokeWidth={1.85} aria-hidden="true" />
                  {!collapsed && <span className="nav-label">{item.label}</span>}
                  {item.badge && activeCount > 0 && (
                    <span className="nav-badge" aria-label={`${activeCount} active alerts`}>
                      {activeCount > 99 ? '99+' : activeCount}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          {!collapsed && (
            <div className="sidebar-connection">
              <LiveFeedStatus state={connectionState} indicatorOnly />
              <span>
                <strong>Event stream</strong>
                <small>{TELEMETRY_LABELS[connectionState] || 'Offline'}</small>
              </span>
            </div>
          )}
          <button
            type="button"
            className="nav-item collapse-control"
            onClick={onToggle}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen size={19} />
            ) : (
              <>
                <PanelLeftClose size={19} />
                <span className="nav-label">Collapse sidebar</span>
              </>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
