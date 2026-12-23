import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_BASE =
  process.env.EXPO_PUBLIC_API_URL ||
  Constants.expoConfig?.extra?.apiBaseUrl ||
  'http://10.0.2.2:3000';

let authToken = null;
let refreshToken = null;
let refreshPromise = null;
const SESSION_KEY = '360auto_mobile_session_v1';

export async function saveMobileSession(session) {
  authToken = session?.token || null;
  refreshToken = session?.refreshToken || null;
  if (authToken && refreshToken) {
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify({ token: authToken, refreshToken }));
  } else {
    await AsyncStorage.removeItem(SESSION_KEY);
  }
}

export async function clearMobileSession() {
  authToken = null;
  refreshToken = null;
  await AsyncStorage.removeItem(SESSION_KEY);
}

async function performRequest(path, options = {}, token = authToken) {
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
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

async function renewMobileSession() {
  if (!refreshToken) return false;
  if (!refreshPromise) {
    const currentRefreshToken = refreshToken;
    refreshPromise = performRequest('/api/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: currentRefreshToken }),
    }, null)
      .then(async (session) => {
        await saveMobileSession(session);
        return true;
      })
      .catch(async () => {
        await clearMobileSession();
        return false;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function restoreMobileSession() {
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    refreshToken = saved.refreshToken || null;
    if (!refreshToken || !(await renewMobileSession())) return null;
    return await performRequest('/api/state');
  } catch {
    await clearMobileSession();
    return null;
  }
}

export async function mobileRequest(path, options = {}) {
  try {
    return await performRequest(path, options);
  } catch (error) {
    if (error.status !== 401 || !refreshToken || path === '/api/auth/refresh') throw error;
    if (!(await renewMobileSession())) throw error;
    return performRequest(path, options);
  }
}
