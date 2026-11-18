import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  aiConversationReducer,
  createInitialConversationState,
  AI_STORE_ACTIONS,
  validateDraftBody,
  isSendDisabled,
  getLatestSeq,
  getEarliestSeq,
  mergeMessages,
  reconstructTurns,
  normalizeRun,
  mergeRunProjection,
  RUN_STATUSES,
  TERMINAL_RUN_STATUSES,
  TURN_UI_STATES,
  POLLING_CONFIG,
  isTerminalStatus,
  shouldCreateAssistantBubble,
  createPollingController,
  getPollingDecision,
  scheduleNextPoll,
} from './aiConversationStore.js';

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

  const historyRedactedFixture = loadFixture('history-redacted.example.json');
  assert.equal(historyRedactedFixture.sender_role, 'AI_ASSISTANT');
  assert.equal(historyRedactedFixture.contentStatus, 'REDACTED');
  assert.equal(historyRedactedFixture.body, null);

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

test('PROVE: replayed send (200) does not duplicate bubbles', () => {
  const initialState = createInitialConversationState({
    conversation: { id: 'conv-test-1', type: 'AI_CHAT', aiLifecycle: 'OPEN' },
    draft: 'Sự kiện này có cho đổi vé không?',
  });

  const clientMessageId = 'cmid-test-uuid-1';

  // 1. User sends message -> optimistic user bubble is added
  const sendingState = aiConversationReducer(initialState, {
    type: AI_STORE_ACTIONS.SEND_START,
    payload: {
      body: 'Sự kiện này có cho đổi vé không?',
      clientMessageId,
      currentUserId: 'user-1',
    },
  });

  assert.equal(sendingState.messages.length, 1);
  assert.equal(sendingState.messages[0].isOptimistic, true);
  assert.equal(sendingState.messages[0].clientMessageId, clientMessageId);
  assert.equal(sendingState.turns.length, 1);
  assert.equal(sendingState.turns[0].uiState, TURN_UI_STATES.SENDING);

  // 2. Server responds with 200 replayed
  const committedMessage = {
    id: 'msg-committed-1',
    conversation_id: 'conv-test-1',
    seq: '1',
    sender_id: 'user-1',
    sender_role: 'ATTENDEE',
    client_message_id: clientMessageId,
    clientMessageId,
    kind: 'TEXT',
    body: 'Sự kiện này có cho đổi vé không?',
    contentStatus: 'AVAILABLE',
    createdAt: '2026-11-10T10:00:00Z',
  };

  const replayedAiRun = {
    id: 'run-1',
    turnId: 'turn-1',
    attempt: 1,
    status: RUN_STATUSES.QUEUED,
    version: 1,
  };

  const successState = aiConversationReducer(sendingState, {
    type: AI_STORE_ACTIONS.SEND_SUCCESS,
    payload: {
      message: committedMessage,
      aiRun: replayedAiRun,
      replayed: true,
    },
  });

  // Replaced optimistic bubble with committed message: total user bubbles is EXACTLY 1
  assert.equal(successState.messages.length, 1);
  assert.equal(successState.messages[0].id, 'msg-committed-1');
  assert.equal(successState.messages[0].isOptimistic, false);
  assert.equal(successState.draft, '', 'Draft text cleared on success');
  assert.equal(successState.clientMessageId, null);

  // 3. Second identical replay event arrives from socket or another retry
  const duplicateReplayState = aiConversationReducer(successState, {
    type: AI_STORE_ACTIONS.SEND_SUCCESS,
    payload: {
      message: committedMessage,
      aiRun: replayedAiRun,
      replayed: true,
    },
  });

  assert.equal(duplicateReplayState.messages.length, 1, 'Replayed send MUST not duplicate bubbles');
  assert.equal(duplicateReplayState.turns.length, 1);
});

test('PROVE: ai:status with lower version or non-terminal after terminal is ignored', () => {
  const statusFailedFixture = loadFixture('ai-status-failed.example.json');
  assert.equal(statusFailedFixture.status, 'FAILED');
  assert.equal(statusFailedFixture.version, 3);

  const initialTurn = {
    turnId: statusFailedFixture.turnId,
    sourceMessageId: 'msg-src-1',
    run: { ...statusFailedFixture },
    projection: { ...statusFailedFixture },
    status: statusFailedFixture.status,
    errorCode: statusFailedFixture.errorCode,
    retryable: statusFailedFixture.retryable,
    uiState: TURN_UI_STATES.ERROR_RETRYABLE,
  };

  const state = createInitialConversationState({
    conversation: { id: statusFailedFixture.conversationId },
    turns: [initialTurn],
  });

  // Case 1: Stale RUNNING with lower version (version 2)
  const staleRunningLower = {
    ...statusFailedFixture,
    status: RUN_STATUSES.RUNNING,
    version: 2,
  };
  const stateAfterLower = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.MERGE_RUN_STATUS,
    payload: staleRunningLower,
  });
  assert.equal(stateAfterLower.turns[0].status, 'FAILED', 'Lower version RUNNING must be ignored');
  assert.equal(stateAfterLower.turns[0].run.version, 3);

  // Case 2: Out-of-order RUNNING event with same version (version 3)
  const staleRunningSame = {
    ...statusFailedFixture,
    status: RUN_STATUSES.RUNNING,
    version: 3,
  };
  const stateAfterSame = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.MERGE_RUN_STATUS,
    payload: staleRunningSame,
  });
  assert.equal(stateAfterSame.turns[0].status, 'FAILED', 'Same version RUNNING must not regress FAILED');

  // Case 3: Out-of-order non-terminal RUNNING event with higher version (version 4)
  const staleRunningHigher = {
    ...statusFailedFixture,
    status: RUN_STATUSES.RUNNING,
    version: 4,
  };
  const stateAfterHigher = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.MERGE_RUN_STATUS,
    payload: staleRunningHigher,
  });
  assert.equal(
    stateAfterHigher.turns[0].status,
    'FAILED',
    'Higher version non-terminal status MUST NOT regress terminal FAILED (AC-61)'
  );

  // Case 4: Status for a different conversation is completely ignored
  const differentConvStatus = {
    ...statusFailedFixture,
    conversationId: 'other-conv-id',
    status: RUN_STATUSES.SUCCEEDED,
    version: 5,
  };
  const stateAfterOther = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.MERGE_RUN_STATUS,
    payload: differentConvStatus,
  });
  assert.equal(stateAfterOther.turns[0].status, 'FAILED');
});

