import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAiConversation,
  filterHumanConversations,
  applyConversationUpdatedToList,
  applyMessageNewUnknownConversation,
  mergeHumanConversationState,
  skipFetchForAiConversation,
} from './chatPageListGuards.js';

test('isAiConversation correctly detects AI_CHAT type', () => {
  assert.equal(isAiConversation({ id: 'c1', type: 'AI_CHAT' }), true);
  assert.equal(isAiConversation({ id: 'c2', type: 'HUMAN_CHAT' }), false);
  assert.equal(isAiConversation({ id: 'c3' }), false);
  assert.equal(isAiConversation(null), false);
  assert.equal(isAiConversation(undefined), false);
});

test('PROVE: message:new with detail.conversation.type === "AI_CHAT" leaves the human list unchanged', () => {
  const humanList = [
    { id: 'h1', type: 'HUMAN_CHAT', title: 'Human 1', messages: [] },
    { id: 'h2', type: 'HUMAN_CHAT', title: 'Human 2', messages: [] },
  ];

  const aiDetail = {
    id: 'ai-conv-1',
    type: 'AI_CHAT',
    title: 'Prestige Planner AI',
  };

  const aiMappedConv = {
    id: 'ai-conv-1',
    type: 'AI_CHAT',
    title: 'Prestige Planner AI',
    messages: [{ id: 'm1', text: 'Hello AI' }],
  };

  const result = applyMessageNewUnknownConversation(humanList, aiDetail, aiMappedConv);

  assert.equal(result, humanList, 'Must return prev human list unchanged');
  assert.equal(result.length, 2);
  assert.equal(result.some((c) => c.type === 'AI_CHAT'), false);
  assert.deepEqual(result.map((c) => c.id), ['h1', 'h2']);
});

test('PROVE: conversation:updated with raw.type === "AI_CHAT" leaves the human list unchanged', () => {
  const humanList = [
    { id: 'h1', type: 'HUMAN_CHAT', title: 'Human 1', unreadCount: 0 },
    { id: 'h2', type: 'HUMAN_CHAT', title: 'Human 2', unreadCount: 1 },
  ];

  const rawAiUpdated = {
    id: 'ai-conv-2',
    type: 'AI_CHAT',
    title: 'Prestige Planner AI',
    unread_count: 3,
  };

  const result = applyConversationUpdatedToList(humanList, rawAiUpdated, (r) => r);

  assert.equal(result, humanList, 'Must return prev unchanged when raw.type === "AI_CHAT"');
  assert.equal(result.length, 2);
  assert.equal(result.some((c) => c.type === 'AI_CHAT'), false);
  assert.deepEqual(result.map((c) => c.id), ['h1', 'h2']);
});

test('PROVE: human conversation:updated properly updates or prepends human conversation', () => {
  const humanList = [
    { id: 'h1', type: 'HUMAN_CHAT', title: 'Human 1', unreadCount: 0 },
  ];

  const rawHumanUpdateExisting = {
    id: 'h1',
    type: 'HUMAN_CHAT',
    title: 'Human 1 updated',
    unread_count: 2,
  };

  const updatedResult = applyConversationUpdatedToList(
    humanList,
    rawHumanUpdateExisting,
    (raw, existing) => ({ ...existing, ...raw, title: raw.title })
  );

  assert.equal(updatedResult.length, 1);
  assert.equal(updatedResult[0].title, 'Human 1 updated');

  const rawHumanNew = {
    id: 'h2',
    type: 'HUMAN_CHAT',
    title: 'Human 2',
  };

  const prependedResult = applyConversationUpdatedToList(
    humanList,
    rawHumanNew,
    (raw) => raw
  );

  assert.equal(prependedResult.length, 2);
  assert.equal(prependedResult[0].id, 'h2');
});

test('PROVE: filterHumanConversations removes all AI_CHAT conversations', () => {
  const mixed = [
    { id: '1', type: 'HUMAN_CHAT' },
    { id: '2', type: 'AI_CHAT' },
    { id: '3', type: 'HUMAN_CHAT' },
    { id: '4', type: 'AI_CHAT' },
  ];

  const filtered = filterHumanConversations(mixed);
  assert.equal(filtered.length, 2);
  assert.deepEqual(filtered.map((c) => c.id), ['1', '3']);
});

test('PROVE: mergeHumanConversationState ignores AI_CHAT conversations', () => {
  const humanList = [{ id: 'h1', type: 'HUMAN_CHAT' }];
  const aiRaw = { id: 'ai-1', type: 'AI_CHAT' };

  const result = mergeHumanConversationState(humanList, aiRaw, (r) => r);
  assert.equal(result, humanList);
});

// Same contract as chatService.mergeMessagesBySeq (dedupe by id, order by seq); chatService itself pulls in axios.
const mergeBySeq = (existing, incoming) => {
  const byId = new Map(existing.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, { ...byId.get(m.id), ...m });
  return [...byId.values()].sort((a, b) => a.seq - b.seq);
};

test('message:new for a conversation that entered the list while its detail loaded keeps the messages already there', () => {
  const loaded = [{ id: 'm1', seq: 1 }, { id: 'm2', seq: 2 }, { id: 'm3', seq: 3 }];
  const prevList = [{ id: 'c1', type: 'HUMAN_CHAT', messages: loaded }];
  const detail = { id: 'c1', type: 'HUMAN_CHAT' };
  const convWithMsg = { id: 'c1', type: 'HUMAN_CHAT', messages: [{ id: 'm4', seq: 4 }] };

  const next = applyMessageNewUnknownConversation(prevList, detail, convWithMsg, 'all', mergeBySeq);
  assert.deepEqual(next[0].messages.map((m) => m.id), ['m1', 'm2', 'm3', 'm4']);

  const withoutMerge = applyMessageNewUnknownConversation(prevList, detail, convWithMsg, 'all');
  assert.deepEqual(withoutMerge[0].messages.map((m) => m.id), ['m1', 'm2', 'm3'], 'never replaced by the detail page');
});

test('an AI conversation is fetched at most once: AI_ASSISTANT frames and known ids skip the detail request', () => {
  const known = new Set();
  const userAsk = { conversation_id: 'ai-1', sender_role: 'ATTENDEE' };
  assert.equal(skipFetchForAiConversation(known, userAsk), false, 'first unknown user frame may fetch once');
  assert.equal(skipFetchForAiConversation(known, { conversation_id: 'ai-1', sender_role: 'AI_ASSISTANT' }), true);
  assert.equal(skipFetchForAiConversation(known, userAsk), true, 'later frames of the same conversation skip');

  const fetchedAsAi = new Set(['ai-2']);
  assert.equal(skipFetchForAiConversation(fetchedAsAi, { conversation_id: 'ai-2', sender_role: 'ORGANIZER' }), true);
  assert.equal(skipFetchForAiConversation(known, { conversation_id: 'human-1', sender_role: 'VENDOR' }), false);
  assert.equal(known.has('human-1'), false, 'a human conversation is never remembered as AI');
});
