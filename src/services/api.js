import { buildQueryString } from './query.js';

// JWT held strictly in JavaScript memory (never localStorage/sessionStorage)
let authToken = null;
let refreshToken = null;
let refreshPromise = null;

const interceptors = {
  request: [],
  response: [],
  error: [],
};

export class ApiError extends Error {
  constructor({ message, status, code, fields, data, cause }) {
    super(message, { cause });
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.data = data;
  }
}

export function setAuthToken(token, nextRefreshToken) {
  authToken = token || null;
  if (!authToken) {
    refreshToken = null;
  } else if (typeof nextRefreshToken === 'string') {
    refreshToken = nextRefreshToken || null;
  }
}

export function getAuthToken() {
  return authToken;
}

export function addApiInterceptor(interceptor) {
  const registered = [];
  for (const phase of Object.keys(interceptors)) {
    const handler = interceptor?.[phase];
    if (typeof handler === 'function') {
      interceptors[phase].push(handler);
      registered.push([phase, handler]);
    }
  }

  return () => {
    for (const [phase, handler] of registered) {
      const index = interceptors[phase].indexOf(handler);
      if (index >= 0) interceptors[phase].splice(index, 1);
    }
  };
}

function notifyUnauthorized() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('360auto:unauthorized'));
  }
}

async function fetchPayload(path, options, token = authToken) {
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(path, { ...options, headers });
  } catch (cause) {
    throw new ApiError({
      message: `Network request failed: ${cause?.message || 'Unable to reach the server.'}`,
      status: 0,
      code: 'NETWORK_ERROR',
      fields: null,
      cause,
    });
  }

  const contentType = response.headers.get('content-type') || '';
  const responseText = await response.text();
  let data = responseText;
  if (contentType.includes('application/json') && responseText) {
    try {
      data = JSON.parse(responseText);
    } catch (cause) {
      throw new ApiError({
        message: `The server returned invalid JSON (${response.status}).`,
        status: response.status,
        code: 'INVALID_RESPONSE',
        fields: null,
        cause,
      });
    }
  } else if (!responseText) {
    data = {};
  }

  if (!response.ok) {
    const message = typeof data === 'string' ? data : data?.error || data?.message;
    throw new ApiError({
      message: message || `Request failed (${response.status})`,
      status: response.status,
      code: data?.code || (response.status === 401 ? 'UNAUTHORIZED' : `HTTP_${response.status}`),
      fields: data?.fields || data?.errors || null,
      data,
    });
  }
  return data;
}

async function renewAuthToken() {
  if (!refreshToken) return false;
  if (!refreshPromise) {
    const currentRefreshToken = refreshToken;
    refreshPromise = fetchPayload('/api/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: currentRefreshToken }),
    }, null)
      .then((session) => {
        if (!session?.token || !session?.refreshToken) return false;
        setAuthToken(session.token, session.refreshToken);
        return true;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiRequest(path, options = {}) {
  const { skipAuthRefresh = false, ...fetchOptions } = options;
  let request = { ...fetchOptions, headers: { ...(fetchOptions.headers || {}) } };
  for (const interceptor of interceptors.request) {
    request = (await interceptor({ path, options: request })) || request;
  }

  try {
    let response = await fetchPayload(path, request);
    for (const interceptor of interceptors.response) {
      response = (await interceptor({ path, options: request, response })) ?? response;
    }
    return response;
  } catch (error) {
    let finalError = error;
    if (error.status === 401 && authToken && !skipAuthRefresh && refreshToken) {
      try {
        if (await renewAuthToken()) {
          return apiRequest(path, { ...fetchOptions, skipAuthRefresh: true });
        }
      } catch {
        finalError = error;
      }
    }
    if (error.status === 401 && authToken) {
      setAuthToken(null);
      notifyUnauthorized();
    }
    for (const interceptor of interceptors.error) {
      finalError = (await interceptor({ path, options: request, error: finalError })) || finalError;
    }
    throw finalError;
  }
}

function normalizeApiPath(path) {
  return path.startsWith('/api/') || path === '/api' ? path : `/api${path.startsWith('/') ? path : `/${path}`}`;
}

function appendQuery(path, params) {
  if (!params || !Object.keys(params).length) return path;
  const suffix = buildQueryString(params);
  if (!suffix) return path;
  return `${path}${path.includes('?') ? '&' : suffix[0]}${suffix.slice(1)}`;
}

export const api = {
  get: (path, params, options = {}) => apiRequest(appendQuery(normalizeApiPath(path), params), { ...options, method: 'GET' }),
  post: (path, body) => apiRequest(normalizeApiPath(path), { method: 'POST', body: JSON.stringify(body ?? {}) }),
  put: (path, body) => apiRequest(normalizeApiPath(path), { method: 'PUT', body: JSON.stringify(body ?? {}) }),
  patch: (path, body) => apiRequest(normalizeApiPath(path), { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
  del: (path) => apiRequest(normalizeApiPath(path), { method: 'DELETE' }),
};

export function downloadCsv(filename, headers, rows) {
  const escapeCell = (v) => {
    const str = String(v ?? '').replace(/"/g, '""');
    return /[",\n]/.test(str) ? `"${str}"` : str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
