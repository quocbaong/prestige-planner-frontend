/**
 * Pure state machine for the AI-to-Human Handover dialog.
 *
 * Rules:
 * - Idempotency-Key is generated once per dialog session and reused on every retry.
 * - A new key is generated ONLY when:
 *   1) the user changes content (eventId, topic, or summary),
 *   2) a handover succeeds (DELIVERED with messageSent=true), or
 *   3) the dialog is closed (cleared on close, fresh key on next open).
 * - Partial handover (messageSent=false) shows
 *   'Đã tạo cuộc trò chuyện nhưng chưa gửi được tin — Thử lại' and keeps the same key.
 * - Never enters delivered/success state unless messageSent === true.
 * - No '@/' imports so this module runs under both Vite and node --test.
 */

export const HANDOVER_TOPICS = Object.freeze([
  { value: 'TICKET_INFO', label: 'Thông tin vé' },
  { value: 'EVENT_PROGRAM', label: 'Chương trình & Địa điểm' },
  { value: 'REFUND_SUPPORT', label: 'Đổi / Hoàn vé' },
  { value: 'OTHER', label: 'Hỗ trợ khác' },
]);

export const HANDOVER_TOPIC_VALUES = Object.freeze(HANDOVER_TOPICS.map((t) => t.value));

export const HANDOVER_UI_STATES = Object.freeze({
  IDLE: 'idle',
  SUBMITTING: 'submitting',
  PARTIAL: 'partial',
  DELIVERED: 'delivered',
  ERROR: 'error',
});

export const HANDOVER_PARTIAL_MESSAGE =
  'Đã tạo cuộc trò chuyện nhưng chưa gửi được tin — Thử lại';

export const HANDOVER_CONSENT_LABEL =
  'Tôi đồng ý chia sẻ nội dung tóm tắt này với bộ phận hỗ trợ';

export const HANDOVER_MAX_SUMMARY_LENGTH = 2000;

export const HANDOVER_ACTIONS = Object.freeze({
  OPEN_DIALOG: 'OPEN_DIALOG',
  CLOSE_DIALOG: 'CLOSE_DIALOG',
  SET_EVENT_ID: 'SET_EVENT_ID',
  SET_TOPIC: 'SET_TOPIC',
  SET_SUMMARY: 'SET_SUMMARY',
  SET_CONSENT: 'SET_CONSENT',
  SUBMIT_START: 'SUBMIT_START',
  SUBMIT_SUCCESS: 'SUBMIT_SUCCESS',
  SUBMIT_ERROR: 'SUBMIT_ERROR',
});

export function defaultHandoverKeyFactory() {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `handover-${id}`;
}

export function getLastUserQuestionText(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    return '';
  }
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (!msg || typeof msg !== 'object') continue;
    const isUser =
      msg.sender === 'me' ||
      (!msg.isAssistant && msg.sender !== 'system' && msg.senderRole !== 'AI_ASSISTANT' && msg.senderRole !== 'SYSTEM');
    if (!isUser) continue;
    if (msg.contentStatus === 'REDACTED') continue;
    const rawText = msg.body ?? msg.text;
    if (typeof rawText === 'string' && rawText.trim().length > 0) {
      return rawText.trim().slice(0, HANDOVER_MAX_SUMMARY_LENGTH);
    }
  }
  return '';
}

/**
 * Whether an AI answer offers "forward to the organizer": only when the AI said it could not answer
 * (outcome INSUFFICIENT_EVIDENCE) and the chat is about one Event, so the organizer is known.
 * This replaces the old always-on header button (decision 2026-11-26).
 */
export function offersHandover(message, isEventContext) {
  return Boolean(
    isEventContext &&
      message &&
      message.contentStatus !== 'REDACTED' &&
      message.payload?.outcome === 'INSUFFICIENT_EVIDENCE'
  );
}

/**
 * Idempotency key for forwarding one AI answer's question. Derived from the answer id (same rule on
 * mobile), so a second tap on any device replays the first forward instead of sending it again.
 */
export function handoverKeyFor(answerId) {
  return `handover-${answerId}`;
}

export function createInitialHandoverState({
  eventId = '',
  topic = 'OTHER',
  summary = '',
} = {}) {
  return {
    isOpen: false,
    eventId: eventId ? String(eventId) : '',
    topic: HANDOVER_TOPIC_VALUES.includes(topic) ? topic : 'OTHER',
    summary: typeof summary === 'string' ? summary.slice(0, HANDOVER_MAX_SUMMARY_LENGTH) : '',
    consentChecked: false,
    idempotencyKey: null,
    status: HANDOVER_UI_STATES.IDLE,
    operation: null,
    error: null,
  };
}

