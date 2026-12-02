import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from './AuthContext';

const AlertContext = createContext(null);

export function AlertProvider({ children }) {
  const { user } = useAuth();
  const [liveAlerts, setLiveAlerts] = useState([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [stats, setStats] = useState({ total: 0, critical: 0 });
  const streamRef = useRef(null);
  const reconnectRef = useRef(null);

  const processMessage = useCallback(msg => {
    if (msg.type === 'connected') {
      setWsConnected(true);
    } else if (msg.type === 'new_alert' && msg.data) {
      const alert = msg.data;
      setLiveAlerts(prev => [alert, ...prev.filter(item => item.id !== alert.id)].slice(0, 100));
      setStats(prev => ({ total: prev.total + 1, critical: prev.critical + (alert.severity === 'critical' ? 1 : 0) }));
      if (alert.severity === 'critical' && localStorage.getItem('ns_notify_critical') === 'false') return;
      const showToast = ['critical', 'high'].includes(alert.severity) ? toast.error : toast;
      showToast(`${(alert.severity || 'Security').toUpperCase()}: ${alert.title || 'New security event'}`, {
        duration: alert.severity === 'critical' ? 8000 : 4000,
        style: { background: '#17242e', color: '#e9f0f4', border: '1px solid #3e5260', fontSize: '.85rem' }
      });
    }
  }, []);

  const connect = useCallback(() => {
    const token = localStorage.getItem('ns_token');
    if (!user || !token || streamRef.current) return;
    const controller = new AbortController();
    streamRef.current = controller;

    // fetch() allows a normal Authorization header; EventSource cannot supply one.
    // The server keeps this stream private and does not accept long-lived tokens in URLs.
    const run = async () => {
      try {
        const response = await fetch('/api/events/stream', {
          headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
          signal: controller.signal,
          cache: 'no-store'
        });
        if (!response.ok || !response.body) throw new Error('Live stream unavailable');
        setWsConnected(true);
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!controller.signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
          let boundary = buffer.indexOf('\n\n');
          while (boundary !== -1) {
            const event = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            const payload = event.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
            if (payload) {
              try { processMessage(JSON.parse(payload)); } catch { /* ignore malformed event */ }
            }
            boundary = buffer.indexOf('\n\n');
          }
        }
        if (!controller.signal.aborted) throw new Error('Live stream disconnected');
      } catch {
        if (!controller.signal.aborted) {
          setWsConnected(false);
          reconnectRef.current = setTimeout(() => {
            reconnectRef.current = null;
            streamRef.current = null;
            connect();
          }, 5000);
        }
      } finally {
        if (streamRef.current === controller && !reconnectRef.current) streamRef.current = null;
      }
    };
    run();
  }, [user, processMessage]);

  useEffect(() => {
    if (!user) { setWsConnected(false); setLiveAlerts([]); return; }
    connect();
    const token = localStorage.getItem('ns_token');
    const fetchController = new AbortController();
    if (token) fetch('/api/alerts?limit=10&status=active', {
      headers: { Authorization: `Bearer ${token}` },
      signal: fetchController.signal
    }).then(response => response.ok ? response.json() : null)
      .then(data => { if (!fetchController.signal.aborted && data?.alerts) setLiveAlerts(data.alerts); })
      .catch(() => {});
    return () => {
      fetchController.abort();
      streamRef.current?.abort();
      streamRef.current = null;
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
      reconnectRef.current = null;
      setWsConnected(false);
    };
  }, [user, connect]);

  const clearLiveAlerts = () => setLiveAlerts([]);

  return (
    <AlertContext.Provider value={{ liveAlerts, wsConnected, stats, clearLiveAlerts, reconnect: connect }}>
      {children}
    </AlertContext.Provider>
  );
}

export function useAlerts() {
  const context = useContext(AlertContext);
  if (!context) throw new Error('useAlerts must be used within AlertProvider');
  return context;
}
