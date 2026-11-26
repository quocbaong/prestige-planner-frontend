import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HANDOVER_ACTIONS,
  HANDOVER_PARTIAL_MESSAGE,
  HANDOVER_UI_STATES,
  canSubmitHandover,
  createInitialHandoverState,
  getLastUserQuestionText,
  handoverReducer,
  offersHandover,
  handoverKeyFor,
} from './aiHandoverState.js';

function createSeqKeyFactory() {
  let counter = 0;
  return () => {
    counter += 1;
    return `handover-key-${counter}`;
  };
}

test('idempotency key is generated once per dialog session and reused across retries', () => {
  const keyFactory = createSeqKeyFactory();
  let state = createInitialHandoverState();

  state = handoverReducer(
    state,
    {
      type: HANDOVER_ACTIONS.OPEN_DIALOG,
      payload: { eventId: 'evt-1', topic: 'TICKET_INFO', summary: 'Tôi chưa nhận được vé' },
    },
    keyFactory
  );

  const sessionKey = state.idempotencyKey;
  assert.equal(sessionKey, 'handover-key-1');

  // Consent does not rotate the key
  state = handoverReducer(state, { type: HANDOVER_ACTIONS.SET_CONSENT, payload: true }, keyFactory);
  assert.equal(state.idempotencyKey, sessionKey);

  // First attempt fails -> same key kept
  state = handoverReducer(state, { type: HANDOVER_ACTIONS.SUBMIT_START }, keyFactory);
  assert.equal(state.idempotencyKey, sessionKey);
  state = handoverReducer(
    state,
    { type: HANDOVER_ACTIONS.SUBMIT_ERROR, payload: { code: 'HANDOVER_UNAVAILABLE', message: 'Unavailable' } },
    keyFactory
  );
  assert.equal(state.status, HANDOVER_UI_STATES.ERROR);
  assert.equal(state.idempotencyKey, sessionKey);

  // Retry -> still reuses exact same key
  state = handoverReducer(state, { type: HANDOVER_ACTIONS.SUBMIT_START }, keyFactory);
  assert.equal(state.idempotencyKey, sessionKey);
});

test('partial handover (messageSent=false) shows retry message, reuses same key, and never marks delivered', () => {
  const keyFactory = createSeqKeyFactory();
  let state = createInitialHandoverState();

  state = handoverReducer(
    state,
    {
      type: HANDOVER_ACTIONS.OPEN_DIALOG,
      payload: { eventId: 'evt-1', topic: 'OTHER', summary: 'Cần hỗ trợ' },
    },
    keyFactory
  );
  const sessionKey = state.idempotencyKey;

  state = handoverReducer(state, { type: HANDOVER_ACTIONS.SET_CONSENT, payload: true }, keyFactory);
  state = handoverReducer(state, { type: HANDOVER_ACTIONS.SUBMIT_START }, keyFactory);

  state = handoverReducer(
    state,
    {
      type: HANDOVER_ACTIONS.SUBMIT_SUCCESS,
      payload: {
        operationId: 'op-1',
        sourceConversationId: 'conv-ai',
        targetConversationId: 'conv-human',
        targetMessageId: null,
        messageSent: false,
        status: 'CONVERSATION_CREATED',
        version: 2,
        errorCode: null,
      },
    },
    keyFactory
  );

  assert.equal(state.status, HANDOVER_UI_STATES.PARTIAL);
  assert.notEqual(state.status, HANDOVER_UI_STATES.DELIVERED);
  assert.equal(state.error?.message, HANDOVER_PARTIAL_MESSAGE);
  assert.equal(state.idempotencyKey, sessionKey);

  // Retry with same key succeeds (messageSent=true, status=DELIVERED) -> rotates key
  state = handoverReducer(state, { type: HANDOVER_ACTIONS.SUBMIT_START }, keyFactory);
  assert.equal(state.idempotencyKey, sessionKey);

  state = handoverReducer(
    state,
    {
      type: HANDOVER_ACTIONS.SUBMIT_SUCCESS,
      payload: {
        operationId: 'op-1',
        sourceConversationId: 'conv-ai',
        targetConversationId: 'conv-human',
        targetMessageId: 'msg-1',
        messageSent: true,
        status: 'DELIVERED',
        version: 3,
        errorCode: null,
      },
    },
    keyFactory
  );

  assert.equal(state.status, HANDOVER_UI_STATES.DELIVERED);
  assert.notEqual(state.idempotencyKey, sessionKey);
});

test('never enters delivered state when messageSent is false even if status is DELIVERED', () => {
  const keyFactory = createSeqKeyFactory();
  let state = handoverReducer(
    createInitialHandoverState(),
    {
      type: HANDOVER_ACTIONS.OPEN_DIALOG,
      payload: { eventId: 'evt-1', topic: 'OTHER', summary: 'Cần hỗ trợ' },
    },
    keyFactory
  );

  state = handoverReducer(
    state,
    {
      type: HANDOVER_ACTIONS.SUBMIT_SUCCESS,
      payload: {
        operationId: 'op-1',
        targetConversationId: 'conv-human',
        messageSent: false,
        status: 'DELIVERED',
      },
    },
    keyFactory
  );

  assert.equal(state.status, HANDOVER_UI_STATES.PARTIAL);
  assert.equal(state.error?.message, HANDOVER_PARTIAL_MESSAGE);
});

