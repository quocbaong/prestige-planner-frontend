/**
 * Pure frontend conversation store and state machine for AI Chat.
 *
 * Implements a pure reducer and deterministic state machine for managing
 * conversation lifecycle, history turns reconstruction, optimistic user bubbles,
 * idempotent replay deduplication, REDACTED-wins redaction, and polling backoff.
 *
 * No browser/React dependencies in this file -- 100% testable under node --test.
 *
 * References:
 * - Implementation Plan §8.1, §9 (AI chat FE)
 * - Business Spec §4, §16, §17, AC-01, AC-02, AC-61, BR-04
 * - API Contract §8, §9, §15.1, §15.3, History redaction
 * - User Decisions 13, 15, 16
 */

import {
  RUN_STATUSES,
  TERMINAL_RUN_STATUSES,
  TURN_UI_STATES,
  POLLING_CONFIG,
  isTerminalStatus,
  hasCommittedAssistantMessage,
  shouldCreateAssistantBubble,
  mergeRunProjection as baseMergeRunProjection,
  deriveTurnUiState,
  createRedactionStore,
  bumpReconnectGeneration,
  recordRedaction,
  isMessageRedacted,
  applyMessageUpdate,
  normalizeSeq,
  shouldStopPolling,
  computePollingDelay,
  createPollingController,
} from './aiRunState.js';

import {
  mapAiError,
  parseRetryAfter,
  AI_ERROR_CODES,
  AI_ERROR_ACTIONS,
  AI_ERROR_UX_STATES,
} from './aiErrors.js';

import { mapAiMessage } from './aiChatApi.js';

export {
  RUN_STATUSES,
  TERMINAL_RUN_STATUSES,
  TURN_UI_STATES,
  POLLING_CONFIG,
  isTerminalStatus,
  hasCommittedAssistantMessage,
  shouldCreateAssistantBubble,
  deriveTurnUiState,
  createRedactionStore,
  bumpReconnectGeneration,
  recordRedaction,
  isMessageRedacted,
  applyMessageUpdate,
  normalizeSeq,
  shouldStopPolling,
  computePollingDelay,
  createPollingController,
  mapAiError,
  parseRetryAfter,
  AI_ERROR_CODES,
  AI_ERROR_ACTIONS,
  AI_ERROR_UX_STATES,
  mapAiMessage,
};

export const AI_STORE_ACTIONS = Object.freeze({
  OPEN_START: 'OPEN_START',
  OPEN_SUCCESS: 'OPEN_SUCCESS',
  OPEN_ERROR: 'OPEN_ERROR',
  SET_DRAFT: 'SET_DRAFT',
  SET_CLIENT_MESSAGE_ID: 'SET_CLIENT_MESSAGE_ID',
  SEND_START: 'SEND_START',
  SEND_SUCCESS: 'SEND_SUCCESS',
  SEND_ERROR: 'SEND_ERROR',
  MERGE_RUN_STATUS: 'MERGE_RUN_STATUS',
  RECEIVE_MESSAGE: 'RECEIVE_MESSAGE',
  REDACT_MESSAGE: 'REDACT_MESSAGE',
  RETRY_START: 'RETRY_START',
  RETRY_ERROR: 'RETRY_ERROR',
  CANCEL_START: 'CANCEL_START',
  CANCEL_ERROR: 'CANCEL_ERROR',
  ARCHIVE_SUCCESS: 'ARCHIVE_SUCCESS',
  UPDATE_CONVERSATION: 'UPDATE_CONVERSATION',
  SET_MESSAGES: 'SET_MESSAGES',
  APPEND_MESSAGES: 'APPEND_MESSAGES',
  BUMP_GENERATION: 'BUMP_GENERATION',
  RECONNECT_SYNC: 'RECONNECT_SYNC',
  CLEAR_ERROR: 'CLEAR_ERROR',
  RESET_STATE: 'RESET_STATE',
});

/**
 * Normalizes a run object so both `id` and `runId` are present.
 * REST RunProjection identifies a run by `id` (API §3 aiRun {id, turnId, attempt, status, version});
 * mapping `id` to `runId` in one place ensures run merging and retry detection work correctly.
 */
export function normalizeRun(run) {
  if (!run || typeof run !== 'object') return null;
  const runId = run.runId || run.id || null;
  const retryOfRunId = run.retryOfRunId || run.retryOf || null;
  return {
    ...run,
    ...(runId ? { id: run.id || runId, runId } : {}),
    ...(retryOfRunId ? { retryOfRunId } : {}),
    ...(run.attempt !== undefined && run.attempt !== null ? { attempt: Number(run.attempt) } : {}),
    ...(run.version !== undefined && run.version !== null ? { version: Number(run.version) } : {}),
  };
}

/**
 * Merges two run projection / ai:status records by runId + version.
 * Accepts either `id` or `runId` on current and incoming run objects.
 */
export function mergeRunProjection(current, incoming) {
  if (!incoming) return current ? normalizeRun(current) : null;
  if (!current) return normalizeRun(incoming);

  const normCurrent = normalizeRun(current);
  const normIncoming = normalizeRun(incoming);

  // If run IDs differ and incoming is a retry attempt
  if (normCurrent.runId && normIncoming.runId && normCurrent.runId !== normIncoming.runId) {
    const curAttempt = normCurrent.attempt !== undefined ? Number(normCurrent.attempt) : 1;
    const incAttempt = normIncoming.attempt !== undefined ? Number(normIncoming.attempt) : curAttempt + 1;
    const isRetryOf = Boolean(normIncoming.retryOfRunId && normIncoming.retryOfRunId === normCurrent.runId);

    if (incAttempt > curAttempt || isRetryOf) {
      return normalizeRun({
        ...(normCurrent.turnId ? { turnId: normCurrent.turnId } : {}),
        ...(normCurrent.conversationId ? { conversationId: normCurrent.conversationId } : {}),
        ...normIncoming,
        attempt: incAttempt,
      });
    }
  }

  const result = baseMergeRunProjection(normCurrent, normIncoming);
  return result ? normalizeRun(result) : null;
}

