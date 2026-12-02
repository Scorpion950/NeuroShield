import React from 'react';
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
  RadioTower,
} from 'lucide-react';
import { BrandMark } from '../brand/BrandLogo';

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
  connected: 'Live feed connected',
  connecting: 'Connecting to feed…',
  reconnecting: 'Reconnecting to feed…',
  failed: 'Connection failed',
  disconnected: 'Feed disconnected',
};

export default function Sidebar({ collapsed, onToggle, mobileOpen, onClose }) {
  const { liveAlerts, connectionState } = useAlerts();
  const activeCount = liveAlerts.filter((a) => a.status === 'active' || !a.status).length;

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
            <span className="brand-symbol">
              <BrandMark variant="app-icon" size={38} />
            </span>
            {!collapsed && (
              <span className="brand-copy">
                <strong>
                  Neuro<span>Shield</span>
                </strong>
                <small>SECURITY OPERATIONS</small>
              </span>
            )}
          </NavLink>
          <button
            type="button"
            className="mobile-close icon-control"
            onClick={onClose}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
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
              <span className="connection-icon">
                <RadioTower size={15} aria-hidden="true" />
              </span>
              <span>
                <strong>System telemetry</strong>
                <small>{TELEMETRY_LABELS[connectionState] || 'Feed disconnected'}</small>
              </span>
              <span className={`connection-light ${connectionState === 'connected' ? 'online' : connectionState === 'reconnecting' || connectionState === 'connecting' ? 'reconnecting' : ''}`} />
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
