import Constants from 'expo-constants';

const API_BASE =
  process.env.EXPO_PUBLIC_API_URL ||
  Constants.expoConfig?.extra?.apiBaseUrl ||
  'http://10.0.2.2:3000';

let authToken = null;

export function setMobileToken(token) {
  authToken = token || null;
}

export async function mobileRequest(path, options = {}) {
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch (cause) {
    const error = new Error(`Network request failed: ${cause?.message || 'Unable to reach the server.'}`);
    error.status = 0;
    error.cause = cause;
    throw error;
  }
  const text = await res.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch (cause) {
      if (res.ok) {
        const error = new Error(`The server returned invalid JSON (${res.status}).`);
        error.status = res.status;
        error.cause = cause;
        throw error;
      }
      data = { error: text };
    }
  }
  if (!res.ok) {
    const error = new Error(data.error || `Request failed (${res.status})`);
    error.status = res.status;
    error.data = data;
    throw error;
  }
  return data;
}