export const mergeRunStatus = mergeRunProjection;

/**
 * Validates a draft message body locally before sending (1-4000 characters).
 */
export function validateDraftBody(body) {
  if (body === null || body === undefined) {
    return {
      valid: false,
      error: {
        code: 'AI_INPUT_INVALID',
        message: 'Nội dung tin nhắn không được để trống.',
        status: 422,
        details: [{ field: 'body', reason: 'Tin nhắn không được để trống' }],
      },
    };
  }

  const trimmed = String(body).trim();
  if (trimmed.length < 1 || trimmed.length > 4000) {
    return {
      valid: false,
      error: {
        code: 'AI_INPUT_INVALID',
        message:
          trimmed.length < 1
            ? 'Nội dung tin nhắn không được để trống.'
            : 'Nội dung tin nhắn không được vượt quá 4000 ký tự.',
        status: 422,
        details: [
          {
            field: 'body',
            reason: trimmed.length < 1 ? 'Tin nhắn không được để trống' : 'Vượt quá giới hạn 4000 ký tự',
          },
        ],
      },
    };
  }

  return { valid: true, trimmed };
}

/**
 * Extracts the highest seq number from a list of messages.
 */
export function getLatestSeq(messages = []) {
  if (!Array.isArray(messages) || messages.length === 0) return null;
  let maxSeq = null;
  let maxBigInt = null;

  for (const m of messages) {
    if (m?.seq !== null && m?.seq !== undefined && m?.seq !== '') {
      try {
        const bi = BigInt(String(m.seq));
        if (maxBigInt === null || bi > maxBigInt) {
          maxBigInt = bi;
          maxSeq = String(m.seq);
        }
      } catch {
        if (maxSeq === null || String(m.seq) > maxSeq) {
          maxSeq = String(m.seq);
        }
      }
    }
  }

  return maxSeq;
}

/**
 * Extracts the lowest seq number from a list of messages.
 */
export function getEarliestSeq(messages = []) {
  if (!Array.isArray(messages) || messages.length === 0) return null;
  let minSeq = null;
  let minBigInt = null;

  for (const m of messages) {
    if (m?.seq !== null && m?.seq !== undefined && m?.seq !== '') {
      try {
        const bi = BigInt(String(m.seq));
        if (minBigInt === null || bi < minBigInt) {
          minBigInt = bi;
          minSeq = String(m.seq);
        }
      } catch {
        if (minSeq === null || String(m.seq) < minSeq) {
          minSeq = String(m.seq);
        }
      }
    }
  }

  return minSeq;
}

/**
 * Sorts messages by seq (BigInt safe) or createdAt timestamp.
 */
export function sortMessages(messages = []) {
  return [...messages].sort((a, b) => {
    if (a?.seq && b?.seq) {
      try {
        const biA = BigInt(String(a.seq));
        const biB = BigInt(String(b.seq));
        if (biA < biB) return -1;
        if (biA > biB) return 1;
        return 0;
      } catch {
        return String(a.seq).localeCompare(String(b.seq));
      }
    }
    const timeA = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
    return timeA - timeB;
  });
}

/**
 * Deduplicates and merges new messages into existing messages.
 * Enforces:
 * 1. Replacing optimistic user bubble with committed message (matching by clientMessageId).
 * 2. Avoiding duplicate bubbles on replayed send (200).
 * 3. REDACTED wins over AVAILABLE.
 */