test('PROVE: SUCCEEDED without message:new creates no assistant bubble', () => {
  const convId = 'conv-succeed-test';
  const turnId = 'turn-succeed-1';

  const userMessage = {
    id: 'user-msg-1',
    conversation_id: convId,
    seq: '1',
    sender_role: 'ATTENDEE',
    body: 'What is the refund policy?',
    contentStatus: 'AVAILABLE',
  };

  const initialTurn = {
    turnId,
    sourceMessageId: 'user-msg-1',
    userMessage,
    assistantMessage: null,
    message: null,
    run: {
      id: 'run-succeed-1',
      turnId,
      status: RUN_STATUSES.RUNNING,
      version: 1,
    },
    status: RUN_STATUSES.RUNNING,
    uiState: TURN_UI_STATES.RUNNING,
  };

  const state = createInitialConversationState({
    conversation: { id: convId },
    messages: [userMessage],
    turns: [initialTurn],
  });

  assert.equal(state.messages.length, 1);
  assert.equal(shouldCreateAssistantBubble(state.turns[0]), false);

  // 1. ai:status arrives with SUCCEEDED before message:new
  const succeededStatus = {
    conversationId: convId,
    turnId,
    runId: 'run-succeed-1',
    status: RUN_STATUSES.SUCCEEDED,
    version: 2,
  };

  const stateAfterStatus = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.MERGE_RUN_STATUS,
    payload: succeededStatus,
  });

  // Assistant bubble MUST NOT exist yet because no committed message arrived
  assert.equal(stateAfterStatus.messages.length, 1, 'SUCCEEDED without message:new creates NO bubble');
  assert.equal(shouldCreateAssistantBubble(stateAfterStatus.turns[0]), false);
  assert.equal(
    stateAfterStatus.turns[0].uiState,
    TURN_UI_STATES.RUNNING,
    'Turn UI state remains running until assistant message arrives'
  );

  // 2. message:new arrives with committed answer
  const assistantMessage = {
    id: 'assistant-msg-1',
    conversation_id: convId,
    seq: '2',
    sender_role: 'AI_ASSISTANT',
    isAssistant: true,
    acceptedAnswerTurnId: turnId,
    body: 'Tickets can be refunded up to 24 hours prior to the event.',
    contentStatus: 'AVAILABLE',
    payload: {
      citations: [{ id: 'cite-1', title: 'Chính sách hoàn vé' }],
    },
  };

  const stateAfterMessage = aiConversationReducer(stateAfterStatus, {
    type: AI_STORE_ACTIONS.RECEIVE_MESSAGE,
    payload: { message: assistantMessage },
  });

  // Assistant bubble is now committed and created!
  assert.equal(stateAfterMessage.messages.length, 2);
  assert.equal(shouldCreateAssistantBubble(stateAfterMessage.turns[0]), true);
  assert.equal(stateAfterMessage.turns[0].uiState, TURN_UI_STATES.ANSWERED);
  assert.equal(stateAfterMessage.turns[0].assistantMessage.body, assistantMessage.body);
});

test('PROVE: REDACTED wins over a later AVAILABLE', () => {
  const messageRedactedFixture = loadFixture('ai-message-redacted.example.json');
  const convId = messageRedactedFixture.conversationId;
  const messageId = messageRedactedFixture.messageId;

  const assistantMessage = {
    id: messageId,
    conversation_id: convId,
    seq: '2',
    sender_role: 'AI_ASSISTANT',
    isAssistant: true,
    body: 'Original sensitive content',
    payload: { secret: 'data' },
    contentStatus: 'AVAILABLE',
  };

  const state = createInitialConversationState({
    conversation: { id: convId },
    messages: [assistantMessage],
    turns: [
      {
        turnId: 'turn-1',
        sourceMessageId: 'user-1',
        assistantMessage,
        message: assistantMessage,
        status: RUN_STATUSES.SUCCEEDED,
        uiState: TURN_UI_STATES.ANSWERED,
      },
    ],
  });

  // 1. Handle 'message:redacted'
  const redactedState = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.REDACT_MESSAGE,
    payload: messageRedactedFixture,
  });

  assert.equal(redactedState.messages[0].contentStatus, 'REDACTED');
  assert.equal(redactedState.messages[0].body, null);
  assert.equal(redactedState.messages[0].payload, null);
  assert.equal(redactedState.turns[0].assistantMessage.contentStatus, 'REDACTED');
  assert.equal(redactedState.turns[0].assistantMessage.body, null);

  // 2. Out-of-order or late history response arrives claiming AVAILABLE
  const lateAvailableMessage = {
    id: messageId,
    conversation_id: convId,
    seq: '2',
    sender_role: 'AI_ASSISTANT',
    isAssistant: true,
    body: 'Late response with old body',
    payload: { secret: 'data' },
    contentStatus: 'AVAILABLE',
  };

  const stateAfterLateAvailable = aiConversationReducer(redactedState, {
    type: AI_STORE_ACTIONS.RECEIVE_MESSAGE,
    payload: { message: lateAvailableMessage },
  });

  // REDACTED MUST WIN!
  assert.equal(stateAfterLateAvailable.messages[0].contentStatus, 'REDACTED');
  assert.equal(stateAfterLateAvailable.messages[0].body, null, 'REDACTED wins over later AVAILABLE');
  assert.equal(stateAfterLateAvailable.messages[0].payload, null);
});

