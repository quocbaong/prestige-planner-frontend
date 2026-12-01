import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  COPILOT_STATUSES,
  COPILOT_ACTIONS,
  POLLING_CONFIG,
  createInitialCopilotState,
  isCopilotTerminalStatus,
  getCopilotArtifact,
  mergeGeneration,
  applyCopilotError,
  shouldStopCopilotPolling,
  createCopilotPollingController,
  copilotReducer,
} from './copilotState.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function loadFixture(filename) {
  const filePath = join(__dirname, '__fixtures__', filename);
  const raw = readFileSync(filePath, 'utf-8');
  return JSON.parse(raw.replace(/^\uFEFF/, ''));
}

test('QUEUED -> RUNNING -> SUCCEEDED drives every succeeded artifact fixture and exposes artifact only on SUCCEEDED', () => {
  const queued = loadFixture('copilot-queued.example.json');
  const succeededFixtures = [
    'copilot-event-draft.example.json',
    'copilot-description.example.json',
    'copilot-schedule.example.json',
    'copilot-timeline.example.json',
    'copilot-checklist.example.json',
    'copilot-banner.example.json',
    'copilot-marketing-email.example.json',
    'copilot-marketing-social.example.json',
    'copilot-announcement.example.json',
  ];

  for (const filename of succeededFixtures) {
    const succeeded = loadFixture(filename);
    const queuedForType = {
      ...queued,
      id: succeeded.id,
      type: succeeded.type,
      version: 1,
    };

    let state = createInitialCopilotState();
    state = copilotReducer(state, { type: COPILOT_ACTIONS.SUBMIT_START });
    assert.equal(getCopilotArtifact(state), null);

    state = copilotReducer(state, {
      type: COPILOT_ACTIONS.SUBMIT_SUCCESS,
      generation: queuedForType,
    });
    assert.equal(state.status, COPILOT_STATUSES.QUEUED);
    assert.equal(getCopilotArtifact(state), null);

    state = copilotReducer(state, {
      type: COPILOT_ACTIONS.RECEIVE_GENERATION,
      generation: {
        ...queuedForType,
        status: COPILOT_STATUSES.RUNNING,
        version: 2,
        // Even if an unexpected artifact is present before SUCCEEDED, it must be hidden
        artifact: succeeded.artifact,
      },
    });
    assert.equal(state.status, COPILOT_STATUSES.RUNNING);
    assert.equal(state.artifact, null);
    assert.equal(getCopilotArtifact(state), null);

    state = copilotReducer(state, {
      type: COPILOT_ACTIONS.RECEIVE_GENERATION,
      generation: succeeded,
    });
    assert.equal(state.status, COPILOT_STATUSES.SUCCEEDED);
    assert.equal(isCopilotTerminalStatus(state.status), true);
    assert.deepEqual(getCopilotArtifact(state), succeeded.artifact);
  }
});

test('FAILED fixture exposes errorCode and retryable and supports retry-accepted transition', () => {
  const failed = loadFixture('copilot-failed.example.json');
  const retryAccepted = loadFixture('copilot-retry-accepted.example.json');

  let state = createInitialCopilotState();
  state = copilotReducer(state, {
    type: COPILOT_ACTIONS.RECEIVE_GENERATION,
    generation: failed,
  });

  assert.equal(state.status, COPILOT_STATUSES.FAILED);
  assert.equal(state.errorCode, 'AI_OUTPUT_INVALID');
  assert.equal(state.retryable, true);
  assert.equal(getCopilotArtifact(state), null);
  assert.equal(isCopilotTerminalStatus(state.status), true);

  // Retry creates a new generation ID with retryOf pointing to the failed ID
  state = copilotReducer(state, {
    type: COPILOT_ACTIONS.RECEIVE_GENERATION,
    generation: retryAccepted,
  });
  assert.equal(state.id, retryAccepted.id);
  assert.equal(state.retryOf, failed.id);
  assert.equal(state.status, COPILOT_STATUSES.QUEUED);
  assert.equal(state.version, 1);
  assert.equal(state.errorCode, null);
});

test('CANCELLED fixture transitions to CANCELLED with AI_CANCELLED and retryable=false', () => {
  const cancelled = loadFixture('copilot-cancelled.example.json');
  const state = copilotReducer(createInitialCopilotState(), {
    type: COPILOT_ACTIONS.RECEIVE_GENERATION,
    generation: cancelled,
  });

  assert.equal(state.status, COPILOT_STATUSES.CANCELLED);
  assert.equal(state.errorCode, 'AI_CANCELLED');
  assert.equal(state.retryable, false);
  assert.equal(getCopilotArtifact(state), null);
});

