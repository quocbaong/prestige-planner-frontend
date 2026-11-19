/**
 * Shared React hook for AI Chat conversation.
 *
 * Used by both the AI tab and the floating bot popup (Decision 13).
 * Connects the pure conversation state machine (aiConversationStore) to
 * aiChatApi, chatSocket, useAuth, and useAiCapabilities.
 *
 * References:
 * - Implementation Plan §8.1, §9 (AI chat FE)
 * - Business Spec §4, §16, §17, AC-01, AC-02, AC-61, BR-04
 * - API Contract §8, §9, §15.1, §15.3, History redaction
 * - User Decisions 13 & 14
 */

import { useState, useEffect, useReducer, useCallback, useRef, useMemo } from 'react';
import { useAuth } from '@/stores/AuthContext.jsx';
import { aiChatApi } from '@/services/core/aiService.js';
import { isValidIdempotencyKey, newIdempotencyKey } from '@/services/ai/aiChatApi.js';
import { chatSocket } from '@/services/core/chatSocket.js';
import { useAiCapabilities } from './useAiCapabilities.js';
import {
  aiConversationReducer,
  createInitialConversationState,
  AI_STORE_ACTIONS,
  validateDraftBody,
  isSendDisabled as checkIsSendDisabled,
  getLatestSeq,
  getEarliestSeq,
  createPollingController,
  getPollingDecision,
  scheduleNextPoll,
  isTerminalStatus,
  bumpReconnectGeneration,
  parseRetryAfter,
  mapAiError,
} from '@/services/ai/aiConversationStore.js';

