/**
 * Pure request & idempotency-key state helpers for Organizer Copilot.
 *
 * Ensures unknown-outcome requests (network error, timeout, 5xx) preserve their
 * exact { key, body, revision, snapshot } for safe idempotent replay, and that
 * retry/cancel operations reuse one key per (generationId, version) until a
 * definitive response (success or deterministic 4xx) arrives.
 */

export function isUnknownOutcomeError(errorInfo) {
  if (!errorInfo || typeof errorInfo !== 'object') {
    return false;
  }
  const status = errorInfo.httpStatus;
  if (status === null || status === undefined) {
    return true;
  }
  return typeof status === 'number' && status >= 500;
}

export function isDefinitiveClientError(errorInfo) {
  if (!errorInfo || typeof errorInfo !== 'object') {
    return false;
  }
  const status = errorInfo.httpStatus;
  return typeof status === 'number' && status >= 400 && status < 500;
}

/**
 * Returns the exact pending create request to send.
 * If an unresolved pendingCreate already exists, it is returned unchanged so
 * its idempotency key is never paired with a modified body.
 */
export function prepareCreateAttempt({ pendingCreate, nextRequest, createKey }) {
  if (pendingCreate && pendingCreate.key && pendingCreate.body) {
    return {
      request: pendingCreate,
      reusedPending: true,
    };
  }

  const key = typeof createKey === 'function' ? createKey('gen') : nextRequest.key;
  return {
    request: {
      key,
      body: nextRequest.body,
      revision: nextRequest.revision,
      snapshot: nextRequest.snapshot,
    },
    reusedPending: false,
  };
}

/**
 * Decides whether to keep or clear pendingCreate after a failed POST.
 * Unknown outcomes (no httpStatus or >= 500) keep the pending request so Retry
 * replays the exact same body and key; deterministic 4xx clears it.
 */
export function resolveCreateFailure(pendingCreate, errorInfo) {
  if (!pendingCreate) return null;
  return isUnknownOutcomeError(errorInfo) ? pendingCreate : null;
}

/**
 * Determines whether the Retry button should be shown.
 * When a pending create key remains after an unknown-outcome failure (no httpStatus
 * or >= 500), Retry is always available regardless of errorInfo.action.
 */
export function canRetryCopilot({
  isGenerating,
  serverAccepted,
  generation,
  hasPendingCreate,
  errorInfo,
}) {
  if (isGenerating) {
    return false;
  }
  if (hasPendingCreate) {
    return isUnknownOutcomeError(errorInfo);
  }
  if (serverAccepted && generation) {
    return (
      (generation.status === 'FAILED' || generation.status === 'EXPIRED') &&
      generation.retryable === true
    );
  }
  return false;
}

/**
 * Returns a stable idempotency key entry scoped to (generationId, version).
 */
export function getOrCreateActionKey(existingEntry, generationId, version, prefix, createKey) {
  const target = `${generationId}:${version}`;
  if (existingEntry && existingEntry.target === target && existingEntry.key) {
    return {
      entry: existingEntry,
      reused: true,
    };
  }
  return {
    entry: {
      target,
      key: createKey(prefix),
    },
    reused: false,
  };
}

/**
 * Keeps the retry/cancel key entry on unknown-outcome errors; clears it on
 * deterministic 4xx responses.
 */
export function resolveActionFailure(existingEntry, errorInfo) {
  if (!existingEntry) return null;
  return isUnknownOutcomeError(errorInfo) ? existingEntry : null;
}

const TERMINAL_POLL_ERROR_CODES = new Set([
  'AI_ARTIFACT_EXPIRED',
  'RESOURCE_NOT_FOUND',
  'AUTHENTICATION_REQUIRED',
  'AI_FEATURE_FORBIDDEN',
]);

/**
 * Returns true when a polling error is terminal (410, 404, 401, 403)
 * and polling must stop immediately.
 */
export function isTerminalPollError(errorInfo) {
  if (!errorInfo || typeof errorInfo !== 'object') {
    return false;
  }
  if (TERMINAL_POLL_ERROR_CODES.has(errorInfo.code)) {
    return true;
  }
  return errorInfo.httpStatus === 404 || errorInfo.httpStatus === 410;
}

/**
 * Moves an active generation to a non-retryable terminal state when polling
 * encounters 410/404/401/403 so the Organizer can edit and submit a new brief.
 */
export function resolveTerminalPollGeneration(generation, errorInfo) {
  if (!generation || !isTerminalPollError(errorInfo)) {
    return generation;
  }
  const isExpired =
    errorInfo.code === 'AI_ARTIFACT_EXPIRED' || errorInfo.httpStatus === 410;
  return {
    ...generation,
    status: isExpired ? 'EXPIRED' : 'FAILED',
    retryable: false,
    errorCode: errorInfo.code || generation.errorCode || null,
  };
}