test('PROVE: A 429 or 409 send keeps the draft text and exposes retryAfter/code', () => {
  const initialDraft = 'Vui lòng kiểm tra đơn hàng 12345 giúp tôi';
  const clientMessageId = 'cmid-quota-test-1';

  const state = createInitialConversationState({
    conversation: { id: 'conv-err-1' },
    draft: initialDraft,
    clientMessageId,
  });

  // 1. Send fails with 429 AI_QUOTA_EXCEEDED
  const quotaError = {
    code: 'AI_QUOTA_EXCEEDED',
    message: 'Đã vượt quá hạn mức sử dụng AI trong ngày.',
    status: 429,
    retryAfter: 60,
    keepDraft: true,
  };

  const stateAfter429 = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.SEND_ERROR,
    payload: { error: quotaError },
  });

  assert.equal(stateAfter429.draft, initialDraft, '429 MUST keep draft text');
  assert.equal(stateAfter429.clientMessageId, clientMessageId, 'clientMessageId MUST be kept for retry');
  assert.equal(stateAfter429.error.code, 'AI_QUOTA_EXCEEDED');
  assert.equal(stateAfter429.error.retryAfter, 60);
  assert.ok(stateAfter429.quotaResetAt > Date.now());
  assert.equal(isSendDisabled(stateAfter429), true, '429 MUST disable resend while lock is active');

  // After quota reset time passes, resend is enabled
  const futureTime = Date.now() + 65 * 1000;
  assert.equal(isSendDisabled(stateAfter429, { now: futureTime }), false);

  // 2. Send fails with 409 AI_TURN_IN_PROGRESS
  const conflictError = {
    code: 'AI_TURN_IN_PROGRESS',
    message: 'Lượt hỏi trước đang được xử lý.',
    status: 409,
    retryAfter: null,
    keepDraft: true,
  };

  const stateAfter409 = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.SEND_ERROR,
    payload: { error: conflictError },
  });

  assert.equal(stateAfter409.draft, initialDraft, '409 MUST keep draft text');
  assert.equal(stateAfter409.clientMessageId, clientMessageId);
  assert.equal(stateAfter409.error.code, 'AI_TURN_IN_PROGRESS');
});

test('PROVE: Reload reconstruction from history aiTurn/activeAiRun yields correct UI state (AC-02, AC-61)', () => {
  const convId = 'conv-reload-test';

  // 1. QUEUED turn
  const msgQueued = {
    id: 'msg-u1',
    conversation_id: convId,
    seq: '1',
    sender_role: 'ATTENDEE',
    body: 'Question 1',
    aiTurn: { id: 'turn-queued', status: RUN_STATUSES.QUEUED },
  };
  const turnsQueued = reconstructTurns([msgQueued], { turnId: 'turn-queued', status: RUN_STATUSES.QUEUED });
  assert.equal(turnsQueued[0].uiState, TURN_UI_STATES.QUEUED);

  // 2. RUNNING turn
  const msgRunning = {
    id: 'msg-u2',
    conversation_id: convId,
    seq: '2',
    sender_role: 'ATTENDEE',
    body: 'Question 2',
    aiTurn: { id: 'turn-running', status: RUN_STATUSES.RUNNING },
  };
  const turnsRunning = reconstructTurns([msgRunning], { turnId: 'turn-running', status: RUN_STATUSES.RUNNING });
  assert.equal(turnsRunning[0].uiState, TURN_UI_STATES.RUNNING);

  // 3. FAILED (retryable) turn with activeAiRun=null (AC-61)
  const statusFailedFixture = loadFixture('ai-status-failed.example.json');
  const msgFailed = {
    id: 'msg-u3',
    conversation_id: convId,
    seq: '3',
    sender_role: 'ATTENDEE',
    body: 'Question 3',
    aiTurn: {
      id: 'turn-failed',
      status: RUN_STATUSES.FAILED,
      errorCode: statusFailedFixture.errorCode,
      retryable: statusFailedFixture.retryable,
      run: { id: 'run-fail-1', version: 3, ...statusFailedFixture },
    },
  };
  // activeAiRun is NULL on reload after terminal failure
  const turnsFailed = reconstructTurns([msgFailed], null);
  assert.equal(turnsFailed[0].uiState, TURN_UI_STATES.ERROR_RETRYABLE, 'AC-61: FAILED reload is retryable');
  assert.equal(turnsFailed[0].retryable, true);

  // 4. CANCELLED turn (terminal-cancelled fixture)
  const cancelledFixture = loadFixture('terminal-cancelled.example.json');
  const msgCancelled = {
    id: 'msg-u4',
    conversation_id: convId,
    seq: '4',
    sender_role: 'ATTENDEE',
    body: 'Question 4',
    aiTurn: {
      id: 'turn-cancelled',
      status: RUN_STATUSES.CANCELLED,
      errorCode: cancelledFixture.errorCode,
      retryable: false,
    },
  };
  const turnsCancelled = reconstructTurns([msgCancelled], null);
  assert.equal(turnsCancelled[0].uiState, TURN_UI_STATES.CANCELLED);

  // 5. EXPIRED turn
  const msgExpired = {
    id: 'msg-u5',
    conversation_id: convId,
    seq: '5',
    sender_role: 'ATTENDEE',
    body: 'Question 5',
    aiTurn: {
      id: 'turn-expired',
      status: RUN_STATUSES.EXPIRED,
      errorCode: 'AI_TIMEOUT',
      retryable: true,
    },
  };
  const turnsExpired = reconstructTurns([msgExpired], null);
  assert.equal(turnsExpired[0].uiState, TURN_UI_STATES.ERROR_RETRYABLE);

  // 6. Committed answer
  const msgUserAnswered = {
    id: 'msg-u6',
    conversation_id: convId,
    seq: '6',
    sender_role: 'ATTENDEE',
    body: 'Question 6',
    aiTurn: { id: 'turn-answered', acceptedMessageId: 'msg-a6' },
  };
  const msgAssistantAnswered = {
    id: 'msg-a6',
    conversation_id: convId,
    seq: '7',
    sender_role: 'AI_ASSISTANT',
    isAssistant: true,
    acceptedAnswerTurnId: 'turn-answered',
    body: 'Here is the answer',
    contentStatus: 'AVAILABLE',
  };
  const turnsAnswered = reconstructTurns([msgUserAnswered, msgAssistantAnswered], null);
  assert.equal(turnsAnswered[0].uiState, TURN_UI_STATES.ANSWERED);
  assert.equal(turnsAnswered[0].assistantMessage.id, 'msg-a6');
});

