import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  RUN_STATUSES,
  TERMINAL_RUN_STATUSES,
  TURN_UI_STATES,
  POLLING_CONFIG,
  isTerminalStatus,
  hasCommittedAssistantMessage,
  shouldCreateAssistantBubble,
  mergeRunProjection,
  mergeRunStatus,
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

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function loadFixture(filename) {
  const filePath = join(__dirname, '__fixtures__', filename);
  const raw = readFileSync(filePath, 'utf-8');
  return JSON.parse(raw.replace(/^\uFEFF/, ''));
}

test('loads each committed contract fixture successfully', () => {
  const sendMessageFixture = loadFixture('ai-send-message.example.json');
  assert.equal(sendMessageFixture.kind, 'TEXT');
  assert.equal(typeof sendMessageFixture.body, 'string');
  assert.equal(typeof sendMessageFixture.clientMessageId, 'string');

  const statusFailedFixture = loadFixture('ai-status-failed.example.json');
  assert.equal(statusFailedFixture.status, 'FAILED');
  assert.equal(isTerminalStatus(statusFailedFixture.status), true);
  assert.equal(isTerminalStatus('RUNNING'), false);
  const aliasMerged = mergeRunStatus(statusFailedFixture, { status: 'RUNNING', version: 4 });
  assert.equal(aliasMerged.status, 'FAILED');

  const historyRedactedFixture = loadFixture('history-redacted.example.json');
  assert.equal(historyRedactedFixture.sender_role, 'AI_ASSISTANT');
  assert.equal(historyRedactedFixture.contentStatus, 'REDACTED');
  assert.equal(historyRedactedFixture.body, null);
  assert.equal(historyRedactedFixture.payload, null);
  assert.equal(typeof historyRedactedFixture.seq, 'string');

  const messageRedactedFixture = loadFixture('ai-message-redacted.example.json');
  assert.equal(messageRedactedFixture.contentStatus, 'REDACTED');
  assert.equal(typeof messageRedactedFixture.conversationId, 'string');
  assert.equal(typeof messageRedactedFixture.messageId, 'string');

  const cancelledFixture = loadFixture('terminal-cancelled.example.json');
  assert.equal(cancelledFixture.status, 'CANCELLED');
  assert.equal(cancelledFixture.errorCode, 'AI_CANCELLED');
  assert.equal(cancelledFixture.retryable, false);

  const invalidInputFixture = loadFixture('ai-input-invalid.example.json');
  assert.equal(invalidInputFixture.code, 'AI_INPUT_INVALID');
  assert.ok(Array.isArray(invalidInputFixture.details));
});

test('PROVE: a stale RUNNING after FAILED does not regress (AC-61 model)', () => {
  const failedStatus = loadFixture('ai-status-failed.example.json');
  assert.equal(failedStatus.status, 'FAILED');
  assert.equal(failedStatus.version, 3);

  // 1. Stale RUNNING with lower version (e.g. version 2 arriving late)
  const staleRunningLowerVersion = {
    ...failedStatus,
    status: RUN_STATUSES.RUNNING,
    deliveryStatus: 'PENDING',
    version: 2,
  };
  const mergedLower = mergeRunProjection(failedStatus, staleRunningLowerVersion);
  assert.equal(mergedLower.status, 'FAILED', 'Lower-version RUNNING must not regress FAILED');
  assert.equal(mergedLower.version, 3);

  // 2. Out-of-order RUNNING event with same version (e.g. version 3)
  const staleRunningSameVersion = {
    ...failedStatus,
    status: RUN_STATUSES.RUNNING,
    deliveryStatus: 'PENDING',
    version: 3,
  };
  const mergedSame = mergeRunProjection(failedStatus, staleRunningSameVersion);
  assert.equal(mergedSame.status, 'FAILED', 'Same-version RUNNING must not regress FAILED');

  // 3. Stale RUNNING with higher version (e.g. duplicate/delayed worker heartbeat version 4)
  const staleRunningHigherVersion = {
    ...failedStatus,
    status: RUN_STATUSES.RUNNING,
    deliveryStatus: 'PENDING',
    version: 4,
  };
  const mergedHigher = mergeRunProjection(failedStatus, staleRunningHigherVersion);
  assert.equal(mergedHigher.status, 'FAILED', 'Higher-version RUNNING must never regress terminal FAILED');
  assert.equal(mergedHigher.version, 3);

  // 4. Verify other terminal statuses (SUCCEEDED, CANCELLED, EXPIRED) never regress to RUNNING
  for (const terminal of [RUN_STATUSES.SUCCEEDED, RUN_STATUSES.CANCELLED, RUN_STATUSES.EXPIRED]) {
    const currentTerminal = { runId: 'run-1', status: terminal, version: 2 };
    const incomingRunning = { runId: 'run-1', status: RUN_STATUSES.RUNNING, version: 5 };
    const result = mergeRunProjection(currentTerminal, incomingRunning);
    assert.equal(result.status, terminal, `Terminal ${terminal} must never regress to RUNNING`);
  }
});