export function mergeMessages(currentMessages = [], newMessages = [], redactionStore = null) {
  const result = [];
  const indexById = new Map();
  const indexByClientMessageId = new Map();

  function upsertMessage(msg) {
    if (!msg || typeof msg !== 'object') return;

    const msgId = msg.id ? String(msg.id) : null;
    const msgCmid = (msg.clientMessageId || msg.client_message_id)
      ? String(msg.clientMessageId || msg.client_message_id)
      : null;

    let matchedIndex = -1;
    if (msgId && indexById.has(msgId)) {
      matchedIndex = indexById.get(msgId);
    } else if (msgCmid && indexByClientMessageId.has(msgCmid)) {
      matchedIndex = indexByClientMessageId.get(msgCmid);
    }

    if (matchedIndex >= 0) {
      const existing = result[matchedIndex];
      // When replacing an optimistic message (e.g. temp-id with server-id)
      if (existing.id && String(existing.id) !== msgId) {
        indexById.delete(String(existing.id));
      }
      const existingCmid = existing.clientMessageId || existing.client_message_id;
      if (existingCmid && String(existingCmid) !== msgCmid) {
        indexByClientMessageId.delete(String(existingCmid));
      }

      const isRedacted =
        existing.contentStatus === 'REDACTED' ||
        msg.contentStatus === 'REDACTED' ||
        (redactionStore && (
          (msgId && isMessageRedacted(redactionStore, msgId)) ||
          (existing.id && isMessageRedacted(redactionStore, existing.id)) ||
          (msgCmid && isMessageRedacted(redactionStore, msgCmid))
        ));

      const merged = {
        ...existing,
        ...msg,
        ...(msgId ? { id: msgId } : {}),
        ...(msgCmid ? { clientMessageId: msgCmid } : (existingCmid ? { clientMessageId: existingCmid } : {})),
        isOptimistic: false,
        ...(isRedacted
          ? { contentStatus: 'REDACTED', body: null, payload: null, text: null }
          : {}),
      };

      result[matchedIndex] = merged;
      if (merged.id) indexById.set(String(merged.id), matchedIndex);
      if (merged.clientMessageId) indexByClientMessageId.set(String(merged.clientMessageId), matchedIndex);
    } else {
      const isRedacted =
        msg.contentStatus === 'REDACTED' ||
        (redactionStore && (
          (msgId && isMessageRedacted(redactionStore, msgId)) ||
          (msgCmid && isMessageRedacted(redactionStore, msgCmid))
        ));

      const normalized = {
        ...msg,
        ...(msgCmid ? { clientMessageId: msgCmid } : {}),
        ...(isRedacted
          ? { contentStatus: 'REDACTED', body: null, payload: null, text: null }
          : {}),
      };

      const newIndex = result.length;
      result.push(normalized);
      if (normalized.id) indexById.set(String(normalized.id), newIndex);
      if (normalized.clientMessageId) indexByClientMessageId.set(String(normalized.clientMessageId), newIndex);
    }
  }

  for (const m of currentMessages) {
    upsertMessage(m);
  }

  for (const incoming of newMessages) {
    if (!incoming) continue;
    let effective = incoming;

    if (redactionStore) {
      const updateResult = applyMessageUpdate(redactionStore, incoming, redactionStore.generation);
      if (updateResult?.ignored) continue;
      effective = updateResult?.message || incoming;
    }

    upsertMessage(effective);
  }

  return sortMessages(result);
}

/**
 * Reconstructs turns from conversation history messages and an optional activeAiRun.
 *
 * Rules:
 * - Each user message represents an AI turn.
 * - An assistant message is linked to its user turn via acceptedAnswerTurnId, aiTurn.acceptedMessageId,
 *   or immediate chronological succession.
 * - Restores QUEUED, RUNNING, FAILED, EXPIRED, CANCELLED, and ANSWERED states upon reload (AC-02, AC-61).
 * - Even if activeAiRun is null, a FAILED or EXPIRED turn with errorCode is preserved as retryable (AC-61).
 */
export function reconstructTurns(messages = [], activeAiRun = null) {
  if (!Array.isArray(messages) || messages.length === 0) {
    return [];
  }

  const sorted = sortMessages(messages);
  const userMessages = [];
  const assistantMessages = [];

  for (const msg of sorted) {
    if (msg.isAssistant || msg.senderRole === 'AI_ASSISTANT') {
      assistantMessages.push(msg);
    } else if (msg.senderRole !== 'SYSTEM' && msg.kind !== 'SYSTEM') {
      userMessages.push(msg);
    }
  }

  const assistantByTurnId = new Map();
  const assistantByMsgId = new Map();

  for (const aMsg of assistantMessages) {
    if (aMsg.id) assistantByMsgId.set(String(aMsg.id), aMsg);
    const turnId = aMsg.acceptedAnswerTurnId || aMsg.accepted_answer_turn_id || aMsg.turnId || aMsg.payload?.turnId;
    if (turnId) assistantByTurnId.set(String(turnId), aMsg);
  }

  const claimedAssistantIds = new Set();
  const turns = [];

  for (let i = 0; i < userMessages.length; i++) {
    const uMsg = userMessages[i];
    const turnId = String(uMsg.aiTurn?.id || uMsg.aiTurn?.turnId || uMsg.clientMessageId || uMsg.client_message_id || uMsg.id);

    // 1. Locate assistant message
    let matchedAssistant = null;

    if (assistantByTurnId.has(turnId)) {
      matchedAssistant = assistantByTurnId.get(turnId);
    } else if (uMsg.aiTurn?.acceptedMessageId && assistantByMsgId.has(String(uMsg.aiTurn.acceptedMessageId))) {
      matchedAssistant = assistantByMsgId.get(String(uMsg.aiTurn.acceptedMessageId));
    } else if (uMsg.aiTurn?.accepted_message_id && assistantByMsgId.has(String(uMsg.aiTurn.accepted_message_id))) {
      matchedAssistant = assistantByMsgId.get(String(uMsg.aiTurn.accepted_message_id));
    } else {
      // Find unclaimed assistant message located chronologically between this user message and the next
      const nextUserMsg = userMessages[i + 1];
      const uIndex = sorted.indexOf(uMsg);
      const nextUIndex = nextUserMsg ? sorted.indexOf(nextUserMsg) : sorted.length;

      for (let k = uIndex + 1; k < nextUIndex; k++) {
        const candidate = sorted[k];
        if (
          (candidate.isAssistant || candidate.senderRole === 'AI_ASSISTANT') &&
          !claimedAssistantIds.has(String(candidate.id))
        ) {
          matchedAssistant = candidate;
          break;
        }
      }
    }

    if (matchedAssistant?.id) {
      claimedAssistantIds.add(String(matchedAssistant.id));
    }

    // 2. Resolve run projection
    let run = uMsg.aiTurn?.currentRun || uMsg.aiTurn?.run || uMsg.aiTurn?.projection || (uMsg.aiTurn?.status ? uMsg.aiTurn : null);
    if (run) {
      run = normalizeRun(run);
    }

    const isLastTurn = i === userMessages.length - 1;
    const normActiveRun = activeAiRun ? normalizeRun(activeAiRun) : null;
    const activeMatchesTurn = normActiveRun && (
      String(normActiveRun.turnId) === turnId ||
      String(normActiveRun.turnId) === String(uMsg.id) ||
      (isLastTurn && !isTerminalStatus(normActiveRun.status))
    );

    if (activeMatchesTurn) {
      run = mergeRunProjection(run, normActiveRun);
    }

    const status = run?.status || uMsg.aiTurn?.status || (hasCommittedAssistantMessage(matchedAssistant) ? RUN_STATUSES.SUCCEEDED : null);
    const errorCode = run?.errorCode || uMsg.aiTurn?.errorCode || null;
    const retryable = run?.retryable ?? uMsg.aiTurn?.retryable ?? (errorCode ? true : null);
    const outcome = run?.outcome || matchedAssistant?.payload?.outcome || uMsg.aiTurn?.outcome || null;

    const turn = {
      turnId,
      sourceMessageId: uMsg.id,
      userMessage: uMsg,
      assistantMessage: matchedAssistant || null,
      message: matchedAssistant || null,
      run: run || null,
      projection: run || null,
      status: status || null,
      errorCode,
      retryable,
      outcome,
    };

    turn.uiState = deriveTurnUiState(turn);
    turns.push(turn);
  }

  return turns;
}

