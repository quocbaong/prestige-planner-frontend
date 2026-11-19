import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldShowAiLauncher, openAiPopup, onOpenAiPopup, keepsEventContext } from './aiLauncherVisibility.js';

const attendee = { id: 'u1', role: 'ATTENDEE' };
const on = { aiChatEnabled: true, buildEnabled: true };

test('shown only to a signed-in ATTENDEE with aiChat and the build flag on', () => {
  for (const pathname of ['/', '/events', '/events/1/slug', '/attendee/dashboard', '/attendee/tickets', '/checkout/9']) {
    assert.equal(shouldShowAiLauncher({ user: attendee, pathname, ...on }), true, pathname);
  }
});

test('hidden on the Attendee Chat page, which has the full AI tab', () => {
  for (const pathname of ['/attendee/chat', '/attendee/chat/', '/attendee/chat?ai=1']) {
    assert.equal(shouldShowAiLauncher({ user: attendee, pathname, ...on }), false, pathname);
  }
});

test('hidden for guests, Organizer, Vendor and Admin', () => {
  for (const user of [null, undefined, {}, { role: 'ORGANIZER' }, { role: 'VENDOR' }, { role: 'ADMIN' }, { role: 'attendee' }]) {
    assert.equal(shouldShowAiLauncher({ user, pathname: '/events', ...on }), false, JSON.stringify(user));
  }
  assert.equal(shouldShowAiLauncher(), false);
});

test('hidden when the capability or the build flag is off (fails closed on anything but true)', () => {
  for (const flags of [
    { aiChatEnabled: false, buildEnabled: true },
    { aiChatEnabled: true, buildEnabled: false },
    { aiChatEnabled: 'true', buildEnabled: true },
    { aiChatEnabled: undefined, buildEnabled: true },
    { aiChatEnabled: true, buildEnabled: undefined },
  ]) {
    assert.equal(shouldShowAiLauncher({ user: attendee, pathname: '/events', ...flags }), false, JSON.stringify(flags));
  }
});

test('openAiPopup reaches subscribers with a normalized eventId and stops after unsubscribe', () => {
  const seen = [];
  const off = onOpenAiPopup((detail) => seen.push(detail));
  openAiPopup();
  openAiPopup({ eventId: 42 });
  openAiPopup({ eventId: '' });
  off();
  openAiPopup({ eventId: 'after-off' });
  assert.deepEqual(seen, [{ eventId: null }, { eventId: '42' }, { eventId: null }]);
});

test('event context lives only on the Event page it was opened from', () => {
  assert.equal(keepsEventContext('/events/abc', '/events/abc'), true);
  assert.equal(keepsEventContext('/events/abc', '/events/other'), false);
  assert.equal(keepsEventContext('/events/abc', '/attendee/dashboard'), false);
  assert.equal(keepsEventContext(null, '/events/abc'), false);
  assert.equal(keepsEventContext('', ''), false);
});
