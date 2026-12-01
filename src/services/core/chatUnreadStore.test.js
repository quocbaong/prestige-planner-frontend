import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers';
import { createChatUnreadStore } from './chatUnreadStore.js';

function setup(fetchCount) {
  const timeouts = new Map();
  const intervals = new Map();
  let id = 0;
  const events = new EventTarget();
  const store = createChatUnreadStore({ fetchCount, events, timers: {
    setTimeout: (fn) => { timeouts.set(++id, fn); return id; },
    clearTimeout: (key) => timeouts.delete(key),
    setInterval: (fn, delay) => {
      assert.equal(delay, 30000);
      intervals.set(++id, fn);
      return id;
    },
    clearInterval: (key) => intervals.delete(key),
  } });
  return { store, events, timeouts, intervals,
    start: async () => {
      const callbacks = [...timeouts.values()];
      timeouts.clear();
      await Promise.all(callbacks.map((fn) => fn()));
    },
    tick: () => Promise.all([...intervals.values()].map((fn) => fn())),
  };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

test('two badges share initial load, polling and unread events; last unsubscribe stops work', async () => {
  let calls = 0;
  const h = setup(async () => ++calls);
  let header = 0;
  let sidebar = 0;
  const offHeader = h.store.subscribe('user', () => { header = h.store.getSnapshot('user'); });
  const offSidebar = h.store.subscribe('user', () => { sidebar = h.store.getSnapshot('user'); });
  assert.equal(h.intervals.size, 1);
  await h.start();
  assert.equal(calls, 1);
  assert.deepEqual([header, sidebar], [1, 1]);
  await h.tick();
  assert.equal(calls, 2);
  h.events.dispatchEvent(new Event('chat:unread-updated'));
  await flush();
  assert.equal(calls, 3);
  assert.deepEqual([header, sidebar], [3, 3]);
  offHeader();
  await h.tick();
  assert.equal(sidebar, 4);
  offSidebar();
  assert.equal(h.intervals.size, 0);
  assert.equal(h.store.getSnapshot('user'), 0);
  h.events.dispatchEvent(new Event('chat:unread-updated'));
  await flush();
  assert.equal(calls, 4);
});

test('slow request is not duplicated by polling; unread changes queue one fresh read', async () => {
  let calls = 0;
  let resolve;
  const h = setup(() => { calls++; return new Promise((done) => { resolve = done; }); });
  const off = h.store.subscribe('user', () => {});
  const starting = h.start();
  await h.tick();
  h.events.dispatchEvent(new Event('chat:unread-updated'));
  h.events.dispatchEvent(new Event('chat:unread-updated'));
  assert.equal(calls, 1);
  resolve(8);
  await starting;
  assert.equal(calls, 2);
  resolve(0);
  await flush();
  assert.equal(h.store.getSnapshot('user'), 0);
  off();
});

test('unmount and account change ignore a late response from the previous subscription', async () => {
  let resolve;
  const h = setup(() => new Promise((done) => { resolve = done; }));
  const off = h.store.subscribe('old', () => assert.fail('stale listener'));
  const starting = h.start();
  off();
  const offNew = h.store.subscribe('new', () => {});
  resolve(99);
  await starting;
  assert.equal(h.store.getSnapshot('old'), 0);
  assert.equal(h.store.getSnapshot('new'), 0);
  offNew();
  assert.equal(h.timeouts.size, 0);
  assert.equal(h.intervals.size, 0);
});

test('failed fetch preserves count and retries on the next interval', async () => {
  let calls = 0;
  const h = setup(async () => {
    if (++calls === 2) throw new Error('offline');
    return calls;
  });
  const off = h.store.subscribe('user', () => {});
  await h.start();
  await h.tick();
  assert.equal(h.store.getSnapshot('user'), 1);
  await h.tick();
  assert.equal(h.store.getSnapshot('user'), 3);
  off();
});

test('no user and immediate unmount do not start requests', async () => {
  const h = setup(() => assert.fail('unexpected fetch'));
  h.store.subscribe(null, () => {})();
  h.store.subscribe('user', () => {})();
  await h.start();
  await h.tick();
  assert.equal(h.intervals.size, 0);
});