test('410 AI_ARTIFACT_EXPIRED maps to EXPIRED and clears artifact', () => {
  const draft = loadFixture('copilot-event-draft.example.json');
  const expiredFixture = loadFixture('copilot-artifact-expired.example.json');

  let state = copilotReducer(createInitialCopilotState(), {
    type: COPILOT_ACTIONS.RECEIVE_GENERATION,
    generation: draft,
  });
  assert.ok(getCopilotArtifact(state));

  state = copilotReducer(state, {
    type: COPILOT_ACTIONS.POLL_ERROR,
    error: {
      response: {
        status: 410,
        data: expiredFixture,
      },
    },
  });

  assert.equal(state.status, COPILOT_STATUSES.EXPIRED);
  assert.equal(state.errorCode, 'AI_ARTIFACT_EXPIRED');
  assert.equal(state.retryable, false);
  assert.equal(state.artifact, null);
  assert.equal(getCopilotArtifact(state), null);
  assert.equal(state.isPolling, false);
  assert.equal(isCopilotTerminalStatus(state.status), true);
});

test('stale (lower) version never overwrites newer state and non-terminal never overwrites terminal', () => {
  const draft = loadFixture('copilot-event-draft.example.json'); // version 3, SUCCEEDED
  let state = mergeGeneration(createInitialCopilotState(), {
    ...draft,
    status: COPILOT_STATUSES.RUNNING,
    version: 2,
    artifact: null,
  });
  assert.equal(state.status, COPILOT_STATUSES.RUNNING);
  assert.equal(state.version, 2);

  // Stale version 1 QUEUED arrives late -> ignored
  state = mergeGeneration(state, {
    ...draft,
    status: COPILOT_STATUSES.QUEUED,
    version: 1,
    artifact: null,
  });
  assert.equal(state.status, COPILOT_STATUSES.RUNNING);
  assert.equal(state.version, 2);

  // Version 3 SUCCEEDED arrives
  state = mergeGeneration(state, draft);
  assert.equal(state.status, COPILOT_STATUSES.SUCCEEDED);
  assert.equal(state.version, 3);
  assert.deepEqual(getCopilotArtifact(state), draft.artifact);

  // Even higher version non-terminal cannot regress terminal SUCCEEDED
  state = mergeGeneration(state, {
    ...draft,
    status: COPILOT_STATUSES.RUNNING,
    version: 4,
    artifact: null,
  });
  assert.equal(state.status, COPILOT_STATUSES.SUCCEEDED);
  assert.equal(state.version, 3);
});

test('HTTP abort is NOT a cancel', () => {
  const queued = loadFixture('copilot-queued.example.json');
  let state = copilotReducer(createInitialCopilotState(), {
    type: COPILOT_ACTIONS.SUBMIT_SUCCESS,
    generation: queued,
  });
  state = copilotReducer(state, { type: COPILOT_ACTIONS.POLL_START });
  assert.equal(state.isPolling, true);

  // AbortError / ERR_CANCELED during polling
  state = applyCopilotError(state, {
    name: 'AbortError',
    code: 'ERR_CANCELED',
    isAbort: true,
  });

  assert.equal(state.status, COPILOT_STATUSES.QUEUED);
  assert.notEqual(state.status, COPILOT_STATUSES.CANCELLED);
  assert.equal(state.errorCode, null);
  assert.equal(state.aborted, true);
  assert.equal(state.isPolling, false);

  // HTTP_ABORT while SUBMITTING reverts to IDLE, not CANCELLED
  let submitting = copilotReducer(createInitialCopilotState(), {
    type: COPILOT_ACTIONS.SUBMIT_START,
  });
  submitting = copilotReducer(submitting, { type: COPILOT_ACTIONS.HTTP_ABORT });
  assert.equal(submitting.status, COPILOT_STATUSES.IDLE);
  assert.equal(submitting.aborted, true);
});

test('polling uses 2s -> max 10s backoff and stops on terminal, hidden tab, or offline', () => {
  assert.equal(POLLING_CONFIG.INITIAL_INTERVAL_MS, 2000);
  assert.equal(POLLING_CONFIG.MAX_INTERVAL_MS, 10000);

  const controller = createCopilotPollingController();
  const delays = [];
  for (let i = 0; i < 6; i += 1) {
    delays.push(controller.getNextDelay({ status: COPILOT_STATUSES.QUEUED }));
  }
  assert.equal(delays[0], 2000);
  assert.ok(delays[1] > delays[0]);
  assert.equal(delays[delays.length - 1], 10000);

  // Stops on terminal statuses
  for (const status of [
    COPILOT_STATUSES.SUCCEEDED,
    COPILOT_STATUSES.FAILED,
    COPILOT_STATUSES.CANCELLED,
    COPILOT_STATUSES.EXPIRED,
  ]) {
    assert.equal(shouldStopCopilotPolling({ status }), true);
    assert.equal(controller.getNextDelay({ status }), null);
  }

  // Stops on hidden tab
  assert.equal(
    shouldStopCopilotPolling({ status: COPILOT_STATUSES.RUNNING, visibilityState: 'hidden' }),
    true
  );
  assert.equal(
    controller.getNextDelay({ status: COPILOT_STATUSES.RUNNING, isHidden: true }),
    null
  );

  // Stops on offline
  assert.equal(
    shouldStopCopilotPolling({ status: COPILOT_STATUSES.RUNNING, isOnline: false }),
    true
  );
  assert.equal(
    controller.getNextDelay({ status: COPILOT_STATUSES.RUNNING, isOffline: true }),
    null
  );
});
