import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('ns_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const url = error.config?.url || '';
    if (error.response?.status === 401 && !url.includes('/auth/login') && !url.includes('/ingest/')) {
      localStorage.removeItem('ns_token');
      localStorage.removeItem('ns_user');
      window.dispatchEvent(new Event('ns:auth-expired'));
    }

    const payload = error.response?.data;
    const message =
      (payload && typeof payload === 'object' && payload.message) ||
      error.message ||
      'Request failed';

    const normalized = new Error(message);
    normalized.status = error.response?.status || 0;
    normalized.response = error.response;
    normalized.data = payload;
    return Promise.reject(normalized);
  }
);

// Auth
export const authApi = {
  login: (credentials) => api.post('/auth/login', credentials),
  me: () => api.get('/auth/me'),
  updateMe: (data) => api.put('/auth/me', data),
  changePassword: (data) => api.put('/auth/password', data),
  updatePreferences: (data) => api.put('/auth/preferences', data),
};

// Dashboard
export const dashboardApi = {
  getStats: () => api.get('/dashboard/stats'),
  getRecentAlerts: () => api.get('/dashboard/recent-alerts'),
  getSystemHealth: () => api.get('/dashboard/system-health'),
};

// Alerts
export const alertsApi = {
  getAlerts: (params) => api.get('/alerts', { params }),
  getAlert: (id) => api.get(`/alerts/${id}`),
  updateStatus: (id, status) => api.patch(`/alerts/${id}/status`, { status }),
  bulkAction: (data) => api.post('/alerts/bulk-action', data),
  deleteAlert: (id) => api.delete(`/alerts/${id}`),
  getIncidents: (params) => api.get('/incidents', { params }),
};

// Applications
export const applicationsApi = {
  getAll: () => api.get('/applications'),
  getApplications: () => api.get('/applications'),
  getApplication: (id) => api.get(`/applications/${id}`),
  createApplication: (data) => api.post('/applications', data),
  updateApplication: (id, data) => api.put(`/applications/${id}`, data),
  deleteApplication: (id) => api.delete(`/applications/${id}`),
};

// API Keys
export const apiKeysApi = {
  getAll: () => api.get('/apikeys'),
  getKeys: () => api.get('/apikeys'),
  verifyKey: (key) => api.get('/ingest/verify', { headers: { 'X-API-Key': key } }),
  createKey: (data) => api.post('/apikeys', data),
  rotateKey: (id) => api.post(`/apikeys/${id}/rotate`),
  revokeKey: (id) => api.patch(`/apikeys/${id}/revoke`),
  activateKey: (id) => api.patch(`/apikeys/${id}/activate`),
  deleteKey: (id) => api.delete(`/apikeys/${id}`),
};

// Insights
export const insightsApi = {
  getSummary: () => api.get('/insights/summary'),
  getAlertInsight: (id) => api.get(`/insights/alert/${id}`),
  getTrends: (paramsOrHours = 24) => {
    const params = typeof paramsOrHours === 'object' ? paramsOrHours : { hours: paramsOrHours };
    return api.get('/insights/trends', { params });
  },
};

// Persistent Security Assistant
export const chatApi = {
  list: (offset = 0) => api.get('/assistant/conversations', { params: { offset } }),
  create: (id) => api.post('/assistant/conversations', { id }),
  get: (id, before) => api.get(`/assistant/conversations/${id}`, { params: { before } }),
  rename: (id, title) => api.patch(`/assistant/conversations/${id}`, { title }),
  remove: (id) => api.delete(`/assistant/conversations/${id}`),
  send: (id, data) => api.post(`/assistant/conversations/${id}/messages`, data, { timeout: 30000 }),
  memory: () => api.get('/assistant/memory'),
  enableMemory: (enabled) => api.patch('/assistant/memory', { enabled }),
  saveMemory: (content, id) => id
    ? api.patch(`/assistant/memory/${id}`, { content, approved: true })
    : api.post('/assistant/memory', { content, approved: true }),
  deleteMemory: (id) => api.delete(`/assistant/memory/${id}`),
  clearMemory: () => api.delete('/assistant/memory', { data: { confirm: true } }),
};

// Incidents
export const incidentsApi = {
  getIncidents: (params) => api.get('/incidents', { params }),
  createIncident: (data) => api.post('/incidents', data),
  updateIncident: (id, data) => api.patch(`/incidents/${id}`, data),
  deleteIncident: (id) => api.delete(`/incidents/${id}`),
};

// Blocked IPs
export const blockedIpsApi = {
  getAll: (params) => api.get('/blocked-ips', { params }),
  block: (data) => api.post('/blocked-ips', data),
  unblock: (id) => api.delete(`/blocked-ips/${id}`),
  check: (ip) => api.get(`/blocked-ips/check/${encodeURIComponent(ip)}`),
};

// MiniBank lab
export const minibankApi = {
  login: (data) => api.post('/minibank/auth/login', data),
  logout: () => api.post('/minibank/auth/logout'),
  getTransactions: () => api.get('/minibank/transactions'),
  transfer: (data) => api.post('/minibank/transfer', data),
  simulate: (key, body = {}) => api.post(`/minibank/simulate/${key}`, body),
};

export default api;
