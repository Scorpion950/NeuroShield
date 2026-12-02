import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from './AuthContext';

const AlertContext = createContext(null);

const BACKOFF_MS = [2000, 4000, 8000, 15000, 30000];

export function AlertProvider({ children }) {
  const { user } = useAuth();
  const [liveAlerts, setLiveAlerts] = useState([]);
  const [connectionState, setConnectionState] = useState('disconnected'); // connecting | connected | reconnecting | disconnected | failed
  const [stats, setStats] = useState({ total: 0, critical: 0 });
  const streamRef = useRef(null);
  const reconnectRef = useRef(null);
  const attemptsRef = useRef(0);

  const processMessage = useCallback((msg) => {
    if (msg.type === 'connected') {
      attemptsRef.current = 0;
      setConnectionState('connected');
    } else if (msg.type === 'new_alert' && msg.data) {
      const alert = msg.data;
      setLiveAlerts((prev) => [alert, ...prev.filter((item) => item.id !== alert.id)].slice(0, 100));
      setStats((prev) => ({
        total: prev.total + 1,
        critical: prev.critical + (alert.severity === 'critical' ? 1 : 0),
      }));

      if (alert.severity === 'critical' && localStorage.getItem('ns_notify_critical') === 'false') {
        return;
      }
      const showToast = ['critical', 'high'].includes(alert.severity) ? toast.error : toast;
      showToast(`${(alert.severity || 'Security').toUpperCase()}: ${alert.title || 'New security event'}`, {
        duration: alert.severity === 'critical' ? 8000 : 4000,
        style: { background: '#142034', color: '#e4eaf4', border: '1px solid #455b77', fontSize: '.85rem' },
      });
    }
  }, []);

  const connect = useCallback((manual = false) => {
    const token = localStorage.getItem('ns_token');
    if (!user || !token) {
      setConnectionState('disconnected');
      return;
    }
    if (streamRef.current && !manual) return;

    if (manual) {
      attemptsRef.current = 0;
      if (reconnectRef.current) {
        clearTimeout(reconnectRef.current);
        reconnectRef.current = null;
      }
      streamRef.current?.abort();
      streamRef.current = null;
    }

    const controller = new AbortController();
    streamRef.current = controller;
    setConnectionState(attemptsRef.current > 0 ? 'reconnecting' : 'connecting');

    const run = async () => {
      try {
        const response = await fetch('/api/events/stream', {
          headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
          signal: controller.signal,
          cache: 'no-store',
        });

        if (response.status === 401) {
          controller.abort();
          setConnectionState('disconnected');
          window.dispatchEvent(new Event('ns:auth-expired'));
          return;
        }

        if (!response.ok || !response.body) {
          throw new Error('Live stream unavailable');
        }

        attemptsRef.current = 0;
        setConnectionState('connected');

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
            const payload = event
              .split('\n')
              .filter((line) => line.startsWith('data:'))
              .map((line) => line.slice(5).trimStart())
              .join('\n');
            if (payload) {
              try {
                processMessage(JSON.parse(payload));
              } catch {
                // ignore malformed SSE JSON frame
              }
            }
            boundary = buffer.indexOf('\n\n');
          }
        }

        if (!controller.signal.aborted) {
          throw new Error('Live stream disconnected');
        }
      } catch {
        if (!controller.signal.aborted) {
          streamRef.current = null;
          if (attemptsRef.current >= BACKOFF_MS.length) {
            setConnectionState('failed');
            return;
          }
          const delay = BACKOFF_MS[attemptsRef.current];
          attemptsRef.current += 1;
          setConnectionState('reconnecting');
          reconnectRef.current = setTimeout(() => {
            reconnectRef.current = null;
            connect(false);
          }, delay);
        }
      } finally {
        if (streamRef.current === controller) {
          streamRef.current = null;
        }
      }
    };

    run();
  }, [user, processMessage]);

  useEffect(() => {
    if (!user) {
      setConnectionState('disconnected');
      setLiveAlerts([]);
      return undefined;
    }

    attemptsRef.current = 0;
    connect(false);

    const token = localStorage.getItem('ns_token');
    const fetchController = new AbortController();
    if (token) {
      fetch('/api/alerts?limit=10&status=active', {
        headers: { Authorization: `Bearer ${token}` },
        signal: fetchController.signal,
      })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (!fetchController.signal.aborted && Array.isArray(data?.alerts)) {
            setLiveAlerts(data.alerts);
          }
        })
        .catch(() => {});
    }

    const abortConnections = () => {
      fetchController.abort();
      streamRef.current?.abort();
      streamRef.current = null;
      if (reconnectRef.current) {
        clearTimeout(reconnectRef.current);
        reconnectRef.current = null;
      }
    };

    const handlePageHide = () => {
      abortConnections();
      setConnectionState('disconnected');
    };

    const handlePageShow = (event) => {
      if (event.persisted) {
        attemptsRef.current = 0;
        connect(false);
      }
    };

    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
      abortConnections();
      setConnectionState('disconnected');
    };
  }, [user, connect]);

  const clearLiveAlerts = () => setLiveAlerts([]);

  const syncAlertStatus = useCallback((id, status) => {
    setLiveAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status } : a))
    );
  }, []);

  const removeLiveAlert = useCallback((ids) => {
    const idSet = new Set(Array.isArray(ids) ? ids : [ids]);
    setLiveAlerts((prev) => prev.filter((a) => !idSet.has(a.id)));
  }, []);

  const reconnect = useCallback(() => connect(true), [connect]);

  return (
    <AlertContext.Provider
      value={{
        liveAlerts,
        wsConnected: connectionState === 'connected',
        connectionState,
        stats,
        clearLiveAlerts,
        syncAlertStatus,
        removeLiveAlert,
        reconnect,
      }}
    >
      {children}
    </AlertContext.Provider>
  );
}

export function useAlerts() {
  const context = useContext(AlertContext);
  if (!context) throw new Error('useAlerts must be used within AlertProvider');
  return context;
}