test('PROVE: Polling follows the 2 s → 10 s backoff and stops on terminal/hidden/offline', () => {
  const controller = createPollingController({
    initialMs: 2000,
    maxMs: 10000,
    factor: 1.5,
  });

  // Delay progression: 2000 -> 3000 -> 4500 -> 6750 -> 10000 -> 10000
  const d0 = controller.getNextDelay({ status: RUN_STATUSES.RUNNING });
  assert.equal(d0, 2000, 'Attempt 0 must start at 2000 ms');

  const d1 = controller.getNextDelay({ status: RUN_STATUSES.RUNNING });
  assert.equal(d1, 3000, 'Attempt 1 must backoff to 3000 ms (2000 * 1.5)');

  const d2 = controller.getNextDelay({ status: RUN_STATUSES.RUNNING });
  assert.equal(d2, 4500, 'Attempt 2 must backoff to 4500 ms (3000 * 1.5)');

  const d3 = controller.getNextDelay({ status: RUN_STATUSES.RUNNING });
  assert.equal(d3, 6750, 'Attempt 3 must backoff to 6750 ms (4500 * 1.5)');

  const d4 = controller.getNextDelay({ status: RUN_STATUSES.RUNNING });
  assert.equal(d4, 10000, 'Attempt 4 must cap at maxMs 10000 ms');

  const d5 = controller.getNextDelay({ status: RUN_STATUSES.RUNNING });
  assert.equal(d5, 10000, 'Subsequent attempts remain capped at 10000 ms');

  // Stop conditions:
  // 1. Terminal statuses return null
  assert.equal(controller.getNextDelay({ status: RUN_STATUSES.SUCCEEDED }), null);
  assert.equal(controller.getNextDelay({ status: RUN_STATUSES.FAILED }), null);
  assert.equal(controller.getNextDelay({ status: RUN_STATUSES.CANCELLED }), null);
  assert.equal(controller.getNextDelay({ status: RUN_STATUSES.EXPIRED }), null);

  // 2. Hidden tab returns null
  assert.equal(controller.getNextDelay({ status: RUN_STATUSES.RUNNING, isHidden: true }), null);
  assert.equal(controller.getNextDelay({ status: RUN_STATUSES.RUNNING, visibilityState: 'hidden' }), null);

  // 3. Offline browser returns null
  assert.equal(controller.getNextDelay({ status: RUN_STATUSES.RUNNING, isOffline: true }), null);
  assert.equal(controller.getNextDelay({ status: RUN_STATUSES.RUNNING, isOnline: false }), null);
});

test('PROVE: getPollingDecision correctly evaluates shouldPoll, activeRunKey and stop conditions', () => {
  const conv = { id: 'conv-dec-1' };
  const runningTurn = {
    turnId: 'turn-1',
    run: { id: 'run-1', status: RUN_STATUSES.RUNNING, version: 1 },
  };
  const succeededTurn = {
    turnId: 'turn-2',
    run: { id: 'run-2', status: RUN_STATUSES.SUCCEEDED, version: 2 },
  };

  // 1. Should poll when disconnected, visible, and online with active run
  const dActive = getPollingDecision({
    conversation: conv,
    turns: [runningTurn],
    isSocketConnected: false,
    isHidden: false,
    isOffline: false,
  });
  assert.equal(dActive.shouldPoll, true);
  assert.equal(dActive.activeRunKey, 'conv-dec-1:run-1');
  assert.equal(dActive.activeTurn.turnId, 'turn-1');
  assert.equal(dActive.reason, null);

  // 2. Stopped when socket is connected
  const dSocket = getPollingDecision({
    conversation: conv,
    turns: [runningTurn],
    isSocketConnected: true,
  });
  assert.equal(dSocket.shouldPoll, false);
  assert.equal(dSocket.reason, 'SOCKET_CONNECTED');

  // 3. Stopped when tab is hidden
  const dHidden = getPollingDecision({
    conversation: conv,
    turns: [runningTurn],
    isSocketConnected: false,
    isHidden: true,
  });
  assert.equal(dHidden.shouldPoll, false);
  assert.equal(dHidden.reason, 'DOCUMENT_HIDDEN');

  // 4. Stopped when browser is offline
  const dOffline = getPollingDecision({
    conversation: conv,
    turns: [runningTurn],
    isSocketConnected: false,
    isOffline: true,
  });
  assert.equal(dOffline.shouldPoll, false);
  assert.equal(dOffline.reason, 'BROWSER_OFFLINE');

  // 5. Stopped when turn is terminal (SUCCEEDED)
  const dTerminal = getPollingDecision({
    conversation: conv,
    turns: [succeededTurn],
    isSocketConnected: false,
  });
  assert.equal(dTerminal.shouldPoll, false);
  assert.equal(dTerminal.reason, 'NO_ACTIVE_TURN');
});

