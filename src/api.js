const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    throw new Error(data?.error || `요청 실패 (${res.status})`);
  }
  return data;
}

export const api = {
  // Public & Participant
  getPublicEvent: (code) => request(`/events/${encodeURIComponent(code)}/public`),
  joinEvent: (code, body) =>
    request(`/events/${encodeURIComponent(code)}/join`, { method: 'POST', body: JSON.stringify(body) }),
  getParticipantState: (code, participantId) =>
    request(`/events/${encodeURIComponent(code)}/participant/${participantId}/state`),
  updateProfile: (code, participantId, body) =>
    request(`/events/${encodeURIComponent(code)}/participant/${participantId}/profile`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  drawTopic: (code, participantId, category) =>
    request(`/events/${encodeURIComponent(code)}/participant/${participantId}/icebreaking/draw`, {
      method: 'POST',
      body: JSON.stringify({ category }),
    }),
  saveMemo: (code, participantId, targetId, body) =>
    request(`/events/${encodeURIComponent(code)}/participant/${participantId}/memos/${targetId}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  saveChoices: (code, participantId, choices) =>
    request(`/events/${encodeURIComponent(code)}/participant/${participantId}/choices`, {
      method: 'PUT',
      body: JSON.stringify({ choices }),
    }),
  getQr: (code, baseUrl) =>
    request(`/events/${encodeURIComponent(code)}/qr?baseUrl=${encodeURIComponent(baseUrl)}`),

  // Admin
  listEvents: () => request('/admin/events'),
  createEvent: (body) => request('/admin/events', { method: 'POST', body: JSON.stringify(body) }),
  resetDemo: () => request('/admin/demo/reset', { method: 'POST' }),
  getAdminDashboard: (eventId) => request(`/admin/events/${eventId}/dashboard`),
  controlEvent: (eventId, body) =>
    request(`/admin/events/${eventId}/control`, { method: 'PATCH', body: JSON.stringify(body) }),
  updateParticipant: (eventId, participantId, body) =>
    request(`/admin/events/${eventId}/participants/${participantId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  bulkAddParticipants: (eventId, participants) =>
    request(`/admin/events/${eventId}/participants/bulk`, {
      method: 'POST',
      body: JSON.stringify({ participants }),
    }),
  rebuildAssignments: (eventId) =>
    request(`/admin/events/${eventId}/assignments/rebuild`, { method: 'POST' }),
  addTopic: (eventId, body) =>
    request(`/admin/events/${eventId}/topics`, { method: 'POST', body: JSON.stringify(body) }),
  toggleTopic: (topicId, is_active) =>
    request(`/admin/topics/${topicId}`, { method: 'PATCH', body: JSON.stringify({ is_active }) }),
  getExportCsvUrl: (eventId) => `${API_BASE}/admin/events/${eventId}/export.csv`,
};

export function subscribeEventStream(code, onUpdate) {
  const es = new EventSource(`${API_BASE}/events/${encodeURIComponent(code)}/stream`);
  es.onmessage = (ev) => {
    try {
      const parsed = JSON.parse(ev.data);
      onUpdate(parsed);
    } catch {
      onUpdate({ type: 'update' });
    }
  };
  return () => es.close();
}

export function formatRemaining(event, serverOffsetMs = 0) {
  if (!event) return '00:00';
  if (event.paused_remaining_sec != null) {
    const s = Math.max(0, Math.floor(event.paused_remaining_sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }
  if (!event.round_ends_at) {
    const s = Math.max(0, Math.floor(event.round_duration_sec || 1200));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }
  const now = Date.now() + serverOffsetMs;
  const diffSec = Math.max(0, Math.ceil((Date.parse(event.round_ends_at) - now) / 1000));
  return `${String(Math.floor(diffSec / 60)).padStart(2, '0')}:${String(diffSec % 60).padStart(2, '0')}`;
}