/**
 * Rebuilding turns from messages alone loses what only the turn knew: the server turnId from the send
 * response and run updates from ai:status. Committed user messages from the send response and from
 * message:new carry no aiTurn, so carry that state over from the previous turn for the same source message.
 * A user message that does carry aiTurn (a history page) is server truth and its run is merged by version.
 */
export function keepKnownTurnState(previousTurns = [], nextTurns = []) {
  if (!previousTurns.length) return nextTurns;
  const byMessage = new Map();
  for (const t of previousTurns) {
    if (t.sourceMessageId) byMessage.set(`id:${t.sourceMessageId}`, t);
    const cmid = t.userMessage?.clientMessageId || t.userMessage?.client_message_id;
    if (cmid) byMessage.set(`cmid:${cmid}`, t);
  }
  return nextTurns.map((next) => {
    const cmid = next.userMessage?.clientMessageId || next.userMessage?.client_message_id;
    const prev = byMessage.get(`id:${next.sourceMessageId}`) || (cmid && byMessage.get(`cmid:${cmid}`));
    if (!prev || !prev.run) return next;

    const run = mergeRunProjection(prev.run, next.run);
    const fromServer = Boolean(next.userMessage?.aiTurn);
    const merged = {
      ...next,
      turnId: fromServer ? next.turnId : prev.turnId,
      assistantMessage: next.assistantMessage || prev.assistantMessage || null,
      message: next.assistantMessage || prev.assistantMessage || null,
      run,
      projection: run,
      status: run?.status || next.status,
      errorCode: run?.errorCode ?? next.errorCode ?? null,
      retryable: run?.retryable ?? next.retryable ?? null,
      ...(prev.isSending ? { isSending: true } : {}),
    };
    merged.uiState = deriveTurnUiState(merged);
    return merged;
  });
}

/**
 * Creates the initial conversation store state.
 */
export function createInitialConversationState(initial = {}) {
  return {
    status: initial.status || 'idle', // 'idle' | 'loading' | 'ready' | 'archived' | 'error'
    conversation: initial.conversation || null,
    messages: initial.messages ? sortMessages(initial.messages) : [],
    turns: initial.turns || [],
    draft: initial.draft || '',
    clientMessageId: initial.clientMessageId || null,
    error: initial.error || null,
    redactionStore: initial.redactionStore || createRedactionStore(),
    activeRun: initial.activeRun || null,
    quotaResetAt: initial.quotaResetAt || null,
    // From the history page's hasMore: 'load older' is offered only when the server says older messages exist.
    hasMoreHistory: initial.hasMoreHistory === true,
  };
}

/**
 * Checks whether sending is currently disabled.
 *
 * Blocked when:
 * - Store status is 'loading'
 * - Conversation is 'ARCHIVED'
 * - 429 quota block is active (now < quotaResetAt)
 * - An active turn is currently sending, queued, or running
 * - (Optional) Draft is empty / out of 1-4000 range when requireDraft is true
 */
export function isSendDisabled(state, options = {}) {
  if (!state) return true;
  const now = options.now ?? Date.now();

  if (state.status === 'loading') return true;
  if (state.conversation?.aiLifecycle === 'ARCHIVED') return true;
  if (state.quotaResetAt && now < state.quotaResetAt) return true;

  const hasActiveTurn = state.turns?.some((turn) => {
    const ui = turn.uiState || deriveTurnUiState(turn);
    return (
      ui === TURN_UI_STATES.SENDING ||
      ui === TURN_UI_STATES.QUEUED ||
      ui === TURN_UI_STATES.RUNNING
    );
  });
  if (hasActiveTurn) return true;

  if (options.requireDraft !== false && state.draft !== undefined && state.draft !== null) {
    const trimmed = String(state.draft).trim();
    if (trimmed.length < 1 || trimmed.length > 4000) {
      return true;
    }
  }

  return false;
}

/**
 * Evaluates whether polling should proceed for the current conversation and turns.
 * Pure helper for testability and runtime execution.
 *
 * @param {Object} params
 * @param {Object} params.conversation
 * @param {Array} params.turns
 * @param {boolean} [params.isSocketConnected=false]
 * @param {boolean} [params.isHidden=false]
 * @param {boolean} [params.isOffline=false]
 * @returns {Object} { shouldPoll: boolean, activeTurn: Object|null, activeRunKey: string, convId: string|null, runId: string|null, reason: string|null }
 */