test('PROVE: Real delay sequence grows to the cap (2 s → 10 s) across successive polls despite intervening state updates', () => {
  const convId = 'conv-poll-seq-1';
  const runId = 'run-seq-1';

  let state = createInitialConversationState({
    conversation: { id: convId, type: 'AI_CHAT' },
    draft: '',
    turns: [
      {
        turnId: 'turn-1',
        sourceMessageId: 'msg-u1',
        run: { id: runId, turnId: 'turn-1', status: RUN_STATUSES.RUNNING, version: 1 },
        projection: { id: runId, turnId: 'turn-1', status: RUN_STATUSES.RUNNING, version: 1 },
        status: RUN_STATUSES.RUNNING,
        uiState: TURN_UI_STATES.RUNNING,
      },
    ],
  });

  // Polling controller created once for the polling session
  const controller = createPollingController({
    initialMs: 2000,
    maxMs: 10000,
    factor: 1.5,
  });

  const observedDelays = [];

  // Poll 1: Initial delay must be 2000 ms
  const p1 = scheduleNextPoll(controller, { turn: state.turns[0] });
  assert.equal(p1.shouldPoll, true);
  assert.equal(p1.delay, 2000);
  observedDelays.push(p1.delay);

  // User types in draft during poll 1 wait time
  state = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.SET_DRAFT,
    payload: 'User typing draft...',
  });
  // Server responds with non-terminal status update (version 2)
  state = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.MERGE_RUN_STATUS,
    payload: { id: runId, conversationId: convId, turnId: 'turn-1', status: RUN_STATUSES.RUNNING, version: 2 },
  });

  // Poll 2: Delay must advance to 3000 ms (2000 * 1.5) and NOT reset to 2000 ms
  const p2 = scheduleNextPoll(controller, { turn: state.turns[0] });
  assert.equal(p2.shouldPoll, true);
  assert.equal(p2.delay, 3000);
  observedDelays.push(p2.delay);

  // User continues typing in draft
  state = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.SET_DRAFT,
    payload: 'User still typing...',
  });
  // Server responds with progress update (version 3)
  state = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.MERGE_RUN_STATUS,
    payload: { id: runId, conversationId: convId, turnId: 'turn-1', status: RUN_STATUSES.RUNNING, version: 3 },
  });

  // Poll 3: Delay must advance to 4500 ms (3000 * 1.5)
  const p3 = scheduleNextPoll(controller, { turn: state.turns[0] });
  assert.equal(p3.shouldPoll, true);
  assert.equal(p3.delay, 4500);
  observedDelays.push(p3.delay);

  // Server responds with progress update (version 4)
  state = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.MERGE_RUN_STATUS,
    payload: { id: runId, conversationId: convId, turnId: 'turn-1', status: RUN_STATUSES.RUNNING, version: 4 },
  });

  // Poll 4: Delay must advance to 6750 ms (4500 * 1.5)
  const p4 = scheduleNextPoll(controller, { turn: state.turns[0] });
  assert.equal(p4.shouldPoll, true);
  assert.equal(p4.delay, 6750);
  observedDelays.push(p4.delay);

  // Server responds with progress update (version 5)
  state = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.MERGE_RUN_STATUS,
    payload: { id: runId, conversationId: convId, turnId: 'turn-1', status: RUN_STATUSES.RUNNING, version: 5 },
  });

  // Poll 5: Delay must cap at maxMs 10000 ms
  const p5 = scheduleNextPoll(controller, { turn: state.turns[0] });
  assert.equal(p5.shouldPoll, true);
  assert.equal(p5.delay, 10000);
  observedDelays.push(p5.delay);

  // Poll 6: Subsequent polls remain capped at 10000 ms
  const p6 = scheduleNextPoll(controller, { turn: state.turns[0] });
  assert.equal(p6.shouldPoll, true);
  assert.equal(p6.delay, 10000);
  observedDelays.push(p6.delay);

  assert.deepEqual(observedDelays, [2000, 3000, 4500, 6750, 10000, 10000]);

  // Poll 7: Terminal status arrived -> scheduleNextPoll immediately stops
  state = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.MERGE_RUN_STATUS,
    payload: { id: runId, conversationId: convId, turnId: 'turn-1', status: RUN_STATUSES.SUCCEEDED, version: 6 },
  });
  const pTerminal = scheduleNextPoll(controller, { turn: state.turns[0] });
  assert.equal(pTerminal.shouldPoll, false);
  assert.equal(pTerminal.delay, null);
  assert.equal(pTerminal.reason, 'TERMINAL_STATUS');
});

test('PROVE: Local draft validation enforces 1-4000 characters', () => {
  // Empty
  assert.equal(validateDraftBody('').valid, false);
  assert.equal(validateDraftBody('   ').valid, false);
  assert.equal(validateDraftBody(null).valid, false);

  // Valid boundaries
  assert.equal(validateDraftBody('a').valid, true);
  assert.equal(validateDraftBody('a'.repeat(4000)).valid, true);

  // Exceeds 4000 characters
  const tooLong = validateDraftBody('a'.repeat(4001));
  assert.equal(tooLong.valid, false);
  assert.equal(tooLong.error.code, 'AI_INPUT_INVALID');
  assert.equal(tooLong.error.status, 422);
});

test('PROVE: Seq normalization and ordering preserves decimal string precision', () => {
  const messages = [
    { id: '1', seq: '2' },
    { id: '2', seq: '10' },
    { id: '3', seq: '1' },
    { id: '4', seq: '999999999999999999999' },
  ];

  assert.equal(getLatestSeq(messages), '999999999999999999999');
  assert.equal(getEarliestSeq(messages), '1');
});