export function useAiConversation(options = {}) {
  const { eventId: defaultEventId, autoOpen = true, pollingOptions: customPollingOptions } = options;

  const auth = useAuth();
  const user = auth?.user;
  const currentUserId = user?.id !== null && user?.id !== undefined && user?.id !== ''
    ? String(user.id)
    : (user?.userId !== null && user?.userId !== undefined && user?.userId !== ''
        ? String(user.userId)
        : null);

  const capabilities = useAiCapabilities();

  const [state, dispatch] = useReducer(
    aiConversationReducer,
    undefined,
    createInitialConversationState
  );

  const [isSocketConnected, setIsSocketConnected] = useState(() => chatSocket.isConnected());
  const [isDocumentVisible, setIsDocumentVisible] = useState(() => (
    typeof document !== 'undefined' ? document.visibilityState === 'visible' : true
  ));
  const [isOnline, setIsOnline] = useState(() => (
    typeof navigator !== 'undefined' ? navigator.onLine : true
  ));

  // Keep references to latest state in async callbacks to prevent stale closures
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const pollingRef = useRef({ active: false, timer: null, controller: null, runKey: null });
  const sendInFlightRef = useRef(false);

  // 1. Acquire Socket.IO connection for this user
  useEffect(() => {
    if (!currentUserId) return;
    const release = chatSocket.acquire(currentUserId);
    return () => {
      release();
    };
  }, [currentUserId]);

  // 2. Clear quota error when reset timer elapses
  useEffect(() => {
    if (!state.quotaResetAt) return;
    const remainingMs = state.quotaResetAt - Date.now();
    if (remainingMs <= 0) return;

    const timer = setTimeout(() => {
      dispatch({ type: AI_STORE_ACTIONS.CLEAR_ERROR });
    }, remainingMs + 50);

    return () => clearTimeout(timer);
  }, [state.quotaResetAt]);

  // 3. Open conversation (reusing newest OPEN AI_CHAT for general, isolated per Event context)
  const open = useCallback(async (openOptions = {}) => {
    const targetEventId = openOptions.eventId !== undefined ? openOptions.eventId : defaultEventId;
    const isEventContext = Boolean(targetEventId);
    const context = isEventContext ? { type: 'EVENT', eventId: String(targetEventId) } : null;
    const contextKey = isEventContext ? `event:${targetEventId}` : 'general';
    const userId = currentUserId;

    dispatch({ type: AI_STORE_ACTIONS.OPEN_START });

    try {
      let targetConversation = null;

      if (!isEventContext) {
        // General (no-context) case: reuse the newest OPEN AI_CHAT conversation
        try {
          const listRes = await aiChatApi.listAiConversations({ limit: 20 });
          const items = listRes?.items || listRes?.conversations || (Array.isArray(listRes) ? listRes : []);
          const openNoContext = items.filter((c) => {
            const isAi = c.type === 'AI_CHAT';
            const isOpen = !c.aiLifecycle || c.aiLifecycle === 'OPEN';
            const hasNoEvent = !c.context || !c.context.eventId;
            return isAi && isOpen && hasNoEvent;
          });
          if (openNoContext.length > 0) {
            targetConversation = openNoContext[0];
          }
        } catch (listErr) {
          console.warn('Failed to list AI conversations, creating new:', listErr);
        }
      }

      if (!targetConversation) {
        // Create one with an idempotency key kept in sessionStorage per user+context so reload does not duplicate it
        let idempotencyKey = null;
        const storageKey = userId ? `ai_conv_idem_${userId}_${contextKey}` : null;

        if (storageKey && typeof sessionStorage !== 'undefined') {
          try {
            idempotencyKey = sessionStorage.getItem(storageKey);
          } catch {
            // ignore storage errors
          }
        }

        // A key stored by an older build may break the server's format rule: replace it instead of replaying a 422.
        if (!isValidIdempotencyKey(idempotencyKey)) {
          idempotencyKey = newIdempotencyKey('conv');
          if (storageKey && typeof sessionStorage !== 'undefined') {
            try {
              sessionStorage.setItem(storageKey, idempotencyKey);
            } catch {
              // ignore storage errors
            }
          }
        }

        const createRes = await aiChatApi.createConversation({ context, locale: 'vi-VN' }, idempotencyKey);
        targetConversation = createRes?.conversation || createRes;
      }

      // Fetch detail (API §3 GET /conversations/{id}) to acquire activeAiRun on load
      const detail = await aiChatApi.getConversation(targetConversation.id);
      const conversation = detail?.conversation || targetConversation;
      const activeAiRun = detail?.activeAiRun || null;

      // Load history (beforeSeq paging) and reconstruct turns
      const msgRes = await aiChatApi.listMessages(targetConversation.id, { limit: 50 });
      const rawMessages = msgRes?.messages || msgRes?.items || (Array.isArray(msgRes) ? msgRes : []);
      const mapped = rawMessages.map((m) => aiChatApi.mapAiMessage(m, userId));

      dispatch({
        type: AI_STORE_ACTIONS.OPEN_SUCCESS,
        payload: {
          conversation,
          messages: mapped,
          activeAiRun,
          hasMore: msgRes?.hasMore === true,
        },
      });

      return conversation;
    } catch (err) {
      const error = mapAiError(err);
      dispatch({ type: AI_STORE_ACTIONS.OPEN_ERROR, payload: { error } });
      throw err;
    }
  }, [defaultEventId, currentUserId]);

  // 4. Load older history via beforeSeq
  const loadMoreHistory = useCallback(async () => {
    const convId = stateRef.current.conversation?.id;
    if (!convId) return;

    const earliestSeq = getEarliestSeq(stateRef.current.messages);
    if (!earliestSeq) return;

    try {
      const msgRes = await aiChatApi.listMessages(convId, { beforeSeq: earliestSeq, limit: 30 });
      const rawMessages = msgRes?.messages || msgRes?.items || (Array.isArray(msgRes) ? msgRes : []);
      const mapped = rawMessages.map((m) => aiChatApi.mapAiMessage(m, currentUserId));

      // Dispatched even for an empty page so a final hasMore:false hides 'load older'.
      dispatch({
        type: AI_STORE_ACTIONS.APPEND_MESSAGES,
        payload: { messages: mapped, hasMore: msgRes?.hasMore === true },
      });
    } catch (err) {
      console.warn('Failed to load older messages:', err);
    }
  }, [currentUserId]);

  // 5. Send message
  const send = useCallback(async (textToSend) => {
    const currentState = stateRef.current;
    const content = textToSend !== undefined ? textToSend : currentState.draft;

    const validation = validateDraftBody(content);
    if (!validation.valid) {
      const err = {
        code: 'AI_INPUT_INVALID',
        message: validation.error?.message || 'Nội dung tin nhắn không hợp lệ (1-4000 ký tự).',
        status: 422,
        retryAfter: null,
      };
      dispatch({ type: AI_STORE_ACTIONS.SEND_ERROR, payload: { error: err } });
      return;
    }

    const trimmed = validation.trimmed;
    const convId = currentState.conversation?.id;
    if (!convId) {
      const err = {
        code: 'RESOURCE_NOT_FOUND',
        message: 'Hội thoại AI chưa được khởi tạo.',
        status: 404,
      };
      dispatch({ type: AI_STORE_ACTIONS.SEND_ERROR, payload: { error: err } });
      return;
    }

    // A second click before React re-renders would read stale state and mint a NEW clientMessageId,
    // so the server answers 409 AI_TURN_IN_PROGRESS instead of a replay and a stray bubble is left behind.
    if (sendInFlightRef.current) return;
    sendInFlightRef.current = true;

    // Stable clientMessageId once per draft, reused for retries so server replays
    let clientMessageId = currentState.clientMessageId;
    if (!clientMessageId) {
      clientMessageId = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : `cmid-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      dispatch({ type: AI_STORE_ACTIONS.SET_CLIENT_MESSAGE_ID, payload: { clientMessageId } });
    }

    // Optimistic user bubble
    dispatch({
      type: AI_STORE_ACTIONS.SEND_START,
      payload: {
        body: trimmed,
        clientMessageId,
        currentUserId,
      },
    });

    try {
      const response = await aiChatApi.sendMessage(convId, {
        clientMessageId,
        body: trimmed,
      });

      const isReplay = response?.replayed === true;
      const committedMessage = aiChatApi.mapAiMessage(response?.message, currentUserId);
      const aiRun = response?.aiRun || null;

      dispatch({
        type: AI_STORE_ACTIONS.SEND_SUCCESS,
        payload: {
          message: committedMessage,
          aiRun,
          replayed: isReplay,
        },
      });

      return response;
    } catch (rawError) {
      // On 409/422/429/503/network keep draft text and expose error {code, retryAfter}
      // An HTTP abort NEVER calls cancel
      const mapped = mapAiError(rawError);
      const retryAfter = parseRetryAfter(rawError) ?? mapped.retryAfter ?? null;
      const errorPayload = {
        code: mapped.code || 'UNKNOWN_ERROR',
        message: mapped.userMessage || mapped.message,
        status: mapped.httpStatus || rawError?.status || null,
        retryAfter,
        keepDraft: true,
      };

      dispatch({
        type: AI_STORE_ACTIONS.SEND_ERROR,
        payload: { error: errorPayload },
      });

      throw rawError;
    } finally {
      sendInFlightRef.current = false;
    }
  }, [currentUserId]);

  // 6. Set draft text
  const setDraft = useCallback((text) => {
    dispatch({ type: AI_STORE_ACTIONS.SET_DRAFT, payload: text });
  }, []);

  // 7. Retry turn
  const retry = useCallback(async (turn) => {
    const convId = stateRef.current.conversation?.id;
    if (!turn || !convId) return;

    const runId = turn.run?.id || turn.run?.runId;
    if (!runId) return;

    const expectedVersion = turn.run?.version ?? 0;
    const key = newIdempotencyKey('retry');

    dispatch({ type: AI_STORE_ACTIONS.RETRY_START, payload: { turnId: turn.turnId } });

    try {
      const res = await aiChatApi.retryRun(convId, runId, expectedVersion, key);
      const newRun = res?.aiRun || res;
      dispatch({
        type: AI_STORE_ACTIONS.MERGE_RUN_STATUS,
        payload: { ...newRun, conversationId: convId, turnId: turn.turnId },
      });
      return res;
    } catch (err) {
      const mapped = mapAiError(err);
      if (mapped.code === 'VERSION_CONFLICT' || err?.status === 409 || err?.response?.status === 409) {
        // A 409 VERSION_CONFLICT refetches the run
        try {
          const refetched = await aiChatApi.getRun(convId, runId);
          const refetchedRun = refetched?.aiRun || refetched;
          dispatch({
            type: AI_STORE_ACTIONS.MERGE_RUN_STATUS,
            payload: { ...refetchedRun, conversationId: convId, turnId: turn.turnId },
          });
        } catch {
          // ignore secondary error
        }
      }
      dispatch({
        type: AI_STORE_ACTIONS.RETRY_ERROR,
        payload: { turnId: turn.turnId, error: mapped },
      });
      throw err;
    }
  }, []);

  // 8. Cancel turn
  const cancel = useCallback(async (turn) => {
    const convId = stateRef.current.conversation?.id;
    if (!turn || !convId) return;

    const runId = turn.run?.id || turn.run?.runId;
    if (!runId) return;

    const expectedVersion = turn.run?.version ?? 0;
    const key = newIdempotencyKey('cancel');

    dispatch({ type: AI_STORE_ACTIONS.CANCEL_START, payload: { turnId: turn.turnId } });

    try {
      const res = await aiChatApi.cancelRun(convId, runId, expectedVersion, key);
      const updatedRun = res?.aiRun || res;
      dispatch({
        type: AI_STORE_ACTIONS.MERGE_RUN_STATUS,
        payload: {
          ...updatedRun,
          status: updatedRun?.status || 'CANCELLED',
          errorCode: updatedRun?.errorCode || 'AI_CANCELLED',
          conversationId: convId,
          turnId: turn.turnId,
        },
      });
      return res;
    } catch (err) {
      const mapped = mapAiError(err);
      if (mapped.code === 'VERSION_CONFLICT' || err?.status === 409 || err?.response?.status === 409) {
        try {
          const refetched = await aiChatApi.getRun(convId, runId);
          const refetchedRun = refetched?.aiRun || refetched;
          dispatch({
            type: AI_STORE_ACTIONS.MERGE_RUN_STATUS,
            payload: { ...refetchedRun, conversationId: convId, turnId: turn.turnId },
          });
        } catch {
          // ignore secondary error
        }
      } else if (mapped.code === 'AI_RESULT_ALREADY_COMMITTED') {
        // Result was already committed before cancel won CAS
        try {
          const syncRes = await aiChatApi.listMessages(convId, { limit: 20 });
          const raw = syncRes?.messages || syncRes?.items || [];
          const mappedMessages = raw.map((m) => aiChatApi.mapAiMessage(m, currentUserId));
          dispatch({
            type: AI_STORE_ACTIONS.APPEND_MESSAGES,
            payload: { messages: mappedMessages },
          });
        } catch {
          // ignore secondary error
        }
      }
      dispatch({
        type: AI_STORE_ACTIONS.CANCEL_ERROR,
        payload: { turnId: turn.turnId, error: mapped },
      });
      throw err;
    }
  }, [currentUserId]);

  // 9. Archive conversation
  const archive = useCallback(async () => {
    const convId = stateRef.current.conversation?.id;
    if (!convId) return;

    const expectedVersion = stateRef.current.conversation?.version ?? 0;
    const key = newIdempotencyKey('archive');

    try {
      const res = await aiChatApi.archiveConversation(convId, expectedVersion, key);
      dispatch({ type: AI_STORE_ACTIONS.ARCHIVE_SUCCESS });
      // Forget the stored create key: replaying it would return this conversation as it was when created (OPEN).
      const archivedEventId = stateRef.current.conversation?.context?.eventId;
      const archivedContextKey = archivedEventId ? `event:${archivedEventId}` : 'general';
      if (currentUserId && typeof sessionStorage !== 'undefined') {
        try {
          sessionStorage.removeItem(`ai_conv_idem_${currentUserId}_${archivedContextKey}`);
        } catch {
          // ignore storage errors
        }
      }
      return res;
    } catch (err) {
      const mapped = mapAiError(err);
      if (mapped.code === 'VERSION_CONFLICT' || err?.status === 409) {
        const refetched = await aiChatApi.getConversation(convId);
        dispatch({
          type: AI_STORE_ACTIONS.UPDATE_CONVERSATION,
          payload: { conversation: refetched?.conversation || refetched },
        });
      }
      throw err;
    }
  }, [currentUserId]);

  // 10. Start fresh conversation
  const newConversation = useCallback(async (newOptions = {}) => {
    const targetEventId = newOptions.eventId !== undefined ? newOptions.eventId : defaultEventId;
    const isEventContext = Boolean(targetEventId);
    const context = isEventContext ? { type: 'EVENT', eventId: String(targetEventId) } : null;
    const contextKey = isEventContext ? `event:${targetEventId}` : 'general';
    const userId = currentUserId;

    // Invalidate stored idempotency key so a new conversation is allocated
    const storageKey = userId ? `ai_conv_idem_${userId}_${contextKey}` : null;
    if (storageKey && typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        // ignore storage errors
      }
    }

    const freshKey = newIdempotencyKey('conv');
    if (storageKey && typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.setItem(storageKey, freshKey);
      } catch {
        // ignore storage errors
      }
    }

    dispatch({ type: AI_STORE_ACTIONS.OPEN_START });

    try {
      const createRes = await aiChatApi.createConversation({ context, locale: 'vi-VN' }, freshKey);
      const newConv = createRes?.conversation || createRes;

      dispatch({
        type: AI_STORE_ACTIONS.OPEN_SUCCESS,
        payload: {
          conversation: newConv,
          messages: [],
          activeAiRun: null,
        },
      });

      return newConv;
    } catch (err) {
      const error = mapAiError(err);
      dispatch({ type: AI_STORE_ACTIONS.OPEN_ERROR, payload: { error } });
      throw err;
    }
  }, [defaultEventId, currentUserId]);

  // 11. Handle Socket Reconnect / Visibility return
  // Rule: bump redaction generation, sync sinceSeq, and revalidate displayed AI messages (REDACTED wins)
  const handleReconnectOrForeground = useCallback(async () => {
    const convId = stateRef.current.conversation?.id;
    if (!convId) return;

    const reqGen = bumpReconnectGeneration(stateRef.current.redactionStore);
    dispatch({ type: AI_STORE_ACTIONS.BUMP_GENERATION });

    try {
      const lastSeq = getLatestSeq(stateRef.current.messages);
      const syncRes = await aiChatApi.listMessages(convId, {
        sinceSeq: lastSeq || undefined,
        limit: 50,
      });
      const newRaw = syncRes?.messages || syncRes?.items || [];
      const newMapped = newRaw.map((m) => aiChatApi.mapAiMessage(m, currentUserId));

      // Revalidate displayed messages
      const revalRes = await aiChatApi.listMessages(convId, { limit: 50 });
      const revalRaw = revalRes?.messages || revalRes?.items || [];
      const revalMapped = revalRaw.map((m) => aiChatApi.mapAiMessage(m, currentUserId));

      dispatch({
        type: AI_STORE_ACTIONS.RECONNECT_SYNC,
        payload: {
          newMessages: newMapped,
          revalidatedMessages: revalMapped,
          requestGeneration: reqGen,
        },
      });
    } catch (err) {
      console.warn('AI reconnect sync failed:', err);
    }
  }, [currentUserId]);

  const pollingDecision = useMemo(() => {
    return getPollingDecision({
      conversation: state.conversation,
      turns: state.turns,
      isSocketConnected,
      isHidden: !isDocumentVisible,
      isOffline: !isOnline,
    });
  }, [state.conversation, state.turns, isSocketConnected, isDocumentVisible, isOnline]);

  const { shouldPoll, activeRunKey, convId } = pollingDecision;

  const initialMs = capabilities?.pollingOptions?.initialMs ?? customPollingOptions?.initialMs ?? 2000;
  const maxMs = capabilities?.pollingOptions?.maxMs ?? customPollingOptions?.maxMs ?? 10000;
  const factor = capabilities?.pollingOptions?.factor ?? customPollingOptions?.factor ?? 1.5;

  // 12. Polling effect: while turn is non-terminal and socket is disconnected
  useEffect(() => {
    const polling = pollingRef.current;
    if (!convId || !shouldPoll) {
      if (polling.timer) {
        clearTimeout(polling.timer);
        polling.timer = null;
      }
      polling.active = false;
      polling.controller = null;
      polling.runKey = null;
      return;
    }

    if (polling.runKey !== activeRunKey || !polling.controller) {
      polling.controller = createPollingController({
        initialMs,
        maxMs,
        factor,
      });
      polling.runKey = activeRunKey;
    }

    const controller = polling.controller;
    let cancelled = false;

    const scheduleTick = () => {
      if (cancelled) return;

      const latestState = stateRef.current;
      const latestConvId = latestState.conversation?.id;
      if (!latestConvId || latestConvId !== convId) {
        polling.active = false;
        return;
      }

      const latestTurn = latestState.turns?.find(
        (t) => t.run && !isTerminalStatus(t.run.status)
      );

      const isHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      const isOfflineBrowser = typeof navigator !== 'undefined' && !navigator.onLine;

      const schedule = scheduleNextPoll(controller, {
        turn: latestTurn,
        isHidden,
        isOffline: isOfflineBrowser,
      });

      if (!schedule.shouldPoll || schedule.delay === null) {
        polling.active = false;
        if (polling.timer) {
          clearTimeout(polling.timer);
          polling.timer = null;
        }
        return;
      }

      polling.active = true;
      polling.timer = setTimeout(async () => {
        if (cancelled) return;

        try {
          const runId = latestTurn?.run?.id || latestTurn?.run?.runId;
          if (runId) {
            const runRes = await aiChatApi.getRun(convId, runId);
            const incomingRun = runRes?.aiRun || runRes;

            dispatch({
              type: AI_STORE_ACTIONS.MERGE_RUN_STATUS,
              payload: { ...incomingRun, conversationId: convId, turnId: latestTurn.turnId },
            });

            if (isTerminalStatus(incomingRun?.status)) {
              // When terminal, sync history via sinceSeq and stop polling
              try {
                const lastSeq = getLatestSeq(stateRef.current.messages);
                const msgRes = await aiChatApi.listMessages(convId, {
                  sinceSeq: lastSeq || undefined,
                  limit: 20,
                });
                const raw = msgRes?.messages || msgRes?.items || [];
                const mapped = raw.map((m) => aiChatApi.mapAiMessage(m, currentUserId));

                dispatch({
                  type: AI_STORE_ACTIONS.APPEND_MESSAGES,
                  payload: { messages: mapped },
                });
              } catch (syncErr) {
                console.warn('AI run terminal history sync failed:', syncErr);
              }

              polling.active = false;
              polling.controller = null;
              polling.runKey = null;
              return;
            }
          }
        } catch (pollErr) {
          console.warn('AI run polling failed:', pollErr);
        }

        if (!cancelled) {
          scheduleTick();
        }
      }, schedule.delay);
    };

    scheduleTick();

    return () => {
      cancelled = true;
      if (polling.timer) {
        clearTimeout(polling.timer);
        polling.timer = null;
      }
      polling.active = false;
    };
  }, [convId, activeRunKey, shouldPoll, initialMs, maxMs, factor, currentUserId]);

  // 13. Socket event subscriptions
  useEffect(() => {
    const unsubStatus = chatSocket.on('ai:status', (payload) => {
      dispatch({ type: AI_STORE_ACTIONS.MERGE_RUN_STATUS, payload });
    });

    const unsubMsg = chatSocket.on('message:new', (payload) => {
      dispatch({
        type: AI_STORE_ACTIONS.RECEIVE_MESSAGE,
        payload: { message: payload, currentUserId },
      });
    });

    const unsubRedact = chatSocket.on('message:redacted', (payload) => {
      dispatch({ type: AI_STORE_ACTIONS.REDACT_MESSAGE, payload });
    });

    const unsubConn = chatSocket.on('socket:connected', ({ isReconnect }) => {
      setIsSocketConnected(true);
      if (isReconnect) {
        handleReconnectOrForeground();
      }
    });

    const unsubDisconn = chatSocket.on('socket:disconnected', () => {
      setIsSocketConnected(false);
    });

    return () => {
      unsubStatus();
      unsubMsg();
      unsubRedact();
      unsubConn();
      unsubDisconn();
    };
  }, [currentUserId, handleReconnectOrForeground]);

  // 14. Visibility and online event listeners
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onVisibilityChange = () => {
      const visible = document.visibilityState === 'visible';
      setIsDocumentVisible(visible);
      if (visible) {
        handleReconnectOrForeground();
      }
    };

    const onOnline = () => {
      setIsOnline(true);
      handleReconnectOrForeground();
    };

    const onOffline = () => {
      setIsOnline(false);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [handleReconnectOrForeground]);

  // 15. Auto-open on initial mount if requested
  useEffect(() => {
    if (autoOpen && state.status === 'idle') {
      open({ eventId: defaultEventId }).catch((err) => {
        console.warn('AI conversation auto-open failed:', err);
      });
    }
  }, [autoOpen, defaultEventId, open, state.status]);

  const isSendDisabled = useMemo(() => {
    if (capabilities?.states?.aiChat?.enabled === false || capabilities?.states?.aiChat === false) return true;
    return checkIsSendDisabled(state, { requireDraft: true });
  }, [capabilities?.states?.aiChat, state]);

  return {
    status: state.status,
    conversation: state.conversation,
    messages: state.messages,
    turns: state.turns,
    draft: state.draft,
    setDraft,
    send,
    retry,
    cancel,
    archive,
    newConversation,
    loadMoreHistory,
    open,
    error: state.error,
    isSendDisabled,
    quotaResetAt: state.quotaResetAt,
    hasMoreHistory: state.hasMoreHistory,
  };
}

export default useAiConversation;