export function getPollingDecision(params = {}, legacyTurns, legacyIsSocketConnected, legacyContext = {}) {
  let conversation;
  let turns;
  let isSocketConnected;
  let isHidden;
  let isOffline;

  if (params && typeof params === 'object' && ('conversation' in params || 'turns' in params)) {
    conversation = params.conversation || null;
    turns = params.turns || [];
    isSocketConnected = Boolean(params.isSocketConnected);
    isHidden = Boolean(params.isHidden);
    isOffline = Boolean(params.isOffline);
  } else {
    conversation = params || null;
    turns = legacyTurns || [];
    isSocketConnected = Boolean(legacyIsSocketConnected);
    isHidden = Boolean(legacyContext?.isHidden);
    isOffline = Boolean(legacyContext?.isOffline);
  }

  const convId = conversation?.id || null;
  if (!convId || !Array.isArray(turns)) {
    return {
      shouldPoll: false,
      activeTurn: null,
      activeRunKey: '',
      convId: null,
      runId: null,
      reason: 'NO_CONVERSATION',
    };
  }

  const activeTurn = turns.find((t) => t?.run && !isTerminalStatus(t.run.status)) || null;
  const runId = activeTurn?.run?.id || activeTurn?.run?.runId || '';
  const activeRunKey = convId && runId ? `${convId}:${runId}` : (convId && activeTurn ? `${convId}:` : '');

  if (!activeTurn) {
    return {
      shouldPoll: false,
      activeTurn: null,
      activeRunKey: '',
      convId,
      runId: null,
      reason: 'NO_ACTIVE_TURN',
    };
  }

  if (isSocketConnected) {
    return {
      shouldPoll: false,
      activeTurn,
      activeRunKey,
      convId,
      runId,
      reason: 'SOCKET_CONNECTED',
    };
  }

  if (isHidden) {
    return {
      shouldPoll: false,
      activeTurn,
      activeRunKey,
      convId,
      runId,
      reason: 'DOCUMENT_HIDDEN',
    };
  }

  if (isOffline) {
    return {
      shouldPoll: false,
      activeTurn,
      activeRunKey,
      convId,
      runId,
      reason: 'BROWSER_OFFLINE',
    };
  }

  return {
    shouldPoll: true,
    activeTurn,
    activeRunKey,
    convId,
    runId,
    reason: null,
  };
}

/**
 * Pure helper to compute and schedule the next polling delay using a controller.
 *
 * Checks terminal status, tab visibility, and browser online state.
 * Advances the controller only if polling should proceed.
 *
 * @param {Object} controller - Polling controller created with createPollingController
 * @param {Object} context
 * @param {Object} [context.turn] - Active turn
 * @param {Object} [context.run] - Active run projection
 * @param {string} [context.status] - Run status
 * @param {boolean} [context.isHidden=false] - Tab hidden state
 * @param {boolean} [context.isOffline=false] - Browser offline state
 * @returns {Object} { shouldPoll: boolean, delay: number|null, status: string|null, attempt: number, reason: string|null }
 */
export function scheduleNextPoll(controller, context = {}) {
  if (!controller || typeof controller.getNextDelay !== 'function') {
    return {
      shouldPoll: false,
      delay: null,
      status: null,
      attempt: 0,
      reason: 'NO_CONTROLLER',
    };
  }

  const turn = context.turn || null;
  const run = turn?.run || context.run || null;
  const status = context.status || run?.status || turn?.status || null;

  if (!status || isTerminalStatus(status)) {
    return {
      shouldPoll: false,
      delay: null,
      status,
      attempt: controller.getAttempt?.() ?? 0,
      reason: 'TERMINAL_STATUS',
    };
  }

  const isHidden = Boolean(context.isHidden);
  const isOffline = Boolean(context.isOffline);

  if (isHidden) {
    return {
      shouldPoll: false,
      delay: null,
      status,
      attempt: controller.getAttempt?.() ?? 0,
      reason: 'DOCUMENT_HIDDEN',
    };
  }

  if (isOffline) {
    return {
      shouldPoll: false,
      delay: null,
      status,
      attempt: controller.getAttempt?.() ?? 0,
      reason: 'BROWSER_OFFLINE',
    };
  }

  const delay = controller.getNextDelay({
    status,
    isHidden,
    isOffline,
  });

  if (delay === null) {
    return {
      shouldPoll: false,
      delay: null,
      status,
      attempt: controller.getAttempt?.() ?? 0,
      reason: 'CONTROLLER_STOPPED',
    };
  }

  return {
    shouldPoll: true,
    delay,
    status,
    attempt: controller.getAttempt?.() ?? 0,
    reason: null,
  };
}

/**
 * Pure conversation state machine reducer.
 */