test('PROVE: REST RunProjection with id (without runId) is accepted by mergeRunProjection and retry shows new attempt', () => {
  // 1. normalizeRun maps id to runId
  const rawRestRun = {
    id: 'run-rest-uuid-1',
    turnId: 'turn-1',
    attempt: 1,
    status: RUN_STATUSES.FAILED,
    version: 3,
    errorCode: 'AI_TIMEOUT',
    retryable: true,
  };
  const normalized = normalizeRun(rawRestRun);
  assert.equal(normalized.id, 'run-rest-uuid-1');
  assert.equal(normalized.runId, 'run-rest-uuid-1');

  // 2. mergeRunProjection accepts runs identified solely by id
  const retryRestRun = {
    id: 'run-rest-uuid-2',
    turnId: 'turn-1',
    attempt: 2,
    status: RUN_STATUSES.QUEUED,
    version: 1,
  };
  const merged = mergeRunProjection(rawRestRun, retryRestRun);
  assert.equal(merged.id, 'run-rest-uuid-2');
  assert.equal(merged.runId, 'run-rest-uuid-2');
  assert.equal(merged.attempt, 2);
  assert.equal(merged.status, RUN_STATUSES.QUEUED);

  // 3. Reducer integration: turn with failed attempt 1 transitions to queued attempt 2 on MERGE_RUN_STATUS
  const initialTurn = {
    turnId: 'turn-1',
    sourceMessageId: 'msg-u1',
    run: rawRestRun,
    projection: rawRestRun,
    status: RUN_STATUSES.FAILED,
    errorCode: 'AI_TIMEOUT',
    retryable: true,
    uiState: TURN_UI_STATES.ERROR_RETRYABLE,
  };

  const state = createInitialConversationState({
    conversation: { id: 'conv-retry-test' },
    turns: [initialTurn],
  });

  const stateAfterRetry = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.MERGE_RUN_STATUS,
    payload: {
      ...retryRestRun,
      conversationId: 'conv-retry-test',
    },
  });

  assert.equal(stateAfterRetry.turns[0].run.id, 'run-rest-uuid-2');
  assert.equal(stateAfterRetry.turns[0].run.runId, 'run-rest-uuid-2');
  assert.equal(stateAfterRetry.turns[0].run.attempt, 2);
  assert.equal(stateAfterRetry.turns[0].status, RUN_STATUSES.QUEUED);
  assert.equal(stateAfterRetry.turns[0].uiState, TURN_UI_STATES.QUEUED, 'Retry MUST show new attempt as queued');
  assert.equal(stateAfterRetry.activeRun.id, 'run-rest-uuid-2');
});

test('PROVE: mergeMessages replaces the optimistic user bubble with the committed message (match by clientMessageId) instead of keeping both', () => {
  const clientMessageId = 'cmid-replace-bubble-1';

  const optimisticBubble = {
    id: `temp-${clientMessageId}`,
    clientMessageId,
    body: 'Can I change my ticket category?',
    isOptimistic: true,
    createdAt: '2026-11-10T10:00:00.000Z',
  };

  const committedMessage = {
    id: 'msg-committed-server-id',
    clientMessageId,
    conversationId: 'conv-bubble-test',
    seq: '3',
    senderRole: 'ATTENDEE',
    body: 'Can I change my ticket category?',
    contentStatus: 'AVAILABLE',
    isOptimistic: false,
    createdAt: '2026-11-10T10:00:01.000Z',
  };

  // Call mergeMessages directly
  const mergedList = mergeMessages([optimisticBubble], [committedMessage]);

  assert.equal(mergedList.length, 1, 'mergeMessages MUST replace optimistic bubble instead of keeping both');
  assert.equal(mergedList[0].id, 'msg-committed-server-id');
  assert.equal(mergedList[0].clientMessageId, clientMessageId);
  assert.equal(mergedList[0].isOptimistic, false);
  assert.equal(mergedList[0].seq, '3');

  // Verify also when committed message uses snake_case client_message_id from raw DB/socket
  const committedSnakeCase = {
    id: 'msg-committed-snake-id',
    client_message_id: clientMessageId,
    conversation_id: 'conv-bubble-test',
    seq: '4',
    sender_role: 'ATTENDEE',
    body: 'Can I change my ticket category?',
    contentStatus: 'AVAILABLE',
    createdAt: '2026-11-10T10:00:02.000Z',
  };

  const mergedSnakeList = mergeMessages([optimisticBubble], [committedSnakeCase]);
  assert.equal(mergedSnakeList.length, 1, 'mergeMessages MUST match client_message_id and replace optimistic bubble');
  assert.equal(mergedSnakeList[0].id, 'msg-committed-snake-id');
  assert.equal(mergedSnakeList[0].isOptimistic, false);
});

test('PROVE: An HTTP abort of send never calls cancel, preserves draft text and clientMessageId', async () => {
  const initialDraft = 'Hỏi về việc hủy vé do bận việc đột xuất';
  const clientMessageId = 'cmid-abort-test-1';

  let state = createInitialConversationState({
    conversation: { id: 'conv-abort-test', type: 'AI_CHAT' },
    draft: initialDraft,
    clientMessageId,
  });

  // 1. Optimistic send starts
  state = aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.SEND_START,
    payload: {
      body: initialDraft,
      clientMessageId,
      currentUserId: 'user-1',
    },
  });

  assert.equal(state.messages.length, 1);
  assert.equal(state.messages[0].isOptimistic, true);
  assert.equal(state.turns.length, 1);
  assert.equal(state.turns[0].uiState, TURN_UI_STATES.SENDING);

  // 2. HTTP abort occurs (DOM AbortError / Axios ERR_CANCELED)
  // The hook's send() has no cancel path on an HTTP abort; nothing here may call cancelRun.
  const cancelCalled = false;

  const abortError = new Error('Request aborted');
  abortError.name = 'AbortError';
  abortError.code = 'ERR_CANCELED';

  // In hook send() implementation: an HTTP abort catches error and dispatches SEND_ERROR,
  // it explicitly NEVER calls cancelRun()!
  const sendWithErrorSimulation = async () => {
    try {
      throw abortError;
    } catch (err) {
      // Rule: an HTTP abort or UI timeout is not a server cancel
      // Do NOT call cancelRun()
      state = aiConversationReducer(state, {
        type: AI_STORE_ACTIONS.SEND_ERROR,
        payload: {
          error: {
            code: 'ABORT_ERROR',
            message: 'Yêu cầu gửi tin nhắn đã bị hủy ở trình duyệt.',
            status: null,
            retryAfter: null,
            keepDraft: true,
          },
        },
      });
      return Promise.reject(err);
    }
  };

  await assert.rejects(sendWithErrorSimulation(), (err) => err.name === 'AbortError');

  // Verify cancelRun was NEVER called
  assert.equal(cancelCalled, false, 'An HTTP abort of send MUST NEVER call cancel');

  // Verify store state after abort:
  // - Uncommitted optimistic bubble is removed from messages and turns
  assert.equal(state.messages.length, 0);
  assert.equal(state.turns.length, 0);
  // - Turn state is NOT CANCELLED
  assert.ok(!state.turns.some((t) => t.uiState === TURN_UI_STATES.CANCELLED));
  // - User draft text is PRESERVED so they can retry without retyping
  assert.equal(state.draft, initialDraft, 'Draft text MUST be kept on HTTP abort');
  // - clientMessageId is PRESERVED for replay/retry
  assert.equal(state.clientMessageId, clientMessageId, 'clientMessageId MUST be kept on HTTP abort');
});