test('PROVE: stale older-run status after retry is ignored and higher-version QUEUED does not regress FAILED', () => {
  // 1. Higher-version QUEUED after FAILED does not regress
  const failedStatus = loadFixture('ai-status-failed.example.json');
  assert.equal(failedStatus.status, 'FAILED');
  assert.equal(failedStatus.version, 3);

  const higherVersionQueued = {
    ...failedStatus,
    status: RUN_STATUSES.QUEUED,
    deliveryStatus: 'PENDING',
    version: 4,
  };
  const mergedQueued = mergeRunProjection(failedStatus, higherVersionQueued);
  assert.equal(mergedQueued.status, 'FAILED', 'Higher-version QUEUED must not regress terminal FAILED');
  assert.equal(mergedQueued.version, 3);

  // Check higher-version QUEUED against all other terminal statuses
  for (const terminal of [RUN_STATUSES.SUCCEEDED, RUN_STATUSES.CANCELLED, RUN_STATUSES.EXPIRED]) {
    const currentTerminal = { runId: 'run-1', status: terminal, version: 2 };
    const incomingQueued = { runId: 'run-1', status: RUN_STATUSES.QUEUED, version: 5 };
    const result = mergeRunProjection(currentTerminal, incomingQueued);
    assert.equal(result.status, terminal, `Higher-version QUEUED must not regress terminal ${terminal}`);
  }

  // 2. Stale older-run status arriving after manual retry is ignored
  // Run A (attempt 1) failed
  const runA = {
    runId: 'run-A',
    attempt: 1,
    status: RUN_STATUSES.FAILED,
    version: 3,
    errorCode: 'AI_PROVIDER_UNAVAILABLE',
    retryable: true,
  };

  // Manual retry creates Run B (attempt 2, RUNNING)
  const runB = {
    runId: 'run-B',
    attempt: 2,
    status: RUN_STATUSES.RUNNING,
    version: 1,
    retryOfRunId: 'run-A',
  };

  // Run B replaces Run A as active projection
  const currentProjection = mergeRunProjection(runA, runB);
  assert.equal(currentProjection.runId, 'run-B');
  assert.equal(currentProjection.attempt, 2);
  assert.equal(currentProjection.status, RUN_STATUSES.RUNNING);

  // Late ai:status for Run A (attempt 1, FAILED) arrives
  const lateRunA = {
    runId: 'run-A',
    attempt: 1,
    status: RUN_STATUSES.FAILED,
    version: 4,
    errorCode: 'AI_PROVIDER_UNAVAILABLE',
  };
  const afterLateRunA = mergeRunProjection(currentProjection, lateRunA);
  assert.equal(afterLateRunA.runId, 'run-B', 'Projection must remain Run B');
  assert.equal(afterLateRunA.attempt, 2, 'Attempt must remain 2');
  assert.equal(afterLateRunA.status, RUN_STATUSES.RUNNING, 'Status must not regress to old Run A FAILED');

  // Late ai:status for Run A (attempt 1, RUNNING) also ignored
  const lateRunARunning = {
    runId: 'run-A',
    attempt: 1,
    status: RUN_STATUSES.RUNNING,
    version: 2,
  };
  const afterLateRunning = mergeRunProjection(currentProjection, lateRunARunning);
  assert.equal(afterLateRunning.runId, 'run-B');
  assert.equal(afterLateRunning.status, RUN_STATUSES.RUNNING);
});

