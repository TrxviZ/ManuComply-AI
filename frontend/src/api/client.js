const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

function getToken() {
  return localStorage.getItem('manucomply_token') || '';
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errData = await res.json();
      message = errData.detail || errData.message || message;
    } catch {
      // ignore parse errors
    }
    if (res.status === 401 && path !== '/api/auth/login') {
      localStorage.removeItem('manucomply_token');
      localStorage.removeItem('manucomply_user');
    }
    throw new Error(message);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return res.json();
  }
  return res;
}

export async function downloadFile(path, fallbackFilename) {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error(`Download failed (${res.status})`);
  }
  const blob = await res.blob();
  const cd = res.headers.get('content-disposition') || '';
  const match = cd.match(/filename="?([^"]+)"?/i);
  const filename = match ? match[1] : fallbackFilename;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const api = {
  health: () => request('/api/health'),
  demoAccounts: () => request('/api/auth/demo-accounts'),
  login: (email, password) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  me: () => request('/api/auth/me'),
  getProducts: () => request('/api/products'),
  getDashboard: () => request('/api/dashboard'),
  uploadDocument: (file, productId) => {
    const fd = new FormData();
    fd.append('file', file);
    if (productId) fd.append('product_id', String(productId));
    return request('/api/inspections/upload', { method: 'POST', body: fd });
  },
  validateAndCreateInspection: (payload) =>
    request('/api/inspections/validate-and-create', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getInspections: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '' && v !== 'ALL') {
        qs.set(k, String(v));
      }
    });
    const query = qs.toString();
    return request(`/api/inspections${query ? `?${query}` : ''}`);
  },
  getInspection: (id) => request(`/api/inspections/${id}`),
  deleteInspection: (id) => request(`/api/inspections/${id}`, { method: 'DELETE' }),
  rerunAiAnalysis: (id) => request(`/api/ai/analyze/${id}`, { method: 'POST' }),
  chatAi: (payload) =>
    request('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getApprovals: (statusFilter = 'ALL') =>
    request(`/api/approvals${statusFilter && statusFilter !== 'ALL' ? `?status_filter=${statusFilter}` : ''}`),
  submitApproval: (id, comment) =>
    request(`/api/approvals/${id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ comment }),
    }),
  decideApproval: (id, decision, comment, confirmFailedOverride = false) =>
    request(`/api/approvals/${id}/decide`, {
      method: 'POST',
      body: JSON.stringify({
        decision,
        comment,
        confirm_failed_override: confirmFailedOverride,
      }),
    }),
  getReports: () => request('/api/reports'),
  previewReport: (id) => request(`/api/reports/${id}/preview`),
  downloadPdf: (id, code) => downloadFile(`/api/reports/${id}/pdf`, `ManuComply_${code}.pdf`),
  downloadExcel: (id, code) => downloadFile(`/api/reports/${id}/excel`, `ManuComply_${code}.xlsx`),
  getAnalytics: () => request('/api/analytics'),
  resetDemo: () => request('/api/system/reset-demo', { method: 'POST' }),
};