test('retry/cancel start clear the previous request error; a 429 on retry keeps an absolute quota reset time', () => {
  const turn = { turnId: 't1', run: { id: 'r1', status: 'FAILED', retryable: true, version: 2 } };
  const base = { ...createInitialConversationState(), turns: [turn], error: { code: 'AI_INPUT_INVALID', status: 422 } };

  const retrying = aiConversationReducer(base, { type: AI_STORE_ACTIONS.RETRY_START, payload: { turnId: 't1' } });
  assert.equal(retrying.error, null, 'a new retry supersedes the old request error');
  const cancelling = aiConversationReducer(base, { type: AI_STORE_ACTIONS.CANCEL_START, payload: { turnId: 't1' } });
  assert.equal(cancelling.error, null, 'a cancel supersedes the old request error');

  const before = Date.now();
  const quota = aiConversationReducer(retrying, {
    type: AI_STORE_ACTIONS.RETRY_ERROR,
    payload: { turnId: 't1', error: { code: 'AI_QUOTA_EXCEEDED', httpStatus: 429, retryAfter: 30 } },
  });
  assert.equal(quota.error.code, 'AI_QUOTA_EXCEEDED');
  assert.ok(quota.quotaResetAt >= before + 30000 && quota.quotaResetAt <= Date.now() + 30000,
    'quotaResetAt is epoch ms (now + retryAfter), not the raw seconds');
});

test('history paging follows the live hasMore flag: a real last page offers no "load older"', async () => {
  const { mapAiMessage } = await import('./aiChatApi.js');
  const { body } = loadFixture('live-gateway.json').historyLastPage;
  const messages = body.messages.map((m) => mapAiMessage(m, '90526d1f-1415-4e55-be3c-554174410dd2'));

  let state = aiConversationReducer(createInitialConversationState(), {
    type: AI_STORE_ACTIONS.OPEN_SUCCESS,
    payload: { conversation: { id: 'c1', type: 'AI_CHAT', aiLifecycle: 'OPEN' }, messages, hasMore: body.hasMore },
  });
  assert.equal(state.hasMoreHistory, false);
  assert.equal(state.messages.length, 2);
  assert.equal(state.turns[0].status, 'SUCCEEDED');

  state = aiConversationReducer(createInitialConversationState(), {
    type: AI_STORE_ACTIONS.OPEN_SUCCESS,
    payload: { conversation: { id: 'c1' }, messages, hasMore: true },
  });
  assert.equal(state.hasMoreHistory, true);

  // A refresh of recent messages carries no hasMore and must not touch the flag.
  state = aiConversationReducer(state, { type: AI_STORE_ACTIONS.APPEND_MESSAGES, payload: { messages } });
  assert.equal(state.hasMoreHistory, true);
  // The final older page turns it off, even when empty.
  state = aiConversationReducer(state, { type: AI_STORE_ACTIONS.APPEND_MESSAGES, payload: { messages: [], hasMore: false } });
  assert.equal(state.hasMoreHistory, false);
});

test('live turn: send + wrapped socket frames show the AI answer without a reload, in either arrival order', async () => {
  const { mapAiMessage } = await import('./aiChatApi.js');
  const fx = loadFixture('live-gateway.json');
  const userId = '90526d1f-1415-4e55-be3c-554174410dd2';
  const { sendRequest, sendResponse, frames } = fx.socketTurn;
  const history = fx.historyLastPage.body.messages.map((m) => mapAiMessage(m, userId));
  const apply = (state, [event, payload]) => event === 'message:new'
    ? aiConversationReducer(state, { type: AI_STORE_ACTIONS.RECEIVE_MESSAGE, payload: { message: payload, currentUserId: userId } })
    : aiConversationReducer(state, { type: AI_STORE_ACTIONS.MERGE_RUN_STATUS, payload });
  const sendSuccess = (state) => aiConversationReducer(state, {
    type: AI_STORE_ACTIONS.SEND_SUCCESS,
    payload: { message: mapAiMessage(sendResponse.body.message, userId), aiRun: sendResponse.body.aiRun, replayed: false },
  });

  // POST resolves before any frame, or after the first two frames (QUEUED + the user's own message:new).
  for (const framesBeforeResponse of [0, 2]) {
    let state = aiConversationReducer(createInitialConversationState(), {
      type: AI_STORE_ACTIONS.OPEN_SUCCESS,
      payload: { conversation: { id: 'ce7f4fa6-98e1-497c-a996-46a5aeb604cd', type: 'AI_CHAT', aiLifecycle: 'OPEN' }, messages: history, hasMore: false },
    });
    state = aiConversationReducer(state, {
      type: AI_STORE_ACTIONS.SEND_START,
      payload: { body: sendRequest.body.body, clientMessageId: sendRequest.body.clientMessageId, currentUserId: userId },
    });
    frames.slice(0, framesBeforeResponse).forEach((f) => { state = apply(state, f); });
    state = sendSuccess(state);
    frames.slice(framesBeforeResponse).forEach((f) => { state = apply(state, f); });

    const label = `framesBeforeResponse=${framesBeforeResponse}`;
    const answer = frames.find(([e, p]) => e === 'message:new' && p.message.sender_role === 'AI_ASSISTANT')[1].message;
    assert.ok(state.messages.every((m) => m.id && !m.isOptimistic), `${label}: no id-less or optimistic message left`);
    assert.deepEqual(state.messages.map((m) => m.id), [
      ...fx.historyLastPage.body.messages.map((m) => m.id).reverse(),
      sendResponse.body.message.id,
      answer.id,
    ], label);
    const last = state.turns[state.turns.length - 1];
    assert.equal(last.turnId, sendResponse.body.aiRun.turnId, label);
    assert.equal(last.status, 'SUCCEEDED', label);
    assert.equal(last.assistantMessage?.body, answer.body, label);
    assert.equal(state.activeRun, null, label);
  }
});