test('PROVE: REDACTED is not overwritten by a later AVAILABLE', () => {
  const store = createRedactionStore({ generation: 1 });
  const redactedFixture = loadFixture('history-redacted.example.json');
  const messageId = redactedFixture.id;

  // Record redaction from fixture
  const recordResult = applyMessageUpdate(store, redactedFixture, 1);
  assert.equal(recordResult.ignored, false);
  assert.equal(recordResult.message.contentStatus, 'REDACTED');
  assert.equal(recordResult.message.body, null);
  assert.equal(isMessageRedacted(store, messageId), true);

  // Directly test recordRedaction helper
  recordRedaction(store, 'explicit-redacted-msg');
  assert.equal(isMessageRedacted(store, 'explicit-redacted-msg'), true);

  // A later update arrives marked AVAILABLE with cached/stale body content
  const staleAvailableMessage = {
    id: messageId,
    conversation_id: redactedFixture.conversation_id,
    seq: '12',
    sender_role: 'AI_ASSISTANT',
    kind: 'TEXT',
    body: 'Confidential information that was supposed to be redacted',
    payload: { citations: ['source-1'] },
    contentStatus: 'AVAILABLE',
  };

  const updateResult = applyMessageUpdate(store, staleAvailableMessage, 1);
  assert.equal(updateResult.ignored, false);
  assert.equal(updateResult.redactedWins, true);
  assert.equal(updateResult.message.contentStatus, 'REDACTED', 'REDACTED must win over AVAILABLE');
  assert.equal(updateResult.message.body, null, 'Body must remain null when redacted');
  assert.equal(updateResult.message.payload, null, 'Payload must remain null when redacted');
});

test('PROVE: responses from before a reconnect are ignored', () => {
  const store = createRedactionStore({ generation: 1 });

  // Request A started at generation 1
  const requestAGeneration = store.generation;
  assert.equal(requestAGeneration, 1);

  // Reconnect happens: generation is bumped
  const newGeneration = bumpReconnectGeneration(store);
  assert.equal(newGeneration, 2);
  assert.equal(store.generation, 2);

  // Response for Request A returns after reconnect
  const messageResponseFromOldReq = {
    id: 'msg-pre-reconnect',
    body: 'Answer from old session',
    contentStatus: 'AVAILABLE',
  };

  const resultOld = applyMessageUpdate(store, messageResponseFromOldReq, requestAGeneration);
  assert.equal(resultOld.ignored, true, 'Response from before reconnect must be ignored');
  assert.equal(resultOld.reason, 'STALE_RECONNECT_GENERATION');
  assert.equal(resultOld.message, null);

  // Response for Request B sent at current generation (2) is accepted
  const messageResponseFromNewReq = {
    id: 'msg-post-reconnect',
    body: 'Answer from current session',
    contentStatus: 'AVAILABLE',
  };
  const resultNew = applyMessageUpdate(store, messageResponseFromNewReq, 2);
  assert.equal(resultNew.ignored, false);
  assert.equal(resultNew.message.body, 'Answer from current session');
  assert.equal(resultNew.message.contentStatus, 'AVAILABLE');
});

test('PROVE: a SUCCEEDED status alone creates no assistant message', () => {
  const succeededWithoutMessage = {
    status: RUN_STATUSES.SUCCEEDED,
    version: 4,
    deliveryStatus: 'COMMITTED',
    message: null,
  };

  assert.equal(
    hasCommittedAssistantMessage(succeededWithoutMessage),
    false,
    'hasCommittedAssistantMessage must be false when message is null'
  );
  assert.equal(
    shouldCreateAssistantBubble(succeededWithoutMessage),
    false,
    'shouldCreateAssistantBubble must be false for SUCCEEDED without message'
  );

  // deriveTurnUiState must NOT return answered when message is missing; it stays running
  const turnUiState = deriveTurnUiState(succeededWithoutMessage);
  assert.notEqual(turnUiState, TURN_UI_STATES.ANSWERED);
  assert.equal(turnUiState, TURN_UI_STATES.RUNNING);

  // With empty shell message (body=null, payload=null)
  const succeededWithEmptyMessage = {
    status: RUN_STATUSES.SUCCEEDED,
    message: { body: null, payload: null },
  };
  assert.equal(hasCommittedAssistantMessage(succeededWithEmptyMessage), false);
  assert.equal(shouldCreateAssistantBubble(succeededWithEmptyMessage), false);
  assert.equal(deriveTurnUiState(succeededWithEmptyMessage), TURN_UI_STATES.RUNNING);

  // Only when valid assistant message is provided does it become answered
  const succeededWithCommittedMessage = {
    status: RUN_STATUSES.SUCCEEDED,
    message: {
      id: 'msg-1',
      body: 'Vé đã được đặt thành công.',
      payload: { outcome: 'ANSWERED' },
    },
  };
  assert.equal(hasCommittedAssistantMessage(succeededWithCommittedMessage), true);
  assert.equal(shouldCreateAssistantBubble(succeededWithCommittedMessage), true);
  assert.equal(deriveTurnUiState(succeededWithCommittedMessage), TURN_UI_STATES.ANSWERED);
});

