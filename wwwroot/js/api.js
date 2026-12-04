const STORAGE_KEY = 'diagnosys_api_base';

export function getDefaultOrigin() {
  if (window.location.protocol.startsWith('http')) {
    return window.location.origin;
  }
  return 'https://localhost:7231';
}

export function getApiBase() {
  const saved = localStorage.getItem(STORAGE_KEY);
  return (saved && saved.trim() ? saved.trim() : getDefaultOrigin()).replace(/\/+$/, '');
}

export function setApiBase(url) {
  const cleaned = (url || '').trim().replace(/\/+$/, '');
  if (!cleaned || cleaned === getDefaultOrigin()) {
    localStorage.removeItem(STORAGE_KEY);
  } else {
    localStorage.setItem(STORAGE_KEY, cleaned);
  }
}

export async function apiFetch(path, options = {}) {
  const url = `${getApiBase()}${path}`;
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });

  if (!res.ok) {
    let errText = `Request failed (HTTP ${res.status})`;
    try {
      const data = await res.json();
      if (data?.message) {
        errText = data.message;
      } else if (data?.errors && typeof data.errors === 'object') {
        const firstKey = Object.keys(data.errors)[0];
        const msgs = firstKey ? data.errors[firstKey] : null;
        errText = Array.isArray(msgs) && msgs.length ? msgs[0] : (data.title || errText);
      } else if (data?.title) {
        errText = data.title;
      }
    } catch {
      // keep default HTTP status message
    }
    throw new Error(errText);
  }

  if (res.status === 204) return null;
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

export async function apiStreamSse(path, options = {}, { onMeta, onDelta, onDone } = {}) {
  const url = `${getApiBase()}${path}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(options.headers || {})
    },
    ...options
  });

  if (!res.ok) {
    let errText = `Request failed (HTTP ${res.status})`;
    try {
      const data = await res.json();
      errText = data?.message || data?.title || errText;
    } catch {
      // keep default
    }
    throw new Error(errText);
  }

  if (!res.body) {
    throw new Error('Streaming is not supported by this browser.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const processLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) return;
    const raw = trimmed.slice(5).trim();
    if (!raw) return;
    try {
      const evt = JSON.parse(raw);
      if (evt.type === 'meta' && onMeta) onMeta(evt);
      else if (evt.type === 'delta' && onDelta) onDelta(evt.text || '');
      else if (evt.type === 'done' && onDone) onDone();
    } catch {
      // ignore malformed chunk
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      processLine(line);
    }
  }

  if (buffer.trim()) {
    processLine(buffer);
  }
}

export const api = {
  patients: {
    list: () => apiFetch('/api/ClinicPatients'),
    get: (id) => apiFetch(`/api/ClinicPatients/${encodeURIComponent(id)}`),
    create: (payload) => apiFetch('/api/ClinicPatients', { method: 'POST', body: JSON.stringify(payload) }),
    update: (id, payload) => apiFetch(`/api/ClinicPatients/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
    remove: (id) => apiFetch(`/api/ClinicPatients/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },
  orders: {
    list: () => apiFetch('/api/LabTests'),
    get: (id) => apiFetch(`/api/LabTests/${id}`),
    resultInfo: (id) => apiFetch(`/api/LabTests/${id}/result-info`),
    create: (payload) => apiFetch('/api/LabTests', { method: 'POST', body: JSON.stringify(payload) }),
    update: (id, payload) => apiFetch(`/api/LabTests/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
    remove: (id) => apiFetch(`/api/LabTests/${id}`, { method: 'DELETE' })
  },
  cbc: {
    list: () => apiFetch('/api/Cbc'),
    get: (id) => apiFetch(`/api/Cbc/${id}`),
    create: (payload) => apiFetch('/api/Cbc', { method: 'POST', body: JSON.stringify(payload) }),
    update: (id, payload) => apiFetch(`/api/Cbc/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
    remove: (id) => apiFetch(`/api/Cbc/${id}`, { method: 'DELETE' })
  },
  urinalysis: {
    list: () => apiFetch('/api/Urinalysi'),
    get: (id) => apiFetch(`/api/Urinalysi/${id}`),
    create: (payload) => apiFetch('/api/Urinalysi', { method: 'POST', body: JSON.stringify(payload) }),
    update: (id, payload) => apiFetch(`/api/Urinalysi/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
    remove: (id) => apiFetch(`/api/Urinalysi/${id}`, { method: 'DELETE' })
  },
  fecalysis: {
    list: () => apiFetch('/api/Fecalysi'),
    get: (id) => apiFetch(`/api/Fecalysi/${id}`),
    create: (payload) => apiFetch('/api/Fecalysi', { method: 'POST', body: JSON.stringify(payload) }),
    update: (id, payload) => apiFetch(`/api/Fecalysi/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
    remove: (id) => apiFetch(`/api/Fecalysi/${id}`, { method: 'DELETE' })
  },
  catalog: {
    list: () => apiFetch('/api/LabTestCatalog'),
    get: (id) => apiFetch(`/api/LabTestCatalog/${id}`),
    create: (payload) => apiFetch('/api/LabTestCatalog', { method: 'POST', body: JSON.stringify(payload) }),
    update: (id, payload) => apiFetch(`/api/LabTestCatalog/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
    remove: (id) => apiFetch(`/api/LabTestCatalog/${id}`, { method: 'DELETE' })
  },
  payments: {
    list: () => apiFetch('/api/Payments'),
    get: (id) => apiFetch(`/api/Payments/${id}`),
    create: (payload) => apiFetch('/api/Payments', { method: 'POST', body: JSON.stringify(payload) }),
    update: (id, payload) => apiFetch(`/api/Payments/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
    remove: (id) => apiFetch(`/api/Payments/${id}`, { method: 'DELETE' })
  },
  users: {
    list: () => apiFetch('/api/Users'),
    get: (id) => apiFetch(`/api/Users/${id}`),
    create: (payload) => apiFetch('/api/Users', { method: 'POST', body: JSON.stringify(payload) }),
    update: (id, payload) => apiFetch(`/api/Users/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
    remove: (id) => apiFetch(`/api/Users/${id}`, { method: 'DELETE' })
  },
  ai: {
    ask: (question) => apiFetch('/api/AiAssistant/ask', { method: 'POST', body: JSON.stringify({ question }) }),
    askStream: (question, handlers) =>
      apiStreamSse('/api/AiAssistant/ask/stream', { body: JSON.stringify({ question }) }, handlers),
    explainOrder: (orderId) => apiFetch(`/api/AiAssistant/explain-order/${orderId}`, { method: 'POST' }),
    explainOrderStream: (orderId, handlers) =>
      apiStreamSse(`/api/AiAssistant/explain-order/${orderId}/stream`, {}, handlers)
  }
};
