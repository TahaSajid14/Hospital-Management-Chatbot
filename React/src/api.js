const API_BASE = import.meta.env.VITE_API_BASE || '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  if (res.status === 204) return null;

  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }

  if (!res.ok) {
    throw new Error(data?.message || data?.title || `Request failed (${res.status})`);
  }

  return data;
}

export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const api = {
  health: () => request('/health'),
  getDepartments: (date) => request(`/departments${date ? `?date=${encodeURIComponent(date)}` : ''}`),
  getSlots: (departmentId, date) =>
    request(`/departments/${departmentId}/slots${date ? `?date=${encodeURIComponent(date)}` : ''}`),
  getTokens: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '') qs.set(k, String(v));
    });
    const query = qs.toString();
    return request(`/tokens${query ? `?${query}` : ''}`);
  },
  getTokenByNumber: (tokenNumber) => request(`/tokens/${encodeURIComponent(tokenNumber)}`),
  createToken: (payload) =>
    request('/tokens', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTokenStatus: (id, status) =>
    request(`/tokens/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  deleteToken: (id) =>
    request(`/tokens/${id}`, {
      method: 'DELETE',
    }),
  getStats: (date) => request(`/tokens/stats${date ? `?date=${encodeURIComponent(date)}` : ''}`),
  sendChat: (messages, draft) =>
    request('/chat', {
      method: 'POST',
      body: JSON.stringify({ messages, draft }),
    }),
};
