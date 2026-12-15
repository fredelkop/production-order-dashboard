import axios from 'axios';

const http = axios.create({ baseURL: '/api', timeout: 12_000, withCredentials: true });

let accessToken = null;
let serverOffsetMs = 0;
let refreshing = null;
const inFlightGets = new Map();

export class ApiError extends Error {
  constructor(message, { status, errors = [], correlationId, data, code, retryAfter = 0 } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
    this.correlationId = correlationId;
    this.data = data;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

let sessionExpiredHandler = null;

/** Called once when a 401 survives the refresh attempt: the session is over. */
export function setSessionExpiredHandler(handler) {
  sessionExpiredHandler = handler;
}

export function setAccessToken(token) {
  accessToken = token ?? null;
}

export function getAccessToken() {
  return accessToken;
}

/** Server clock corrected by the last `X-Server-Time` header. */
export function serverNow() {
  return new Date(Date.now() + serverOffsetMs);
}

export function serverSkewMs() {
  return serverOffsetMs;
}

function readServerTime(headers) {
  const value = headers?.['x-server-time'];
  if (!value) return;
  const parsed = new Date(value).getTime();
  if (Number.isFinite(parsed)) serverOffsetMs = parsed - Date.now();
}

function csrfHeaders() {
  const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/);
  return match ? { 'X-CSRF-Token': decodeURIComponent(match[1]) } : {};
}

function toApiError(error) {
  const response = error.response;
  if (response) {
    const body = response.data ?? {};
    return new ApiError(body.message ?? `Request failed with status ${response.status}`, {
      status: response.status,
      errors: Array.isArray(body.errors) ? body.errors : [],
      correlationId: body.correlationId,
      data: body.data,
      code: body.code,
      retryAfter: Number(response.headers?.['retry-after']) || 0,
    });
  }
  const message =
    error.code === 'ECONNABORTED'
      ? 'The API took too long to answer. Check that the backend is running.'
      : 'The API is not reachable. Check that the backend is running on port 3001.';
  return new ApiError(message);
}

async function refreshSession() {
  const response = await axios.post('/api/auth/refresh', null, {
    withCredentials: true,
    timeout: 12_000,
    headers: csrfHeaders(),
  });
  const session = response.data.data;
  setAccessToken(session.accessToken);
  return session;
}

http.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

http.interceptors.response.use(
  (response) => {
    readServerTime(response.headers);
    return response;
  },
  async (error) => {
    const config = error.config ?? {};
    readServerTime(error.response?.headers);
    const status = error.response?.status;
    const isAuthCall = (config.url ?? '').startsWith('/auth/');

    // One refresh attempt per request, then one retry with the new access token.
    if (status === 401 && !config.__retried && !isAuthCall) {
      try {
        refreshing = refreshing ?? refreshSession().finally(() => (refreshing = null));
        await refreshing;
        config.__retried = true;
        return http(config);
      } catch {
        // Refresh failed: the session is over, so the shell sends the user back to sign in.
        sessionExpiredHandler?.();
      }
    }

    const retryable =
      config.method === 'get' &&
      (config.__retries ?? 0) < 2 &&
      (!error.response || [502, 503, 504].includes(status));
    if (retryable) {
      const attempt = (config.__retries ?? 0) + 1;
      config.__retries = attempt;
      await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** (attempt - 1)));
      return http(config);
    }

    throw toApiError(error);
  },
);

function unwrap(response) {
  return { data: response.data.data, meta: response.data.meta };
}

function request(config) {
  if (config.method !== 'get') return http(config).then(unwrap);
  // Deduplicate identical in-flight GETs: KPI cards and the table share calls. The pending
  // status check carries its own token, so the token is part of the key.
  const key = `${config.url}|${JSON.stringify(config.params ?? {})}|${config.headers?.Authorization ?? ''}`;
  if (!inFlightGets.has(key)) {
    const promise = http(config)
      .then(unwrap)
      .finally(() => inFlightGets.delete(key));
    inFlightGets.set(key, promise);
  }
  return inFlightGets.get(key);
}

const idempotencyKey = () =>
  globalThis.crypto?.randomUUID?.() ?? `idem-${Date.now()}-${Math.random().toString(16).slice(2)}`;

export const api = {
  auth: {
    login: (body) => request({ method: 'post', url: '/auth/login', data: body }),
    register: (body) => request({ method: 'post', url: '/auth/register', data: body }),
    status: (token) =>
      request({
        method: 'get',
        url: '/auth/status',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }),
    google: (body) => request({ method: 'post', url: '/auth/google', data: body }),
    googleComplete: (body) =>
      request({ method: 'post', url: '/auth/google/complete', data: body }),
    forgot: (body) => request({ method: 'post', url: '/auth/forgot', data: body }),
    reset: (body) => request({ method: 'post', url: '/auth/reset', data: body }),
    refresh: () => refreshSession(),
    logout: () =>
      request({ method: 'post', url: '/auth/logout', headers: csrfHeaders() }).finally(() =>
        setAccessToken(null),
      ),
    me: () => request({ method: 'get', url: '/auth/me' }),
  },
  orders: {
    list: (params) => request({ method: 'get', url: '/orders', params }),
    create: (body) =>
      request({
        method: 'post',
        url: '/orders',
        data: body,
        headers: { 'Idempotency-Key': idempotencyKey() },
      }),
    clone: (id) => request({ method: 'post', url: `/orders/${id}/clone` }),
    updateStatus: (id, body) => request({ method: 'patch', url: `/orders/${id}`, data: body }),
    remove: (id, body = {}) => request({ method: 'delete', url: `/orders/${id}`, data: body }),
    restore: (id) => request({ method: 'post', url: `/orders/${id}/restore` }),
  },
  notifications: {
    list: (params) => request({ method: 'get', url: '/notifications', params }),
    read: (id) => request({ method: 'patch', url: `/notifications/${id}/read` }),
    readAll: () => request({ method: 'post', url: '/notifications/read-all' }),
    remove: (id) => request({ method: 'delete', url: `/notifications/${id}` }),
    restore: (id) => request({ method: 'post', url: `/notifications/${id}/restore` }),
  },
  managements: {
    list: (params) => request({ method: 'get', url: '/managements', params }),
    create: (body) => request({ method: 'post', url: '/managements', data: body }),
    update: (id, body) => request({ method: 'patch', url: `/managements/${id}`, data: body }),
    remove: (id) => request({ method: 'delete', url: `/managements/${id}` }),
  },
  dlq: {
    list: (params) => request({ method: 'get', url: '/admin/dlq', params }),
    retry: (id) => request({ method: 'post', url: `/admin/dlq/${id}/retry` }),
    remove: (id) => request({ method: 'delete', url: `/admin/dlq/${id}` }),
  },
  users: {
    list: (params) => request({ method: 'get', url: '/admin/users', params }),
    get: (id) => request({ method: 'get', url: `/admin/users/${id}` }),
    create: (body) => request({ method: 'post', url: '/admin/users', data: body }),
    update: (id, body) => request({ method: 'patch', url: `/admin/users/${id}`, data: body }),
    sendReset: (id) => request({ method: 'post', url: `/admin/users/${id}/reset-password` }),
    remove: (id) => request({ method: 'delete', url: `/admin/users/${id}` }),
  },
  health: () => request({ method: 'get', url: '/health' }),
  events: {
    ticket: () => request({ method: 'post', url: '/events/ticket' }),
    poll: (params) => request({ method: 'get', url: '/events/poll', params, timeout: 35_000 }),
  },
};
