/**
 * api.js — 모든 REST API 요청을 fetch()로 처리하며 HTTP 상태 코드별 에러를 명확히 분리합니다.
 */

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const STATUS_FALLBACK_MESSAGES = {
  400: '입력값을 다시 확인해주세요 (400 Bad Request).',
  401: '로그인이 필요하거나 인증 정보가 올바르지 않습니다 (401 Unauthorized).',
  403: '다른 사용자의 데이터에는 접근할 수 없습니다 (403 Forbidden).',
  404: '요청한 리소스를 찾을 수 없습니다 (404 Not Found).',
  409: '이미 존재하는 데이터이거나 중복 요청입니다 (409 Conflict).',
  500: '서버 내부 오류가 발생했습니다 (500 Internal Server Error).',
  501: '아직 백엔드 API가 구현되지 않은 뼈대 상태입니다 (501 Not Implemented).',
};

async function apiFetch(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const serverMessage =
      typeof data.error === 'string' && data.error.trim().length > 0
        ? data.error
        : STATUS_FALLBACK_MESSAGES[res.status] || `요청 처리 실패 (HTTP ${res.status})`;
    throw new ApiError(res.status, serverMessage);
  }

  return { status: res.status, data };
}

export const api = {
  // Auth (3. routes/auth.js)
  register: (payload) => apiFetch('/api/register', { method: 'POST', body: payload }),
  login: (payload) => apiFetch('/api/login', { method: 'POST', body: payload }),
  logout: () => apiFetch('/api/logout', { method: 'POST' }),
  me: () => apiFetch('/api/me', { method: 'GET' }),
  consoleMe: () => apiFetch('/api/console/me', { method: 'GET' }),
  consoleLogin: (body) => apiFetch('/api/console/login', { method: 'POST', body }),
  consoleLogout: () => apiFetch('/api/console/logout', { method: 'POST' }),
  resetTestDb: () => apiFetch('/api/console/reset-db', { method: 'POST', body: { confirm: true } }),
  async loginAsDemo() {
    await apiFetch('/api/console/test-login', { method: 'POST' });
    return apiFetch('/api/test-login', { method: 'POST' });
  },

  // Categories (4.1 routes/pomodoros.js)
  listCategories: () => apiFetch('/api/categories', { method: 'GET' }),
  createCategory: (payload) => apiFetch('/api/categories', { method: 'POST', body: payload }),
  updateCategory: (id, payload) => apiFetch(`/api/categories/${id}`, { method: 'PUT', body: payload }),
  deleteCategory: (id) => apiFetch(`/api/categories/${id}`, { method: 'DELETE' }),

  // Pomodoros & Stats (4.2 routes/pomodoros.js)
  getStats: () => apiFetch('/api/pomodoros/stats', { method: 'GET' }),
  listPomodoros: () => apiFetch('/api/pomodoros', { method: 'GET' }),
  getPomodoro: (id) => apiFetch(`/api/pomodoros/${id}`, { method: 'GET' }),
  createPomodoro: (payload) => apiFetch('/api/pomodoros', { method: 'POST', body: payload }),
  updatePomodoro: (id, payload) => apiFetch(`/api/pomodoros/${id}`, { method: 'PUT', body: payload }),
  deletePomodoro: (id) => apiFetch(`/api/pomodoros/${id}`, { method: 'DELETE' }),

  // Lobbies (5.1 routes/lobbies.js)
  listLobbies: (query = '') =>
    apiFetch(`/api/lobbies${query ? `?q=${encodeURIComponent(query)}` : ''}`, { method: 'GET' }),
  hostLobby: (payload) => apiFetch('/api/lobbies/host', { method: 'POST', body: payload }),
  closeLobby: (id) => apiFetch(`/api/lobbies/${id}`, { method: 'DELETE' }),
};
