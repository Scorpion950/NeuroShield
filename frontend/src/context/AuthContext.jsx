import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi } from '../api/client';

const AuthContext = createContext(null);

function syncLocalPreferences(prefs) {
  if (!prefs || typeof prefs !== 'object') return;
  if (prefs.notifyCritical !== undefined) {
    localStorage.setItem('ns_notify_critical', String(prefs.notifyCritical !== false));
  }
  if (prefs.refreshIntervalSec !== undefined) {
    localStorage.setItem('ns_refresh_interval', String(prefs.refreshIntervalSec));
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    localStorage.removeItem('ns_token');
    localStorage.removeItem('ns_user');
    setUser(null);
  }, []);

  useEffect(() => {
    const onExpired = () => logout();
    window.addEventListener('ns:auth-expired', onExpired);
    return () => window.removeEventListener('ns:auth-expired', onExpired);
  }, [logout]);

  useEffect(() => {
    const token = localStorage.getItem('ns_token');
    const savedUser = localStorage.getItem('ns_user');
    if (token && savedUser) {
      try {
        JSON.parse(savedUser);
      } catch {
        logout();
        setLoading(false);
        return;
      }

      authApi
        .me()
        .then((res) => {
          setUser(res.user);
          syncLocalPreferences(res.user?.preferences);
          localStorage.setItem('ns_user', JSON.stringify(res.user));
        })
        .catch(() => {
          logout();
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [logout]);

  const login = async (username, password) => {
    const res = await authApi.login({ username, password });
    localStorage.setItem('ns_token', res.token);
    localStorage.setItem('ns_user', JSON.stringify(res.user));
    syncLocalPreferences(res.user?.preferences);
    setUser(res.user);
    return res;
  };

  const updateProfile = async (data) => {
    const res = await authApi.updateMe(data);
    const merged = { ...user, ...res.user };
    setUser(merged);
    localStorage.setItem('ns_user', JSON.stringify(merged));
    return merged;
  };

  const changePassword = async (data) => {
    const res = await authApi.changePassword(data);
    if (res.token) {
      localStorage.setItem('ns_token', res.token);
    }
    return res;
  };

  const updatePreferences = async (data) => {
    const res = await authApi.updatePreferences(data);
    const merged = { ...user, preferences: res.preferences };
    setUser(merged);
    syncLocalPreferences(res.preferences);
    localStorage.setItem('ns_user', JSON.stringify(merged));
    return res.preferences;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        updateProfile,
        changePassword,
        updatePreferences,
        isAuthenticated: Boolean(user),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
