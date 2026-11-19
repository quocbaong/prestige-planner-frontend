/**
 * Pure frontend state model for AI chat turns, run projections, redaction recovery,
 * and polling backoff.
 *
 * Built against committed contract fixtures. No network calls, no live integration.
 * References:
 * - Implementation Plan §8.1, §9 (AI run state FE)
 * - Business Spec §16, history decision, AC-61
 * - API Contract §9, §15.3, History redaction
 */

export const RUN_STATUSES = Object.freeze({
  QUEUED: 'QUEUED',
  RUNNING: 'RUNNING',
  SUCCEEDED: 'SUCCEEDED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
});

export const TERMINAL_RUN_STATUSES = Object.freeze(
  new Set([
    RUN_STATUSES.SUCCEEDED,
    RUN_STATUSES.FAILED,
    RUN_STATUSES.CANCELLED,
    RUN_STATUSES.EXPIRED,
  ])
);

export const TURN_UI_STATES = Object.freeze({
  NOT_SENT: 'not-sent',
  SENDING: 'sending',
  QUEUED: 'queued',
  RUNNING: 'running',
  ANSWERED: 'answered',
  ERROR_RETRYABLE: 'error-retryable',
  QUOTA: 'quota',
  CANCELLED: 'cancelled',
  INSUFFICIENT_EVIDENCE: 'insufficient-evidence',
  CONTEXT_REVOKED: 'context-revoked',
});

export const POLLING_CONFIG = Object.freeze({
  INITIAL_INTERVAL_MS: 2000,
  MAX_INTERVAL_MS: 10000,
  DEFAULT_FACTOR: 1.5,
});

/**
 * Checks whether a given status string is terminal.
 */
export function isTerminalStatus(status) {
  return TERMINAL_RUN_STATUSES.has(status);
}

/**
 * Checks whether an assistant message has arrived and has committed content.
 * A message is committed when it has an id and is either:
 * - contentStatus === 'REDACTED' (redacted answer bubble must be shown)
 * - has a non-empty body or payload
 * Does not fall back to inspecting the turn object itself.
 */
export function hasCommittedAssistantMessage(messageCandidate) {
  if (!messageCandidate || typeof messageCandidate !== 'object') return false;

  const message = ('message' in messageCandidate || 'acceptedMessage' in messageCandidate)
    ? (messageCandidate.message || messageCandidate.acceptedMessage)
    : messageCandidate;

  if (!message || typeof message !== 'object') return false;

  const id = message.id || message.messageId;
  if (!id) return false;

  if (message.contentStatus === 'REDACTED') {
    return true;
  }

  const hasBody = message.body !== null && message.body !== undefined && message.body !== '';
  const hasPayload = (
    message.payload !== null &&
    message.payload !== undefined &&
    typeof message.payload === 'object' &&
    Object.keys(message.payload).length > 0
  );

  return Boolean(hasBody || hasPayload);
}

/**
 * Determines whether an assistant bubble should be created for a turn.
 * Rule: never create an assistant bubble from status SUCCEEDED without a message.
 * When message has contentStatus === 'REDACTED', an assistant bubble is created
 * so the UI can render "nội dung không còn khả dụng".
 */
export function shouldCreateAssistantBubble(turnOrState = {}) {
  if (!turnOrState || typeof turnOrState !== 'object') return false;
  const message = turnOrState.message || turnOrState.acceptedMessage;
  return hasCommittedAssistantMessage(message);
}

/**
 * Merges two run projection / ai:status records by runId + version.
 * Rules:
 * 1. When runIds differ, keep current projection unless incoming.attempt > current.attempt,
 *    or incoming.retryOfRunId === current.runId. Otherwise ignore it (AC-61 retry model).
 * 2. Never let any non-terminal status (QUEUED, RUNNING or other) replace a terminal current status
 *    (SUCCEEDED, FAILED, CANCELLED, EXPIRED).
 * 3. Higher version wins. Lower version is stale and ignored.
 * 4. On same version, terminal status takes precedence over non-terminal.
 */
