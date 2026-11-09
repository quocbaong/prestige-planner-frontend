import axios from 'axios';

const configuredGatewayUrl = import.meta.env.VITE_API_URL?.trim();
if (!configuredGatewayUrl) {
  throw new Error('VITE_API_URL must be configured with the Gateway base URL');
}
const gatewayUrl = configuredGatewayUrl.replace(/\/+$/, '');
const gatewayBaseUrl = gatewayUrl.endsWith('/api/v1') ? gatewayUrl : `${gatewayUrl}/api/v1`;

const JSON_TIMEOUT_MS = 15000;
// The refresh call gets its own, shorter budget. `refreshPromise` below is shared by every 401 in
// flight, so a request that never settles pins that promise pending forever and every later 401
// waits on the same dead one -- a single hang used to break refreshing for the rest of the session.
const REFRESH_TIMEOUT_MS = 8000;

const api = axios.create({
  baseURL: gatewayBaseUrl,
  headers: {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true',
  },
  withCredentials: true,
  timeout: JSON_TIMEOUT_MS,
});

// The access token lives here and nowhere else. It used to sit in localStorage next to the refresh
// token, where any script on the page could read a credential good for seven days; the refresh token
// is now an HttpOnly cookie the browser never exposes, and this one dies with the tab.
let accessToken = null;

// Credentials left behind by the build that kept them in localStorage are purged here, once, when
// this module is first imported -- before any route, provider or interceptor exists to skip it.
// Doing it only in clearSession() below was not enough: the three callers of that are the failure
// paths (a failed refresh, a failed boot, a logout), so a browser that simply upgrades and logs in
// again keeps a seven-day refresh token in readable storage until it happens to sign out. Those are
// exactly the browsers this change is meant to protect.
try {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
} catch {
  // A storage-blocked browser throws on access. Swallowing it matters here more than elsewhere: a
  // throw at module scope would fail the import and take the whole bundle down with it.
}

export const setAccessToken = (token) => {
  accessToken = token || null;
};

export const getAccessToken = () => accessToken;

// Requests that must go out with no Authorization header at all. `logout` belongs here for the same
// reason `refresh` does: the moment it matters most is the moment the access token has already
// expired, and the gateway decodes any bearer it is handed and answers 401 for a stale one before
// the request ever reaches Auth -- which would leave the refresh cookie and the server-side session
// alive. Without the header the call goes through and the cookie does the work.
const publicAuthPaths = [
  '/auth/login', '/auth/register', '/auth/google', '/auth/refresh', '/auth/logout', '/auth/verify-otp',
  '/auth/resend-otp', '/auth/forgot-password', '/auth/verify-reset-otp', '/auth/reset-password',
];

let refreshPromise = null;

// The one way to mint a fresh access token, and deliberately single-flight. The server rotates the
// refresh token on every call, so two refreshes racing each other end with the second presenting a
// token the first has already revoked -- answered 401, which every caller here reads as "the cookie is
// gone". A page load used to do exactly that: the boot path in AuthContext and the 401 interceptor
// each sent their own, and the loser's 401 cleared the cached profile, forcing a login for a session
// whose seven-day cookie was still sitting in the jar. Sharing the call removes the second request
// rather than trying to survive what it returns. It installs the token itself so no caller can forget.
export const refreshAccessToken = async () => {
  refreshPromise ||= api.post('/auth/refresh', {}, {
    skipAuthRefresh: true,
    timeout: REFRESH_TIMEOUT_MS,
  }).finally(() => { refreshPromise = null; });

  const response = await refreshPromise;
  setAccessToken(response.data.accessToken);
  return response;
};

const createCorrelationId = () => (
  typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `pp-${Date.now()}-${Math.random().toString(36).slice(2)}`
);

const getCorrelationId = (response) => (
  response?.headers?.['x-correlation-id']
  || response?.headers?.['X-Correlation-Id']
  || response?.config?.headers?.['X-Correlation-Id']
);

const normalizeError = (error) => {
  const responseData = error.response?.data;
  const normalized = {
    status: error.response?.status || error.status || 0,
    code: responseData?.code || responseData?.errorCode || error.code || 'REQUEST_FAILED',
    message: responseData?.message || responseData?.error || error.message || 'Request failed',
    correlationId: getCorrelationId(error.response) || error.correlationId || null,
    details: responseData?.details || responseData,
  };
  normalized.error = normalized.message;
  error.correlationId = normalized.correlationId;
  error.apiError = normalized;
  if (error.response) error.response.data = normalized;
  return error;
};

export const clearSession = () => {
  accessToken = null;
  localStorage.removeItem('user');
  // Belt and braces. The purge at the top of this module already ran on load, so these two are
  // normally no-ops; they stay because signing out is the one operation that must never leave a
  // credential behind, whichever route reaches it.
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
};

api.interceptors.request.use(
  (config) => {
    const token = accessToken;
    const requestUrl = config.url || '';
    const isPublicAuthRequest = publicAuthPaths.some((path) => requestUrl.includes(path));
    // Public authentication flows must reach Auth even when an expired token is still in memory.
    if (token && !config.skipAuthRefresh && !isPublicAuthRequest) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    config.headers['X-Correlation-Id'] = config.headers['X-Correlation-Id'] || createCorrelationId();
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const correlationId = getCorrelationId(error.response);
    if (correlationId) error.correlationId = correlationId;
    const requestUrl = originalRequest?.url || '';
    const isAuthRequest = requestUrl.includes('/auth/');

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isAuthRequest) {
      originalRequest._retry = true;

      try {
        // No token in the body on purpose: the refresh token rides in the HttpOnly cookie, which the
        // browser attaches to this path on its own and which no script here can read.
        const response = await refreshAccessToken();

        originalRequest.headers.Authorization = `Bearer ${response.data.accessToken}`;
        return api(originalRequest);
      } catch (err) {
        // A 401 here means the cookie is gone or the session was revoked server-side -- signed out.
        // Anything else says nothing about the cookie: a gateway that is still starting answers with
        // no response at all, and clearing on that signed a good seven-day session out for the week.
        const failure = normalizeError(err);
        if (failure.apiError.status === 401) {
          clearSession();
          if (window.location.pathname !== '/login') window.location.assign('/login');
        }
        return Promise.reject(failure);
      }
    }

    return Promise.reject(normalizeError(error));
  }
);

export default api;
