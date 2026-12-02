import React, { createContext, useContext, useState, useEffect } from 'react';
import { authApi } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('ns_token');
    const savedUser = localStorage.getItem('ns_user');
    if (token && savedUser) {
      try {
        JSON.parse(savedUser);
      } catch {
        localStorage.removeItem('ns_token');
        localStorage.removeItem('ns_user');
        setLoading(false);
        return;
      }
      // Verify token is still valid
      authApi.me().then(res => {
        setUser(res.user);
        localStorage.setItem('ns_user', JSON.stringify(res.user));
      }).catch(() => {
        localStorage.removeItem('ns_token');
        localStorage.removeItem('ns_user');
        setUser(null);
      }).finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (username, password) => {
    const res = await authApi.login({ username, password });
    localStorage.setItem('ns_token', res.token);
    localStorage.setItem('ns_user', JSON.stringify(res.user));
    setUser(res.user);
    return res;
  };

  const logout = () => {
    localStorage.removeItem('ns_token');
    localStorage.removeItem('ns_user');
    setUser(null);
  };

  const updateProfile = async (data) => {
    const res = await authApi.updateMe(data);
    setUser(res.user);
    localStorage.setItem('ns_user', JSON.stringify(res.user));
    return res.user;
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, updateProfile, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
