/**
 * Pure frontend state machine for Organizer Copilot generations.
 *
 * Built against committed P5 contract fixtures. No network calls, no React/browser
 * dependencies — 100% testable under node --test.
 *
 * References:
 * - Implementation Plan §8.2, §20.2 step 1
 * - Business Spec §16 Polling FE, §17
 * - API Contract §6, §9, §15.4
 */

import {
  POLLING_CONFIG,
  computePollingDelay,
  shouldStopPolling,
  createPollingController,
} from './aiRunState.js';
import { AI_ERROR_CODES, mapAiError } from './aiErrors.js';
import { isHttpAbortError } from './aiCopilotApi.js';

export {
  POLLING_CONFIG,
  computePollingDelay,
  shouldStopPolling,
  createPollingController,
};

export const COPILOT_STATUSES = Object.freeze({
  IDLE: 'IDLE',
  SUBMITTING: 'SUBMITTING',
  QUEUED: 'QUEUED',
  RUNNING: 'RUNNING',
  SUCCEEDED: 'SUCCEEDED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
});

export const COPILOT_TERMINAL_STATUSES = Object.freeze(
  new Set([
    COPILOT_STATUSES.SUCCEEDED,
    COPILOT_STATUSES.FAILED,
    COPILOT_STATUSES.CANCELLED,
    COPILOT_STATUSES.EXPIRED,
  ])
);

export const COPILOT_ACTIONS = Object.freeze({
  SUBMIT_START: 'SUBMIT_START',
  SUBMIT_SUCCESS: 'SUBMIT_SUCCESS',
  SUBMIT_ERROR: 'SUBMIT_ERROR',
  RECEIVE_GENERATION: 'RECEIVE_GENERATION',
  POLL_START: 'POLL_START',
  POLL_STOP: 'POLL_STOP',
  POLL_ERROR: 'POLL_ERROR',
  HTTP_ABORT: 'HTTP_ABORT',
  RESET: 'RESET',
});

export function isCopilotTerminalStatus(status) {
  return COPILOT_TERMINAL_STATUSES.has(status);
}

/**
 * Exposes the generation artifact ONLY when status is SUCCEEDED.
 */
export function getCopilotArtifact(state) {
  if (!state || state.status !== COPILOT_STATUSES.SUCCEEDED) {
    return null;
  }
  return state.artifact ?? null;
}

export function createInitialCopilotState() {
  return {
    id: null,
    type: null,
    status: COPILOT_STATUSES.IDLE,
    version: 0,
    createdAt: null,
    expiresAt: null,
    artifact: null,
    missingFields: [],
    assumptions: [],
    warnings: [],
    formRevision: null,
    sourceRevision: null,
    errorCode: null,
    retryable: false,
    retryOf: null,
    error: null,
    isPolling: false,
    aborted: false,
  };
}

function normalizeGenerationRecord(gen, prev = {}) {
  const status = gen.status || prev.status || COPILOT_STATUSES.QUEUED;
  const isSucceeded = status === COPILOT_STATUSES.SUCCEEDED;
  const isTerminal = isCopilotTerminalStatus(status);

  return {
    ...createInitialCopilotState(),
    id: gen.id ?? prev.id ?? null,
    type: gen.type ?? prev.type ?? null,
    status,
    version: Number(gen.version ?? prev.version ?? 0),
    createdAt: gen.createdAt ?? prev.createdAt ?? null,
    expiresAt: gen.expiresAt ?? prev.expiresAt ?? null,
    artifact: isSucceeded ? (gen.artifact ?? null) : null,
    missingFields: Array.isArray(gen.missingFields) ? gen.missingFields : [],
    assumptions: Array.isArray(gen.assumptions) ? gen.assumptions : [],
    warnings: Array.isArray(gen.warnings) ? gen.warnings : [],
    formRevision: gen.formRevision ?? prev.formRevision ?? null,
    sourceRevision: gen.sourceRevision ?? prev.sourceRevision ?? null,
    errorCode: gen.errorCode ?? null,
    retryable: Boolean(gen.retryable),
    retryOf: gen.retryOf ?? prev.retryOf ?? null,
    error: gen.errorCode ? mapAiError({ code: gen.errorCode }) : null,
    isPolling: isTerminal ? false : Boolean(prev.isPolling),
    aborted: false,
  };
}

/**
 * Merges an incoming generation projection into current state.
 * Rules:
 * - A stale (lower) version never overwrites newer state.
 * - A non-terminal status never regresses a terminal status.
 * - On equal version, terminal status wins over non-terminal.
 * - A retry generation (incoming.retryOf === current.id) replaces the failed one.
 * - Artifact is kept only when status === SUCCEEDED.
 */
