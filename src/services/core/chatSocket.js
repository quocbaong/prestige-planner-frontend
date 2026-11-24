import { io } from 'socket.io-client';
import { getAccessToken, refreshAccessToken, clearSession } from '@/lib/axios';
import { notifyChatUnreadChanged } from '@/services/core/chatService';

const resolveSocketOrigin = () => {
  const configured = import.meta.env.VITE_API_URL?.trim() || '';
  const trimmed = configured.replace(/\/+$/, '');
  const withoutApiPrefix = trimmed.endsWith('/api/v1')
    ? trimmed.slice(0, -'/api/v1'.length)
    : trimmed;

  if (withoutApiPrefix) return withoutApiPrefix;
  if (typeof window !== 'undefined') return window.location.origin;
  return 'http://localhost:8080';
};

const SOCKET_PATH = '/api/v1/chat/socket';
const PRESENCE_PING_INTERVAL_MS = 25000;

let socketInstance = null;
let currentSocketUserId = null;
let subscriberCount = 0;
let presenceTimer = null;
let authRetryTimer = null;
let authRetryAttempt = 0;
let isRefreshingAuth = false;
let hasConnectedOnce = false;

const listeners = new Map();
const presenceByUserId = new Map();

const emitLocal = (event, payload) => {
  const set = listeners.get(event);
  if (!set) return;
  for (const handler of set) {
    try {
      handler(payload);
    } catch (err) {
      console.error(`Error in chatSocket listener for ${event}:`, err);
    }
  }
};

const clearPresenceInterval = () => {
  if (presenceTimer) {
    clearInterval(presenceTimer);
    presenceTimer = null;
  }
};

const clearAuthRetryTimer = () => {
  if (authRetryTimer) {
    clearTimeout(authRetryTimer);
    authRetryTimer = null;
  }
};

const startPresenceInterval = () => {
  clearPresenceInterval();
  presenceTimer = setInterval(() => {
    if (socketInstance?.connected) {
      socketInstance.emit('presence:ping', {});
    }
  }, PRESENCE_PING_INTERVAL_MS);
};

const handleAuthFailureAndReconnect = async () => {
  if (isRefreshingAuth || subscriberCount <= 0) return;
  clearAuthRetryTimer();
  isRefreshingAuth = true;
  try {
    await refreshAccessToken();
    authRetryAttempt = 0;
    const freshToken = getAccessToken();
    if (freshToken && socketInstance && subscriberCount > 0 && !socketInstance.connected) {
      socketInstance.connect();
    }
  } catch (err) {
    const status = err?.apiError?.status || err?.response?.status || err?.status || 0;
    if (status === 401) {
      authRetryAttempt = 0;
      clearSession();
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.assign('/login');
      }
      return;
    }
    if (subscriberCount > 0) {
      const delayMs = Math.min(30000, 1000 * Math.pow(2, authRetryAttempt));
      authRetryAttempt = Math.min(authRetryAttempt + 1, 5);
      authRetryTimer = setTimeout(() => {
        authRetryTimer = null;
        handleAuthFailureAndReconnect();
      }, delayMs);
    }
  } finally {
    isRefreshingAuth = false;
  }
};