test('PROVE: turn with SUCCEEDED status and history-redacted.example.json message creates bubble and is answered', () => {
  const historyRedactedFixture = loadFixture('history-redacted.example.json');
  const turn = {
    status: RUN_STATUSES.SUCCEEDED,
    runId: '7c2c59d7-77b6-47f8-b537-8930bbd4ba27',
    turnId: '0d7fb654-a630-41b9-a2b9-6744b07d8df5',
    message: historyRedactedFixture,
  };

  assert.equal(
    hasCommittedAssistantMessage(turn.message),
    true,
    'hasCommittedAssistantMessage must be true for REDACTED message'
  );
  assert.equal(
    shouldCreateAssistantBubble(turn),
    true,
    'shouldCreateAssistantBubble must be true for turn with REDACTED message'
  );
  assert.notEqual(
    deriveTurnUiState(turn),
    TURN_UI_STATES.RUNNING,
    'deriveTurnUiState must not be running for SUCCEEDED + REDACTED message'
  );
  assert.equal(
    deriveTurnUiState(turn),
    TURN_UI_STATES.ANSWERED,
    'deriveTurnUiState must be answered for SUCCEEDED + REDACTED message'
  );
});

test('deriveTurnUiState maps all 10 §8.1 states accurately', () => {
  // 1. not-sent
  assert.equal(deriveTurnUiState({}), TURN_UI_STATES.NOT_SENT);
  assert.equal(deriveTurnUiState({ sendState: 'not-sent' }), TURN_UI_STATES.NOT_SENT);
  assert.equal(deriveTurnUiState({ status: 'NOT_SENT' }), TURN_UI_STATES.NOT_SENT);

  // 2. sending
  assert.equal(deriveTurnUiState({ isSending: true }), TURN_UI_STATES.SENDING);
  assert.equal(deriveTurnUiState({ sendState: 'sending' }), TURN_UI_STATES.SENDING);
  assert.equal(deriveTurnUiState({ status: 'SENDING' }), TURN_UI_STATES.SENDING);

  // 3. queued
  assert.equal(deriveTurnUiState({ status: 'QUEUED' }), TURN_UI_STATES.QUEUED);

  // 4. running
  assert.equal(deriveTurnUiState({ status: 'RUNNING' }), TURN_UI_STATES.RUNNING);

  // 5. answered
  assert.equal(
    deriveTurnUiState({
      status: 'SUCCEEDED',
      message: { id: 'msg-answered', body: 'Answer text', payload: { outcome: 'ANSWERED' } },
    }),
    TURN_UI_STATES.ANSWERED
  );

  // 6. error-retryable (from status-failed fixture)
  const failedFixture = loadFixture('ai-status-failed.example.json');
  assert.equal(deriveTurnUiState(failedFixture), TURN_UI_STATES.ERROR_RETRYABLE);
  assert.equal(
    deriveTurnUiState({ errorCode: 'AI_PROVIDER_UNAVAILABLE', retryable: true }),
    TURN_UI_STATES.ERROR_RETRYABLE
  );
  assert.equal(
    deriveTurnUiState({ status: 'EXPIRED', errorCode: 'AI_TIMEOUT', retryable: true }),
    TURN_UI_STATES.ERROR_RETRYABLE
  );

  // 7. quota
  assert.equal(
    deriveTurnUiState({ errorCode: 'AI_QUOTA_EXCEEDED' }),
    TURN_UI_STATES.QUOTA
  );
  assert.equal(
    deriveTurnUiState({ errorCode: 'AI_CONCURRENCY_LIMIT' }),
    TURN_UI_STATES.QUOTA
  );
  assert.equal(
    deriveTurnUiState({ httpStatus: 429 }),
    TURN_UI_STATES.QUOTA
  );

  // 8. cancelled (from terminal-cancelled fixture)
  const cancelledFixture = loadFixture('terminal-cancelled.example.json');
  assert.equal(deriveTurnUiState(cancelledFixture), TURN_UI_STATES.CANCELLED);
  assert.equal(
    deriveTurnUiState({ errorCode: 'AI_CANCELLED' }),
    TURN_UI_STATES.CANCELLED
  );

  // 9. insufficient-evidence (outcome)
  assert.equal(
    deriveTurnUiState({
      status: 'SUCCEEDED',
      outcome: 'INSUFFICIENT_EVIDENCE',
      message: { body: 'Không đủ thông tin', payload: { outcome: 'INSUFFICIENT_EVIDENCE' } },
    }),
    TURN_UI_STATES.INSUFFICIENT_EVIDENCE
  );

  // 10. context-revoked
  assert.equal(
    deriveTurnUiState({ errorCode: 'AI_CONTEXT_REVOKED' }),
    TURN_UI_STATES.CONTEXT_REVOKED
  );
});