test('new idempotency key is generated when user changes eventId, topic, summary, or closes dialog', () => {
  const keyFactory = createSeqKeyFactory();
  let state = handoverReducer(
    createInitialHandoverState(),
    {
      type: HANDOVER_ACTIONS.OPEN_DIALOG,
      payload: { eventId: 'evt-1', topic: 'OTHER', summary: 'Ban đầu' },
    },
    keyFactory
  );
  const k1 = state.idempotencyKey;

  state = handoverReducer(state, { type: HANDOVER_ACTIONS.SET_SUMMARY, payload: 'Đã sửa' }, keyFactory);
  const k2 = state.idempotencyKey;
  assert.notEqual(k2, k1);

  state = handoverReducer(state, { type: HANDOVER_ACTIONS.SET_TOPIC, payload: 'REFUND_SUPPORT' }, keyFactory);
  const k3 = state.idempotencyKey;
  assert.notEqual(k3, k2);

  state = handoverReducer(state, { type: HANDOVER_ACTIONS.SET_EVENT_ID, payload: 'evt-2' }, keyFactory);
  const k4 = state.idempotencyKey;
  assert.notEqual(k4, k3);

  state = handoverReducer(state, { type: HANDOVER_ACTIONS.CLOSE_DIALOG }, keyFactory);
  assert.equal(state.idempotencyKey, null);

  state = handoverReducer(
    state,
    {
      type: HANDOVER_ACTIONS.OPEN_DIALOG,
      payload: { eventId: 'evt-2', topic: 'REFUND_SUPPORT', summary: 'Đã sửa' },
    },
    keyFactory
  );
  assert.notEqual(state.idempotencyKey, k4);
});

test('canSubmitHandover enforces explicit consent, non-empty eventId, valid topic, and 1-2000 char summary', () => {
  const base = {
    isOpen: true,
    eventId: 'evt-1',
    topic: 'TICKET_INFO',
    summary: 'Hỏi về vé',
    consentChecked: true,
    status: HANDOVER_UI_STATES.IDLE,
  };

  assert.equal(canSubmitHandover(base), true);
  assert.equal(canSubmitHandover({ ...base, consentChecked: false }), false);
  assert.equal(canSubmitHandover({ ...base, eventId: '' }), false);
  assert.equal(canSubmitHandover({ ...base, topic: 'UNKNOWN' }), false);
  assert.equal(canSubmitHandover({ ...base, summary: '   ' }), false);
  assert.equal(canSubmitHandover({ ...base, summary: 'a'.repeat(2001) }), false);
  assert.equal(canSubmitHandover({ ...base, status: HANDOVER_UI_STATES.SUBMITTING }), false);
});

test('getLastUserQuestionText picks the latest non-redacted user message', () => {
  const messages = [
    { sender: 'me', body: 'Câu hỏi 1', contentStatus: 'AVAILABLE' },
    { sender: 'assistant', isAssistant: true, body: 'Trả lời 1', contentStatus: 'AVAILABLE' },
    { sender: 'me', body: 'Câu hỏi 2 mới nhất', contentStatus: 'AVAILABLE' },
    { sender: 'assistant', isAssistant: true, body: 'Trả lời 2', contentStatus: 'AVAILABLE' },
  ];
  assert.equal(getLastUserQuestionText(messages), 'Câu hỏi 2 mới nhất');
  assert.equal(getLastUserQuestionText([]), '');
});

// Decision 2026-11-26: no header button; the handover is offered under an answer the AI could not
// give, and only in an Event-context chat (the Event, hence the organizer, is known).
test('offersHandover only for an insufficient-evidence answer in an Event chat', () => {
  const insufficient = { payload: { outcome: 'INSUFFICIENT_EVIDENCE' }, contentStatus: 'AVAILABLE' };
  assert.equal(offersHandover(insufficient, true), true);
  assert.equal(offersHandover(insufficient, false), false);
  assert.equal(offersHandover({ payload: { outcome: 'ANSWERED' } }, true), false);
  assert.equal(offersHandover({ payload: { outcome: 'NEEDS_CLARIFICATION' } }, true), false);
  assert.equal(offersHandover({ ...insufficient, contentStatus: 'REDACTED' }, true), false);
  assert.equal(offersHandover(null, true), false);
});

// Live 2026-11-26: the same answer was forwarded from web and then from mobile, so the organizer got
// the question twice. The key is the answer's id, so every later tap (any device) replays the first.
test('handoverKeyFor is stable per answer and fits the server key rule', () => {
  const id = '3f2b9c1e-8d4a-4b7e-9f10-2a6c5d7e8f90';
  assert.equal(handoverKeyFor(id), handoverKeyFor(id));
  assert.notEqual(handoverKeyFor(id), handoverKeyFor('11111111-2222-3333-4444-555555555555'));
  assert.match(handoverKeyFor(id), /^[A-Za-z0-9._:-]{1,64}$/);
});
