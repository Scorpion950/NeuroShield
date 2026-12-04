import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  CheckCircle,
  AlertCircle,
  Clock,
  Shield,
  Eye,
  Globe,
  User,
  Box,
  MapPin,
  Brain,
  Lightbulb,
  FilePlus2,
  Ban,
  Trash2,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { alertsApi, blockedIpsApi } from '../../api/client';
import toast from 'react-hot-toast';

const SEVERITY_CONFIG = {
  critical: { label: 'Critical', class: 'badge-critical', dot: 'var(--critical)' },
  high: { label: 'High', class: 'badge-high', dot: 'var(--high)' },
  medium: { label: 'Medium', class: 'badge-medium', dot: 'var(--medium)' },
  low: { label: 'Low', class: 'badge-low', dot: 'var(--low)' },
};

const STATUS_CONFIG = {
  active: { label: 'Active', class: 'badge-active', icon: AlertCircle },
  investigating: { label: 'Investigating', class: 'badge-investigating', icon: Eye },
  resolved: { label: 'Resolved', class: 'badge-resolved', icon: CheckCircle },
  false_positive: { label: 'False Positive', class: 'badge-false-positive', icon: Shield },
};

export function parseTimestampSafe(ts) {
  if (!ts) return null;
  if (ts instanceof Date) return ts;
  const str = String(ts).trim();
  const hasZone = str.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(str);
  const dt = new Date(hasZone ? str : `${str}Z`);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function formatAlertIp(alert) {
  const raw = alert?.ip_address;
  const ip = typeof raw === 'string' && raw.trim() && raw.trim().toLowerCase() !== 'unknown' ? raw.trim() : null;
  const meta = alert?.metadata && typeof alert.metadata === 'object' ? alert.metadata : {};
  const isSimulated = Boolean(meta.is_simulated || meta.ip_source === 'simulated_scenario');
  const ingestionIp = typeof meta.ingestion_source_ip === 'string' && meta.ingestion_source_ip.trim() ? meta.ingestion_source_ip.trim() : null;

  return {
    displayIp: ip || 'Unknown',
    hasValidIp: Boolean(ip),
    isSimulated,
    ipSourceLabel: isSimulated ? 'Simulated' : ip ? 'Observed' : 'Unknown IP',
    ingestionIp,
  };
}

export default function AlertCard({
  alert,
  onStatusChange,
  onDelete,
  onViewInsight,
  selectable,
  selected,
  onSelect,
  disabled = false,
}) {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);
  const [updating, setUpdating] = useState(false);

  const sev = SEVERITY_CONFIG[alert.severity] || SEVERITY_CONFIG.medium;
  const statusCfg = STATUS_CONFIG[alert.status] || STATUS_CONFIG.active;
  const StatusIcon = statusCfg.icon;
  const parsedTime = parseTimestampSafe(alert.created_at);
  const timeAgo = parsedTime ? formatDistanceToNow(parsedTime, { addSuffix: true }) : 'Recently';
  const ipInfo = formatAlertIp(alert);
  const busy = updating || disabled;

  const handleStatusChange = async (newStatus) => {
    if (busy) return;
    setUpdating(true);
    try {
      await alertsApi.updateStatus(alert.id, newStatus);
      toast.success(`Alert marked as ${newStatus.replace('_', ' ')}`);
      onStatusChange?.(alert.id, newStatus);
    } catch (err) {
      toast.error(err.message || 'Failed to update status');
    } finally {
      setUpdating(false);
    }
  };

  const handleBlockIp = async () => {
    if (busy || !ipInfo.hasValidIp) return;
    setUpdating(true);
    try {
      await blockedIpsApi.block({
        ip_address: ipInfo.displayIp,
        reason: `${ipInfo.isSimulated ? '[Simulated] ' : ''}Blocked from alert: ${alert.title}`,
        alert_id: alert.id,
        application_id: alert.source_app_id || null,
        source_app: alert.source_app || null,
      });
      toast.success(`IP ${ipInfo.displayIp} recorded on blocklist`);
    } catch (err) {
      toast.error(err.message || 'Failed to block IP');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className={`alert-item ${alert.severity}`} style={{ marginBottom: '0.65rem' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
        {selectable && (
          <input
            type="checkbox"
            checked={selected}
            disabled={busy}
            onChange={() => onSelect?.(alert.id)}
            aria-label={`Select alert ${alert.title}`}
            style={{ marginTop: 4, accentColor: 'var(--accent-blue)', cursor: 'pointer', flexShrink: 0, width: 16, height: 16 }}
          />
        )}

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
            <span className={`badge ${sev.class}`}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: sev.dot, display: 'inline-block' }} />
              {sev.label}
            </span>
            <span className={`badge ${statusCfg.class}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
              <StatusIcon size={10} />
              {statusCfg.label}
            </span>
            <span className="badge badge-info">{alert.attack_type}</span>
            {ipInfo.isSimulated && (
              <span className="source-tag simulated" title="Synthetic address generated by MiniBank lab simulation">
                Simulated IP
              </span>
            )}
          </div>

          <div style={{ fontWeight: 600, color: 'var(--text-bright)', marginBottom: '0.35rem', fontSize: '0.92rem', overflowWrap: 'anywhere' }}>
            {alert.title}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem 0.85rem', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.7rem' }}>
            {alert.source_app && (
              <span className="meta-with-icon">
                <Box size={13} aria-hidden="true" />
                {alert.source_app}
              </span>
            )}
            <span
              className="font-mono meta-with-icon"
              title={ipInfo.ingestionIp && ipInfo.ingestionIp !== ipInfo.displayIp ? `Client IP: ${ipInfo.displayIp} · Ingestion sender: ${ipInfo.ingestionIp}` : `IP attribution: ${ipInfo.ipSourceLabel}`}
            >
              <Globe size={13} aria-hidden="true" />
              {ipInfo.displayIp}
            </span>
            {alert.username && (
              <span className="meta-with-icon">
                <User size={13} aria-hidden="true" />
                {alert.username}
              </span>
            )}
            {alert.endpoint && (
              <span className="font-mono meta-with-icon">
                <MapPin size={13} aria-hidden="true" />
                {alert.endpoint}
              </span>
            )}
            <span className="meta-with-icon">
              <Clock size={13} aria-hidden="true" />
              {timeAgo}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setExpanded((e) => !e)} disabled={busy}>
              {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              Rule Guidance
            </button>

            {onViewInsight && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onViewInsight(alert)} disabled={busy}>
                <ExternalLink size={13} />
                Investigate
              </button>
            )}

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                navigate(
                  `/incidents?alertId=${encodeURIComponent(alert.id)}&title=${encodeURIComponent(alert.title)}&severity=${encodeURIComponent(alert.severity || 'medium')}`
                )
              }
              disabled={busy}
            >
              <FilePlus2 size={13} />
              Log Incident
            </button>

            {alert.status !== 'resolved' && (
              <button type="button" className="btn btn-success btn-sm" onClick={() => handleStatusChange('resolved')} disabled={busy}>
                <CheckCircle size={13} />
                Resolve
              </button>
            )}
            {alert.status === 'active' && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleStatusChange('investigating')} disabled={busy}>
                <Eye size={13} />
                Investigating
              </button>
            )}
            {alert.status !== 'false_positive' && alert.status !== 'resolved' && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleStatusChange('false_positive')} disabled={busy}>
                <Shield size={13} />
                False Positive
              </button>
            )}
            {ipInfo.hasValidIp && (
              <button type="button" className="btn btn-danger btn-sm" onClick={handleBlockIp} disabled={busy}>
                <Ban size={13} />
                Block IP
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => onDelete(alert)}
                disabled={busy}
                aria-label={`Delete alert ${alert.title}`}
              >
                <Trash2 size={13} />
                Delete
              </button>
            )}
          </div>
        </div>
      </div>

      {expanded && (
        <div style={{ marginTop: '0.9rem', paddingTop: '0.9rem', borderTop: '1px solid var(--border)' }}>
          {ipInfo.ingestionIp && ipInfo.ingestionIp !== ipInfo.displayIp && (
            <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '0.65rem' }}>
              Attribution: Event client IP <code className="font-mono">{ipInfo.displayIp}</code> ({ipInfo.ipSourceLabel}) · Forwarded by service host{' '}
              <code className="font-mono">{ipInfo.ingestionIp}</code>
            </p>
          )}
          {alert.ai_explanation && (
            <div className="ai-panel" style={{ marginBottom: '0.75rem' }}>
              <div className="ai-header">
                <div className="ai-icon">
                  <Brain size={17} />
                </div>
                <div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 650, color: 'var(--text-bright)' }}>
                    Rule Explanation
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    Generated from matched detection signature
                  </div>
                </div>
              </div>
              <div className="ai-content" style={{ fontSize: '0.82rem' }}>
                {alert.ai_explanation.split('\n').map((line, i) => (
                  <React.Fragment key={i}>
                    {line.replace(/\*\*(.*?)\*\*/g, '$1')}
                    <br />
                  </React.Fragment>
                ))}
              </div>
            </div>
          )}

          {alert.ai_recommendation && (
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: '0.75rem' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 650, color: 'var(--accent-blue)', marginBottom: '0.45rem' }} className="meta-with-icon">
                <Lightbulb size={14} />
                Recommended Actions
              </div>
              <div className="ai-content" style={{ fontSize: '0.8rem' }}>
                {alert.ai_recommendation.split('\n').map((line, i) => (
                  <React.Fragment key={i}>
                    {line}
                    <br />
                  </React.Fragment>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