export function canSubmitHandover(state) {
  if (!state || typeof state !== 'object') return false;
  if (state.status === HANDOVER_UI_STATES.SUBMITTING) return false;
  if (state.consentChecked !== true) return false;
  if (typeof state.eventId !== 'string' || !state.eventId.trim()) return false;
  if (!HANDOVER_TOPIC_VALUES.includes(state.topic)) return false;
  if (typeof state.summary !== 'string') return false;
  const trimmed = state.summary.trim();
  return trimmed.length >= 1 && state.summary.length <= HANDOVER_MAX_SUMMARY_LENGTH;
}

export function handoverReducer(state, action, keyFactory = defaultHandoverKeyFactory) {
  switch (action?.type) {
    case HANDOVER_ACTIONS.OPEN_DIALOG: {
      const payload = action.payload || {};
      const nextEventId = payload.eventId ? String(payload.eventId) : '';
      const nextTopic = HANDOVER_TOPIC_VALUES.includes(payload.topic) ? payload.topic : 'OTHER';
      const nextSummary =
        typeof payload.summary === 'string'
          ? payload.summary.slice(0, HANDOVER_MAX_SUMMARY_LENGTH)
          : '';
      return {
        isOpen: true,
        eventId: nextEventId,
        topic: nextTopic,
        summary: nextSummary,
        consentChecked: false,
        idempotencyKey: keyFactory(),
        status: HANDOVER_UI_STATES.IDLE,
        operation: null,
        error: null,
      };
    }

    case HANDOVER_ACTIONS.CLOSE_DIALOG: {
      return {
        ...state,
        isOpen: false,
        consentChecked: false,
        idempotencyKey: null,
        status: HANDOVER_UI_STATES.IDLE,
        operation: null,
        error: null,
      };
    }

    case HANDOVER_ACTIONS.SET_EVENT_ID: {
      const nextEventId = action.payload ? String(action.payload) : '';
      if (nextEventId === state.eventId) {
        return state;
      }
      return {
        ...state,
        eventId: nextEventId,
        idempotencyKey: keyFactory(),
        status: HANDOVER_UI_STATES.IDLE,
        operation: null,
        error: null,
      };
    }

    case HANDOVER_ACTIONS.SET_TOPIC: {
      const nextTopic = HANDOVER_TOPIC_VALUES.includes(action.payload) ? action.payload : 'OTHER';
      if (nextTopic === state.topic) {
        return state;
      }
      return {
        ...state,
        topic: nextTopic,
        idempotencyKey: keyFactory(),
        status: HANDOVER_UI_STATES.IDLE,
        operation: null,
        error: null,
      };
    }

    case HANDOVER_ACTIONS.SET_SUMMARY: {
      const nextSummary = typeof action.payload === 'string' ? action.payload : '';
      if (nextSummary === state.summary) {
        return state;
      }
      return {
        ...state,
        summary: nextSummary,
        idempotencyKey: keyFactory(),
        status: HANDOVER_UI_STATES.IDLE,
        operation: null,
        error: null,
      };
    }

    case HANDOVER_ACTIONS.SET_CONSENT: {
      return {
        ...state,
        consentChecked: Boolean(action.payload),
      };
    }

    case HANDOVER_ACTIONS.SUBMIT_START: {
      return {
        ...state,
        idempotencyKey: state.idempotencyKey || keyFactory(),
        status: HANDOVER_UI_STATES.SUBMITTING,
        error: null,
      };
    }

    case HANDOVER_ACTIONS.SUBMIT_SUCCESS: {
      const handover = action.payload;
      if (handover?.messageSent === true && handover?.status === 'DELIVERED') {
        return {
          ...state,
          status: HANDOVER_UI_STATES.DELIVERED,
          operation: handover,
          error: null,
          idempotencyKey: keyFactory(),
        };
      }
      return {
        ...state,
        status: HANDOVER_UI_STATES.PARTIAL,
        operation: handover || state.operation,
        error: {
          code: handover?.errorCode || 'HANDOVER_PARTIAL',
          message: HANDOVER_PARTIAL_MESSAGE,
        },
        // Keep the exact same idempotencyKey so the retry replays the same operation.
      };
    }

    case HANDOVER_ACTIONS.SUBMIT_ERROR: {
      const err = action.payload || {};
      return {
        ...state,
        status: HANDOVER_UI_STATES.ERROR,
        error: {
          code: err.code || 'UNKNOWN_ERROR',
          message: err.userMessage || err.message || 'Không thể chuyển cuộc trò chuyện. Vui lòng thử lại.',
        },
        // Keep the exact same idempotencyKey so retries reuse the same operation.
      };
    }

    default:
      return state;
  }
}