export function aiConversationReducer(state, action) {
  if (!action || typeof action !== 'object') {
    return state;
  }

  switch (action.type) {
    case AI_STORE_ACTIONS.OPEN_START: {
      return {
        ...state,
        status: 'loading',
        error: null,
      };
    }

    case AI_STORE_ACTIONS.OPEN_SUCCESS: {
      const conversation = action.payload.conversation || null;
      const rawMessages = action.payload.messages || [];
      const rawActiveAiRun = action.payload.activeAiRun || conversation?.activeAiRun || null;
      const activeAiRun = rawActiveAiRun ? normalizeRun(rawActiveAiRun) : null;

      const mergedMessages = mergeMessages([], rawMessages, state.redactionStore);
      const turns = reconstructTurns(mergedMessages, activeAiRun);
      const isArchived = conversation?.aiLifecycle === 'ARCHIVED';

      return {
        ...state,
        status: isArchived ? 'archived' : 'ready',
        conversation,
        messages: mergedMessages,
        turns,
        activeRun: activeAiRun && !isTerminalStatus(activeAiRun.status) ? activeAiRun : null,
        error: null,
        hasMoreHistory: action.payload.hasMore === true,
      };
    }

    case AI_STORE_ACTIONS.OPEN_ERROR: {
      return {
        ...state,
        status: 'error',
        error: action.payload?.error || null,
      };
    }

    case AI_STORE_ACTIONS.SET_DRAFT: {
      const nextDraft = action.payload !== undefined && action.payload !== null ? String(action.payload) : '';
      const textChanged = nextDraft !== state.draft;
      return {
        ...state,
        draft: nextDraft,
        // Reset clientMessageId if draft text was altered so retries are distinct from edits
        clientMessageId: textChanged ? null : state.clientMessageId,
      };
    }

    case AI_STORE_ACTIONS.SET_CLIENT_MESSAGE_ID: {
      return {
        ...state,
        clientMessageId: action.payload?.clientMessageId || null,
      };
    }

    case AI_STORE_ACTIONS.SEND_START: {
      const { body, clientMessageId, currentUserId } = action.payload || {};
      const optimisticId = `temp-${clientMessageId}`;

      const optMessage = {
        id: optimisticId,
        clientMessageId,
        conversationId: state.conversation?.id || null,
        senderId: currentUserId || null,
        senderRole: 'ATTENDEE',
        sender: 'me',
        isAssistant: false,
        kind: 'TEXT',
        body,
        text: body,
        payload: null,
        contentStatus: 'AVAILABLE',
        createdAt: new Date().toISOString(),
        isOptimistic: true,
      };

      const optTurn = {
        turnId: clientMessageId,
        sourceMessageId: optimisticId,
        userMessage: optMessage,
        assistantMessage: null,
        message: null,
        run: null,
        projection: null,
        status: 'SENDING',
        isSending: true,
        uiState: TURN_UI_STATES.SENDING,
      };

      return {
        ...state,
        messages: [...state.messages, optMessage],
        turns: [...state.turns, optTurn],
        clientMessageId,
        error: null,
      };
    }

    case AI_STORE_ACTIONS.SEND_SUCCESS: {
      const { message, aiRun } = action.payload || {};
      const normAiRun = aiRun ? normalizeRun(aiRun) : null;
      const targetCmid = message?.clientMessageId || message?.client_message_id || state.clientMessageId;

      const rawCommitted = message
        ? {
            ...message,
            ...(targetCmid ? { clientMessageId: targetCmid } : {}),
            isOptimistic: false,
          }
        : null;

      // mergeMessages replaces the optimistic bubble matched by clientMessageId
      const updatedMessages = rawCommitted
        ? mergeMessages(state.messages, [rawCommitted], state.redactionStore)
        : state.messages;

      // Update the turn
      const turns = state.turns.map((t) => {
        if (
          t.turnId === targetCmid ||
          (rawCommitted?.id && t.turnId === rawCommitted.id) ||
          t.sourceMessageId === `temp-${targetCmid}` ||
          (t.isSending && !t.assistantMessage)
        ) {
          const run = normAiRun || (t.run ? normalizeRun(t.run) : null);
          const updatedTurn = {
            ...t,
            turnId: normAiRun?.turnId || t.turnId,
            sourceMessageId: rawCommitted?.id || t.sourceMessageId,
            userMessage: rawCommitted || t.userMessage,
            run,
            projection: run,
            status: run?.status || 'QUEUED',
            isSending: false,
          };
          updatedTurn.uiState = deriveTurnUiState(updatedTurn);
          return updatedTurn;
        }
        return t;
      });

      return {
        ...state,
        messages: updatedMessages,
        turns,
        draft: '',
        clientMessageId: null,
        activeRun: normAiRun && !isTerminalStatus(normAiRun.status) ? normAiRun : null,
        error: null,
      };
    }

    case AI_STORE_ACTIONS.SEND_ERROR: {
      const err = action.payload?.error || {};
      const targetCmid = state.clientMessageId;

      // Remove uncommitted optimistic bubble from messages and turns
      const filteredMessages = state.messages.filter((m) => {
        return !(m.isOptimistic && targetCmid && (m.clientMessageId === targetCmid || m.client_message_id === targetCmid));
      });

      const filteredTurns = state.turns.filter((t) => {
        return !(t.isSending && targetCmid && t.turnId === targetCmid);
      });

      let quotaResetAt = state.quotaResetAt;
      if (err.retryAfter && Number.isFinite(err.retryAfter) && err.retryAfter > 0) {
        quotaResetAt = Date.now() + Math.floor(err.retryAfter) * 1000;
      }

      // Archived elsewhere (another tab, or a replayed create returning the conversation as it was at creation):
      // the server's 409 is the truth, so lock the composer instead of letting every send hit the same 409.
      const archivedByServer = err.code === 'CONVERSATION_ARCHIVED';

      return {
        ...state,
        ...(archivedByServer
          ? { status: 'archived', conversation: state.conversation ? { ...state.conversation, aiLifecycle: 'ARCHIVED' } : null }
          : {}),
        messages: filteredMessages,
        turns: filteredTurns,
        // MUST keep draft text and clientMessageId on 409/422/429/503/network
        draft: state.draft,
        clientMessageId: state.clientMessageId,
        error: err,
        quotaResetAt,
      };
    }

    case AI_STORE_ACTIONS.MERGE_RUN_STATUS: {
      const incoming = action.payload;
      if (!incoming || typeof incoming !== 'object') return state;

      // Rule: ignore other conversations
      if (state.conversation?.id && incoming.conversationId && incoming.conversationId !== state.conversation.id) {
        return state;
      }

      const normalizedIncoming = normalizeRun(incoming);
      const incomingRunId = normalizedIncoming?.runId;
      const incomingTurnId = normalizedIncoming?.turnId;

      let turnMatched = false;
      const updatedTurns = state.turns.map((turn) => {
        const turnRun = turn.run ? normalizeRun(turn.run) : null;
        const turnRunId = turnRun?.runId || turnRun?.id;
        const matchesTurnId = incomingTurnId && String(turn.turnId) === String(incomingTurnId);
        const matchesRunId = incomingRunId && turnRunId && String(turnRunId) === String(incomingRunId);
        const isRetryOfTurn = incomingRunId && turnRunId && normalizedIncoming.retryOfRunId && String(normalizedIncoming.retryOfRunId) === String(turnRunId);

        if (matchesTurnId || matchesRunId || isRetryOfTurn) {
          turnMatched = true;
          const mergedRun = mergeRunProjection(turnRun, normalizedIncoming);
          const isNowActive = mergedRun?.status === RUN_STATUSES.QUEUED || mergedRun?.status === RUN_STATUSES.RUNNING;
          const updatedTurn = {
            ...turn,
            run: mergedRun,
            projection: mergedRun,
            status: mergedRun?.status || turn.status,
            errorCode: isNowActive ? null : (mergedRun?.errorCode || turn.errorCode),
            retryable: isNowActive ? null : (mergedRun?.retryable ?? turn.retryable),
            isRetrying: false,
          };
          updatedTurn.uiState = deriveTurnUiState(updatedTurn);
          return updatedTurn;
        }
        return turn;
      });

      if (!turnMatched) {
        return state;
      }

      let activeRun = state.activeRun ? normalizeRun(state.activeRun) : null;
      if (activeRun && incomingRunId) {
        const activeRunId = activeRun.runId || activeRun.id;
        if (
          String(activeRunId) === String(incomingRunId) ||
          normalizedIncoming.retryOfRunId === activeRunId ||
          (incomingTurnId && String(activeRun.turnId) === String(incomingTurnId))
        ) {
          const mergedActive = mergeRunProjection(activeRun, normalizedIncoming);
          activeRun = isTerminalStatus(mergedActive.status) ? null : mergedActive;
        }
      } else if (normalizedIncoming && !isTerminalStatus(normalizedIncoming.status) && turnMatched) {
        activeRun = normalizedIncoming;
      }

      return {
        ...state,
        turns: updatedTurns,
        activeRun,
      };
    }

    case AI_STORE_ACTIONS.RECEIVE_MESSAGE: {
      const { message: received, currentUserId } = action.payload || {};
      // The socket's message:new arrives wrapped as { message } (chat-service API.md); accept a bare message too.
      const message = received && !received.id && received.message && typeof received.message === 'object'
        ? received.message
        : received;
      if (!message) return state;

      // Rule: ignore messages from other conversations
      const msgConvId = message.conversation_id || message.conversationId;
      if (state.conversation?.id && msgConvId && msgConvId !== state.conversation.id) {
        return state;
      }

      const mapped = mapAiMessage(message, currentUserId);
      const updateResult = applyMessageUpdate(state.redactionStore, mapped, state.redactionStore.generation);
      if (updateResult?.ignored) {
        return state;
      }

      const cleanMessage = updateResult?.message || mapped;
      const isAssistant = cleanMessage.isAssistant || cleanMessage.senderRole === 'AI_ASSISTANT';

      const mergedMessages = mergeMessages(state.messages, [cleanMessage], state.redactionStore);

      let turns = state.turns;
      if (isAssistant) {
        // Link assistant message to its turn
        let linked = false;
        turns = state.turns.map((turn) => {
          const turnId = cleanMessage.acceptedAnswerTurnId || cleanMessage.accepted_answer_turn_id || cleanMessage.turnId || cleanMessage.payload?.turnId;
          const matchesTurnId = turnId && String(turn.turnId) === String(turnId);
          const isLatestPending = !linked && !turn.assistantMessage && (turn.uiState === TURN_UI_STATES.RUNNING || turn.uiState === TURN_UI_STATES.QUEUED);

          if (matchesTurnId || isLatestPending) {
            linked = true;
            const updatedTurn = {
              ...turn,
              assistantMessage: cleanMessage,
              message: cleanMessage,
              status: RUN_STATUSES.SUCCEEDED,
            };
            updatedTurn.uiState = deriveTurnUiState(updatedTurn);
            return updatedTurn;
          }
          return turn;
        });
      } else {
        // User message from another source/tab
        turns = keepKnownTurnState(state.turns, reconstructTurns(mergedMessages, state.activeRun));
      }

      let activeRun = state.activeRun;
      if (isAssistant && activeRun) {
        const linkedTurn = turns.find((t) => t.assistantMessage?.id === cleanMessage.id);
        if (linkedTurn && (String(activeRun.turnId) === String(linkedTurn.turnId))) {
          activeRun = null;
        }
      }

      return {
        ...state,
        messages: mergedMessages,
        turns,
        activeRun,
      };
    }

    case AI_STORE_ACTIONS.REDACT_MESSAGE: {
      const { conversationId, messageId } = action.payload || {};
      if (!messageId) return state;

      if (state.conversation?.id && conversationId && conversationId !== state.conversation.id) {
        return state;
      }

      recordRedaction(state.redactionStore, messageId);

      const updatedMessages = state.messages.map((m) => {
        if (m.id === messageId || m.clientMessageId === messageId) {
          return {
            ...m,
            contentStatus: 'REDACTED',
            body: null,
            payload: null,
            text: null,
          };
        }
        return m;
      });

      const updatedTurns = state.turns.map((t) => {
        if (t.assistantMessage?.id === messageId || t.assistantMessage?.clientMessageId === messageId) {
          const redactedMsg = {
            ...t.assistantMessage,
            contentStatus: 'REDACTED',
            body: null,
            payload: null,
            text: null,
          };
          const updatedTurn = {
            ...t,
            assistantMessage: redactedMsg,
            message: redactedMsg,
          };
          updatedTurn.uiState = deriveTurnUiState(updatedTurn);
          return updatedTurn;
        }
        return t;
      });

      return {
        ...state,
        messages: updatedMessages,
        turns: updatedTurns,
      };
    }

    case AI_STORE_ACTIONS.RETRY_START: {
      const turnId = action.payload?.turnId;
      const updatedTurns = state.turns.map((t) => {
        if (t.turnId === turnId) {
          return { ...t, isRetrying: true, error: null };
        }
        return t;
      });
      // A new attempt supersedes the previous request error shown by the panel.
      return { ...state, turns: updatedTurns, error: null };
    }

    case AI_STORE_ACTIONS.RETRY_ERROR: {
      const { turnId, error } = action.payload || {};
      const updatedTurns = state.turns.map((t) => {
        if (t.turnId === turnId) {
          return { ...t, isRetrying: false, error };
        }
        return t;
      });
      // A 429 on retry blocks like a 429 on send: keep an absolute reset time (computed here, never in render).
      let quotaResetAt = state.quotaResetAt;
      if (error?.retryAfter && Number.isFinite(error.retryAfter) && error.retryAfter > 0) {
        quotaResetAt = Date.now() + Math.floor(error.retryAfter) * 1000;
      }
      return { ...state, turns: updatedTurns, error, quotaResetAt };
    }

    case AI_STORE_ACTIONS.CANCEL_START: {
      const turnId = action.payload?.turnId;
      const updatedTurns = state.turns.map((t) => {
        if (t.turnId === turnId) {
          return { ...t, isCancelling: true, error: null };
        }
        return t;
      });
      return { ...state, turns: updatedTurns, error: null };
    }

    case AI_STORE_ACTIONS.CANCEL_ERROR: {
      const { turnId, error } = action.payload || {};
      const updatedTurns = state.turns.map((t) => {
        if (t.turnId === turnId) {
          return { ...t, isCancelling: false, error };
        }
        return t;
      });
      return { ...state, turns: updatedTurns, error };
    }

    case AI_STORE_ACTIONS.ARCHIVE_SUCCESS: {
      const updatedConv = state.conversation
        ? { ...state.conversation, aiLifecycle: 'ARCHIVED' }
        : null;
      return {
        ...state,
        conversation: updatedConv,
        status: 'archived',
      };
    }

    case AI_STORE_ACTIONS.UPDATE_CONVERSATION: {
      return {
        ...state,
        conversation: action.payload?.conversation || state.conversation,
      };
    }

    case AI_STORE_ACTIONS.SET_MESSAGES: {
      const raw = action.payload?.messages || [];
      const merged = mergeMessages([], raw, state.redactionStore);
      const turns = reconstructTurns(merged, state.activeRun);
      return {
        ...state,
        messages: merged,
        turns,
      };
    }

    case AI_STORE_ACTIONS.APPEND_MESSAGES: {
      const raw = action.payload?.messages || [];
      const merged = mergeMessages(state.messages, raw, state.redactionStore);
      const turns = keepKnownTurnState(state.turns, reconstructTurns(merged, state.activeRun));
      return {
        ...state,
        messages: merged,
        turns,
        // Only an older-history page carries hasMore; refreshes of recent messages leave it alone.
        ...(typeof action.payload?.hasMore === 'boolean' ? { hasMoreHistory: action.payload.hasMore } : {}),
      };
    }

    case AI_STORE_ACTIONS.BUMP_GENERATION: {
      bumpReconnectGeneration(state.redactionStore);
      return {
        ...state,
      };
    }

    case AI_STORE_ACTIONS.RECONNECT_SYNC: {
      const { newMessages = [], revalidatedMessages = [] } = action.payload || {};
      // 1. Revalidate displayed messages
      const withReval = mergeMessages(state.messages, revalidatedMessages, state.redactionStore);
      // 2. Append new messages
      const finalMessages = mergeMessages(withReval, newMessages, state.redactionStore);
      const turns = keepKnownTurnState(state.turns, reconstructTurns(finalMessages, state.activeRun));

      return {
        ...state,
        messages: finalMessages,
        turns,
      };
    }

    case AI_STORE_ACTIONS.CLEAR_ERROR: {
      return {
        ...state,
        error: null,
        quotaResetAt: null,
      };
    }

    case AI_STORE_ACTIONS.RESET_STATE: {
      return createInitialConversationState();
    }

    default:
      return state;
  }
}

export default aiConversationReducer;
