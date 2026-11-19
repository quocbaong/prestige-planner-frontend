import test from 'node:test';
import assert from 'node:assert/strict';
import { AI_EVENT_ENTRY_STATES, getAiEventEntryState } from './aiEventEntry.js';

const attendee = { id: 'u1', role: 'ATTENDEE' };
const on = { aiChatEnabled: true, buildEnabled: true };

test('signed-in ATTENDEE with AI on gives open', () => {
  assert.equal(
    getAiEventEntryState({ user: attendee, ...on }),
    AI_EVENT_ENTRY_STATES.OPEN
  );
  assert.equal(
    getAiEventEntryState({ user: { id: 'u1' }, role: 'ATTENDEE', ...on }),
    AI_EVENT_ENTRY_STATES.OPEN
  );
});

test('guest with AI on gives login', () => {
  assert.equal(
    getAiEventEntryState({ user: null, ...on }),
    AI_EVENT_ENTRY_STATES.LOGIN
  );
  assert.equal(
    getAiEventEntryState({ user: undefined, role: undefined, ...on }),
    AI_EVENT_ENTRY_STATES.LOGIN
  );
});

test('ORGANIZER, VENDOR, ADMIN and invalid roles give hidden', () => {
  for (const user of [
    {},
    { id: 'u2', role: 'ORGANIZER' },
    { id: 'u3', role: 'VENDOR' },
    { id: 'u4', role: 'ADMIN' },
    { id: 'u5', role: 'attendee' },
  ]) {
    assert.equal(
      getAiEventEntryState({ user, ...on }),
      AI_EVENT_ENTRY_STATES.HIDDEN,
      JSON.stringify(user)
    );
  }
  assert.equal(
    getAiEventEntryState({ user: attendee, role: 'ORGANIZER', ...on }),
    AI_EVENT_ENTRY_STATES.HIDDEN
  );
});

test('AI off gives hidden for both attendee and guest (never a locked button)', () => {
  for (const flags of [
    { aiChatEnabled: false, buildEnabled: true },
    { aiChatEnabled: true, buildEnabled: false },
    { aiChatEnabled: 'true', buildEnabled: true },
    { aiChatEnabled: undefined, buildEnabled: true },
    { aiChatEnabled: true, buildEnabled: undefined },
  ]) {
    assert.equal(
      getAiEventEntryState({ user: attendee, ...flags }),
      AI_EVENT_ENTRY_STATES.HIDDEN,
      JSON.stringify(flags)
    );
    assert.equal(
      getAiEventEntryState({ user: null, ...flags }),
      AI_EVENT_ENTRY_STATES.HIDDEN,
      JSON.stringify(flags)
    );
  }
  assert.equal(getAiEventEntryState(), AI_EVENT_ENTRY_STATES.HIDDEN);
});