export function mergeRunProjection(current, incoming) {
  if (!incoming) return current || null;
  if (!current) return { ...incoming };

  // If runId differs, incoming belongs to a different (e.g. retry) run
  if (current.runId && incoming.runId && current.runId !== incoming.runId) {
    const currentAttempt = current.attempt !== undefined ? Number(current.attempt) : 1;
    const incomingAttempt = incoming.attempt !== undefined ? Number(incoming.attempt) : 0;
    const isHigherAttempt = incomingAttempt > currentAttempt;
    const isRetryOfCurrent = Boolean(incoming.retryOfRunId && incoming.retryOfRunId === current.runId);

    if (isHigherAttempt || isRetryOfCurrent) {
      return {
        ...(current.turnId ? { turnId: current.turnId } : {}),
        ...(current.conversationId ? { conversationId: current.conversationId } : {}),
        ...incoming,
      };
    }
    // Stale older-run status arriving after a retry is ignored
    return current;
  }

  const currentVersion = Number(current.version || 0);
  const incomingVersion = Number(incoming.version || 0);
  const currentIsTerminal = TERMINAL_RUN_STATUSES.has(current.status);
  const incomingIsTerminal = TERMINAL_RUN_STATUSES.has(incoming.status);

  // Terminal state is NEVER regressed by any non-terminal status (QUEUED, RUNNING or other),
  // regardless of versions (AC-61 model)
  if (currentIsTerminal && !incomingIsTerminal) {
    return current;
  }

  // Higher version wins
  if (incomingVersion > currentVersion) {
    return { ...current, ...incoming };
  }

  // Lower version is stale and ignored
  if (incomingVersion < currentVersion) {
    return current;
  }

  // Same version: terminal state takes precedence over non-terminal
  if (incomingVersion === currentVersion && !currentIsTerminal && incomingIsTerminal) {
    return { ...current, ...incoming };
  }

  return current;
}

/**
 * Alias for mergeRunProjection.
 */
export const mergeRunStatus = mergeRunProjection;

/**
 * Maps a turn state to one of the 10 §8.1 states:
 * not-sent, sending, queued, running, answered, error-retryable, quota,
 * cancelled, insufficient-evidence (outcome), context-revoked.
 */
export function deriveTurnUiState(turn = {}) {
  if (!turn) return TURN_UI_STATES.NOT_SENT;

  const projection = turn.projection || turn.runProjection || null;
  const status = turn.status || projection?.status || null;
  const errorCode = turn.errorCode || projection?.errorCode || turn.error?.code || null;
  const retryable = turn.retryable ?? projection?.retryable ?? turn.error?.retryable;
  const outcome = turn.outcome || projection?.outcome || turn.message?.payload?.outcome || turn.payload?.outcome || null;
  const message = turn.message || turn.acceptedMessage || null;
  const httpStatus = turn.httpStatus || turn.error?.status || turn.statusHttp || null;

  // 1. Context revoked
  if (errorCode === 'AI_CONTEXT_REVOKED' || status === 'CONTEXT_REVOKED') {
    return TURN_UI_STATES.CONTEXT_REVOKED;
  }

  // 2. Cancelled
  if (status === RUN_STATUSES.CANCELLED || errorCode === 'AI_CANCELLED') {
    return TURN_UI_STATES.CANCELLED;
  }

  // 3. Quota / concurrency limit
  if (
    errorCode === 'AI_QUOTA_EXCEEDED' ||
    errorCode === 'AI_CONCURRENCY_LIMIT' ||
    httpStatus === 429
  ) {
    return TURN_UI_STATES.QUOTA;
  }

  // 4. Insufficient evidence (outcome)
  if (outcome === 'INSUFFICIENT_EVIDENCE') {
    return TURN_UI_STATES.INSUFFICIENT_EVIDENCE;
  }

  // 5. Answered: Requires an actual committed assistant message
  // (including REDACTED committed messages, where contentStatus === 'REDACTED').
  // Never create an assistant bubble from status SUCCEEDED alone without a committed message.
  if (hasCommittedAssistantMessage(message)) {
    return TURN_UI_STATES.ANSWERED;
  }

  // 6. Error retryable
  if (
    status === RUN_STATUSES.FAILED ||
    status === RUN_STATUSES.EXPIRED ||
    errorCode === 'AI_PROVIDER_UNAVAILABLE' ||
    errorCode === 'AI_TIMEOUT' ||
    (errorCode && retryable !== false)
  ) {
    return TURN_UI_STATES.ERROR_RETRYABLE;
  }

  // 7. Not sent
  if (
    turn.isNotSent ||
    turn.sendState === 'not-sent' ||
    status === 'NOT_SENT' ||
    (!status && !turn.isSending && !turn.sendState && !turn.runId && !errorCode)
  ) {
    return TURN_UI_STATES.NOT_SENT;
  }

  // 8. Sending
  if (
    turn.isSending === true ||
    turn.sendState === 'sending' ||
    status === 'SENDING'
  ) {
    return TURN_UI_STATES.SENDING;
  }

  // 9. Queued
  if (status === RUN_STATUSES.QUEUED) {
    return TURN_UI_STATES.QUEUED;
  }

  // 10. Running (including SUCCEEDED when message has not yet arrived)
  if (status === RUN_STATUSES.RUNNING || status === RUN_STATUSES.SUCCEEDED) {
    return TURN_UI_STATES.RUNNING;
  }

  return TURN_UI_STATES.RUNNING;
}

/**
 * Creates a REDACTED-wins redaction store with a reconnect generation counter.
 */
export function createRedactionStore(initial = {}) {
  return {
    generation: initial.generation ?? 1,
    redactedIds: new Set(initial.redactedIds || []),
  };
}

/**
 * Advances the reconnect generation. Any subsequent responses tagged with a prior
 * generation must be ignored.
 */
