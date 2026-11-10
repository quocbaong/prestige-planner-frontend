import test from 'node:test';
import assert from 'node:assert/strict';
import { retryChatOperation, unreadCountAfterRead } from './chatRecovery.js';

test('keeps unread messages that may be in a gap and excludes own messages', () => {
  const conversation = {
    messagesLoaded: true,
    lastMessageSeq: 3,
    unreadCount: 1,
    messages: [{ seq: 1, sender: 'partner' }, { seq: 3, sender: 'me' }],
  };
  assert.equal(unreadCountAfterRead(conversation, 1), 1);
  assert.equal(unreadCountAfterRead({ ...conversation, messages: [...conversation.messages, { seq: 2, sender: 'partner' }] }, 1), 1);
  assert.equal(unreadCountAfterRead({ ...conversation, messages: [...conversation.messages, { seq: 2, sender: 'me' }] }, 1), 0);
  assert.equal(unreadCountAfterRead({ ...conversation, unreadCount: 0, messages: [...conversation.messages, { seq: 2, sender: 'partner' }] }, 1), 1);
  assert.equal(unreadCountAfterRead(conversation, 3), 0);
});

test('retries temporary failures but stops at the retry limit or a permanent error', async () => {
  let calls = 0;
  const result = await retryChatOperation(() => {
    calls += 1;
    if (calls < 3) throw { status: 503 };
    return 'ok';
  }, { delays: [0, 0] });
  assert.equal(result, 'ok');
  assert.equal(calls, 3);
  calls = 0;
  await assert.rejects(retryChatOperation(() => { calls += 1; throw { status: 503 }; }, { delays: [0] }));
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(retryChatOperation(() => { calls += 1; throw { status: 403 }; }, { delays: [0] }));
  assert.equal(calls, 1);
});

test('cancels a pending retry when the chat session ends', async () => {
  const controller = new AbortController();
  let calls = 0;
  const pending = retryChatOperation(() => { calls += 1; throw { status: 0 }; }, { signal: controller.signal, delays: [10000] });
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(calls, 1);
});
