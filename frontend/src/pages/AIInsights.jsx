import React, { useState, useEffect, useCallback } from 'react';
import { insightsApi, alertsApi } from '../api/client';
import { parseTimestampSafe } from '../components/alerts/AlertCard';
import ErrorBanner from '../components/common/ErrorBanner';
import AIChatbot from '../components/AIChatbot';
import { Brain, AlertTriangle, Clock, Lightbulb, TrendingUp, Shield, CheckCircle, RefreshCw } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';

function InsightPanel({ alert, insight, onBack }) {
  const detectedAt = parseTimestampSafe(alert.created_at);

  return (
    <div className="animate-fade-in">
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
          ← Back
        </button>
        <h2 style={{ margin: 0, minWidth: 0, overflowWrap: 'anywhere' }}>Alert Investigation: {alert.title}</h2>
      </div>

      <div className={`card alert-item ${alert.severity}`} style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Severity</div>
            <span className={`badge badge-${alert.severity}`}>{alert.severity?.toUpperCase()}</span>
          </div>
          <div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Attack Type</div>
            <div style={{ fontSize: '0.875rem', color: 'var(--text-primary)' }}>{alert.attack_type}</div>
          </div>
          <div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Source IP</div>
            <div style={{ fontSize: '0.875rem', fontFamily: 'monospace', color: 'var(--accent-blue)' }}>
              {alert.ip_address || 'Unknown'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Targeted User</div>
            <div style={{ fontSize: '0.875rem', color: 'var(--text-primary)' }}>{alert.username || 'N/A'}</div>
          </div>
          <div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Application</div>
            <div style={{ fontSize: '0.875rem', color: 'var(--text-primary)' }}>{alert.source_app || 'N/A'}</div>
          </div>
          <div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Detected</div>
            <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
              {detectedAt ? formatDistanceToNow(detectedAt, { addSuffix: true }) : 'N/A'}
            </div>
          </div>
        </div>
      </div>

      <div className="responsive-investigation">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="ai-panel">
            <div className="ai-header">
              <div className="ai-icon">
                <Brain size={19} />
              </div>
              <div>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>Deterministic Rule Analysis</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Template derived from recorded detection evidence
                </div>
              </div>
            </div>
            <div className="ai-content">
              {(insight?.aiAnalysis?.explanation || alert.ai_explanation || 'No explanation recorded.')
                .split('\n')
                .map((line, i) => (
                  <React.Fragment key={i}>
                    {line.replace(/\*\*(.*?)\*\*/g, '$1')}
                    <br />
                  </React.Fragment>
                ))}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <span className="card-title">
                <Lightbulb size={16} /> Recommended Actions
              </span>
              <span className={`badge badge-${alert.severity}`}>
                {insight?.aiAnalysis?.analysis?.mitigation_priority || 'Review'}
              </span>
            </div>
            <div>
              {(insight?.aiAnalysis?.analysis?.recommendations || []).map((rec, i) => (
                <div key={i} className="ai-rec-item">
                  <span className="ai-rec-num">{i + 1}.</span>
                  <span>{rec}</span>
                </div>
              ))}
              {(!insight?.aiAnalysis?.analysis?.recommendations ||
                insight.aiAnalysis.analysis.recommendations.length === 0) && (
                <div className="ai-content" style={{ fontSize: '0.82rem' }}>
                  {(alert.ai_recommendation || 'Review the alert and apply appropriate remediation.')
                    .split('\n')
                    .map((line, i) => (
                      <React.Fragment key={i}>
                        {line}
                        <br />
                      </React.Fragment>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="card">
            <div className="card-header">
              <span className="card-title">
                <Clock size={15} /> Recorded Timeline
              </span>
            </div>
            <div className="timeline">
              {(insight?.timeline || [{ time: alert.created_at, event: 'Alert detected' }]).map((t, i) => {
                const tDate = parseTimestampSafe(t.time);
                return (
                  <div key={i} className="timeline-item">
                    <div className="timeline-dot" />
                    <div className="timeline-content">
                      <div className="timeline-time">{tDate ? formatDistanceToNow(tDate, { addSuffix: true }) : ''}</div>
                      <div className="timeline-event">{t.event}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {insight?.relatedAlerts?.length > 0 && (
            <div className="card">
              <div className="card-header">
                <span className="card-title">
                  <AlertTriangle size={15} /> Related Recorded Alerts
                </span>
              </div>
              {insight.relatedAlerts.map((r) => (
                <div key={r.id} style={{ padding: '0.5rem 0', borderBottom: '1px solid var(--border)', fontSize: '0.8rem' }}>
                  <span className={`badge badge-${r.severity}`} style={{ marginRight: '0.5rem' }}>
                    {r.severity}
                  </span>
                  <span style={{ color: 'var(--text-secondary)' }}>{r.title}</span>
                </div>
              ))}
            </div>
          )}

          {insight?.aiAnalysis?.analysis?.supporting_evidence?.length > 0 && (
            <div className="card">
              <div className="card-header">
                <span className="card-title">
                  <Shield size={15} /> Recorded Evidence
                </span>
              </div>
              {insight.aiAnalysis.analysis.supporting_evidence.map((e, i) => (
                <div
                  key={i}
                  style={{
                    padding: '0.35rem 0',
                    borderBottom: '1px solid var(--border)',
                    fontSize: '0.8rem',
                    color: 'var(--text-secondary)',
                    display: 'flex',
                    gap: '0.5rem',
                  }}
                >
                  <span style={{ color: 'var(--accent-blue)' }}>•</span>
                  <span>{e}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AIInsights() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [alertInsight, setAlertInsight] = useState(null);
  const [insightLoading, setInsightLoading] = useState(false);
  const [recentAlerts, setRecentAlerts] = useState([]);
  const [searchParams, setSearchParams] = useSearchParams();

  const loadAlertInsight = useCallback(async (alert) => {
    setSelectedAlert(alert);
    setInsightLoading(true);
    try {
      const res = await insightsApi.getAlertInsight(alert.id);
      setAlertInsight(res);
    } catch (err) {
      toast.error(err.message || 'Failed to load alert investigation');
      setSelectedAlert(null);
    } finally {
      setInsightLoading(false);
    }
  }, []);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sumRes, alertsRes] = await Promise.all([
        insightsApi.getSummary(),
        alertsApi.getAlerts({ limit: 15, status: 'active' }),
      ]);
      setSummary(sumRes);
      setRecentAlerts(alertsRes.alerts || []);
      const alertId = searchParams.get('alertId');
      if (alertId) loadAlertInsight({ id: alertId });
    } catch (err) {
      setError(err.message || 'Failed to load security insights.');
    } finally {
      setLoading(false);
    }
  }, [searchParams, loadAlertInsight]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  if (selectedAlert && insightLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div className="skeleton" style={{ height: 48, width: 280 }} />
        <div className="skeleton" style={{ height: 140 }} />
        <div className="skeleton" style={{ height: 220 }} />
      </div>
    );
  }

  if (selectedAlert && alertInsight) {
    return (
      <div>
        <InsightPanel
          alert={alertInsight.alert || selectedAlert}
          insight={alertInsight}
          onBack={() => {
            setSelectedAlert(null);
            setAlertInsight(null);
            if (searchParams.has('alertId')) {
              setSearchParams({});
            }
          }}
        />
        <AIChatbot summary={summary} />
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Security Insights &amp; Assistant</h1>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
            Deterministic 24-hour posture summary, per-alert investigation, and assistant ({summary?.ai_configured ? 'Gemini AI configured' : 'deterministic rule mode'})
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={loadSummary} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {error && (
        <div style={{ marginBottom: '1.25rem' }}>
          <ErrorBanner title="Failed to load insights" message={error} onRetry={loadSummary} />
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: 120, borderRadius: 'var(--radius-lg)' }} />
          ))}
        </div>
      ) : (
        <div className="responsive-insights">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="ai-panel">
              <div className="ai-header">
                <div className="ai-icon">
                  <Brain size={20} />
                </div>
                <div style={{ flex: '1 1 170px', minWidth: 0 }}>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>24-Hour Security Summary</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Computed deterministically from recorded alert counts
                  </div>
                </div>
                <div style={{ flexShrink: 0 }}>
                  <span
                    className={`badge badge-${
                      summary?.summary?.risk_level === 'CRITICAL'
                        ? 'critical'
                        : summary?.summary?.risk_level === 'HIGH'
                        ? 'high'
                        : 'medium'
                    }`}
                  >
                    Risk: {summary?.summary?.risk_level || 'LOW'}
                  </span>
                </div>
              </div>
              <div className="ai-content" style={{ whiteSpace: 'pre-wrap' }}>
                {(summary?.summary?.summary || 'No activity recorded today.').replace(/\*\*(.*?)\*\*/g, '$1')}
              </div>
              {summary?.summary?.priority_action && (
                <div
                  style={{
                    marginTop: '1rem',
                    padding: '0.75rem',
                    background: 'var(--high-dim)',
                    border: '1px solid var(--high-border)',
                    borderRadius: 6,
                    fontSize: '0.83rem',
                    color: 'var(--high)',
                    display: 'flex',
                    gap: '0.55rem',
                    alignItems: 'flex-start',
                    minWidth: 0,
                    overflowWrap: 'anywhere',
                  }}
                >
                  <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span style={{ minWidth: 0 }}>{summary.summary.priority_action}</span>
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <span className="card-title">
                  <Brain size={16} /> Investigate Active Alerts
                </span>
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
                Select an active alert below to inspect recorded evidence, related events, and remediation checklists.
              </p>
              {recentAlerts.length === 0 ? (
                <div className="empty-state" style={{ padding: '2rem' }}>
                  <div className="empty-state-icon">
                    <CheckCircle size={36} strokeWidth={1.6} />
                  </div>
                  <h3>No active alerts</h3>
                  <p>Trigger synthetic scenarios in MiniBank Lab to inspect rule-based investigations.</p>
                </div>
              ) : (
                recentAlerts.map((alert) => (
                  <button
                    type="button"
                    key={alert.id}
                    style={{ padding: '0.75rem', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', marginBottom: '0.5rem' }}
                    className={`alert-item insight-alert-button ${alert.severity}`}
                    onClick={() => loadAlertInsight(alert)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', minWidth: 0 }}>
                      <span className={`badge badge-${alert.severity}`}>{alert.severity}</span>
                      <span style={{ fontSize: '0.875rem', color: 'var(--text-primary)', flex: '1 1 140px', minWidth: 0, overflowWrap: 'anywhere' }}>{alert.title}</span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--accent-blue)', flexShrink: 0 }}>Inspect →</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="card">
              <div className="card-header">
                <span className="card-title">
                  <TrendingUp size={15} /> Top Categories (24h)
                </span>
              </div>
              {summary?.topThreats?.length > 0 ? (
                summary.topThreats.map((t, i) => (
                  <div
                    key={i}
                    style={{
                      padding: '0.6rem 0',
                      borderBottom: '1px solid var(--border)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.75rem',
                    }}
                  >
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', width: 20, textAlign: 'center' }}>
                      #{i + 1}
                    </span>
                    <div style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-primary)' }}>{t.attack_type}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{t.count} incident(s)</div>
                    </div>
                    <span className={`badge badge-${t.max_severity}`}>{t.max_severity}</span>
                  </div>
                ))
              ) : (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', padding: '1rem 0' }}>No alerts recorded today</div>
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <span className="card-title">Affected Applications</span>
              </div>
              {summary?.affectedApps?.length > 0 ? (
                summary.affectedApps.map((app, i) => (
                  <div
                    key={i}
                    style={{
                      padding: '0.6rem 0',
                      borderBottom: '1px solid var(--border)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.5rem',
                      minWidth: 0,
                    }}
                  >
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-primary)', minWidth: 0, overflowWrap: 'anywhere' }}>{app.source_app || 'Unknown'}</span>
                    <span className="badge badge-info" style={{ flexShrink: 0 }}>{app.alert_count} alerts</span>
                  </div>
                ))
              ) : (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', padding: '1rem 0' }}>No affected applications</div>
              )}
            </div>
          </div>
        </div>
      )}

      <AIChatbot summary={summary} />
    </div>
  );
}