export function bumpReconnectGeneration(store) {
  store.generation = (store.generation || 0) + 1;
  return store.generation;
}

/**
 * Records that a message has been redacted.
 */
export function recordRedaction(store, messageOrId) {
  const messageId = typeof messageOrId === 'string'
    ? messageOrId
    : messageOrId?.id || messageOrId?.messageId;
  if (!messageId) return false;
  store.redactedIds.add(messageId);
  return true;
}

/**
 * Checks if a message is marked as redacted in the store.
 */
export function isMessageRedacted(store, messageOrId) {
  const messageId = typeof messageOrId === 'string'
    ? messageOrId
    : messageOrId?.id || messageOrId?.messageId;
  if (!messageId) return false;
  return store.redactedIds.has(messageId);
}

/**
 * Applies a message update against the redaction store.
 * Rules:
 * 1. Responses from before a reconnect (requestGeneration < store.generation) are IGNORED.
 * 2. REDACTED wins over AVAILABLE: once redacted, a message cannot be overwritten by AVAILABLE.
 * 3. Incoming REDACTED status automatically updates the redaction store.
 */
export function applyMessageUpdate(store, message, requestGeneration) {
  if (!message) return null;

  const messageId = message.id || message.messageId;

  // Rule 1: Responses initiated before the latest reconnect/foreground are ignored
  if (requestGeneration !== undefined && requestGeneration < store.generation) {
    return {
      ignored: true,
      reason: 'STALE_RECONNECT_GENERATION',
      message: null,
    };
  }

  // Rule 3: Incoming REDACTED message
  if (message.contentStatus === 'REDACTED') {
    if (messageId) {
      recordRedaction(store, messageId);
    }
    return {
      ignored: false,
      message: {
        ...message,
        body: null,
        payload: null,
        contentStatus: 'REDACTED',
      },
    };
  }

  // Rule 2: REDACTED wins over later AVAILABLE response
  if (messageId && isMessageRedacted(store, messageId)) {
    return {
      ignored: false,
      redactedWins: true,
      message: {
        ...message,
        body: null,
        payload: null,
        contentStatus: 'REDACTED',
      },
    };
  }

  return {
    ignored: false,
    message: {
      ...message,
      contentStatus: message.contentStatus || 'AVAILABLE',
    },
  };
}

/**
 * Normalizes seq to a string without losing precision or converting to Number.
 */
export function normalizeSeq(seq) {
  if (seq === undefined || seq === null) return '';
  return String(seq);
}

/**
 * Determines whether polling should stop based on status, visibility, or online state.
 * Stops on:
 * - Terminal statuses: SUCCEEDED, FAILED, CANCELLED, EXPIRED
 * - Document/tab is hidden
 * - Network is offline
 */
export function shouldStopPolling(context = {}) {
  const status = context.status || context.projection?.status || context.runProjection?.status;
  if (TERMINAL_RUN_STATUSES.has(status)) {
    return true;
  }
  if (context.isHidden === true || context.visibilityState === 'hidden' || context.documentHidden === true) {
    return true;
  }
  if (context.isOffline === true || context.isOnline === false) {
    return true;
  }
  return false;
}

/**
 * Computes polling backoff delay in milliseconds.
 * Pass the server values from getPollingOptions(capabilities) (aiCapabilities.js); POLLING_CONFIG
 * (2000 ms initial, 10000 ms max) is only the fallback when CapabilityResponse.limits does not provide them.
 */
export function computePollingDelay(attempt = 0, options = {}) {
  const initialMs = options.initialMs ?? POLLING_CONFIG.INITIAL_INTERVAL_MS;
  const maxMs = options.maxMs ?? POLLING_CONFIG.MAX_INTERVAL_MS;
  const factor = options.factor ?? POLLING_CONFIG.DEFAULT_FACTOR;

  if (attempt <= 0) return initialMs;
  const computed = initialMs * Math.pow(factor, attempt);
  return Math.min(Math.round(computed), maxMs);
}

/**
 * Factory for a polling backoff controller.
 */
export function createPollingController(options = {}) {
  let attempt = 0;
  const initialMs = options.initialMs ?? POLLING_CONFIG.INITIAL_INTERVAL_MS;
  const maxMs = options.maxMs ?? POLLING_CONFIG.MAX_INTERVAL_MS;

  return {
    getAttempt: () => attempt,
    reset: () => {
      attempt = 0;
    },
    getNextDelay: (context = {}) => {
      if (shouldStopPolling(context)) {
        return null;
      }
      const delay = computePollingDelay(attempt, { initialMs, maxMs, ...options });
      attempt += 1;
      return delay;
    },
    formatSyncParams: (params = {}) => {
      const result = { ...params };
      if (params.sinceSeq !== undefined && params.sinceSeq !== null) {
        result.sinceSeq = normalizeSeq(params.sinceSeq);
      }
      return result;
    },
  };
}