export function mergeGeneration(current, incoming) {
  const base = current || createInitialCopilotState();
  if (!incoming || typeof incoming !== 'object') {
    return base;
  }

  // Fresh generation or retry of current generation
  if (
    !base.id ||
    base.status === COPILOT_STATUSES.IDLE ||
    base.status === COPILOT_STATUSES.SUBMITTING
  ) {
    return normalizeGenerationRecord(incoming, base);
  }

  if (incoming.id && incoming.id !== base.id) {
    if (incoming.retryOf && incoming.retryOf === base.id) {
      return normalizeGenerationRecord(incoming, { isPolling: base.isPolling });
    }
    return base;
  }

  const currentIsTerminal = isCopilotTerminalStatus(base.status);
  const incomingStatus = incoming.status || base.status;
  const incomingIsTerminal = isCopilotTerminalStatus(incomingStatus);

  if (currentIsTerminal && !incomingIsTerminal) {
    return base;
  }

  const currentVersion = Number(base.version ?? 0);
  const incomingVersion = Number(incoming.version ?? 0);

  if (incomingVersion < currentVersion) {
    return base;
  }

  if (incomingVersion === currentVersion) {
    if (!currentIsTerminal && incomingIsTerminal) {
      return normalizeGenerationRecord(incoming, base);
    }
    return base;
  }

  return normalizeGenerationRecord(incoming, base);
}

/**
 * Maps an HTTP/network/API error onto copilot state.
 * - HTTP abort is NOT a cancel: keeps current status (or IDLE if SUBMITTING), sets aborted=true.
 * - 410 / AI_ARTIFACT_EXPIRED transitions to EXPIRED and clears artifact.
 */
export function applyCopilotError(current, rawError) {
  const base = current || createInitialCopilotState();

  if (isHttpAbortError(rawError)) {
    return {
      ...base,
      status: base.status === COPILOT_STATUSES.SUBMITTING ? COPILOT_STATUSES.IDLE : base.status,
      isPolling: false,
      aborted: true,
    };
  }

  const mapped = mapAiError(rawError);

  if (mapped.code === AI_ERROR_CODES.AI_ARTIFACT_EXPIRED || mapped.httpStatus === 410) {
    return {
      ...base,
      status: COPILOT_STATUSES.EXPIRED,
      artifact: null,
      errorCode: AI_ERROR_CODES.AI_ARTIFACT_EXPIRED,
      retryable: false,
      error: mapped,
      isPolling: false,
      aborted: false,
    };
  }

  return {
    ...base,
    status: base.status === COPILOT_STATUSES.SUBMITTING ? COPILOT_STATUSES.IDLE : base.status,
    error: mapped,
    isPolling: false,
    aborted: false,
  };
}

/**
 * Determines whether Copilot polling should stop.
 * Stops on terminal status (SUCCEEDED, FAILED, CANCELLED, EXPIRED), hidden tab, or offline.
 */
export function shouldStopCopilotPolling(context = {}) {
  const status = context.status ?? context.generation?.status;
  if (isCopilotTerminalStatus(status)) {
    return true;
  }
  return shouldStopPolling({
    ...context,
    status,
  });
}

/**
 * Pure reducer for Copilot generation lifecycle.
 */
export function copilotReducer(state = createInitialCopilotState(), action = {}) {
  switch (action.type) {
    case COPILOT_ACTIONS.SUBMIT_START:
      return {
        ...createInitialCopilotState(),
        status: COPILOT_STATUSES.SUBMITTING,
      };

    case COPILOT_ACTIONS.SUBMIT_SUCCESS:
    case COPILOT_ACTIONS.RECEIVE_GENERATION:
      return mergeGeneration(state, action.generation);

    case COPILOT_ACTIONS.SUBMIT_ERROR:
    case COPILOT_ACTIONS.POLL_ERROR:
      return applyCopilotError(state, action.error);

    case COPILOT_ACTIONS.HTTP_ABORT:
      return {
        ...state,
        status: state.status === COPILOT_STATUSES.SUBMITTING ? COPILOT_STATUSES.IDLE : state.status,
        isPolling: false,
        aborted: true,
      };

    case COPILOT_ACTIONS.POLL_START:
      if (isCopilotTerminalStatus(state.status)) {
        return { ...state, isPolling: false };
      }
      return { ...state, isPolling: true, aborted: false };

    case COPILOT_ACTIONS.POLL_STOP:
      return { ...state, isPolling: false };

    case COPILOT_ACTIONS.RESET:
      return createInitialCopilotState();

    default:
      return state;
  }
}

/**
 * Creates a polling controller configured for Copilot (2s initial -> 10s max backoff).
 */
export function createCopilotPollingController(options = {}) {
  const controller = createPollingController({
    initialMs: POLLING_CONFIG.INITIAL_INTERVAL_MS,
    maxMs: POLLING_CONFIG.MAX_INTERVAL_MS,
    ...options,
  });

  return {
    getAttempt: controller.getAttempt,
    reset: controller.reset,
    getNextDelay: (context = {}) => {
      if (shouldStopCopilotPolling(context)) {
        return null;
      }
      return controller.getNextDelay(context);
    },
  };
}