const ensureSocket = (userId) => {
  if (!userId) return null;

  if (socketInstance && currentSocketUserId && String(currentSocketUserId) !== String(userId)) {
    clearPresenceInterval();
    clearAuthRetryTimer();
    authRetryAttempt = 0;
    presenceByUserId.clear();
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
    socketInstance = null;
    currentSocketUserId = null;
    hasConnectedOnce = false;
  }

  if (socketInstance) {
    if (!socketInstance.connected && !isRefreshingAuth && !authRetryTimer) {
      const token = getAccessToken();
      if (token) {
        socketInstance.connect();
      } else {
        handleAuthFailureAndReconnect();
      }
    }
    return socketInstance;
  }

  currentSocketUserId = String(userId);
  hasConnectedOnce = false;
  authRetryAttempt = 0;
  presenceByUserId.clear();

  const socket = io(resolveSocketOrigin(), {
    path: SOCKET_PATH,
    transports: ['websocket'],
    autoConnect: false,
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
    auth: (cb) => {
      cb({ token: getAccessToken() || '' });
    },
  });

  socket.on('connect', () => {
    clearAuthRetryTimer();
    authRetryAttempt = 0;
    const isReconnect = hasConnectedOnce;
    hasConnectedOnce = true;
    startPresenceInterval();
    socket.emit('presence:ping', {});
    emitLocal('socket:connected', { isReconnect });
    if (isReconnect) {
      notifyChatUnreadChanged();
    }
  });

  socket.on('disconnect', (reason) => {
    clearPresenceInterval();
    emitLocal('socket:disconnected', { reason });
    if (reason === 'io server disconnect' && subscriberCount > 0 && !isRefreshingAuth && !authRetryTimer) {
      handleAuthFailureAndReconnect();
    }
  });

  socket.on('auth:error', (payload) => {
    if (payload?.code === 'TOKEN_EXPIRED') {
      handleAuthFailureAndReconnect();
    }
  });

  socket.on('connect_error', (err) => {
    if (err?.message === 'AUTHENTICATION_FAILED' || !getAccessToken()) {
      handleAuthFailureAndReconnect();
    }
  });

  for (const serverEvent of [
    'message:new',
    'message:redacted',
    'conversation:read',
    'conversation:updated',
    'typing',
    'user:presence',
    'sync:required',
    'ai:status',
    'ticket:checked-in',
    'event:attendee-checked-in',
  ]) {
    socket.on(serverEvent, (payload) => {
      if (serverEvent === 'user:presence' && payload?.userId) {
        presenceByUserId.set(String(payload.userId), {
          online: Boolean(payload.online),
          lastSeenAt: payload.lastSeenAt || null,
        });
      }
      if (
        serverEvent === 'message:new' ||
        serverEvent === 'conversation:updated' ||
        serverEvent === 'conversation:read'
      ) {
        notifyChatUnreadChanged();
      }
      emitLocal(serverEvent, payload);
    });
  }

  socketInstance = socket;

  if (getAccessToken()) {
    socket.connect();
  } else {
    handleAuthFailureAndReconnect();
  }

  return socket;
};

export const chatSocket = {
  /**
   * Acquire the shared Socket.IO connection for the given userId.
   * Returns a release function to call on unmount.
   */
  acquire: (userId) => {
    if (!userId) return () => {};
    subscriberCount += 1;
    ensureSocket(userId);

    return () => {
      subscriberCount = Math.max(0, subscriberCount - 1);
      if (subscriberCount === 0) {
        clearPresenceInterval();
        clearAuthRetryTimer();
        authRetryAttempt = 0;
        presenceByUserId.clear();
        if (socketInstance) {
          socketInstance.removeAllListeners();
          socketInstance.disconnect();
          socketInstance = null;
        }
        currentSocketUserId = null;
        hasConnectedOnce = false;
      }
    };
  },

  /**
   * Subscribe to a realtime event ('message:new', 'message:redacted', 'conversation:read',
   * 'conversation:updated', 'typing', 'user:presence', 'sync:required', 'ai:status',
   * 'ticket:checked-in', 'event:attendee-checked-in', 'socket:connected',
   * 'socket:disconnected').
   * Returns an unsubscribe function.
   */
  on: (event, handler) => {
    if (!listeners.has(event)) {
      listeners.set(event, new Set());
    }
    const set = listeners.get(event);
    set.add(handler);
    return () => {
      set.delete(handler);
    };
  },

  /**
   * Emit typing:start or typing:stop to the server
   */
  emitTyping: (conversationId, isTyping) => {
    if (!conversationId || !socketInstance?.connected) return;
    socketInstance.emit(isTyping ? 'typing:start' : 'typing:stop', { conversationId });
  },

  /**
   * Emit presence:ping manually (e.g. when tab regains focus)
   */
  pingPresence: () => {
    if (socketInstance?.connected) {
      socketInstance.emit('presence:ping', {});
    }
  },

  /**
   * Retrieve cached presence state for a counterpart userId
   */
  getPresence: (userId) => {
    if (!userId) return null;
    return presenceByUserId.get(String(userId)) || null;
  },

  /**
   * Check whether the socket is currently connected
   */
  isConnected: () => Boolean(socketInstance?.connected),
};