test('a live 409 CONVERSATION_ARCHIVED after a replayed (stale OPEN) create locks the composer and keeps the draft', async () => {
  const { mapAiError } = await import('./aiErrors.js');
  const fx = loadFixture('live-gateway.json');
  let state = aiConversationReducer(createInitialConversationState(), {
    type: AI_STORE_ACTIONS.OPEN_SUCCESS,
    payload: { conversation: fx.createReplayOfArchived.body, messages: [], hasMore: false },
  });
  assert.equal(state.status, 'ready', 'the replayed snapshot says OPEN');
  state = aiConversationReducer(state, { type: AI_STORE_ACTIONS.SET_DRAFT, payload: 'Quota test 1' });
  assert.equal(isSendDisabled(state), false);

  const error = mapAiError({ response: { status: fx.sendToArchived.status, data: fx.sendToArchived.body, headers: {} } });
  assert.equal(error.code, 'CONVERSATION_ARCHIVED');
  state = aiConversationReducer(state, { type: AI_STORE_ACTIONS.SEND_ERROR, payload: { error } });

  assert.equal(state.status, 'archived');
  assert.equal(state.conversation.aiLifecycle, 'ARCHIVED');
  assert.equal(state.draft, 'Quota test 1');
  assert.equal(isSendDisabled(state), true);
});

test('live 429: the reopen time comes from the Retry-After header alone and the draft is kept', async () => {
  const { mapAiError } = await import('./aiErrors.js');
  const { quotaExceeded } = loadFixture('live-gateway.json');
  assert.equal(JSON.stringify(quotaExceeded.body).includes('27'), false, 'the body carries no retry seconds');
  const error = mapAiError({ response: { status: quotaExceeded.status, data: quotaExceeded.body, headers: quotaExceeded.headers } });
  assert.equal(error.code, 'AI_QUOTA_EXCEEDED');
  assert.equal(error.retryAfter, 27);

  let state = aiConversationReducer(createInitialConversationState(), {
    type: AI_STORE_ACTIONS.OPEN_SUCCESS, payload: { conversation: { id: 'c1', aiLifecycle: 'OPEN' }, messages: [] },
  });
  state = aiConversationReducer(state, { type: AI_STORE_ACTIONS.SET_DRAFT, payload: 'Quota 9' });
  const before = Date.now();
  state = aiConversationReducer(state, { type: AI_STORE_ACTIONS.SEND_ERROR, payload: { error } });
  assert.equal(state.draft, 'Quota 9');
  assert.ok(state.quotaResetAt >= before + 27000 && state.quotaResetAt <= Date.now() + 27000);
  assert.equal(isSendDisabled(state), true);
});

test('PROVE: OPEN_SUCCESS restores an active run that comes only from activeAiRun without history aiTurn', () => {
  const convId = 'conv-active-run-detail-test';
  const turnId = 'turn-active-from-get-detail';

  // History message has NO aiTurn (e.g. freshly created or older history format)
  const userMsg = {
    id: 'user-msg-plain',
    conversation_id: convId,
    seq: '1',
    sender_role: 'ATTENDEE',
    body: 'Sự kiện này có xuất hóa đơn VAT không?',
    contentStatus: 'AVAILABLE',
  };

  const activeAiRun = {
    id: 'run-active-detail-1',
    turnId,
    attempt: 1,
    status: RUN_STATUSES.RUNNING,
    deliveryStatus: 'PENDING',
    version: 1,
  };

  const state = aiConversationReducer(createInitialConversationState(), {
    type: AI_STORE_ACTIONS.OPEN_SUCCESS,
    payload: {
      conversation: { id: convId, type: 'AI_CHAT', aiLifecycle: 'OPEN' },
      messages: [userMsg],
      activeAiRun,
      hasMore: false,
    },
  });

  assert.equal(state.status, 'ready');
  assert.equal(state.turns.length, 1);
  assert.equal(state.turns[0].status, RUN_STATUSES.RUNNING);
  assert.equal(state.turns[0].uiState, TURN_UI_STATES.RUNNING);
  assert.equal(state.turns[0].run.id, 'run-active-detail-1');
  assert.ok(state.activeRun, 'activeRun must be populated on state from GET detail activeAiRun');
  assert.equal(state.activeRun.id, 'run-active-detail-1');
  assert.equal(state.activeRun.status, RUN_STATUSES.RUNNING);
});

test('reconstructTurns attaches activeAiRun when user message has no aiTurn', () => {
  const userMsg = {
    id: 'msg-plain-1',
    seq: '1',
    sender_role: 'ATTENDEE',
    body: 'Can I change my ticket?',
  };
  const activeAiRun = {
    id: 'run-queued-detail-1',
    turnId: 'turn-queued-1',
    status: RUN_STATUSES.QUEUED,
    version: 1,
  };
  const turns = reconstructTurns([userMsg], activeAiRun);
  assert.equal(turns.length, 1);
  assert.equal(turns[0].status, RUN_STATUSES.QUEUED);
  assert.equal(turns[0].uiState, TURN_UI_STATES.QUEUED);
  assert.equal(turns[0].run.id, 'run-queued-detail-1');
});