test('polling backoff helper: 2s initial, max 10s, stops on terminal/hidden/offline', () => {
  assert.equal(computePollingDelay(0), 2000, 'Initial delay must be 2000ms (2s)');
  assert.equal(computePollingDelay(1), 3000);
  assert.equal(computePollingDelay(2), 4500);
  assert.equal(computePollingDelay(3), 6750);
  assert.equal(computePollingDelay(4), 10000, 'Delay must cap at 10000ms (10s)');
  assert.equal(computePollingDelay(10), 10000, 'Delay must stay capped at 10000ms');

  // Stop conditions
  // Terminal status
  assert.equal(shouldStopPolling({ status: 'SUCCEEDED' }), true);
  assert.equal(shouldStopPolling({ status: 'FAILED' }), true);
  assert.equal(shouldStopPolling({ status: 'CANCELLED' }), true);
  assert.equal(shouldStopPolling({ status: 'EXPIRED' }), true);
  assert.equal(shouldStopPolling({ status: 'RUNNING' }), false);
  assert.equal(shouldStopPolling({ status: 'QUEUED' }), false);

  // Hidden document
  assert.equal(shouldStopPolling({ status: 'RUNNING', isHidden: true }), true);
  assert.equal(shouldStopPolling({ status: 'RUNNING', visibilityState: 'hidden' }), true);
  assert.equal(shouldStopPolling({ status: 'RUNNING', documentHidden: true }), true);
  assert.equal(shouldStopPolling({ status: 'RUNNING', visibilityState: 'visible' }), false);

  // Offline network
  assert.equal(shouldStopPolling({ status: 'RUNNING', isOffline: true }), true);
  assert.equal(shouldStopPolling({ status: 'RUNNING', isOnline: false }), true);
  assert.equal(shouldStopPolling({ status: 'RUNNING', isOnline: true }), false);

  // Controller integration
  const controller = createPollingController();
  assert.equal(controller.getNextDelay({ status: 'RUNNING' }), 2000);
  assert.equal(controller.getNextDelay({ status: 'RUNNING' }), 3000);
  assert.equal(controller.getNextDelay({ status: 'RUNNING', isHidden: true }), null);
  assert.equal(controller.getNextDelay({ status: 'FAILED' }), null);
});

test('seq is strictly preserved as a decimal string and never converted to Number', () => {
  assert.equal(normalizeSeq('12'), '12');
  assert.equal(typeof normalizeSeq('12'), 'string');
  assert.equal(normalizeSeq(12), '12');
  assert.equal(typeof normalizeSeq(12), 'string');

  // Large 64-bit integer that would lose precision if cast to IEEE-754 Number
  const largeSeq = '900719925474099201';
  const normalized = normalizeSeq(largeSeq);
  assert.equal(normalized, largeSeq);
  assert.equal(typeof normalized, 'string');
  assert.notEqual(normalized, String(Number(largeSeq)), 'Must not lose precision from Number conversion');

  const controller = createPollingController();
  const params = controller.formatSyncParams({ sinceSeq: largeSeq, limit: 20 });
  assert.equal(params.sinceSeq, largeSeq);
  assert.equal(typeof params.sinceSeq, 'string');
});

test('no module imports axios, socket.io-client or network APIs', () => {
  const code = readFileSync(join(__dirname, 'aiRunState.js'), 'utf-8');
  assert.ok(!code.includes('axios'), 'Must not import axios');
  assert.ok(!code.includes('socket.io-client'), 'Must not import socket.io-client');
  assert.ok(!code.includes('fetch('), 'Must not use fetch');
  assert.ok(!code.includes('XMLHttpRequest'), 'Must not use XMLHttpRequest');
});

test('fixture README explicitly states contract fixtures, not live integration', () => {
  const readmeContent = readFileSync(join(__dirname, '__fixtures__', 'README.md'), 'utf-8');
  assert.ok(
    readmeContent.toLowerCase().includes('contract fixtures, not live integration'),
    'README must contain contract fixtures, not live integration'
  );
  assert.ok(
    readmeContent.includes('f72db21f80c02f8f4ed54ac6308a4dd6a5e49071'),
    'README should note source commit'
  );
});
